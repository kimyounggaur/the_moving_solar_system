import { describe, expect, it, vi } from 'vitest';
import { AnimationClip, ArrowHelper, Group, Line, LineDashedMaterial, Mesh, MeshBasicMaterial, Points, Scene, SphereGeometry, ShaderMaterial, Texture, TextureLoader, Vector3, VectorKeyframeTrack } from 'three';
import { BODY_BY_ID } from './catalog';
import { dipoleField, dropTime } from './instruments';
import { earthBoundary, earthMagneticSite } from './earthMagnetic';
import type { EarthLessonWorld, Settings, Vec3, WorldSample } from './types';

const requests = vi.hoisted(() => [] as { url: string; resolve: (asset: unknown) => void }[]);
vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    loadAsync(url: string) {
      return new Promise(resolve => requests.push({url, resolve}));
    }
  },
}));
import { createLayers } from './layers';

const defaults: Settings = { zoom: 1, exposure: 0, focus: 'auto', globalField: false, hypothesis: false, height: 2 };
function sample(bodyId: string, featureId: string, time = 0): WorldSample {
  const radius = BODY_BY_ID[bodyId].radius;
  return {bodyId, featureId, ship:[radius*2,0,0], camera:[radius*2,0,0], center:[0,0,0],
    sun:[-10,0,0], surfaceDistance:radius, radius, time, aimed:true, visible:true,
    mode:1, region:'day', available:true};
}
function model(name: string) {
  const root = new Group();
  const mesh = new Mesh(new SphereGeometry(1, 8, 4), new MeshBasicMaterial());
  mesh.name = name; root.add(mesh);
  return {scene:root, animations:[], mesh};
}
async function flush() { await Promise.resolve(); await Promise.resolve(); }

