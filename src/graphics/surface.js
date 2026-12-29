import * as T from 'three';

// Each optional patch owns its uniforms and modifies a draft. A missing
// Three.js chunk never leaves half a shader installed or erases another patch.
const chains = new WeakMap();
const renderers=new WeakMap();

function observeCompile(renderer, material, chain, signature) {
  if(!renderer?.debug || chain.gpuFailed || !signature) return;
  let record=renderers.get(renderer);
  if(!record){
    const previous=renderer.debug.onShaderError;
    record={variants:new Map()};
    renderers.set(renderer,record);
    renderer.debug.onShaderError=function(gl,program,vertex,fragment){
      const source=gl.getShaderSource(vertex)??'';
      const id=source.match(/\/\/ solar-ground:([a-zA-Z0-9_,.-]+)/)?.[1];
      if(id && record.variants.has(id)){
        // The current draw may fail. All owners of this compiled variant
        // switch to the base branch for the next draw; no render recursion.
        for(const row of record.variants.get(id)){
          row.chain.gpuFailed=true;
          row.material.onBeforeCompile=row.chain.compile;
          row.material.customProgramCacheKey=row.chain.key;
          row.material.needsUpdate=true;
        }
        if(!previous) console.warn('Solar ground optional shader disabled:',id,gl.getProgramInfoLog(program));
      }
      if(previous) previous.call(this,gl,program,vertex,fragment);
    };
  }
  let owners=record.variants.get(signature);
  if(!owners){owners=new Set();record.variants.set(signature,owners);}
  if([...owners].some(r=>r.material===material))return;
  const row={material,chain};
  owners.add(row);
  const release=()=>{
    owners.delete(row);
    if(!owners.size) record.variants.delete(signature);
    material.removeEventListener('dispose',release);
  };
  material.addEventListener('dispose',release);
}
export function surfacePatch(material, key, patch, fallback=null) {
  let chain = chains.get(material);
  if (!chain) {
    const original = material.onBeforeCompile;
    const baseKey = material.customProgramCacheKey();
    chain = { entries: new Map(), failed: new Set(),gpuFailed:false };
    chains.set(material, chain);
    function applyPatch(shader, apply) {
      const draft = {...shader, uniforms:{...shader.uniforms}};
      apply(draft);
      shader.vertexShader = draft.vertexShader;
      shader.fragmentShader = draft.fragmentShader;
      Object.assign(shader.uniforms, draft.uniforms);
    }
    chain.compile=function(shader, renderer) {
      original.call(this, shader, renderer);
      for (const [id, row] of chain.entries) {
        const apply=chain.gpuFailed||chain.failed.has(id)?row.fallback:row.patch;
        if(!apply)continue;
        try {
          applyPatch(shader,apply);
        } catch {
          // Preserve the shader assembled up to this point. Distinct cache
          // keys keep other terrain materials from borrowing a failed variant.
          chain.failed.add(id);
          if (row.fallback && apply!==row.fallback) {
            try {applyPatch(shader,row.fallback);} catch { /* already on base */ }
          }
        }
      }
      if (!chain.gpuFailed) {
        const signature=[...chain.entries.keys()].filter(id=>!chain.failed.has(id)).join(',');
        if(signature){
          observeCompile(renderer,material,chain,signature);
          shader.vertexShader='// solar-ground:'+signature+'\n'+shader.vertexShader;
        }
      }
    };
    chain.key=()=>baseKey+'|ground:'+(chain.gpuFailed?'gpu-base:':'')+
      [...chain.entries.keys()].map(id=>id+(chain.failed.has(id)?':base':'')).join(',');
    material.onBeforeCompile=chain.compile;
    material.customProgramCacheKey=chain.key;
  }
  chain.entries.set(key,{patch,fallback});
  material.needsUpdate = true;
  return () => {
    if (chain.entries.delete(key)) {
      chain.failed.delete(key);
      material.needsUpdate = true;
    }
  };
}

export function addChunk(source, name, replacement) {
  const token = '#include <'+name+'>';
  if (!source.includes(token)) throw Error('Surface shader chunk missing: '+name);
  return source.replace(token, replacement);
}

const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const smooth = (a,b,v) => { const t = clamp((v-a)/(b-a),0,1); return t*t*(3-2*t); };
export function triplanarWeights(normal) {
  const weights = Array.from(normal,n=>Math.abs(n)**4);
  const sum=Math.max(.00001,weights.reduce((a,b)=>a+b,0));
  return weights.map(w=>w/sum);
}
export const groundDetailMix = (normalY, distance, mobile) => ({
  slope: smooth(.08,.35,1-Math.abs(normalY)),
  near: 1-smooth(mobile?12:24, mobile?22:45, distance),
});
export const nearContactStrength = gap => Number.isFinite(gap) ? 1-smooth(.05,.52,Math.max(0,gap)) : 0;

