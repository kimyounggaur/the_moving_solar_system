import * as THREE from 'three';
import {
  TITAN_COMPARE_CAMERA, TITAN_LAKE_OUTLINE, TITAN_POINTS, TITAN_RIVERS,
  makeTitanDrops, titanDescentState, titanDropAt, titanDropRipple, titanLakeAt, titanRadarSignal,
  titanRainState, titanSurfaceHeight, titanTerrainSurface,
  type TitanPointId, type TitanRenderMode,
} from './titanRain';

export type TitanRainRenderState = {
  view: 'descent' | 'shore' | 'basin';
  descentTimeSec: number;
  eventTimeSec: number;
  channel: 'optical' | 'radar';
  playing?: boolean;
  selected?: TitanPointId;
  tracedPath?: readonly TitanPointId[];
};

type Options = {
  forceFallback?: boolean;
  onMode?: (mode: TitanRenderMode) => void;
  onLayout?: () => void;
};

type ScreenPoint = { x: number; y: number };
export type TitanRainRenderer = {
  readonly mode: TitanRenderMode;
  readonly ready: boolean;
  render(state: TitanRainRenderState): void;
  project(id: TitanPointId): ScreenPoint | null;
  hitTest(clientX: number, clientY: number): TitanPointId | null;
  dispose(): void;
};

const initialState: TitanRainRenderState = {
  view: 'descent', descentTimeSec: 0, eventTimeSec: 0, channel: 'optical',
};
const POIS = Object.keys(TITAN_POINTS) as TitanPointId[];
const clamp = THREE.MathUtils.clamp;
const mix = THREE.MathUtils.lerp;
const smooth = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);

type Rgb = [number, number, number];
type Vertex = {
  position: THREE.Vector3;
  radar: number;
  roughness: number;
  channel: number;
  arrival: number;
  shore: number;
};
type TerrainGrid = { steps: number; vertices: Vertex[]; indices: number[] };
type Pose = {
  camera: THREE.Camera;
  orbit: number;
  haze: number;
  radar: boolean;
  basin: boolean;
  time: number;
};

function hash(n: number) {
  return ((Math.imul(n | 0, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function noise(x: number, y: number) {
  const a = Math.floor(x), b = Math.floor(y);
  const u = smooth(0, 1, x - a), v = smooth(0, 1, y - b);
  return mix(mix(hash(a * 1271 + b * 3117), hash((a + 1) * 1271 + b * 3117), u),
    mix(hash(a * 1271 + (b + 1) * 3117), hash((a + 1) * 1271 + (b + 1) * 3117), u), v);
}

function point(u: number, v: number, y = titanSurfaceHeight(u, v)) {
  return new THREE.Vector3((u - .5) * 100, y, (v - .5) * 100);
}
function setPose(state: TitanRainRenderState, width: number, height: number): Pose {
  const basin = state.view === 'basin';
  const descent = titanDescentState(state.view === 'shore' ? 24 : state.descentTimeSec);
  const aspect = Math.max(.1, width / Math.max(1, height));
  let camera: THREE.Camera;
  if (basin) {
    const { eye, target, span } = TITAN_COMPARE_CAMERA;
    const ortho = new THREE.OrthographicCamera(-span/2,span/2,span/2,-span/2,.1,420);
    ortho.position.set(...eye);
    ortho.lookAt(...target);
    ortho.updateMatrixWorld(true);
    // Fit the actual survey landmarks, including the shoreline. The
    // narrow landscape on portrait screens leaves extra room for labels.
    const landmarks=[...Object.values(TITAN_POINTS),...TITAN_LAKE_OUTLINE]
      .map(p=>point(p.u,p.v).applyMatrix4(ortho.matrixWorldInverse));
    const halfX=Math.max(span*.27,...landmarks.map(p=>Math.abs(p.x)))+span*.095;
    const halfY=Math.max(span*.25,...landmarks.map(p=>Math.abs(p.y)))+span*.095;
    const x=Math.max(halfX,halfY*aspect),y=x/aspect;
    ortho.left=-x;ortho.right=x;ortho.top=y;ortho.bottom=-y;ortho.updateProjectionMatrix();
    camera=ortho;
  } else {
    const fieldOfView = mix(58, 67, smooth(16, 24, descent.time));
    // Preserve a readable horizontal view at portrait sizes.
    const fov = aspect < 1 ? Math.min(108, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fieldOfView / 2)) / aspect))) : fieldOfView;
    camera = new THREE.PerspectiveCamera(fov, aspect, .10, 460);
    camera.position.set(...descent.eye);
    camera.lookAt(...descent.target);
  }
  camera.updateMatrixWorld(true);
  return {
    camera, orbit: basin ? 0 : descent.orbitalBlend,
    haze: basin ? .0012 : descent.haze * mix(1,.55,smooth(8,16,descent.time)),
    basin,
    radar: basin && state.channel === 'radar',
    time: basin ? 12 : state.view === 'shore' || descent.stage === 'shore' ? state.eventTimeSec : 0,
  };
}

function createGrid(steps: number): TerrainGrid {
  const vertices: Vertex[] = [], indices: number[] = [];
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, v = j / steps;
      const surface = titanTerrainSurface(u, v);
      const river = TITAN_RIVERS.find(item => item.id === surface.channel);
      vertices.push({
        position: point(u, v, surface.height), radar: titanRadarSignal(u, v),
        roughness: surface.roughness, channel: surface.channelFactor,
        arrival: river ? mix(river.startTime, river.endTime, clamp(surface.flowS / river.arrivalS, 0, 1)) : 20,
        shore: surface.shore,
      });
      if (i && j) {
        const d = j * (steps + 1) + i, a = d - steps - 2;
        indices.push(a, d - 1, a + 1, a + 1, d - 1, d);
      }
    }
  }
  return { steps, vertices, indices };
}

/** Match contact vertices and channels to the triangle-interpolated mesh. */
function meshHeight(grid: TerrainGrid, u: number, v: number) {
  const gx = clamp(u, 0, 1) * grid.steps, gz = clamp(v, 0, 1) * grid.steps;
  const i = Math.min(grid.steps - 1, Math.floor(gx)), j = Math.min(grid.steps - 1, Math.floor(gz));
  const a = grid.vertices[j * (grid.steps + 1) + i].position.y;
  const b = grid.vertices[j * (grid.steps + 1) + i + 1].position.y;
  const c = grid.vertices[(j + 1) * (grid.steps + 1) + i].position.y;
  const d = grid.vertices[(j + 1) * (grid.steps + 1) + i + 1].position.y;
  const x = gx - i, z = gz - j;
  return x + z <= 1 ? a * (1 - x - z) + b * x + c * z : d * (x + z - 1) + b * (1 - z) + c * (1 - x);
}

