import { BODY_BY_ID, getFeature, DEFAULT_SETTINGS } from './catalog';
import type { Body, FlightController, InstrumentId, Settings, Vec3, WorldSample } from './types';

const center: Vec3 = [0, 0, 0];
const sun: Vec3 = [-80, 0, 0];

export function staticImage(body: Body, world: WorldSample, settings: Settings, instrument: InstrumentId | null) {
  const feature = getFeature(body.id, world.featureId);
  if (body.id === 'europa' && instrument !== 'radar' && ['fissure', 'hypothesis'].includes(feature?.id ?? '')) return '/exploration/previews/europa_globe.webp';
  if (instrument === 'magnetometer' && settings.globalField && ['earth', 'jupiter'].includes(body.id)) {
    return '/exploration/previews/' + (body.id === 'earth' ? 'earth_magnetosphere' : 'jupiter_magnetic_environment') + '.webp';
  }
  if (instrument === 'gravity') return '/exploration/previews/gravity_drop_rig.webp';
  if (instrument === 'particle') return '/exploration/previews/solar_wind_flow.webp';
  const asset = feature?.asset || body.model;
  return asset ? '/exploration/previews/' + asset + '.webp' : (body.texture ? '/assets/system/tex/' + body.texture : '/exploration/previews/solar_channel_comparison.webp');
}

export function createStaticController(onSample: (sample: WorldSample) => void): FlightController {
  let body = BODY_BY_ID.moon;
  let settings = {...DEFAULT_SETTINGS};
  let instrument: InstrumentId | null = null;
  let replayUntil=0;
  let world: WorldSample = {bodyId:body.id,featureId:null,ship:[0,0,body.radius*5],camera:[0,0,body.radius*5],center,sun,surfaceDistance:body.radius*4,radius:body.radius,time:0,aimed:false,visible:true,mode:1,region:'surface',available:false};
  function commit(patch: Partial<WorldSample>) {
    world = {...world, ...patch, time: world.time + .1};
    onSample(world);
  }
  function approach(featureId?: string) {
    replayUntil=0;
    const feature = getFeature(body.id, featureId ?? null) ?? body.features[0];
    const earth = body.id === 'earth';
    const direction: Vec3 = feature?.id==='day' ? [-1,0,0] : feature?.id==='night' ? [1,0,0]
      : earth&&feature?.id==='outside' ? [-1,0,0] : earth&&feature?.id==='inside' ? [-.9,.435,0] : feature?.direction ?? [0,0,1];
    const factor = earth && feature?.id==='day' ? 7 : earth && feature?.id==='night' ? 24 : earth&&feature?.id==='outside' ? 8 : earth&&feature?.id==='inside' ? 2 : .6;
    const distance = body.radius * factor;
    const location = direction.map(n=>n*(body.radius+distance)) as unknown as Vec3;
    commit({featureId:feature?.id ?? null,ship:location,camera:location,surfaceDistance:distance,aimed:true,visible:true,available:true,region:feature?.id ?? 'surface',targetNormal:direction});
  }
  function canReplay() {
    return body.id==='europa' && instrument==='optical' && settings.hypothesis && world.available;
  }
  return {
    dispose() { replayUntil=0; },
    setTarget(id) { if (!BODY_BY_ID[id]) return; body = BODY_BY_ID[id]; replayUntil=0; commit({bodyId:id,featureId:null,radius:body.radius,ship:[0,0,body.radius*5],camera:[0,0,body.radius*5],surfaceDistance:body.radius*4,aimed:false,available:false,region:'surface',targetNormal:undefined}); },
    setMode(mode) { commit({mode}); },
    approach,
    aim(id) { approach(id); },
    setAxes() {},
    setInstrument(id,next) { instrument=id; settings={...next}; if(!canReplay())replayUntil=0; },
    replayHypothesis() { if(canReplay())replayUntil=performance.now()+6000; },
    cancelHypothesis() { replayUntil=0; },
    sample() { return world; },
    async capture() {
      try {
        const response=await fetch(replayUntil>performance.now()&&canReplay()?'/exploration/previews/europa_hypothesis_plume.webp':staticImage(body,world,settings,instrument));
        if (!response.ok) return undefined;
        const blob=await response.blob();
        if (blob.size) return blob;
      } catch { return undefined; }
    },
    setPaused() {},
  };
}
