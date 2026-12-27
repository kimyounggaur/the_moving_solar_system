import { BODY_BY_ID, DEFAULT_SETTINGS } from '../exploration/catalog';
import { measure } from '../exploration/instruments';
import { attachLandingPhoto, isSessionObservation, listObservations, saveObservation } from '../exploration/journal';
import type { LandingMeasurement, Measurement, Observation, WorldSample } from '../exploration/types';
import { gravity, MOON, sky, type LandingCard } from './landing-core.js';
export type { LandingCard } from './landing-core.js';
import { getSurfaceCard } from '../surface/cards';
import { LANDING_CARDS } from './landing-cards.js';

type Touchdown = Pick<LandingMeasurement, 'speed' | 'elapsed' | 'result' | 'usedAuto' | 'rescues'>;
const siteId = 'mare-tranquillitatis';
type AttemptKey = {
  sessionId?:string; attempt?:number;
  ground?:import('./remaster/contracts').GroundSnapshot; label?:string;
};
function attemptId(card:LandingCard, key:AttemptKey | undefined, kind:string) {
  if (!key?.sessionId || key.sessionId.length > 160 || !Number.isSafeInteger(key.attempt) || key.attempt! < 1) return;
  return 'landing-'+kind+'-'+card.id+'-'+encodeURIComponent(key.sessionId)+'-'+key.attempt;
}

// Positions in the journal use the exploration scale. Only the local scene uses metres.
function siteSample(featureId: string, height: number, time: number, card:LandingCard=MOON): WorldSample {
  const radius = BODY_BY_ID[card.id]?.radius ?? card.radius * (BODY_BY_ID.earth.radius / 6371000);
  const unit = radius / card.radius;
  const sunAngle = card.sunElevation * Math.PI / 180;
  return {
    bodyId: card.id, featureId, region: card.siteId ?? siteId, time, radius,
    center: [0, -radius, 0], ship: [0, height * unit, 0], surfaceDistance: height * unit,
    camera: [21 * unit, 2 * unit, 0], sun: [Math.cos(sunAngle), Math.sin(sunAngle), 0],
    mode: 3, viewKind: 'fixed', available: true, visible: true, aimed: true,
  };
}

// The stable ID protects persisted rows; the in-session promise also avoids
// scheduling duplicate writes if a completion callback or mount is repeated.
const attemptWrites = new Map<string,Promise<{id:string;saved:boolean}>>();
function write(world: WorldSample, measurement: Measurement, stableId?:string) {
  const id = stableId ?? (globalThis.crypto?.randomUUID?.() ?? 'lunar-' + Date.now() + '-' + Math.random().toString(36).slice(2));
  const existing = stableId && attemptWrites.get(stableId);
  if (existing) return existing;
  const job = saveObservation({
    id, createdAt: new Date().toISOString(), bodyId: world.bodyId, featureId: world.featureId,
    instrument: 'gravity', world, settings: { ...DEFAULT_SETTINGS, height: 2 },
    measurement, evidenceIds: measurement.sourceIds,
  }).then(status => ({ id, saved: status.persistent }));
  if (stableId) {
    attemptWrites.set(stableId,job);
    // Bounded cache. Reopened older attempts are still protected by their ID.
    if (attemptWrites.size>128) attemptWrites.delete(attemptWrites.keys().next().value!);
    void job.catch(()=>{if(attemptWrites.get(stableId)===job)attemptWrites.delete(stableId);});
  }
  return job;
}

function isTouchdown(data: Touchdown, card:LandingCard=MOON) {
  return Number.isFinite(data.speed) && data.speed >= 0 && data.speed <= card.rough
    && data.result === (data.speed <= card.soft ? 'soft' : 'rough')
    && typeof data.usedAuto === 'boolean' && Number.isInteger(data.rescues) && data.rescues >= 0
    && Number.isFinite(data.elapsed) && data.elapsed >= 0;
}

