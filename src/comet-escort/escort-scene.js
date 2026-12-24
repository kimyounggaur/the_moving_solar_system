import * as THREE from 'three';
import { COMET_CONFIG, createCometSystem } from '../comet-system.js';
import { createCometNucleus } from '../comet-nucleus.js';
import { createCometVisuals, cometTailLength } from '../comet-visuals.js';
import { createShipModel } from '../ship-model.js';
import { escortSceneLayout } from './escort-scene-layout.js';

const R = COMET_CONFIG.radius;
const clamp = THREE.MathUtils.clamp;
export const dustScales = sample => 3 * (1 + 3 * sample.activity);

export function createEscortScene({ renderer, ship, mobile, reduced }) {
  const world = new THREE.Scene();
  world.background = new THREE.Color('#050913');
  const camera = new THREE.PerspectiveCamera(47, 1, .0005, 80);
  const system = createCometSystem();
  const nucleus = createCometNucleus({ radius:R });
  world.add(nucleus.mesh);
  const visuals = createCometVisuals({ parent:world, radius:R, system });
  world.add(new THREE.HemisphereLight('#ddeeff', '#5c5147', 1.6));
  const sunlight = new THREE.DirectionalLight('#fff3da', 3.5);
  world.add(sunlight, sunlight.target);
  const hull = ship ? ship.clone(true) : createShipModel();
  const shipRoot = new THREE.Group();
  shipRoot.name = 'escort-primary-ship';
  const bounds = new THREE.Box3().setFromObject(hull), length = bounds.getSize(new THREE.Vector3()).length();
  const size = Number.isFinite(length) && length > 0 ? .047 / length : .047;
  // Root transform belongs only to this scene. Cloned assets keep their shared
  // geometry and textures; never dispose a supplied game ship's resources.
  shipRoot.add(hull);
  shipRoot.scale.setScalar(size);
  world.add(shipRoot);
  const secondShip = shipRoot.clone(true);
  secondShip.name = 'escort-second-ship';
  world.add(secondShip);
  const geometry = new THREE.BufferGeometry();
  const pts = Array.from({ length:97 }, (_, i) => new THREE.Vector3(Math.cos(i * Math.PI / 48), 0, Math.sin(i * Math.PI / 48)));
  geometry.setFromPoints(pts);
  const dustMaterial = new THREE.LineDashedMaterial({ color:'#e3b16d', dashSize:.12, gapSize:.065, transparent:true, opacity:.78 });
  const dustRing = new THREE.Line(geometry, dustMaterial);
  dustRing.computeLineDistances();
  const measureRing = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color:'#a2e8ff', transparent:true, opacity:.75 }));
  world.add(dustRing, measureRing);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.0014,.0014,1,8),
    new THREE.MeshBasicMaterial({ color:'#ffb15e', transparent:true, opacity:.92 }));
  beam.name = 'escort-primary-beam';
  const secondBeam = beam.clone();
  secondBeam.name = 'escort-secondary-beam';
  const spot = new THREE.Mesh(new THREE.SphereGeometry(.0033,12,8), new THREE.MeshBasicMaterial({ color:'#fff3b3' }));
  world.add(beam, secondBeam, spot);
  const plumeCount = 40, plumeGeo = new THREE.BufferGeometry();
  plumeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(plumeCount * 3),3));
  const plume = new THREE.Points(plumeGeo, new THREE.PointsMaterial({ color:'#e9e5ce', size:.004, transparent:true, opacity:.7, depthWrite:false, sizeAttenuation:true }));
  plume.frustumCulled = false;
  world.add(plume);
  // Deterministic sparse stars, attached to the local observation space.
  const starPositions = [];
  for (let i=0;i<700;i++) {
    const y = -1 + 2 * (i+.5)/700, theta=i*2.399963229728653, r=Math.sqrt(1-y*y)*8;
    starPositions.push(r*Math.cos(theta),8*y,r*Math.sin(theta));
  }
  const starsGeo = new THREE.BufferGeometry();
  starsGeo.setAttribute('position',new THREE.Float32BufferAttribute(starPositions,3));
  const stars = new THREE.Points(starsGeo,new THREE.PointsMaterial({ color:'#a6bed9',size:.014,transparent:true,opacity:.75,sizeAttenuation:true }));
  world.add(stars);
  const v = () => new THREE.Vector3();
  const side = v(), position=v(), target=v(), beamVector=v(), axis=v(), tangent=v();
  const goalAxis=v(), secondAxis=v(), secondSpot=v(), cameraSpace=v(), projected=v();
  const fitPoints=Array.from({length:7},()=>v());
  const yAxis = new THREE.Vector3(0,1,0), nose = new THREE.Vector3(0,0,-1);
  const canvas = renderer.domElement;
  let width=0, height=0, disposed=false;

  function render(view={}) {
    const { time=0, action='watch', progress=0, phase='brief', ships=1, running=false }=view;
    if (disposed) return;
    if (renderer.getContext().isContextLost()) throw new Error('WebGL context lost');
    const w=canvas.parentElement?.clientWidth || canvas.clientWidth || 1;
    const h=canvas.parentElement?.clientHeight || canvas.clientHeight || 1;
    if (w !== width || h !== height) {
      width=w; height=h; renderer.setSize(w,h,false);
    }
    const s=system.sample(time);
    nucleus.mesh.position.copy(s.center);
    nucleus.mesh.rotation.y = time * Math.PI * 2 / COMET_CONFIG.spinPeriod;
    stars.position.copy(s.center);
    sunlight.position.copy(s.center).addScaledVector(s.out,-4);
    sunlight.target.position.copy(s.center);
    // Compute the sun-side direction perpendicular to the orbital heading.
    side.copy(s.out).negate().addScaledVector(s.heading,s.out.dot(s.heading));
    if (side.lengthSq()<1e-8) side.copy(s.normal).cross(s.heading);
    side.normalize();
    const layout=escortSceneLayout({...view,reduced:view.reduced??reduced},s.activity);
    const {dust,distance:range,fitDistance,laserReady,push,eased}=layout;
    goalAxis.copy(side);
    if (push) {
      goalAxis.copy(s.heading).multiplyScalar(action==='front'?1:-1);
      const angle=eased*Math.PI*.5;
      axis.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(goalAxis,Math.sin(angle));
    } else if (action === 'weigh') {
      const turn=(running ? progress : .2)*Math.PI*2;
      axis.copy(side).multiplyScalar(Math.cos(turn)).addScaledVector(s.heading,Math.sin(turn));
    } else axis.copy(side);
    if(!push)goalAxis.copy(axis);
    shipRoot.position.copy(s.center).addScaledVector(axis,R*range);
    if (phase === 'burst') shipRoot.position.addScaledVector(s.normal,R*.55);
    shipRoot.quaternion.setFromUnitVectors(nose,v().subVectors(s.center,shipRoot.position).normalize());
    secondShip.visible = ships===2;
    // Both ships lie on the same depicted distance sphere for push actions.
    secondAxis.copy(s.normal).cross(axis).normalize().multiplyScalar(action==='front'?.4:-.4).add(axis).normalize();
    if(push)secondShip.position.copy(s.center).addScaledVector(secondAxis,R*range);
    else secondShip.position.copy(shipRoot.position).addScaledVector(s.normal,R*2.2);
    secondShip.quaternion.setFromUnitVectors(nose,v().subVectors(s.center,secondShip.position).normalize());
    dustRing.position.copy(s.center); dustRing.quaternion.setFromUnitVectors(yAxis,s.normal); dustRing.scale.setScalar(R*dust);
    measureRing.visible=action==='weigh';
    measureRing.position.copy(s.center); measureRing.quaternion.copy(dustRing.quaternion); measureRing.scale.setScalar(R*3);
    const pushing=laserReady;
    const glimmer=phase==='burst' && progress>.43 && progress<.65;
    beam.visible=pushing;
    secondBeam.visible=pushing&&ships===2;
    plume.visible=pushing || (phase==='burst' && progress>.53);
    spot.visible=pushing||glimmer;
    position.copy(s.center).addScaledVector(axis,R*.93);
    spot.position.copy(position);
    spot.scale.setScalar(glimmer?2:1);
    if (plume.visible) {
      const a=plumeGeo.attributes.position;
      tangent.copy(s.normal).cross(axis).normalize();
      for(let i=0;i<plumeCount;i++){
        const u=((i*.618+progress*2)%1), spread=.02*u;
        target.copy(position).addScaledVector(axis,u*.052).addScaledVector(tangent,Math.sin(i*13.17)*spread).addScaledVector(s.normal,Math.cos(i*19.37)*spread);
        a.setXYZ(i,target.x,target.y,target.z);
      }
      a.needsUpdate=true;
      plume.material.opacity=.7*(phase==='burst'?clamp(1-progress+.25,0,1):1);
    }
    // Fit the nucleus and spacecraft in the unoccluded, dedicated viewport.
    // Shift away from the orbit inset; the view stays above the orbit plane.
    const tailLength=cometTailLength(s);
    target.copy(s.center).addScaledVector(goalAxis,R*fitDistance*.30).addScaledVector(s.normal,ships===2?R*.6:0);
    if(push)target.addScaledVector(s.out,tailLength*.30);
    const aspect=width/height;
    let fit=Math.max(.21, R*(fitDistance+2.4)*.92/Math.min(1,aspect),push?tailLength*.65/Math.min(1,aspect):0);
    camera.aspect=aspect;
    camera.up.copy(s.normal.clone().multiplyScalar(.55).add(s.heading.clone().multiplyScalar(.3)).add(side.clone().negate()).normalize());
    const updateCamera=()=>{
      camera.position.copy(target).addScaledVector(s.normal,fit*1.72).addScaledVector(side,fit*.83).addScaledVector(s.heading,fit*.44);
      camera.lookAt(target); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    };
    if(push){
      fitPoints[0].copy(s.center).addScaledVector(side,R*dust);
      fitPoints[1].copy(s.center).addScaledVector(side,-R*dust);
      fitPoints[2].copy(s.center).addScaledVector(s.heading,R*dust);
      fitPoints[3].copy(s.center).addScaledVector(s.heading,-R*dust);
      fitPoints[4].copy(s.center).addScaledVector(goalAxis,R*fitDistance);
      fitPoints[5].copy(s.center).addScaledVector(s.out,tailLength);
      fitPoints[6].copy(ships===2?secondShip.position:shipRoot.position);
      for(let i=0;i<5;i++){
        updateCamera();
        let extent=0;
        for(const point of fitPoints){projected.copy(point).project(camera);extent=Math.max(extent,Math.abs(projected.x),Math.abs(projected.y));}
        if(extent<.84)break;
        fit*=Math.max(1.15,extent/.8);
      }
    }
    updateCamera();
    const perPixel = point => {
      const depth=-cameraSpace.copy(point).applyMatrix4(camera.matrixWorldInverse).z;
      return 2*Math.max(camera.near,depth)/(camera.projectionMatrix.elements[5]*Math.max(1,height));
    };
    const minShipPx=Math.min(18,width*.12,height*.16);
    // Preserve the actual center distance but keep the ship silhouette and
    // beam readable even in a 96-pixel-high mobile stage.
    // A ship seen nose-on has a much narrower silhouette than its bounding
    // diagonal. Compensate for the view angle rather than letting it become a dot.
    const scaleShip=object=>object.scale.setScalar(Math.max(size,1.55*minShipPx*perPixel(object.position)/(length||1)));
    scaleShip(shipRoot);scaleShip(secondShip);
    if(pushing){
      const aim=(mesh,root,point)=>{
        beamVector.subVectors(point,root.position);
        mesh.position.copy(root.position).addScaledVector(beamVector,.5);
        mesh.quaternion.setFromUnitVectors(yAxis,beamVector.clone().normalize());
        const thickness=Math.max(1,perPixel(mesh.position)/.0014);
        mesh.scale.set(thickness,beamVector.length(),thickness);
      };
      aim(beam,shipRoot,position);
      if(ships===2){secondSpot.copy(s.center).addScaledVector(secondAxis,R*.93);aim(secondBeam,secondShip,secondSpot);}
      spot.scale.setScalar(Math.max(1,perPixel(position)*1.5/.0033));
      plume.material.size=Math.max(.004,perPixel(position)*2);
    } else plume.material.size=.004;
    visuals.update(camera,{ sample:s,time,height,quality:mobile?'standard':'high',mobile,reduceMotion:reduced,pixelRatio:renderer.getPixelRatio(),paused:!running });
    renderer.render(world,camera);
    return { ...layout, activity:s.activity, beamVisible:beam.visible };
  }
  return { render, dispose() {
    if(disposed)return; disposed=true;
    nucleus.dispose(); visuals.dispose();
    dustMaterial.dispose(); measureRing.material.dispose(); geometry.dispose();
    for(const o of [beam,spot,plume,stars]){o.geometry.dispose();o.material.dispose();}
    if(!ship) hull.traverse(o=>{o.geometry?.dispose();if(Array.isArray(o.material))o.material.forEach(m=>m.dispose());else o.material?.dispose();});
    world.clear();
  } };
}