const ICE = new Set(['europa','ganymede','callisto','enceladus','pluto','charon']);
export function surfaceProfile(bodyId) {
  if(bodyId==='mars') return {relief:.82,layer:.22,ice:0};
  if(bodyId==='moon') return {relief:.64,layer:.045,ice:0};
  if(ICE.has(bodyId)) return {relief:.67,layer:.10,ice:1};
  return {relief:.66,layer:.12,ice:0};
}

function hash(x,y,seed) {
  let h = Math.imul(x^seed,0x45d9f3b)^Math.imul(y^0x68bc21eb,0x27d4eb2d);
  h = Math.imul(h^h>>>16,0x7feb352d);
  h = Math.imul(h^h>>>15,0x846ca68b);
  return ((h^h>>>16)>>>0)/4294967296;
}
function lattice(x,y,frequency,seed) {
  const px=x*frequency-.5,py=y*frequency-.5;
  const a=Math.floor(px),b=Math.floor(py);
  const u=smooth(0,1,px-a),v=smooth(0,1,py-b);
  const at=(i,j)=>hash((i+frequency)%frequency,(j+frequency)%frequency,seed);
  const mix=(p,q,t)=>p+(q-p)*t;
  return mix(mix(at(a,b),at(a+1,b),u),mix(at(a,b+1),at(a+1,b+1),u),v);
}
export function surfaceDetailPixels(seed,n) {
  const bytes=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const u=(x+.5)/n,v=(y+.5)/n;
    // Periodic noise fields with no discontinuity at the tile seam.
    const broad=lattice(u,v,4,seed), middle=lattice(u,v,16,seed^0xe7037ed1);
    const fine=lattice(u,v,32,seed^0x8ebc6af1);
    const grains=hash(x,y,seed^0x1b873593);
    const value=clamp(Math.round(110+54*broad+48*middle+25*fine+22*grains
      -25*Math.pow(1-Math.abs(middle-.5)*2,12)),55,255);
    bytes.set([value,value,value,255],(y*n+x)*4);
  }
  return bytes;
}

export function attachSurfaceDetail(mesh,{bodyId,seed,mobile},textureFactory=surfaceDetailPixels) {
  const material=mesh.material;
  let detail;
  try {
    const size=mobile?128:256;
    const pixels=textureFactory(seed,size);
    if (!(pixels instanceof Uint8Array)||pixels.length!==size*size*4) return false;
    detail=new T.DataTexture(pixels,size,size);
    detail.wrapS=detail.wrapT=T.RepeatWrapping;
    detail.generateMipmaps=true;
    detail.minFilter=T.LinearMipmapLinearFilter;
    detail.magFilter=T.LinearFilter;
    detail.needsUpdate=true;
  } catch {
    detail?.dispose();
    return false;
  }
  const profile=surfaceProfile(bodyId);
  const uniforms={
    gDetail:{value:detail},
    gDetailEye:{value:new T.Vector3(1e10,1e10,1e10)},
    gDetailRange:{value:mobile?new T.Vector2(12,22):new T.Vector2(24,45)},
    gStrata:{value:new T.Vector3(profile.relief,profile.layer,profile.ice)},
  };
  surfacePatch(material,'detail-v1',shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='varying vec3 gTerrainPoint,gTerrainNormal;\n'+addChunk(shader.vertexShader,'begin_vertex',`
      #include <begin_vertex>
      gTerrainPoint=position;
      gTerrainNormal=normal;
    `);
    shader.fragmentShader=`
      varying vec3 gTerrainPoint,gTerrainNormal;
      uniform sampler2D gDetail;
      uniform vec3 gDetailEye,gStrata;
      uniform vec2 gDetailRange;
    `+addChunk(shader.fragmentShader,'map_fragment',`
      #include <map_fragment>
      float gdGrain=1.0;
      float gdNear=1.0-smoothstep(gDetailRange.x,gDetailRange.y,distance(gDetailEye,gTerrainPoint));
      if(gdNear>0.001) {
        vec3 gn=normalize(gTerrainNormal);
        vec3 gp=gTerrainPoint/1.6;
        float slope=smoothstep(.08,.35,1.-abs(gn.y));
        float planar=texture2D(gDetail,vec2(gp.x*(gn.y>=0.?1.:-1.),gp.z)).r;
        float detailTone=planar;
        // Only steep nearby faces need the two extra samples.
        if(slope>.001) {
          vec3 w=pow(abs(gn),vec3(4.));
          w/=max(dot(w,vec3(1.)),.00001);
          float sideX=texture2D(gDetail,vec2(gp.z*(gn.x>=0.?1.:-1.),gp.y)).r;
          float sideZ=texture2D(gDetail,vec2(gp.x*(gn.z>=0.?1.:-1.),gp.y)).r;
          detailTone=mix(planar,w.x*sideX+w.y*planar+w.z*sideZ,slope);
        }
        float layers=sin(6.2831853*(gTerrainPoint.y+.16*gTerrainPoint.x+.11*gTerrainPoint.z)/8.);
        float bands=sin(layers*4.5+detailTone*.8);
        gdGrain=1.+gdNear*gStrata.x*(detailTone-.69)+gdNear*gStrata.y*bands*(.25+.75*slope);
        diffuseColor.rgb*=max(.4,gdGrain);
      }
    `);
    shader.fragmentShader=addChunk(shader.fragmentShader,'roughnessmap_fragment',`
      #include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor + gStrata.z*(gdGrain-1.)*.75, .18, 1.);
    `);
  });
  const eye=uniforms.gDetailEye.value, before=mesh.onBeforeRender;
  mesh.onBeforeRender=function(renderer,scene,camera,...args) {
    before.call(this,renderer,scene,camera,...args);
    camera.getWorldPosition(eye);
    mesh.worldToLocal(eye);
  };
  material.addEventListener('dispose',()=>detail.dispose());
  return true;
}