/** Decorative distant terrain continues the edge of the measured catchment.
 * It is visible only in the descent/shore camera; basin measurements never
 * include this exterior ground. */
function surroundingGeometry(grid:TerrainGrid){
  const count=grid.steps, edge:Vertex[]=[];
  for(let i=0;i<count;i++)edge.push(grid.vertices[i]);
  for(let i=0;i<count;i++)edge.push(grid.vertices[i*(count+1)+count]);
  for(let i=count;i>0;i--)edge.push(grid.vertices[count*(count+1)+i]);
  for(let i=count;i>0;i--)edge.push(grid.vertices[i*(count+1)]);
  const vertices=[...edge], indices:number[]=[];
  const breaks=[1.10,1.20,1.35,1.55,1.80,2.10,2.50,3.25,4.50,6.50];
  for(let j=0;j<breaks.length;j++){
    const factor=breaks[j];
    for(let i=0;i<edge.length;i++){
      const p=edge[i],x=p.position.x*factor,z=p.position.z*factor;
      const fade=smooth(1,1.75,factor);
      const broad=6+6*Math.sin(x*.023+z*.009)+5*Math.cos(z*.031-x*.014);
      const distantRelief=broad+3.2*Math.sin(x*.053-z*.039)+1.8*Math.cos(z*.071+x*.046);
      vertices.push({position:new THREE.Vector3(x,mix(p.position.y,distantRelief,fade),z),
        radar:p.radar,roughness:.68,channel:0,arrival:20,shore:0});
      const a=j*edge.length+i,b=j*edge.length+(i+1)%edge.length,c=a+edge.length,d=b+edge.length;
      indices.push(a,b,c,b,d,c);
    }
  }
  return geometry(vertices,indices);
}

function geometry(vertices: readonly Vertex[], indices: readonly number[]) {
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(vertices.flatMap(v => v.position.toArray()), 3));
  geom.setAttribute('survey', new THREE.Float32BufferAttribute(vertices.flatMap(v => [v.radar, v.roughness, v.channel, v.arrival]), 4));
  geom.setAttribute('shore', new THREE.Float32BufferAttribute(vertices.map(v => v.shore), 1));
  geom.setIndex([...indices]);
  geom.computeVertexNormals();
  return geom;
}

const GROUND_VERTEX = /* glsl */`
attribute vec4 survey;
attribute float shore;
varying vec4 vSurvey;
varying float vShore;
varying vec3 vPosition,vNormal;
void main(){
  vSurvey=survey;vShore=shore;vPosition=position;vNormal=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}
`;
const GROUND_FRAGMENT = /* glsl */`
varying vec4 vSurvey;
varying float vShore;
varying vec3 vPosition,vNormal;
uniform float uTime,uHaze,uRadar,uKind,uCloud;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
void main(){
  vec2 p=vPosition.xz;
  vec3 n=normalize(vNormal);
  if(uRadar>.5){
    float signal=vSurvey.x;
    gl_FragColor=vec4(vec3(signal),1.);
    return;
  }
  float broad=noise(p*.23),medium=noise(p*1.9),fine=noise(p*27.0);
  float arrival=smoothstep(vSurvey.w,vSurvey.w+.8,uTime);
  float flow=arrival*(1.-smoothstep(13.,16.,uTime));
  float wet=smoothstep(3.,8.,uTime)*(1.-.65*smoothstep(12.,16.,uTime))*.24+arrival*(1.-.65*smoothstep(13.,16.,uTime))*vSurvey.z*.48;
  float light=.61+.31*max(0.,dot(n,normalize(vec3(-.45,.83,-.35))));
  vec3 sand=mix(vec3(.39,.275,.207),vec3(.57,.433,.322),clamp(.58*broad+.27*medium+.16*vSurvey.y,0.,1.));
  vec3 color=sand*light*(.88+.14*medium+.09*fine);
  color=mix(color,vec3(.31,.237,.185),vShore*.38);
  color*=1.-wet;
  color=mix(color,vec3(.29,.225,.19),vSurvey.z*.58);
  if(uKind>.5&&uKind<1.5){
    // Methane and ethane lake -- quiet dusky reflection, without a terrestrial blue tint.
    vec3 ray=normalize(cameraPosition-vPosition);
    float grazing=pow(1.-max(0.,abs(ray.y)),2.);
    float ripple=sin(p.x*2.6+p.y*6.2+noise(p*.47)*5.+uTime*.7);
    float micro=noise(p*vec2(8.,.73));
    float sheen=clamp(.22*grazing+.06*micro+.020*ripple,0.,.40);
    color=mix(vec3(.095,.075,.068),vec3(.58,.425,.305),sheen);
    float streak=pow(max(0.,sin(p.y*14.2+noise(p*2.)*5.)),16.);
    color+=vec3(.054,.037,.021)*streak*grazing;
    color+=vec3(.027,.017,.012)*(noise(p*.22)-.5);
  }
  if(uKind>1.5){
    float streak=pow(max(0.,sin(vSurvey.w*4.-uTime*3.8+medium)),8.);
    color=mix(vec3(.254,.20,.164),vec3(.47,.349,.239),flow*(.35+.28*streak));
  }
  float fog=1.-exp(-uHaze*length(cameraPosition-vPosition));
  vec3 haze=mix(vec3(.80,.57,.385),vec3(.70,.46,.305),uCloud*.37);
  color=mix(color,haze,clamp(fog,0.,.96));
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}
`;
function groundMaterial(kind: number) {
  return new THREE.ShaderMaterial({
    vertexShader: GROUND_VERTEX, fragmentShader: GROUND_FRAGMENT, side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 }, uHaze: { value: .003 }, uRadar: { value: 0 },
      uKind: { value: kind }, uCloud: { value: 0 },
    },
    toneMapped: false,
  });
}