describe('3D observation layer ownership', () => {
  it('applies identical Venus temperature uniforms on both sides while retaining Mercury contrast', () => {
    const original = vi.spyOn(TextureLoader.prototype,'load').mockReturnValue(new Texture());
    const scene=new Scene();
    const layers=createLayers(scene);
    try{
      const shell=scene.getObjectByName('thermal_relative_signal_model') as Mesh<SphereGeometry,ShaderMaterial>;
      for(const site of ['day','night']){
        layers.update(BODY_BY_ID.venus,sample('venus',site),'thermal',defaults);
        expect(shell.visible).toBe(true);
        expect(shell.material.uniforms.uCold.value).toBe(.95);
        expect(shell.material.uniforms.uWarm.value).toBe(.95);
      }
      layers.update(BODY_BY_ID.mercury,sample('mercury','day'),'thermal',defaults);
      expect(shell.material.uniforms.uCold.value).toBe(.10);
      expect(shell.material.uniforms.uWarm.value).toBe(.92);
    }finally{layers.dispose();original.mockRestore();}
  });
  it('retains the measured ship location and vector in the global magnetic diagram', () => {
    requests.length=0;
    const scene=new Scene();
    const layers=createLayers(scene);
    const world=sample('earth','day');
    const settings={...defaults,globalField:true};
    layers.update(BODY_BY_ID.earth,world,'magnetometer',settings);
    const marker=scene.getObjectByName('magnetometer_ship_sample')!;
    const arrow=scene.getObjectByName('magnetometer_local_direction') as ArrowHelper;
    expect(marker.visible).toBe(true);
    expect(marker.position.toArray()).toEqual(world.ship);
    expect(arrow.visible).toBe(true);
    const measured=dipoleField('earth',world.ship,world.radius)!;
    expect(new Vector3(0,1,0).applyQuaternion(arrow.quaternion).distanceTo(new Vector3(...measured.direction))).toBeLessThan(1e-6);
    layers.update(BODY_BY_ID.earth,world,'magnetometer',defaults);
    expect(marker.visible).toBe(false);
    expect(arrow.visible).toBe(true);
    layers.dispose();
  });

  it('disposes late assets after the target changes and hides duplicate globe surfaces', async () => {
    requests.length = 0;
    const scene = new Scene();
    const layers = createLayers(scene);
    const fieldSettings = {...defaults, globalField:true};
    layers.update(BODY_BY_ID.earth, sample('earth','day'), 'magnetometer', fieldSettings);
    expect(requests[0].url).toContain('earth_magnetosphere');
    layers.update(BODY_BY_ID.jupiter, sample('jupiter','magnetic'), 'magnetometer', fieldSettings);
    expect(requests[1].url).toContain('jupiter_magnetic_environment');
    const stale = model('Earth_Surface_reference');
    const dispose = vi.spyOn(stale.mesh.geometry,'dispose');
    requests[0].resolve(stale);
    await flush();
    expect(dispose).toHaveBeenCalledOnce();
    expect(scene.getObjectByName('observation_earth_magnetosphere')).toBeUndefined();
    const current = model('Jupiter_Surface_reference');
    requests[1].resolve(current);
    await flush();
    layers.update(BODY_BY_ID.jupiter, sample('jupiter','magnetic',.1), 'magnetometer', fieldSettings);
    expect(current.scene.visible).toBe(true);
    expect(current.mesh.visible).toBe(false);
    layers.dispose();
    expect(scene.getObjectByName('exploration_observation_layers')).toBeUndefined();
  });

  it('loads the Europa replay hidden, plays only on command for six seconds, and cancels on feature change', async () => {
    requests.length = 0;
    const scene = new Scene();
    const onHypothesis = vi.fn();
    const layers = createLayers(scene, undefined, onHypothesis);
    const settings = {...defaults, hypothesis:true};
    const body = BODY_BY_ID.europa;
    layers.update(body, sample('europa','hypothesis'), 'optical', settings);
    const request = requests.find(item => item.url.endsWith('europa_hypothesis_plume.glb'));
    expect(request).toBeDefined();
    const asset = model('Hypothesized_vapor_core');
    const replayRoot = new Group(); replayRoot.name = 'HypothesisReplayRoot'; asset.scene.add(replayRoot);
    const animations = [new AnimationClip('Europa_Possible_Plume_Once_6s',6,[
      new VectorKeyframeTrack('HypothesisReplayRoot.scale',[0,3,6],[.0001,.0001,.0001,1,1,1,.0001,.0001,.0001]),
    ])];
    request!.resolve({ ...asset, animations });
    await flush();
    layers.update(body, sample('europa','hypothesis',.1), 'optical', settings);
    expect(asset.scene.visible).toBe(false);
    expect(onHypothesis).not.toHaveBeenCalled();
    layers.replayHypothesis();
    layers.update(body, sample('europa','hypothesis',.2), 'optical', settings);
    expect(asset.scene.visible).toBe(true);
    expect(onHypothesis).toHaveBeenLastCalledWith(true);
    for (let frame=1;frame<=61;frame++) layers.update(body, sample('europa','hypothesis',.2+frame*.1), 'optical', settings);
    expect(asset.scene.visible).toBe(false);
    expect(onHypothesis).toHaveBeenLastCalledWith(false);
    layers.replayHypothesis();
    layers.update(body, sample('europa','hypothesis',6.4), 'optical', settings);
    expect(asset.scene.visible).toBe(true);
    layers.update(body, sample('europa','fissure',6.5), 'optical', settings);
    expect(asset.scene.visible).toBe(false);
    layers.dispose();
  });
  it('moves the gravity rig only for an explicit physical-time drop and leaves it at the landing height', async () => {
    requests.length = 0;
    const scene = new Scene();
    const layers = createLayers(scene);
    const body = BODY_BY_ID.earth;
    const settings = {...defaults, height:2};
    const duration = dropTime(body.gm!, body.physicalRadius!, 2)!;
    layers.update(body, sample('earth','gravity',0), 'gravity', settings);
    const rig = model('TestMass.animate_position');
    requests.find(item => item.url.endsWith('gravity_drop_rig.glb'))!.resolve(rig);
    await flush();
    layers.update(body, sample('earth','gravity',.1), 'gravity', settings);
    const raised = rig.mesh.position.y;
    layers.startGravityExperiment(duration);
    layers.update(body, sample('earth','gravity',.1+duration/2), 'gravity', settings);
    expect(rig.mesh.position.y).toBeCloseTo(.74+(raised-.74)*.75,5);
    expect(layers.isAnimating()).toBe(true);
    layers.update(body, sample('earth','gravity',.1+duration+.01), 'gravity', settings);
    expect(rig.mesh.position.y).toBeCloseTo(.74,5);
    expect(layers.isAnimating()).toBe(false);
    layers.cancelGravityExperiment();
    layers.update(body, sample('earth','gravity',.1+duration+.02), 'gravity', settings);
    expect(rig.mesh.position.y).toBeCloseTo(raised,5);
    layers.dispose();
  });
});