export async function recordLanding(data: Touchdown, card:LandingCard=MOON, key?:AttemptKey) {
  if (!getSurfaceCard(card.id) || card.vehicle !== 'ship' || !isTouchdown(data,card)) return { id: '', saved: false };
  const ground=key?.ground;
  if(ground && (ground.bodyId!==card.id || ground.siteId!==card.siteId))return {id:'',saved:false};
  const terrain=ground ? {mapId:ground.mapId,mapVersion:ground.mapVersion,terrainVersion:ground.terrainVersion,
    siteId:ground.siteId,seed:ground.seed,evidence:ground.evidence,sourceIds:ground.sourceIds,label:key?.label??''} : undefined;
  const terrainDetail=terrain ? [{label:'지형 근거',value:terrain.label}] : [];
  const summary=key?.label?'속도와 중력은 계산값이에요. '+key.label:'속도와 중력은 계산값이며 지형과 풍경은 교육용 모형이에요.';
  if (card.id !== 'moon') {
    const surface = getSurfaceCard(card.id);
    const g = card.gm / card.radius ** 2;
    const baseSources=surface?.sourceIds??['jpl-parameters'];
    const sourceIds=[...new Set([...baseSources.filter(id=>!id.startsWith('surface-')&&!id.endsWith('-pds')&&id!=='mars-surface-terrain'),...(ground?.sourceIds??[])])];
    const landing:LandingMeasurement = { terrain, bodyId:card.id, siteId:card.siteId, method:card.mode==='dock'?'접안':card.mode==='atmosphere'?'대기 제동':'역추진', speed:data.speed, elapsed:data.elapsed, result:data.result, usedAuto:data.usedAuto, rescues:data.rescues, site:card.site, latitude:card.latitude, longitude:card.longitude, gravity:g, dropTime:Math.sqrt(4/g) };
    return write(siteSample(card.siteId ?? card.id, 0, data.elapsed, card), { title:card.name+' '+(card.mode==='dock'?'접안':'착륙'), scenario:'surface-landing-v2', landing, kind:'physical_calculation', quality:'valid', unit:'m/s', labels:['닿은 속도'], values:[data.speed], sourceIds, summary, details:[...terrainDetail,{label:'착륙지',value:card.site},{label:'방식',value:card.method},{label:'조종',value:data.usedAuto?'자동':'직접'},{label:'안전 장치 도움',value:data.rescues+'회'},{label:'판정',value:(data.result==='soft'?'부드러운 ':'거친 ')+(card.mode==='dock'?'접안':'착륙')},{label:'닿은 속도',value:data.speed.toFixed(2)+' m/s'},{label:'강하 시간',value:data.elapsed.toFixed(1)+'초'}] }, attemptId(card,key,'touchdown'));
  }
  const { speed, elapsed, result, usedAuto, rescues } = data;
  const landing: LandingMeasurement = {
    terrain, speed, elapsed, result, usedAuto, rescues, site: MOON.site, latitude: MOON.latitude, longitude: MOON.longitude,
    gravity: gravity(), dropTime: sky.moonDrop, earthDiameter: sky.diameter, earthElevation: sky.elevation,
  };
  return write(siteSample(siteId, 0, elapsed), {
    title: '달 착륙', scenario: 'lunar-landing-v1', landing,
    kind: 'physical_calculation', quality: 'valid', unit: 'm/s', labels: ['닿은 속도'], values: [speed],
    sourceIds: [...(ground?.sourceIds??[]),'apollo-landing-sites', 'apollo-landing-gear', 'jpl-satellites', 'nssdc-moon', 'nasa-fall'],
    summary: terrain?summary:'닿은 속도와 낙하 시간, 지구의 겉보기 크기는 물리식으로 계산했어요. 지형과 풍경 사진은 교육용 모형이에요.',
    details: [
      ...terrainDetail,
      { label: '착륙지', value: MOON.site + ' · 북위 ' + MOON.latitude + '° 동경 ' + MOON.longitude + '°' },
      { label: '판정', value: result === 'soft' ? '부드러운 착륙' : '거친 착륙' },
      { label: '닿은 속도', value: speed.toFixed(2) + ' m/s' },
      { label: '강하 시간', value: elapsed.toFixed(1) + '초' },
      { label: '조종', value: usedAuto ? '자동 착륙 사용' : '직접 조종' },
      { label: '안전 장치 도움', value: rescues ? rescues + '회' : '없음' },
      { label: '표면 중력', value: landing.gravity.toFixed(2) + ' m/s²' },
      { label: '2 m 진공 낙하', value: landing.dropTime.toFixed(2) + '초' },
      { label: '하늘의 지구', value: '고도 ' + landing.earthElevation!.toFixed(1) + '° · 지름 ' + landing.earthDiameter!.toFixed(2) + '°' },
    ],
  }, attemptId(card,key,'touchdown'));
}

export async function recordDrop(card:LandingCard=MOON) {
  if (!getSurfaceCard(card.id)) return false;
  const time = card.id === 'moon' ? sky.moonDrop : Math.sqrt(4 / (card.gm / card.radius ** 2));
  const world = siteSample('gravity', 2, time, card);
  const measurement = BODY_BY_ID[card.id] ? measure('gravity', world, { ...DEFAULT_SETTINGS, height: 2 }) : { title:'2 m 진공 낙하', scenario:'landing-drop-v2', kind:'physical_calculation' as const, unit:'s', labels:['낙하 시간'], values:[time], sourceIds:getSurfaceCard(card.id)?.sourceIds ?? ['jpl-parameters'], details:[], summary:'공기 저항을 제외한 낙하 시간 계산값이에요.', experiment:{initialSpeed:0,vacuum:true,dropTime:time,height:2} };
  if (!measurement.experiment) return false;
  return (await write(world, measurement)).saved;
}

