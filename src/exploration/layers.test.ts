import { describe, expect, it, vi } from 'vitest';
import { AnimationClip, ArrowHelper, Group, Mesh, MeshBasicMaterial, Scene, SphereGeometry, Vector3, VectorKeyframeTrack } from 'three';
import { BODY_BY_ID } from './catalog';
import { dipoleField, dropTime } from './instruments';
import type { Settings, WorldSample } from './types';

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