function lakeGeometry() {
  const polygon = TITAN_LAKE_OUTLINE.map(p => new THREE.Vector2(p.u, p.v));
  const indices = THREE.ShapeUtils.triangulateShape(polygon, []).flat();
  const vertices: Vertex[] = TITAN_LAKE_OUTLINE.map(p => ({
    position: point(p.u, p.v, 1.025),
    radar: titanRadarSignal(.63, .77), roughness: .06, channel: 0, arrival: 20, shore: 0,
  }));
  return geometry(vertices, indices);
}

function channelGeometry(grid: TerrainGrid) {
  const vertices: Vertex[] = [], indices: number[] = [];
  for (const river of TITAN_RIVERS) {
    let previous: number | null = null;
    for (let i = 0; i < river.points.length; i++) {
      const p = river.points[i], a = river.points[Math.max(0, i - 1)], b = river.points[Math.min(river.points.length - 1, i + 1)];
      const length = Math.hypot(b.u - a.u, b.v - a.v) || 1;
      const radius = river.width / 200;
      const dx = -(b.v - a.v) / length * radius, dz = (b.u - a.u) / length * radius;
      const start = vertices.length;
      for (const direction of [-1, 1]) {
        const u = p.u + direction * dx, v = p.v + direction * dz;
        const y = meshHeight(grid, u, v) + .035;
        vertices.push({
          position: point(u, v, Math.min(titanLakeAt(u, v) ? .98 : Infinity, y)),
          radar: titanRadarSignal(u, v), roughness: .32, channel: 1,
          arrival: mix(river.startTime, river.endTime, clamp(p.s / river.arrivalS, 0, 1)), shore: 0,
        });
      }
      if (previous !== null) indices.push(previous, start, previous + 1, previous + 1, start, start + 1);
      previous = start;
    }
  }
  return geometry(vertices, indices);
}

type Pebble = { position: THREE.Vector3; radius: number; height: number; yaw: number; tint: number };
function makePebbles(grid: TerrainGrid, count: number): Pebble[] {
  const pebbles: Pebble[] = [];
  const camp = TITAN_POINTS.shoreCamp;
  for (let i = 0; pebbles.length < count && i < count * 8; i++) {
    const u = camp.u + (hash(i * 1399 + 91) - .4) * .17;
    const v = camp.v + (hash(i * 1717 + 16) - .5) * .16;
    if (titanLakeAt(u, v) || titanTerrainSurface(u, v).channelFactor > .25) continue;
    const radius = .12 + .56 * hash(i * 3691 + 4) ** 2;
    const height = radius * (.42 + .37 * hash(i * 881 + 33));
    pebbles.push({ position: point(u, v, meshHeight(grid, u, v) + height * .30), radius, height, yaw: hash(i * 4271) * 6.283, tint: .8 + hash(i * 5441) * .35 });
  }
  return pebbles;
}

const BACKDROP_VERTEX = /* glsl */`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`;
const BACKDROP_FRAGMENT = /* glsl */`
varying vec2 vUv;
uniform float uAspect,uOrbit,uCloud,uRadar,uBasin;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
void main(){
  if(uRadar>.5){gl_FragColor=vec4(.065,.068,.071,1.);return;}
  if(uBasin>.5){gl_FragColor=vec4(.15,.119,.105,1.);return;}
  vec2 p=(vUv-.5)*vec2(max(1.,uAspect),max(1.,1./uAspect));
  float clouds=noise(vec2(vUv.x*5.,vUv.y*15.))*.7+noise(vUv*vec2(14.,36.))*.3;
  vec3 sky=mix(vec3(.78,.545,.365),vec3(.69,.405,.23),smoothstep(.28,1.,vUv.y));
  sky=mix(sky,vec3(.52,.36,.285),uCloud*.28*smoothstep(.2,.85,clouds));
  sky+=.035*(clouds-.5);
  // When the globe fade reaches zero, skip the orbital shading entirely.
  if(uOrbit<=.16){gl_FragColor=vec4(sky,1.);return;}
  // Start with a lit Titan disc and a dim Saturn behind it, all at
  // presentation scale. Expand the disc during descent.
  float zoom=1.+pow(1.-uOrbit,2.)*6.0;
  vec2 globe=p+vec2(.065,.0);
  float r=length(globe)/(.19*zoom);
  vec3 space=vec3(.019,.023,.035);
  vec2 stars=floor(vUv*vec2(510.,320.));
  float sparkle=step(.9974,hash(stars))*max(0.,1.-length(fract(vUv*vec2(510.,320.))-.5)*2.);
  space+=sparkle*.68;
  vec2 sat=p-vec2(.23,.11);
  float sr=.064;
  vec2 ring=vec2(sat.x*.95+sat.y*.32,-sat.x*.32+sat.y*.95);
  float radius=length(vec2(ring.x,ring.y*3.8));
  float ringMask=smoothstep(sr*1.25,sr*1.32,radius)*(1.-smoothstep(sr*2.18,sr*2.24,radius));
  space=mix(space,vec3(.38,.30,.21),ringMask*(.6+.4*sin(radius*550.)));
  if(length(sat)<sr) {
    float light=sqrt(max(0.,1.-pow(length(sat)/sr,2.)));
    space=mix(vec3(.12,.10,.082),vec3(.61,.49,.326),light*(.8+.12*sin(sat.y*280.)));
  }
  float limb=exp(-abs(r-1.)*28.);
  space+=vec3(.72,.30,.095)*limb*.37;
  if(r<1.){
    float height=sqrt(max(0.,1.-r*r));
    vec3 n=vec3(globe/(.19*zoom),height);
    float shade=clamp(dot(n,normalize(vec3(-.64,.42,.72))),0.,1.);
    float bands=(noise(n.xy*4.+height)*.065+noise(n.xy*vec2(4.,11.))*.045)+.90;
    vec3 haze=mix(vec3(.29,.15,.083),vec3(.87,.59,.31),shade*.88+.11);
    space=mix(haze*bands,vec3(.86,.53,.235),pow(r,16.)*.58);
  }
  float fade=smoothstep(.16,.8,uOrbit);
  gl_FragColor=vec4(mix(sky,space,fade),1.);
}
`;

function backdrop() {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    vertexShader: BACKDROP_VERTEX, fragmentShader: BACKDROP_FRAGMENT, depthTest: false, depthWrite: false,
    uniforms: { uAspect: { value: 1 }, uOrbit: { value: 1 }, uCloud: { value: 0 }, uRadar: { value: 0 }, uBasin:{value:0} }, toneMapped: false,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  return { scene, mat, camera: new THREE.Camera() };
}