describe('Earth magnetic lesson visuals', () => {
  const lesson: EarthLessonWorld = {experiment:'inclination', trace:true, pressure:'normal', comparisonId:'lesson', noseRE:7, transitioning:false};
  function magneticWorld(site:string, time=0, override:Partial<EarthLessonWorld>={}): WorldSample {
    const world=sample('earth',site,time);
    const earthLesson={...lesson,...override};
    const p=earthMagneticSite(site,earthLesson.sunDirection)!;
    const center:Vec3=[2,3,-1];
    const ship=new Vector3(...p).multiplyScalar(world.radius).add(new Vector3(...center)).toArray() as Vec3;
    const camera=new Vector3(...p).normalize().multiplyScalar(world.radius*12).add(new Vector3(...center)).toArray() as Vec3;
    return {...world,center,ship,camera,earthLesson};
  }
  it('reveals a reusable selected line from the sample in both directions, retaining marker and arrow origin across camera changes', () => {
    requests.length=0;
    const scene=new Scene();
    const layers=createLayers(scene);
    const world=magneticWorld('mag_equator');
    const settings={...defaults,earthLesson:lesson,globalField:true};
    layers.update(BODY_BY_ID.earth,world,'magnetometer',settings);
    const marker=scene.getObjectByName('earth_lesson_ship_sample') as Points;
    const arrow=scene.getObjectByName('earth_lesson_local_direction') as ArrowHelper;
    const trace=scene.getObjectByName('earth_lesson_selected_trace') as Line;
    expect(trace.visible).toBe(false);
    expect(marker.visible).toBe(true);
    layers.update(BODY_BY_ID.earth,{...world,time:.3},'magnetometer',settings);
    const mid=trace.geometry.drawRange.count;
    expect(mid).toBeGreaterThan(1);
    layers.update(BODY_BY_ID.earth,{...world,time:.65},'magnetometer',settings);
    expect(trace.geometry.drawRange.count).toBeGreaterThan(mid);
    const seed=earthMagneticSite('mag_equator')!;
    const direction=dipoleField('earth',seed,1)!.direction;
    const points=trace.geometry.getAttribute('position');
    const traceSeed=Array.from({length:trace.geometry.drawRange.count},(_,i)=>new Vector3().fromBufferAttribute(points,i))
      .find(p=>p.distanceTo(new Vector3(...seed))<1e-6)!;
    expect(traceSeed).toBeDefined();
    scene.updateMatrixWorld(true);
    expect(marker.getWorldPosition(new Vector3()).distanceTo(new Vector3(...world.ship))).toBeLessThan(1e-6);
    expect(arrow.getWorldPosition(new Vector3()).distanceTo(new Vector3(...world.ship))).toBeLessThan(1e-6);
    expect(new Vector3(0,1,0).applyQuaternion(arrow.quaternion).distanceTo(new Vector3(...direction))).toBeLessThan(1e-6);
    const previousVersion='version' in points ? points.version : points.data.version;
    const previousCount=trace.geometry.drawRange.count;
    layers.update(BODY_BY_ID.earth,{...world,time:.8,mode:4,camera:[2,3,-8]},'magnetometer',{...settings,globalField:false});
    expect('version' in points ? points.version : points.data.version).toBe(previousVersion);
    expect(trace.geometry.drawRange.count).toBe(previousCount);
    expect(requests).toHaveLength(0);
    const dispose=vi.spyOn(trace.geometry,'dispose');
    layers.update(BODY_BY_ID.earth,{...world,earthLesson:undefined},'magnetometer',defaults);
    expect(dispose).toHaveBeenCalledOnce();
    expect(scene.getObjectByName('earth_magnetic_lesson')).toBeUndefined();
    layers.dispose();
  });

  it('draws the current nose and dashed previous outline from the same pressure frame without moving the marker', () => {
    requests.length=0;
    const scene=new Scene();
    const layers=createLayers(scene,undefined,undefined,true);
    const world=magneticWorld('mag_pressure',0,{experiment:'pressure',trace:false,sunDirection:[0,0,-1]});
    const settings={...defaults,earthLesson:world.earthLesson!, globalField:true};
    layers.update(BODY_BY_ID.earth,world,'magnetometer',settings);
    const marker=scene.getObjectByName('earth_lesson_ship_sample') as Points;
    const current=scene.getObjectByName('earth_lesson_current_boundary') as Line;
    const previous=scene.getObjectByName('earth_lesson_previous_boundary') as Line;
    const arrow=scene.getObjectByName('earth_lesson_local_direction') as ArrowHelper;
    const shipPosition=marker.position.clone();
    expect(arrow.visible).toBe(false);
    expect(previous.visible).toBe(false);
    expect(requests).toHaveLength(0);
    function noseInWorld(line: Line) {
      scene.updateMatrixWorld(true);
      const positions=line.geometry.getAttribute('position');
      const i=Math.floor(line.geometry.drawRange.count/2);
      return line.localToWorld(new Vector3().fromBufferAttribute(positions,i));
    }
    const center=new Vector3(...world.center);
    const s=new Vector3(...world.earthLesson!.sunDirection!);
    expect(noseInWorld(current).distanceTo(center.clone().addScaledVector(s,7*world.radius))).toBeLessThan(1e-6);
    const changed={...world,earthLesson:{...world.earthLesson!,pressure:'high' as const,previousPressure:'normal' as const,noseRE:6.5,transitioning:true}};
    layers.update(BODY_BY_ID.earth,changed,'magnetometer',settings);
    expect(previous.visible).toBe(true);
    expect(previous.material).toBeInstanceOf(LineDashedMaterial);
    expect(marker.position.distanceTo(shipPosition)).toBe(0);
    expect(noseInWorld(current).distanceTo(new Vector3(...world.ship))).toBeLessThan(1e-6);
    expect(earthBoundary(marker.position.toArray() as Vec3,world.earthLesson!.sunDirection!,changed.earthLesson.noseRE)!.boundaryRegion).toBe('edge');
    expect(noseInWorld(previous).distanceTo(center.clone().addScaledVector(s,7*world.radius))).toBeLessThan(1e-6);
    layers.dispose();
  });

  it('shows a complete reduced-motion trace and suppresses a sample marker occluded by the globe', () => {
    const scene=new Scene();
    const layers=createLayers(scene,undefined,undefined,true);
    const world=magneticWorld('mag_north');
    const settings={...defaults,earthLesson:lesson,globalField:true};
    layers.update(BODY_BY_ID.earth,world,'magnetometer',settings);
    const trace=scene.getObjectByName('earth_lesson_selected_trace') as Line;
    const marker=scene.getObjectByName('earth_lesson_ship_sample') as Points;
    expect(trace.geometry.drawRange.count).toBeGreaterThan(1);
    const inverse=new Vector3(...world.center).addScaledVector(new Vector3(...world.ship).sub(new Vector3(...world.center)),-10).toArray() as Vec3;
    layers.update(BODY_BY_ID.earth,{...world,camera:inverse},'magnetometer',settings);
    expect(marker.visible).toBe(false);
    expect(trace.visible).toBe(true);
    expect(trace.material).toMatchObject({depthTest:true});
    layers.dispose();
  });
});
