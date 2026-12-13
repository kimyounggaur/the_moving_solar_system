import { BODY_BY_ID, DEFAULT_SETTINGS } from '../exploration/catalog';
import { measure } from '../exploration/instruments';
import { attachLandingPhoto, isSessionObservation, listObservations, saveObservation } from '../exploration/journal';
import type { LandingMeasurement, Measurement, Observation, WorldSample } from '../exploration/types';
import { gravity, MOON, sky } from './landing-core.js';

type Touchdown = Pick<LandingMeasurement, 'speed' | 'elapsed' | 'result' | 'usedAuto' | 'rescues'>;
const siteId = 'mare-tranquillitatis';

// Positions in the journal use the exploration scale. Only the local scene uses metres.
function siteSample(featureId: string, height: number, time: number): WorldSample {
  const { radius } = BODY_BY_ID[MOON.id];
  const unit = radius / MOON.radius;
  const sunAngle = MOON.sunElevation * Math.PI / 180;
  return {
    bodyId: MOON.id, featureId, region: siteId, time, radius,
    center: [0, -radius, 0], ship: [0, height * unit, 0], surfaceDistance: height * unit,
    camera: [21 * unit, 2 * unit, 0], sun: [Math.cos(sunAngle), Math.sin(sunAngle), 0],
    mode: 3, viewKind: 'fixed', available: true, visible: true, aimed: true,
  };
}

async function write(world: WorldSample, measurement: Measurement) {
  const id = globalThis.crypto?.randomUUID?.() ?? 'lunar-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  const status = await saveObservation({
    id, createdAt: new Date().toISOString(), bodyId: world.bodyId, featureId: world.featureId,
    instrument: 'gravity', world, settings: { ...DEFAULT_SETTINGS, height: 2 },
    measurement, evidenceIds: measurement.sourceIds,
  });
  return { id, saved: status.persistent };
}

function isTouchdown(data: Touchdown) {
  return Number.isFinite(data.speed) && data.speed >= 0 && data.speed <= MOON.rough
    && data.result === (data.speed <= MOON.soft ? 'soft' : 'rough')
    && typeof data.usedAuto === 'boolean' && Number.isInteger(data.rescues) && data.rescues >= 0
    && Number.isFinite(data.elapsed) && data.elapsed >= 0;
}

export async function recordLanding(data: Touchdown) {
  if (!isTouchdown(data)) return { id: '', saved: false };
  const { speed, elapsed, result, usedAuto, rescues } = data;
  const landing: LandingMeasurement = {
    speed, elapsed, result, usedAuto, rescues, site: MOON.site, latitude: MOON.latitude, longitude: MOON.longitude,
    gravity: gravity(), dropTime: sky.moonDrop, earthDiameter: sky.diameter, earthElevation: sky.elevation,
  };
  return write(siteSample(siteId, 0, elapsed), {
    title: '달 착륙', scenario: 'lunar-landing-v1', landing,
    kind: 'physical_calculation', quality: 'valid', unit: 'm/s', labels: ['닿은 속도'], values: [speed],
    sourceIds: ['apollo-landing-sites', 'apollo-landing-gear', 'jpl-satellites', 'nssdc-moon', 'nasa-fall'],
    summary: '닿은 속도와 낙하 시간, 지구의 겉보기 크기는 물리식으로 계산했어요. 지형과 풍경 사진은 교육용 모형이에요.',
    details: [
      { label: '착륙지', value: MOON.site + ' · 북위 ' + MOON.latitude + '° 동경 ' + MOON.longitude + '°' },
      { label: '판정', value: result === 'soft' ? '부드러운 착륙' : '거친 착륙' },
      { label: '닿은 속도', value: speed.toFixed(2) + ' m/s' },
      { label: '강하 시간', value: elapsed.toFixed(1) + '초' },
      { label: '조종', value: usedAuto ? '자동 착륙 사용' : '직접 조종' },
      { label: '안전 장치 도움', value: rescues ? rescues + '회' : '없음' },
      { label: '표면 중력', value: landing.gravity.toFixed(2) + ' m/s²' },
      { label: '2 m 진공 낙하', value: landing.dropTime.toFixed(2) + '초' },
      { label: '하늘의 지구', value: '고도 ' + landing.earthElevation.toFixed(1) + '° · 지름 ' + landing.earthDiameter.toFixed(2) + '°' },
    ],
  });
}

export async function recordDrop() {
  const world = siteSample('gravity', 2, sky.moonDrop);
  const measurement = measure('gravity', world, { ...DEFAULT_SETTINGS, height: 2 });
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