type WebScene = {
  scene: THREE.Scene;
  backdrop: ReturnType<typeof backdrop>;
  materials: THREE.ShaderMaterial[];
  surroundings: THREE.Mesh;
  pebbles: THREE.InstancedMesh[];
  rain: THREE.LineSegments;
  ripple: THREE.LineSegments;
  trace: THREE.LineSegments;
  tracePositions: Float32Array;
  rainPositions: Float32Array;
  ripplePositions: Float32Array;
};
function createScene(grid: TerrainGrid, pebbles: Pebble[], count: number): WebScene {
  const scene = new THREE.Scene(), materials = [groundMaterial(0), groundMaterial(1), groundMaterial(2)];
  scene.fog = new THREE.FogExp2(0xc79060, .004);
  scene.add(new THREE.Mesh(geometry(grid.vertices, grid.indices), materials[0]));
  const surroundings=new THREE.Mesh(surroundingGeometry(grid),materials[0]);scene.add(surroundings);
  scene.add(new THREE.Mesh(lakeGeometry(), materials[1]));
  scene.add(new THREE.Mesh(channelGeometry(grid), materials[2]));
  scene.add(new THREE.HemisphereLight(0xf5d6b1, 0x51392b, 2.45));
  const sun = new THREE.DirectionalLight(0xffcc94, 1.4);
  sun.position.set(-25, 39, -14);
  scene.add(sun);
  const transforms = new THREE.Object3D();
  const pebbleGroups: THREE.InstancedMesh[] = [];
  for (let variant = 0; variant < 3; variant++) {
    const geom = new THREE.IcosahedronGeometry(1, 3);
    const positions = geom.attributes.position;
    for (let i = 0; i < positions.count; i++) {
      const jitter = .93 + .11 * noise(positions.getX(i) * 2.8 + variant, positions.getZ(i) * 2.8);
      positions.setXYZ(i, positions.getX(i) * jitter, positions.getY(i) * jitter, positions.getZ(i) * jitter);
    }
    const normal=geom.attributes.normal;
    const direction=new THREE.Vector3();
    for(let i=0;i<positions.count;i++){
      direction.fromBufferAttribute(positions,i).normalize();
      normal.setXYZ(i,direction.x,direction.y,direction.z);
    }
    const instances = pebbles.filter((_, i) => i % 3 === variant);
    const mesh = new THREE.InstancedMesh(geom, new THREE.MeshStandardMaterial({ roughness: .85, metalness: 0 }), instances.length);
    instances.forEach((pebble, i) => {
      transforms.position.copy(pebble.position);
      transforms.scale.set(pebble.radius, pebble.height, pebble.radius * (.83 + variant * .08));
      transforms.rotation.set(.07 * variant, pebble.yaw, .06);
      transforms.updateMatrix();
      mesh.setMatrixAt(i, transforms.matrix);
      mesh.setColorAt(i, new THREE.Color(0x807d72).multiplyScalar(pebble.tint));
    });
    scene.add(mesh); pebbleGroups.push(mesh);
  }
  const rainPositions = new Float32Array(count * 6), ripplePositions = new Float32Array(18 * 32 * 6);
  const tracePositions = new Float32Array(133*6);
  const line = (positions: Float32Array, color: number, opacity: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    l.frustumCulled = false;
    scene.add(l);
    return l;
  };
  const trace=line(tracePositions,0xf0d8a2,.86);
  (trace.material as THREE.LineBasicMaterial).depthTest=false;
  trace.renderOrder=6;
  return {
    scene, backdrop: backdrop(), materials, surroundings, pebbles: pebbleGroups,
    trace,tracePositions,
    rain: line(rainPositions, 0xe3c8ac, .45), ripple: line(ripplePositions, 0xe3b284, .26),
    rainPositions, ripplePositions,
  };
}

function makeRipples(time: number, drops: ReturnType<typeof makeTitanDrops>) {
  const result: {u:number;v:number;radius:number;alpha:number}[] = [];
  for (const drop of drops) {
    const impact=titanDropRipple(drop,time);
    if (impact) result.push({...impact,alpha:impact.opacity});
    if(result.length===15)break;
  }
  if (time > 11 && time < 16) {
    for (let i = 0; i < 3; i++) {
      const age = (time - 11 - i * .4) % 1.5;
      if (age < 0) continue;
      result.push({u:.58 + i * .005, v:.69 + i * .015, radius: .25 + age * .72, alpha:(1-age/1.5)*(1-smooth(14,16,time))});
    }
  }
  return result;
}

function updateEffects(web: WebScene, drops: ReturnType<typeof makeTitanDrops>, pose: Pose) {
  const rain = titanRainState(pose.time);
  let count = 0;
  if (!pose.radar && pose.orbit < .22 && rain.intensity > 0) {
    for (const drop of drops) {
      const p = titanDropAt(drop, pose.time);
      if (!p) continue;
      const {u,v,height,tailHeight} = p;
      const a = point(u, v, height), b = point(u - .0015, v, tailHeight);
      web.rainPositions.set(a.toArray(), count * 6);
      web.rainPositions.set(b.toArray(), count * 6 + 3);
      count++;
    }
  }
  web.rain.geometry.setDrawRange(0, count * 2);
  web.rain.geometry.attributes.position.needsUpdate = true;
  (web.rain.material as THREE.LineBasicMaterial).opacity = rain.intensity * .66;
  count = 0;
  if (!pose.radar) {
    for (const p of makeRipples(pose.time,drops)) {
      for (let i = 0; i < 32; i++) {
        const a = i * Math.PI * 2 / 32, b = (i + 1) * Math.PI * 2 / 32;
        const base = point(p.u, p.v, 1.04);
        web.ripplePositions.set([base.x + Math.cos(a)*p.radius, base.y, base.z + Math.sin(a)*p.radius,
          base.x + Math.cos(b)*p.radius, base.y, base.z + Math.sin(b)*p.radius], count * 6);
        count++;
      }
    }
  }
  web.ripple.geometry.setDrawRange(0, count * 2);
  web.ripple.geometry.attributes.position.needsUpdate = true;
  (web.ripple.material as THREE.LineBasicMaterial).opacity = .36 * (1 - smooth(14,16,pose.time));
}