// Small contact regions only. Positions are map metres, never collision data.
export function attachSurfaceOcclusion(mesh, rocks, mobile) {
  const maxRocks=mobile?3:6,maxWheels=6;
  const candidates=Array.from({length:maxRocks+maxWheels},()=>new T.Vector4());
  const bound=new T.Vector4(1e8,1e8,-1e8,-1e8);
  for(let i=0;i<Math.min(maxRocks,rocks.length);i++){
    const r=rocks[i];
    candidates[i].set(r.x,r.z,Math.max(.08,r.r*1.15),clamp(.20+Math.abs(r.slope??0)*.12,.2,.34));
  }
  const refreshBounds=()=>{
    bound.set(1e8,1e8,-1e8,-1e8);
    for(const c of candidates) if(c.w>0) {
      bound.x=Math.min(bound.x,c.x-c.z);
      bound.y=Math.min(bound.y,c.y-c.z);
      bound.z=Math.max(bound.z,c.x+c.z);
      bound.w=Math.max(bound.w,c.y+c.z);
    }
  };
  refreshBounds();
  surfacePatch(mesh.material,'local-ao-v1-'+candidates.length,shader=>{
    shader.uniforms.gAO={value:candidates};
    shader.uniforms.gAOBound={value:bound};
    shader.vertexShader='varying vec2 gAOPoint;\n'+addChunk(shader.vertexShader,'begin_vertex',`
      #include <begin_vertex>
      gAOPoint=position.xz;
    `);
    shader.fragmentShader=`
      varying vec2 gAOPoint;
      uniform vec4 gAO[${candidates.length}],gAOBound;
    `+addChunk(shader.fragmentShader,'aomap_fragment',`
      #include <aomap_fragment>
      if (all(greaterThanEqual(gAOPoint,gAOBound.xy)) && all(lessThanEqual(gAOPoint,gAOBound.zw))) {
        float gShade=0.;
        for(int gi=0;gi<${candidates.length};gi++){
          vec4 region=gAO[gi];
          if(region.w>.001) {
            float d=distance(region.xy,gAOPoint)/max(.01,region.z);
            gShade=max(gShade,region.w*(1.-smoothstep(.35,1.,d)));
          }
        }
        reflectedLight.indirectDiffuse*=1.-gShade;
      }
    `);
  });
  return wheels=>{
    for(let i=0;i<maxWheels;i++){
      const w=wheels?.[i], v=candidates[maxRocks+i];
      if(!w || ![w.x,w.z,w.radius,w.gap].every(Number.isFinite)) v.set(0,0,0,0);
      else v.set(w.x,w.z,clamp(w.radius*1.35,.08,.7),.42*nearContactStrength(w.gap));
    }
    refreshBounds();
  };
}
