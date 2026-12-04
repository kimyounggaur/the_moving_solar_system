import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { direction } from '../kuiper-data.js';
export const ASSET='/exploration/kuiper/';
export function disposeObject(root:THREE.Object3D){
  root.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material]){for(const v of Object.values(m))if(v instanceof THREE.Texture)v.dispose();m.dispose();}}});
}
export type GeometryEvidence={view:'end'|'side';axisAlignment:number;centerSeparationOverWidth:number;frameValid:boolean;cameraPosition:number[];frameRatio:number;margins:number[]};
export class ArrokothCamera {
  renderer:THREE.WebGLRenderer; scene=new THREE.Scene(); camera=new THREE.OrthographicCamera(-1,1,.5625,-.5625,.01,100);
  model:THREE.Object3D|null=null; alive=true; angle=0; elevation=0; zoom=1;
  constructor(public canvas:HTMLCanvasElement,public onLost:()=>void){
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true,alpha:false});
    this.renderer.setSize(1280,720,false);this.renderer.setClearColor(0x06090f);
    this.scene.add(new THREE.HemisphereLight(0xffe0ce,0x222433,1.8));
    const key=new THREE.DirectionalLight(0xffe4d2,3.1);key.position.set(2,3,4);this.scene.add(key);
    const rim=new THREE.DirectionalLight(0xa5c8ff,1.3);rim.position.set(-3,1,-4);this.scene.add(rim);
    canvas.addEventListener('webglcontextlost',this.lost);
  }
  lost=(e:Event)=>{e.preventDefault();this.onLost();};
  async load(filename:string){const gltf=await new GLTFLoader().loadAsync(ASSET+'models/'+filename);if(!this.alive){disposeObject(gltf.scene);return;}this.model=gltf.scene;this.scene.add(this.model);this.render();}
  render(){if(!this.alive)return;const a=this.angle*Math.PI/180,e=this.elevation*Math.PI/180;this.camera.position.set(3*Math.cos(a)*Math.cos(e),3*Math.sin(e),3*Math.sin(a)*Math.cos(e));this.camera.lookAt(0,0,0);this.camera.zoom=this.zoom;this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld();this.scene.updateMatrixWorld(true);this.renderer.render(this.scene,this.camera);}
  evidence():GeometryEvidence|null {
    if(!this.model||!this.alive)return null;
    this.render();
    const l=this.model.getObjectByName('LargeLobeCenter'),s=this.model.getObjectByName('SmallLobeCenter'),n=this.model.getObjectByName('NeckCenter');if(!l||!s||!n)return null;
    const lp=l.getWorldPosition(new THREE.Vector3()),sp=s.getWorldPosition(new THREE.Vector3()),np=n.getWorldPosition(new THREE.Vector3());
    const q=Math.abs(sp.clone().sub(lp).normalize().dot(this.camera.position.clone().normalize()));
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
    this.model.traverse(o=>{if(!(o instanceof THREE.Mesh))return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const v=new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).project(this.camera);x0=Math.min(x0,v.x);x1=Math.max(x1,v.x);y0=Math.min(y0,v.y);y1=Math.max(y1,v.y);}});
    const p1=lp.project(this.camera),p2=sp.project(this.camera),pn=np.project(this.camera),gap=Math.hypot((p1.x-p2.x)*1280,(p1.y-p2.y)*720)/((x1-x0)*1280);
    const view=direction(q,gap),margins=[(x0+1)/2,(1-y1)/2,(1-x1)/2,(y0+1)/2],frameRatio=Math.max((x1-x0)/2,(y1-y0)/2);
    if(!view||!Number.isFinite(frameRatio)||margins.some(m=>m<.05)||frameRatio<.25||frameRatio>.75||Math.abs((x0+x1)/2)>.2||Math.abs((y0+y1)/2)>.2||Math.abs(pn.x)>.9||Math.abs(pn.y)>.9)return null;
    return {view,axisAlignment:q,centerSeparationOverWidth:gap,frameValid:true,cameraPosition:this.camera.position.toArray(),frameRatio,margins};
  }
  async capture(){const evidence=this.evidence();if(!evidence)return null;const photo=await new Promise<Blob|null>(r=>this.canvas.toBlob(r,'image/png'));return photo?.size?{photo,evidence}:null;}
  dispose(){this.alive=false;this.canvas.removeEventListener('webglcontextlost',this.lost);disposeObject(this.scene);this.renderer.dispose();this.renderer.forceContextLoss();}
}