function tracedSegments(state:TitanRainRenderState):[THREE.Vector3,THREE.Vector3][] {
  const path=state.tracedPath??[];
  if(state.view!=='basin'||state.channel!=='optical'||path.length<2)return [];
  const points:THREE.Vector3[]=[];
  const river=TITAN_RIVERS.find(r=>r.id===(path[0]==='headWest'?'west':'east'))!;
  for(const p of river.points)points.push(point(p.u,p.v,titanSurfaceHeight(p.u,p.v)+.10));
  if(path.length>=3){
    const main=TITAN_RIVERS.find(r=>r.id==='main')!;
    for(const p of main.points)if(p.s<=main.arrivalS||path.length===4)points.push(point(p.u,p.v,titanSurfaceHeight(p.u,p.v)+.10));
  }
  if(path.length===4){
    const p=TITAN_POINTS.lake;points.push(point(p.u,p.v,1.11));
  }
  return points.slice(1).map((b,i)=>[points[i],b]);
}

function renderWebGL(renderer: THREE.WebGLRenderer, web: WebScene, pose: Pose,
  drops: ReturnType<typeof makeTitanDrops>, width: number, height: number,state:TitanRainRenderState) {
  const rain = titanRainState(pose.time);
  const backdrop = web.backdrop;
  backdrop.mat.uniforms.uAspect.value = width / height;
  backdrop.mat.uniforms.uOrbit.value = pose.orbit;
  backdrop.mat.uniforms.uRadar.value = Number(pose.radar);
  backdrop.mat.uniforms.uBasin.value = Number(pose.basin);
  backdrop.mat.uniforms.uCloud.value = rain.cloud;
  renderer.clear();
  renderer.render(backdrop.scene, backdrop.camera);
  renderer.clearDepth();
  if (pose.orbit > .82) return;
  for (const mat of web.materials) {
    mat.uniforms.uTime.value = pose.time;
    mat.uniforms.uHaze.value = pose.haze;
    mat.uniforms.uRadar.value = Number(pose.radar);
    mat.uniforms.uCloud.value = rain.cloud;
  }
  const fog = web.scene.fog as THREE.FogExp2;
  fog.density = pose.haze;
  web.surroundings.visible=!pose.basin;
  for (const mesh of web.pebbles) mesh.visible = !pose.radar;
  updateEffects(web, drops, pose);
  const segments=tracedSegments(state);
  segments.forEach(([a,b],i)=>{web.tracePositions.set(a.toArray(),i*6);web.tracePositions.set(b.toArray(),i*6+3);});
  web.trace.geometry.setDrawRange(0,segments.length*2);web.trace.geometry.attributes.position.needsUpdate=true;
  renderer.render(web.scene, pose.camera);
}

function disposeScene(web: WebScene) {
  const geoms = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  for (const scene of [web.scene, web.backdrop.scene]) {
    scene.traverse(object => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        geoms.add(object.geometry);
        for (const mat of Array.isArray(object.material) ? object.material : [object.material]) materials.add(mat);
      }
    });
  }
  geoms.forEach(g=>g.dispose());
  materials.forEach(m=>m.dispose());
}

function projectVector(vector: THREE.Vector3, pose: Pose, width: number, height: number): ScreenPoint | null {
  const ndc = vector.clone().project(pose.camera);
  if (ndc.z < -1 || ndc.z > 1 || !Number.isFinite(ndc.x + ndc.y)) return null;
  return { x:(ndc.x + 1) * width / 2, y:(1 - ndc.y) * height / 2 };
}

function paintBackdrop(ctx: CanvasRenderingContext2D, width: number, height: number, pose: Pose) {
  if (pose.radar) {
    ctx.fillStyle = '#111214';
    ctx.fillRect(0, 0, width, height);
    return;
  }
  if(pose.basin){ctx.fillStyle='#26201c';ctx.fillRect(0,0,width,height);return;}
  const rain = titanRainState(pose.time);
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, rain.cloud > .4 ? '#9d653e' : '#b36939');
  sky.addColorStop(.68, '#ce9665');
  sky.addColorStop(1, '#c48d62');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
  if(pose.orbit <= .16) return;
  ctx.save();
  ctx.globalAlpha = smooth(.16, .8, pose.orbit);
  ctx.fillStyle = '#050910'; ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 105; i++) {
    ctx.fillStyle = i % 4 ? '#647181' : '#bec3c9';
    ctx.fillRect(hash(i * 1117 + 731) * width, hash(i * 8717 + 1) * height, i % 5 ? 1 : 2, 1);
  }
  const short = Math.min(width, height), satX = width / 2 + short * .23, satY = height / 2 - short * .11;
  const satR = short * .064;
  ctx.save();
  ctx.translate(satX, satY);ctx.rotate(-.32);
  ctx.strokeStyle='#7b6450';ctx.lineWidth=satR*.22;
  ctx.beginPath();ctx.ellipse(0,0,satR*1.9,satR*.50,0,0,Math.PI*2);ctx.stroke();ctx.restore();
  const saturn = ctx.createRadialGradient(satX - satR*.35,satY-satR*.3,0,satX,satY,satR);
  saturn.addColorStop(0,'#c4a477');saturn.addColorStop(1,'#463726');
  ctx.fillStyle=saturn;ctx.beginPath();ctx.arc(satX,satY,satR,0,Math.PI*2);ctx.fill();
  const cx=width/2-short*.065,cy=height/2,r=.19*short*(1+(1-pose.orbit)**2*6);
  const halo=ctx.createRadialGradient(cx,cy,r*.92,cx,cy,r*1.15);
  halo.addColorStop(0,'rgba(245,157,64,.20)');halo.addColorStop(.38,'rgba(235,131,38,.18)');halo.addColorStop(1,'rgba(235,131,38,0)');
  ctx.fillStyle=halo;ctx.fillRect(cx-r*1.2,cy-r*1.2,r*2.4,r*2.4);
  const globe = ctx.createRadialGradient(cx-r*.36,cy-r*.27,r*.1,cx,cy,r);
  globe.addColorStop(0,'#dba46a');globe.addColorStop(.66,'#ae733b');globe.addColorStop(.86,'#99552b');globe.addColorStop(1,'#df9347');
  ctx.fillStyle=globe;ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.fill();
  ctx.restore();
}

