import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { direction } from '../kuiper-data.js';
export const ASSET='/exploration/kuiper/';
export function disposeObject(root:THREE.Object3D){
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material]){for(const v of Object.values(m))if(v instanceof THREE.Texture)v.dispose();m.dispose();}}});
}
export type GeometryEvidence={view:'end'|'side';axisAlignment:number;centerSeparationOverWidth:number;frameValid:boolean;cameraPosition:number[];frameRatio:number;margins:number[]};
export type ArrokothGeometryOptions = {
  model: THREE.Object3D | null;
  camera: THREE.Camera;
  center: THREE.Vector3;
  width: number;
  height: number;
  obstacles?: readonly THREE.Object3D[];
};
export type ArrokothGeometryResult = {
  evidence: GeometryEvidence | null;
  reason: string;
  axisAlignment: number | null;
  centerSeparationOverWidth: number | null;
  frameRatio: number | null;
};

function visibleInScene(object: THREE.Object3D): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

// Raycasts use the real viewing geometry, including the camera near plane.
// The three lobe markers and silhouette extremes cover the central and edge
// sightlines without adding work for every model vertex to a live HUD update.
function occluded(camera: THREE.Camera, points: THREE.Vector3[], obstacles: readonly THREE.Object3D[]): boolean {
  if (!obstacles.length) return false;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const vertex = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const roots = obstacles.filter(visibleInScene);
  for (const root of roots) root.updateWorldMatrix(true, true);
  for (const point of points) {
    projected.copy(point).project(camera);
    ndc.set(projected.x, projected.y);
    if (!(camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera)) return true;
    raycaster.setFromCamera(ndc, camera);
    const distance = vertex.copy(point).sub(raycaster.ray.origin).dot(raycaster.ray.direction);
    raycaster.far = Math.max(0, distance - 1e-6);
    if (raycaster.intersectObjects(roots as THREE.Object3D[], true).some(hit => visibleInScene(hit.object))) return true;
  }
  return false;
}

/** Shared frustum and two-lobe measurements for either observation camera. */
export function measureArrokothGeometry({ model, camera, center, width, height, obstacles = [] }: ArrokothGeometryOptions): ArrokothGeometryResult {
  const result: ArrokothGeometryResult = { evidence: null, reason: '모형이 준비되지 않았어요.', frameRatio: null, axisAlignment: null, centerSeparationOverWidth: null };
  const reject = (reason: string) => ({ ...result, reason });
  if (!model || !visibleInScene(model)) return result;
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return reject('광학 화면이 준비되지 않았어요.');
  const large = model.getObjectByName('LargeLobeCenter');
  const small = model.getObjectByName('SmallLobeCenter');
  const neck = model.getObjectByName('NeckCenter');
  if (!large || !small || !neck) return reject('모형의 기준점이 준비되지 않았어요.');
  camera.updateWorldMatrix(true, false);
  model.updateWorldMatrix(true, true);
  const lp = large.getWorldPosition(new THREE.Vector3());
  const sp = small.getWorldPosition(new THREE.Vector3());
  const np = neck.getWorldPosition(new THREE.Vector3());
  const cameraPosition = camera.getWorldPosition(new THREE.Vector3());
  const axis = new THREE.Vector3().subVectors(sp, lp);
  const sightline = new THREE.Vector3().subVectors(cameraPosition, center);
  if (!Number.isFinite(axis.lengthSq()) || !(axis.lengthSq() > 0) || !Number.isFinite(sightline.lengthSq()) || !(sightline.lengthSq() > 0)) {
    return reject('모형 또는 카메라 위치를 확인할 수 없어요.');
  }
  const q = Math.min(1, Math.abs(axis.normalize().dot(sightline.normalize())));
  result.axisAlignment = q;

  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const vertex = new THREE.Vector3(), projected = new THREE.Vector3();
  const extremes = Array.from({ length: 4 }, () => new THREE.Vector3());
  let invalidDepth = false;
  model.traverseVisible(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const positions = object.geometry.getAttribute('position');
    if (!positions) return;
    for (let i = 0; i < positions.count; i++) {
      vertex.fromBufferAttribute(positions, i).applyMatrix4(object.matrixWorld);
      projected.copy(vertex).project(camera);
      if (!Number.isFinite(projected.x + projected.y + projected.z) || projected.z < -1 || projected.z > 1) {
        invalidDepth = true;
        continue;
      }
      if (projected.x < x0) { x0 = projected.x; extremes[0].copy(vertex); }
      if (projected.x > x1) { x1 = projected.x; extremes[1].copy(vertex); }
      if (projected.y < y0) { y0 = projected.y; extremes[2].copy(vertex); }
      if (projected.y > y1) { y1 = projected.y; extremes[3].copy(vertex); }
    }
  });
  // Perspective projection of points behind the camera can have misleading
  // finite x/y. Reject a frustum-depth violation before testing silhouette.
  if (invalidDepth || !Number.isFinite(x0 + x1 + y0 + y1) || !(x1 > x0)) return reject('조금 물러나서 표적을 바라보세요.');
  const p1 = lp.clone().project(camera), p2 = sp.clone().project(camera), pn = np.clone().project(camera);
  if ([p1, p2, pn].some(p => !Number.isFinite(p.x + p.y + p.z) || p.z < -1 || p.z > 1)) return reject('표적을 시야 안에 맞추세요.');
  const gap = Math.hypot((p1.x - p2.x) * width, (p1.y - p2.y) * height) / ((x1 - x0) * width);
  const view = direction(q, gap);
  const margins = [(x0 + 1) / 2, (1 - y1) / 2, (1 - x1) / 2, (y0 + 1) / 2];
  const frameRatio = Math.max((x1 - x0) / 2, (y1 - y0) / 2);
  result.centerSeparationOverWidth = Number.isFinite(gap) ? gap : null;
  result.frameRatio = frameRatio;
  if (frameRatio > .75) return reject('조금 물러나거나 줌을 줄여 보세요.');
  if (frameRatio < .25) return reject('조금 더 가까이 접근하거나 줌을 높여 보세요.');
  if (margins.some(m => m < .05) || Math.abs((x0 + x1) / 2) > .2 || Math.abs((y0 + y1) / 2) > .2 || Math.abs(pn.x) > .9 || Math.abs(pn.y) > .9) {
    return reject('표적을 화면 중앙에 맞추세요.');
  }
  if (!view) return reject('표적의 끝 또는 옆으로 직접 이동하세요.');
  if (occluded(camera, [lp, sp, np, ...extremes], obstacles)) return reject('다른 천체가 표적을 가리고 있어요.');
  return { ...result, reason: view === 'end' ? '끝 촬영 가능' : '옆 촬영 가능', evidence: {
    view, axisAlignment: q, centerSeparationOverWidth: gap, frameValid: true, cameraPosition: cameraPosition.toArray(), frameRatio, margins,
  } };
}