/** Keep a single local Blob on the touchdown row; the notebook has no storage of its own. */
export async function addPhoto(id: string, dataUrl: string) {
  const prefix = /^data:(image\/(?:jpeg|png|webp));base64,/.exec(dataUrl);
  if (!id || !prefix) return false;
  try {
    const bytes = Uint8Array.from(atob(dataUrl.slice(prefix[0].length)), c => c.charCodeAt(0));
    if (!bytes.length) return false;
    return (await attachLandingPhoto(id, new Blob([bytes], { type: prefix[1] }))).persistent;
  } catch {
    return false;
  }
}

async function preview(photo?: Blob) {
  if (!photo?.size || !/^image\/(jpeg|png|webp)$/.test(photo.type)) return;
  try {
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const parts = [];
    for (let i = 0; i < bytes.length; i += 8192) parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
    return 'data:' + photo.type + ';base64,' + btoa(parts.join(''));
  } catch {
    // A damaged thumbnail must not prevent reopening the numerical record.
    return;
  }
}

function lunarRecord(row: Observation): row is Observation & { measurement: { landing: LandingMeasurement } } {
  const data = row.measurement?.landing;
  return row.bodyId === MOON.id && row.measurement?.scenario === 'lunar-landing-v1' && !!data && isTouchdown(data);
}

export async function readLandings() {
  const rows = (await listObservations()).filter(lunarRecord);
  return Promise.all(rows.map(async row => ({
    ...row.measurement.landing, id: row.id, date: row.createdAt,
    saved: !isSessionObservation(row.id), photo: await preview(row.photo),
  })));
}

/** Completed visits; releasing a probe alone does not count as atmospheric descent. */
export async function readLandingVisits() {
  const rows = await listObservations();
  return rows.filter(row => {
    if (row.measurement?.scenario === 'lunar-landing-v1') return lunarRecord(row);
    if (row.measurement?.scenario === 'surface-landing-v2') {
      const data = row.measurement.landing, card = LANDING_CARDS[row.bodyId];
      return !!data && !!card && card.vehicle === 'ship' && isTouchdown(data,card);
    }
    if (row.bodyId === 'venus' && row.measurement?.venusProbe?.stage === 'surface') return true;
    return row.measurement?.scenario === 'atmosphere-descent-v1' && ['jupiter','saturn','uranus','neptune'].includes(row.bodyId) && Number.isFinite(row.measurement.landingDescent?.pressureBar) && (row.measurement.landingDescent?.pressureBar ?? 0) >= 20 - 1e-6;
  });
}

export async function recordDescent(card:LandingCard, data:AttemptKey & {pressureBar:number; elapsed:number; release?:{elapsed:number; speed:number; usedAuto:boolean; rescues:number}}) {
  if (!['jupiter','saturn','uranus','neptune'].includes(card.id) || !Number.isFinite(data.pressureBar) || data.pressureBar < 20 - 1e-6 || !Number.isFinite(data.elapsed) || data.elapsed < 0) return {id:'',saved:false};
  const surface=getSurfaceCard(card.id);
  return write(siteSample(card.siteId ?? card.id,0,data.elapsed,card), {title:card.name+' 대기 강하',scenario:'atmosphere-descent-v1',landingDescent:{pressureBar:data.pressureBar,elapsed:data.elapsed,site:card.site},kind:'physical_calculation',quality:'valid',unit:'bar',labels:['도달 기압'],values:[data.pressureBar],sourceIds:surface?.sourceIds ?? ['jpl-parameters'],summary:'고체 표면이 없는 대기에서 20 bar에 도달한 교육용 강하 모형이에요.',details:[{label:'경과 시간',value:data.elapsed.toFixed(1)+'초'},{label:'기압',value:data.pressureBar.toFixed(2)+' bar'}, ...(data.release && Number.isFinite(data.release.elapsed) && Number.isFinite(data.release.speed) ? [{label:'탐사정 분리',value:data.release.elapsed.toFixed(1)+'초 · '+data.release.speed.toFixed(2)+' m/s · '+(data.release.usedAuto?'자동 조종':'직접 조종')+' · 안전 장치 '+data.release.rescues+'회'}] : [])]}, attemptId(card,data,'descent'));
}

/** Old probe plans remain listed in the notebook, but 1 bar is not a completed gas visit. */
export function completedVisitIds(visits:readonly {bodyId:string}[], plans:readonly {bodyId:string;method:string}[]) {
  return new Set([...visits.filter(row=>Object.hasOwn(LANDING_CARDS,row.bodyId)).map(row=>row.bodyId),
    ...plans.filter(row=>Object.hasOwn(LANDING_CARDS,row.bodyId) && LANDING_CARDS[row.bodyId]?.vehicle==='ship' && row.method!=='probe').map(row=>row.bodyId)]);
}