function shadeVertex(vertex:Vertex, normal:THREE.Vector3, pose:Pose, kind:number):Rgb {
  if(pose.radar){
    const v=vertex.radar*255;
    return [v,v,v];
  }
  const {x,z}=vertex.position;
  const broad=noise(x*.23,z*.23), medium=noise(x*1.9,z*1.9);
  const colorMix=clamp(.58*broad+.27*medium+.16*vertex.roughness,0,1);
  const light=.61+.31*Math.max(0,normal.x*-.45+normal.y*.83+normal.z*-.35);
  const arrived=smooth(vertex.arrival,vertex.arrival+.8,pose.time);
  const flow=arrived*(1-smooth(13,16,pose.time));
  const wet=titanRainState(pose.time).wetness*.24+arrived*(1-.65*smooth(13,16,pose.time))*vertex.channel*.48;
  let rgb:Rgb=[mix(.39,.57,colorMix),mix(.275,.433,colorMix),mix(.207,.322,colorMix)]
    .map(v=>v*light*(.88+.14*medium)*(1-wet)) as Rgb;
  if(kind===1) {
    const ray=pose.camera.position.clone().sub(vertex.position).normalize();
    const sheen=.22*(1-Math.abs(ray.y))**2+.06*medium;
    rgb=[mix(.095,.58,sheen),mix(.075,.425,sheen),mix(.068,.305,sheen)];
  } else if(kind===2) {
    rgb=[mix(.254,.47,flow*.48),mix(.20,.349,flow*.48),mix(.164,.239,flow*.48)];
  } else {
    rgb=[mix(rgb[0],.29,vertex.channel*.58),mix(rgb[1],.225,vertex.channel*.58),mix(rgb[2],.19,vertex.channel*.58)];
  }
  const fog=clamp(1-Math.exp(-pose.haze*pose.camera.position.distanceTo(vertex.position)),0,.96);
  return [mix(rgb[0],.80,fog)*255,mix(rgb[1],.57,fog)*255,mix(rgb[2],.385,fog)*255];
}

type FallbackFace = { vertices: Vertex[]; kind: number };
function fromGeometry(geometry: THREE.BufferGeometry, kind: number): FallbackFace[] {
  const p = geometry.attributes.position, s = geometry.attributes.survey, shore = geometry.attributes.shore;
  const vertices = Array.from({length:p.count},(_,i):Vertex=>({
    position:new THREE.Vector3().fromBufferAttribute(p,i), radar:s.getX(i),roughness:s.getY(i),
    channel:s.getZ(i),arrival:s.getW(i),shore:shore.getX(i),
  }));
  const ii = geometry.index!;
  const faces = Array.from({length: ii.count/3},(_,i)=>({
    vertices:[vertices[ii.getX(i*3)],vertices[ii.getX(i*3+1)],vertices[ii.getX(i*3+2)]],kind,
  }));
  geometry.dispose();
  return faces;
}
function makeFallbackFaces(grid: TerrainGrid): FallbackFace[] {
  const faces: FallbackFace[] = [];
  for (let i=0;i<grid.indices.length;i+=3) {
    faces.push({vertices:grid.indices.slice(i,i+3).map(id=>grid.vertices[id]),kind:0});
  }
  return faces.concat(fromGeometry(lakeGeometry(),1),fromGeometry(channelGeometry(grid),2),fromGeometry(surroundingGeometry(grid),3));
}

function fallbackNormals(faces:FallbackFace[]) {
  const normals=new Map<Vertex,THREE.Vector3>();
  for(const face of faces){
    const p=face.vertices.map(v=>v.position);
    const normal=p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    if(normal.y<0)normal.negate();
    normal.normalize();
    for(const v of face.vertices){
      let accumulated=normals.get(v);
      if(!accumulated){accumulated=new THREE.Vector3();normals.set(v,accumulated);}
      accumulated.add(normal);
    }
  }
  for(const normal of normals.values())normal.normalize();
  return normals;
}

type ClipVertex={point:THREE.Vector3;color:Rgb};
type RasterVertex={x:number;y:number;depth:number;color:Rgb};

function clipNear(points:ClipVertex[], near:number) {
  const clipped:ClipVertex[]=[];
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length];
    const inA=a.point.z<=-near,inB=b.point.z<=-near;
    if(inA)clipped.push(a);
    if(inA!==inB){
      const t=(-near-a.point.z)/(b.point.z-a.point.z);
      clipped.push({point:a.point.clone().lerp(b.point,t),color:a.color.map((k,j)=>mix(k,b.color[j],t)) as Rgb});
    }
  }
  return clipped;
}

function rasterizeTriangle(points:RasterVertex[],width:number,height:number,buffer:Uint8ClampedArray,zBuffer:Float32Array) {
  const [a,b,c]=points;
  const minX=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),maxX=Math.min(width-1,Math.ceil(Math.max(a.x,b.x,c.x)));
  const minY=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),maxY=Math.min(height-1,Math.ceil(Math.max(a.y,b.y,c.y)));
  if(minX>maxX||minY>maxY)return;
  const area=(b.y-c.y)*(a.x-c.x)+(c.x-b.x)*(a.y-c.y);
  if(Math.abs(area)<1e-9)return;
  const du=(b.y-c.y)/area,dv=(c.y-a.y)/area;
  const va=(c.x-b.x)/area,vb=(a.x-c.x)/area;
  const uStart=du*(minX+.5-c.x),vStart=dv*(minX+.5-c.x);
  for(let y=minY;y<=maxY;y++){
    let u=uStart+va*(y+.5-c.y),v=vStart+vb*(y+.5-c.y);
    for(let x=minX;x<=maxX;x++,u+=du,v+=dv){
      const w=1-u-v;
      if(u< -1e-5||v< -1e-5||w< -1e-5)continue;
      const i=y*width+x;
      const depth=u*a.depth+v*b.depth+w*c.depth;
      if(depth>=zBuffer[i])continue;
      zBuffer[i]=depth;
      const k=i*4;
      buffer[k]=u*a.color[0]+v*b.color[0]+w*c.color[0];
      buffer[k+1]=u*a.color[1]+v*b.color[1]+w*c.color[1];
      buffer[k+2]=u*a.color[2]+v*b.color[2]+w*c.color[2];
    }
  }
}

/** Canvas 2D uses the same projection, clipped triangles, and a small
 * software depth buffer. The standing lake is never painted behind a
 * foreground triangle simply because a polygon has a distant centroid. */