export class ArrokothCamera {
  renderer:THREE.WebGLRenderer; scene=new THREE.Scene(); camera=new THREE.OrthographicCamera(-1,1,.5625,-.5625,.01,100);
  model:THREE.Object3D|null=null; alive=true; angle=0; elevation=0; zoom=1; mode=1; decoration=new THREE.Group(); decorationReady=false;
  constructor(public canvas:HTMLCanvasElement,public onLost:()=>void){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:false});
    this.renderer.setSize(1280,720,false);this.renderer.setClearColor(0x06090f);
    this.scene.add(this.decoration);this.decoration.visible=false;this.scene.add(new THREE.HemisphereLight(0xffe0ce,0x222433,1.8));
    const key=new THREE.DirectionalLight(0xffe4d2,3.1);key.position.set(2,3,4);this.scene.add(key);
    const rim=new THREE.DirectionalLight(0xa5c8ff,1.3);rim.position.set(-3,1,-4);this.scene.add(rim);
    canvas.addEventListener('webglcontextlost',this.lost);
  }
  lost=(e:Event)=>{e.preventDefault();this.onLost();};
  async load(filename:string){const gltf=await new GLTFLoader().loadAsync(ASSET+'models/'+filename);if(!this.alive){disposeObject(gltf.scene);return;}this.model=gltf.scene;this.scene.add(this.model);this.render();}
  render(){if(!this.alive)return;const a=this.angle*Math.PI/180,e=this.elevation*Math.PI/180;this.camera.position.set(3*Math.cos(a)*Math.cos(e),3*Math.sin(e),3*Math.sin(a)*Math.cos(e));this.camera.lookAt(0,0,0);this.camera.zoom=this.zoom/(this.mode===1?1:this.mode===2?1.3:1.8);this.decoration.visible=this.mode!==1;this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();this.scene.updateMatrixWorld(true);this.renderer.render(this.scene,this.camera);}
  evidence():GeometryEvidence|null {
    if(!this.model||!this.alive||this.mode!==1)return null;
    this.render();
    return measureArrokothGeometry({ model: this.model, camera: this.camera, center: new THREE.Vector3(), width: 1280, height: 720 }).evidence;
  }
  async setMode(mode:number){this.mode=mode;this.render();if(mode===1||this.decorationReady)return;
    this.decorationReady=true;const items=[['rock-dark-rubble.glb',[-1.0,-.18,.1],.24],['dust-cloud.glb',[.9,.28,-.4],.55]] as const;
    for(const [file,pos,scale] of items){try{const g=await new GLTFLoader().loadAsync(ASSET+'models/'+file);if(!this.alive){disposeObject(g.scene);continue;}g.scene.position.set(pos[0],pos[1],pos[2]);g.scene.scale.setScalar(scale);this.decoration.add(g.scene);this.render();}catch{/* decorative asset must not block evidence */}}
  }
  async capture(){const evidence=this.evidence();if(!evidence)return null;const photo=await new Promise<Blob|null>(r=>this.canvas.toBlob(r,'image/png'));return photo?.size?{photo,evidence}:null;}
  dispose(){this.alive=false;this.canvas.removeEventListener('webglcontextlost',this.lost);disposeObject(this.scene);this.renderer.dispose();this.renderer.forceContextLoss();}
}
