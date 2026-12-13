import * as THREE from 'three';

const DEG = Math.PI / 180, EPS = 23.44*DEG;
export function sceneDirection(ra, dec) {
  const x = Math.cos(dec*DEG)*Math.cos(ra*DEG);
  const y = Math.cos(dec*DEG)*Math.sin(ra*DEG);
  const z = Math.sin(dec*DEG);
  return new THREE.Vector3(x,z*Math.cos(EPS)-y*Math.sin(EPS),-y*Math.cos(EPS)-z*Math.sin(EPS));
}

export function readPoint(view, i) {
  return { ra: view.getUint16(i,true) * 360 / 65536, dec: view.getUint16(i+2,true) * 180 / 65535 - 90 };
}

export function decodeStars(data) {
  if (![1627*6,5044*6].includes(data.byteLength)) throw Error('Unexpected star catalogue length');
  const bytes = new DataView(data.buffer ?? data, data.byteOffset ?? 0, data.byteLength);
  let previous=-2;
  return Array.from({length: data.byteLength/6},(_,n) => {
    const i=n*6, bv=bytes.getUint8(i+5), mag=bytes.getUint8(i+4)/254*8-2;
    if (mag<previous || mag>6) throw Error('Invalid stellar magnitudes');
    previous=mag;
    return {...readPoint(bytes,i),mag,bv:bv===255 ? null : bv/254*3-.5};
  });
}

export function makePointGeometry(stars) {
  const geometry=new THREE.BufferGeometry();
  const pos=[],rgba=[],radii=[];
  const cool=new THREE.Color('#a7caff'), white=new THREE.Color('#fffdf6'), warm=new THREE.Color('#ffae74');
  for (const {ra,dec,mag,bv} of stars) {
    pos.push(...sceneDirection(ra,dec).toArray());
    const color = white.clone();
    if (bv!==null) color.lerp(bv < .3 ? cool : warm, Math.min(1,Math.abs(bv-.3)/(bv<.3 ? .6 : 1.6)));
    const brightness = Math.max(0,(6-mag)/8);
    rgba.push(...color.toArray(),.38+.61*brightness);
    radii.push(1.15 + 3.65*brightness**2);
  }
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('tint',new THREE.Float32BufferAttribute(rgba,4));
  geometry.setAttribute('radius',new THREE.Float32BufferAttribute(radii,1));
  return geometry;
}

// Translation never participates in the direction or depth of an effectively infinite sky.
export const projectDirection = 'gl_Position = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.0); gl_Position.z = gl_Position.w * 0.9999999;';
function pointMaterial() {
  return new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{ratio:{value:1}},
    vertexShader:'attribute vec4 tint; attribute float radius; uniform float ratio; varying vec4 vTint; void main(){'
      +projectDirection+' gl_PointSize=radius*ratio; vTint=tint; }',
    fragmentShader:`varying vec4 vTint;
      void main(){
        float d=distance(gl_PointCoord,vec2(.5));
        gl_FragColor=vec4(vTint.rgb, vTint.a*(1.-smoothstep(.18,.5,d)));
        #include <colorspace_fragment>
      }`,
  });
}

export function createStellarSky(points, invalidate, layout) {
  const mobile = () => matchMedia('(pointer: coarse)').matches || Math.min(innerWidth,innerHeight)<=820;
  let lines, preparing, wanted=false, lesson=false, disposed=false;
  // Typed arrays and material parameters survive dispose(), GPU allocations do not.
  const fallback={geometry:points.geometry,material:points.material};
  const report=detail=>document.dispatchEvent(new CustomEvent('solar-time:sky-error',{detail}));
  function updateLines() {
    const show=lesson || wanted;
    if(lines) { lines.show(show); invalidate(); return; }
    if(!show || !ready || preparing || disposed) return;
    preparing=import('./sky-constellations.js')
      .then(module=>module.createConstellations(points,layout))
      .then(layer=>{
        if(disposed || !ready){layer.dispose();return;}
        lines=layer;
        updateLines();
      })
      .catch(()=>report('별자리 선 자료를 다시 불러오려면 껐다 켜세요.'))
      .finally(()=>{preparing=null;});
  }
  function onLines(event) {
    if(event.detail?.lesson!==undefined) lesson=Boolean(event.detail.lesson);
    if(event.detail?.enabled!==undefined) wanted=Boolean(event.detail.enabled);
    updateLines();
  }
  document.addEventListener('solar-time:constellations',onLines);
  let level=0, revision=0, ready=false, controller;
  const density = () => {
    if (!ready) return;
    const count = level>=2 ? 519 : mobile() ? 1627 : 5044;
    points.geometry.setDrawRange(0,Math.min(points.geometry.attributes.position.count,count));
    invalidate();
  };
  points.frustumCulled=false;
  points.renderOrder=-1000;
  function checkProgram(renderer){
    // Three reports a non-linking program after the first draw on some older WebGL devices.
    const diagnostics=renderer.properties?.get(points.material)?.currentProgram?.diagnostics;
    if(diagnostics?.runnable!==false)return;
    ready=false;
    lines?.dispose();
    lines=null;
    points.geometry.dispose();
    points.material.dispose();
    points.geometry=fallback.geometry;
    points.material=fallback.material;
    points.onBeforeRender=points.onAfterRender=()=>{};
    points.userData.source='model';
    report('이 기기에서는 모형 별 배경을 사용해요.');
    invalidate();
  }
  async function load() {
    const id=++revision;
    controller?.abort();
    controller=new AbortController();
    const path=mobile()?'stars-mobile.bin':'stars.bin';
    try {
      const response=await fetch('./sky/'+path,{signal:controller.signal});
      if(!response.ok) throw Error('Star file unavailable');
      const stars=decodeStars(await response.arrayBuffer());
      if(id!==revision) return;
      const previous=points.geometry;
      points.geometry=makePointGeometry(stars);
      previous.dispose();
      if(!ready) {
        points.material.dispose();
        points.material=pointMaterial();
        points.onBeforeRender=(renderer)=>{points.material.uniforms.ratio.value=renderer.getPixelRatio();};
        points.onAfterRender=checkProgram;
      }
      ready=true;
      points.userData.source='XHIP';
      updateLines();
      density();
    } catch(error) {
      // Existing seeded fallback stays available when offline or if the catalogue is damaged.
      if (id===revision && !ready) {
        points.userData.source='model';
        report('별 목록을 읽지 못해 모형 별을 보여 드려요.');
      }
    }
  }
  let compact=mobile();
  function resize() {
    if(compact===mobile()) return;
    compact=mobile();
    if(!compact && (!ready || points.geometry.attributes.position.count===1627)) load();
    density();
  }
  window.addEventListener('resize',resize);
  load();
  return {
    setLevel(next) { if(next!==level){level=next;density();} },
    dispose(){
      disposed=true;
      document.removeEventListener('solar-time:constellations',onLines);
      lines?.dispose();
      revision++;controller?.abort();window.removeEventListener('resize',resize);},
  };
}