function paintFallbackGeometry(ctx:CanvasRenderingContext2D,width:number,height:number,
  pose:Pose,faces:FallbackFace[],normals:Map<Vertex,THREE.Vector3>) {
  if(pose.orbit>.82)return;
  const view=pose.camera.matrixWorldInverse,projection=pose.camera.projectionMatrix;
  const image=ctx.getImageData(0,0,width,height),depth=new Float32Array(width*height);
  depth.fill(Infinity);
  const prepared=new Map<Vertex,ClipVertex>();
  for(const face of faces){
    if(pose.basin&&face.kind===3)continue;
    const local=face.vertices.map(vertex=>{
      const prior=prepared.get(vertex);
      if(prior)return prior;
      const value={point:vertex.position.clone().applyMatrix4(view),color:shadeVertex(vertex,normals.get(vertex)!,pose,face.kind)};
      prepared.set(vertex,value);return value;
    });
    const clipped=clipNear(local,.105);
    if(clipped.length<3)continue;
    const projected=clipped.map(v=>{
      const ndc=v.point.clone().applyMatrix4(projection);
      return {x:(ndc.x+1)*width/2,y:(1-ndc.y)*height/2,depth:ndc.z,color:v.color};
    });
    for(let i=1;i<projected.length-1;i++)rasterizeTriangle([projected[0],projected[i],projected[i+1]],width,height,image.data,depth);
  }
  ctx.putImageData(image,0,0);
}

function paintFallbackEffects(ctx:CanvasRenderingContext2D,width:number,height:number,pose:Pose,
  pebbles:Pebble[], drops:ReturnType<typeof makeTitanDrops>,state:TitanRainRenderState) {
  if(pose.radar||pose.orbit>.82)return;
  const at=(position:THREE.Vector3)=>projectVector(position,pose,width,height);
  const sorted=pebbles.map(p=>({p,d:pose.camera.position.distanceTo(p.position)})).sort((a,b)=>b.d-a.d);
  for(const {p,d} of sorted) {
    if(d>55)continue;
    const base=at(p.position),top=at(p.position.clone().add(new THREE.Vector3(0,p.height,0)));
    const edge=at(p.position.clone().add(new THREE.Vector3(p.radius,0,0)));
    if(!base||!top||!edge)continue;
    const rx=Math.max(1,Math.hypot(edge.x-base.x,edge.y-base.y)),ry=Math.max(1,Math.hypot(top.x-base.x,top.y-base.y));
    ctx.fillStyle='rgba(33,24,18,.25)';ctx.beginPath();ctx.ellipse(base.x+rx*.22,base.y+ry*.35,rx*1.12,ry*.56,0,0,Math.PI*2);ctx.fill();
    const gradient=ctx.createRadialGradient(base.x-rx*.36,base.y-ry*.65,0,base.x,base.y-ry*.2,rx*1.12);
    gradient.addColorStop(0,'#b5a08a');gradient.addColorStop(1,'#564535');
    ctx.fillStyle=gradient;ctx.beginPath();ctx.ellipse(base.x,base.y-ry*.2,rx,ry,.13*Math.sin(p.yaw),0,Math.PI*2);ctx.fill();
  }
  const rain=titanRainState(pose.time);
  ctx.lineWidth=1;ctx.strokeStyle='rgba(238,212,183,'+rain.intensity*.66+')';
  if(rain.intensity>0)for(const drop of drops){
    const p=titanDropAt(drop,pose.time);if(!p)continue;
    const a=at(point(p.u,p.v,p.height)),b=at(point(p.u-.0015,p.v,p.tailHeight));if(!a||!b)continue;
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  }
  ctx.strokeStyle='rgba(245,220,158,.86)';ctx.lineWidth=1.5;
  for(const [a,b] of tracedSegments(state)){
    const p=at(a),q=at(b);if(!p||!q)continue;
    ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(q.x,q.y);ctx.stroke();
  }
  ctx.lineWidth=1;
  for(const p of makeRipples(pose.time,drops)){
    ctx.strokeStyle='rgba(230,177,127,'+p.alpha*.42+')';ctx.beginPath();
    for(let i=0;i<=32;i++){
      const theta=i*Math.PI*2/32,a=at(point(p.u+p.radius*Math.cos(theta)/100,p.v+p.radius*Math.sin(theta)/100,1.04));
      if(!a)continue;if(i===0)ctx.moveTo(a.x,a.y);else ctx.lineTo(a.x,a.y);
    }
    ctx.stroke();
  }
}

/** Single renderer with shared scene geometry and camera math. The panel owns
 * the animation clock. Context loss changes the rendering mode while leaving
 * the user's lesson state and sample IDs intact. */
export function createTitanRainRenderer(host: HTMLElement, options: Options = {}): TitanRainRenderer {
  let width = Math.max(1, host.clientWidth), height = Math.max(1, host.clientHeight);
  const mobile = Math.min(window.innerWidth, window.innerHeight) < 600 || window.matchMedia('(pointer: coarse)').matches;
  const grid = createGrid(mobile ? 64 : 128), pebbles = makePebbles(grid, mobile ? 32 : 96);
  const drops = makeTitanDrops(mobile ? 80 : 240);
  let last={...initialState}, pose=setPose(last,width,height);
  let renderer:THREE.WebGLRenderer|null=null, web:WebScene|null=null;
  let canvas:HTMLCanvasElement|null=null, ctx:CanvasRenderingContext2D|null=null;
  let mode:TitanRenderMode='text', disposed=false, ready=false, raf=0;
  let playbackDpr=1,previousPlaybackFrame=0,slowFrames=0;
  let fallbackFaces:FallbackFace[]|null=null, fallbackGrid:TerrainGrid|null=null;
  let normals:Map<Vertex,THREE.Vector3>|null=null;
  let fallbackPebbles:Pebble[]=[];
  const surface=document.createElement('canvas');
  const surfaceCtx=()=>surface.getContext('2d');
  let surfaceKey='';
  function styleCanvas(canvas:HTMLCanvasElement) {
    canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
    canvas.setAttribute('aria-hidden','true');
    canvas.dataset.testid=mode==='webgl'?'titan-rain-webgl-canvas':'titan-rain-fallback-canvas';
  }
  function announce() {
    host.dataset.rendererMode=mode;
    options.onMode?.(mode);
  }
  function releaseWebGL() {
    canvas?.removeEventListener('webglcontextlost',onContextLost);
    if(web){disposeScene(web);web=null;}
    if(renderer){const lost=renderer.getContext().isContextLost();renderer.dispose();if(!lost)renderer.forceContextLoss();renderer=null;}
    canvas?.remove();canvas=null;
  }
  function setupFallback() {
    releaseWebGL();
    canvas=document.createElement('canvas');
    try{ctx=canvas.getContext('2d',{alpha:false});}catch{ctx=null;}
    if(!ctx){canvas.remove();canvas=null;mode='text';announce();return;}
    mode='2d';styleCanvas(canvas);host.append(canvas);
    fallbackGrid=mobile?grid:createGrid(64);fallbackFaces=makeFallbackFaces(fallbackGrid);normals=fallbackNormals(fallbackFaces);
    fallbackPebbles=makePebbles(fallbackGrid,mobile?32:96);
    surfaceKey='';
    announce();
  }
  function onContextLost(event:Event){event.preventDefault();if(!disposed){setupFallback();draw();options.onLayout?.();}}
  function draw() {
    if(disposed)return;
    pose=setPose(last,width,height);
    if(renderer&&web){
      try{
        if(renderer.getContext().isContextLost())throw new Error('context lost');
        const dpi=Math.min(window.devicePixelRatio||1,mobile?1.5:2,last.playing?playbackDpr:2);
        if(renderer.getPixelRatio()!==dpi)renderer.setPixelRatio(dpi);
        if(canvas&& (canvas.width!==Math.floor(width*dpi)||canvas.height!==Math.floor(height*dpi)))renderer.setSize(width,height,false);
        renderWebGL(renderer,web,pose,drops,width,height,last);
        return;
      }catch{setupFallback();}
    }
    if(!ctx||!canvas||!fallbackFaces||!normals)return;
    if(canvas.width!==width)canvas.width=width;
    if(canvas.height!==height)canvas.height=height;
    const key=[last.view,Math.round(last.descentTimeSec*(last.playing?8:100)),Math.round(pose.time*(last.playing?4:100)),last.channel,width,height].join(':');
    if(key!==surfaceKey) {
      const scale=Math.min(1,Math.sqrt((mobile?90000:160000)/(width*height)));
      surface.width=Math.max(1,Math.round(width*scale));
      surface.height=Math.max(1,Math.round(height*scale));
      const backing=surfaceCtx();
      if(!backing){canvas.remove();canvas=null;ctx=null;mode='text';announce();return;}
      paintBackdrop(backing,surface.width,surface.height,pose);
      paintFallbackGeometry(backing,surface.width,surface.height,pose,fallbackFaces,normals);
      surfaceKey=key;
    }
    ctx.drawImage(surface,0,0,width,height);
    paintFallbackEffects(ctx,width,height,pose,fallbackPebbles,drops,last);
  }
  if(!options.forceFallback){
    try{
      canvas=document.createElement('canvas');
      const context=canvas.getContext('webgl2',{alpha:false,antialias:!mobile,powerPreference:'low-power',preserveDrawingBuffer:false});
      if(!context)throw new Error('WebGL unavailable');
      renderer=new THREE.WebGLRenderer({canvas,context,antialias:!mobile});
      renderer.autoClear=false;renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;
      web=createScene(grid,pebbles,drops.length);
      mode='webgl';styleCanvas(canvas);
      host.append(canvas);canvas.addEventListener('webglcontextlost',onContextLost);announce();
    }catch{releaseWebGL();}
  }
  if(!renderer)setupFallback();
  ready=true;draw();
  const resize=()=>{
    if(disposed)return;
    const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);
    if(w!==width||h!==height){width=w;height=h;draw();options.onLayout?.();}
  };
  const observer=new ResizeObserver(()=>{if(raf)cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{raf=0;resize();});});
  observer.observe(host);
  return{
    get mode(){return mode;},get ready(){return ready&&!disposed;},
    render(state){
      if(disposed)return;
      const changed=state.view!==last.view||state.descentTimeSec!==last.descentTimeSec||state.eventTimeSec!==last.eventTimeSec||
        state.channel!==last.channel||state.playing!==last.playing||state.tracedPath?.join(',')!==last.tracedPath?.join(',');
      // Responsive playback on integrated/software GPUs. The observation
      // geometry, clock, and projection remain identical. A paused frame
      // always returns to the full device resolution for comparison.
      if(state.playing){
        const now=performance.now();
        if(!last.playing){
          playbackDpr=1;previousPlaybackFrame=now;slowFrames=0;
        }else{
          const interval=now-previousPlaybackFrame;
          previousPlaybackFrame=now;
          slowFrames=interval>34?slowFrames+1:Math.max(0,slowFrames-1);
          if(slowFrames>=3&&playbackDpr>.5){
            playbackDpr=playbackDpr>.8?.75:playbackDpr>.6?.55:.5;
            slowFrames=0;
          }
        }
      }
      last={...state};if(changed)draw();
    },
    project(id){
      if(disposed||mode==='text'||pose.orbit>.22)return null;
      const p=TITAN_POINTS[id];
      const position=point(p.u,p.v,titanSurfaceHeight(p.u,p.v)+.27);
      const screen=projectVector(position,pose,width,height);
      if(!screen||screen.x<0||screen.x>width||screen.y<0||screen.y>height)return null;
      return screen;
    },
    hitTest(clientX,clientY){
      const rect=host.getBoundingClientRect();
      let nearest:TitanPointId|null=null, distance=24;
      const candidates=last.channel==='radar'&&last.view==='basin'?(['lake','upland'] as const):POIS;
      for(const id of candidates){
        const p=this.project(id);if(!p)continue;
        const d=Math.hypot(p.x-clientX+rect.left+host.clientLeft,p.y-clientY+rect.top+host.clientTop);
        if(d<distance){nearest=id;distance=d;}
      }
      return nearest;
    },
    dispose(){
      if(disposed)return;disposed=true;ready=false;
      observer.disconnect();if(raf)cancelAnimationFrame(raf);
      releaseWebGL();ctx=null;fallbackFaces=null;fallbackGrid=null;normals=null;fallbackPebbles=[];
      surface.width=surface.height=1;
      delete host.dataset.rendererMode;
    },
  };
}
