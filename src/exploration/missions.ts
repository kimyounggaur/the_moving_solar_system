import { probeLandingEvidence, probeLandingMission, isProbeLandingMissionId } from './probeLandingComparison';
import { cometEscortEvidence, cometEscortOf, cometEscortRecordKind } from './cometEscort';
import { COMET_ESCORT_JOURNAL } from './comet-escort-texts';
import { SURFACE_EVIDENCE } from '../surface/core/records';
import {venusProbeEvidence} from './venus-probe/measurement';
import {MISSION as VENUS} from './venus-probe/atmosphere';
import { SOLAR_CONDITIONS } from './solarTimeEvidence';
import { evidencePair } from '../kuiper-data.js';
import { getFeature, SOURCES } from './catalog';
import { JOURNAL_LABELS as T, MISSION_COPY } from './journal-texts';
import type { Mission, MissionId, Observation } from './types';
import { inclinationEvidence, pressureEvidence } from './earthMagneticComparison';
import { titanComparisonEvidence, titanHasCompositionSource } from './titanRainComparison';
import { jupiterComparisonEvidence } from './jupiterMagneticComparison';
import { moonPhasesEvidence } from './earthMoonComparison';
import { marsSeasonsEvidence } from './marsSeasonsComparison';
import { BELT_EVIDENCE, isBeltMissionId, beltMissionVerdict } from './asteroidBeltComparison';

import { JOVIAN_EVIDENCE, isJovianMissionId, jovianMissionVerdict } from './jupiterSystemComparison';

export const MISSIONS: readonly Mission[] = MISSION_COPY;
export type MissionVerdict = { ok: boolean; reason: string; recordIds: string[] };

function tagged(record: Observation, tag: string) {
  return getFeature(record.bodyId, record.featureId)?.tags.includes(tag) ?? false;
}

function linked(record: Observation, id: string) {
  const source = record.sourcesAtCapture?.find(card => card.id === id) ?? SOURCES[id];
  return source?.kind === 'public_observation'
    && record.measurement?.sourceIds?.includes(id) && record.evidenceIds?.includes(id);
}

function ringEvidence(a: Observation, b: Observation): string | null {
  if ([a,b].some(r => r.bodyId !== 'saturn' || r.instrument !== 'optical' || !r.photo?.size)) return T.ringPair;
  if (![a,b].some(r => tagged(r,'ring_overview')) || ![a,b].some(r => tagged(r,'ring_particle'))) return T.ringPair;
  return linked(a,'saturn-rings') || linked(b,'saturn-rings') ? null : T.ringSource;
}

function fieldEvidence(a: Observation, b: Observation): string | null {
  if ([a,b].some(r => r.bodyId !== 'earth' || r.instrument !== 'magnetometer' || !r.settings?.globalField)) return T.fieldPair;
  const sides = [a.measurement.boundarySide,b.measurement.boundarySide];
  if (!sides.includes('day') || !sides.includes('night')) return T.fieldPair;
  if ([a,b].some(r => !r.measurement.boundarySide || !tagged(r,r.measurement.boundarySide))) return T.fieldPair;
  return a.settings.zoom > 0 && a.settings.zoom === b.settings.zoom ? null : T.fieldScale;
}

function thermalEvidence(a: Observation, b: Observation): string | null {
  if ([a,b].some(r => r.bodyId !== 'io' || r.instrument !== 'thermal')) return T.ioPair;
  const hot = tagged(a,'hotspot') ? a : b, cold = hot === a ? b : a;
  if (!tagged(hot,'hotspot') || !tagged(cold,'control')) return T.ioPair;
  const range = hot.measurement.range, other = cold.measurement.range;
  if (!range || !other || range[0] !== other[0] || range[1] !== other[1] || hot.measurement.unit !== cold.measurement.unit) return T.ioRange;
  const h = hot.measurement.values?.[0], c = cold.measurement.values?.[0];
  if ([hot,cold].some(r => r.measurement.quality !== 'valid') || typeof h !== 'number' || typeof c !== 'number'
    || !Number.isFinite(h) || !Number.isFinite(c) || h > range[1] || c < range[0] || h <= c) return T.ioSignal;
  return null;
}

function iceEvidence(a: Observation, b: Observation): string | null {
  const saturnMoon = a.bodyId === 'enceladus' ? a : b, jupiterMoon = saturnMoon === a ? b : a;
  if (saturnMoon.bodyId !== 'enceladus' || jupiterMoon.bodyId !== 'europa') return T.icePair;
  // The attached mission source card can independently support water vapor even if the
  // student's optional screenshot depicts a hypothesis. The screenshot itself cannot.
  return linked(saturnMoon,'enceladus-cassini') && linked(jupiterMoon,'europa-vapor') ? null : T.iceSource;
}

function gravityEvidence(a: Observation, b: Observation): string | null {
  const earth = a.bodyId === 'earth' ? a : b, moon = earth === a ? b : a;
  if (earth.bodyId !== 'earth' || moon.bodyId !== 'moon' || [earth,moon].some(r => r.instrument !== 'gravity' || r.measurement.kind !== 'physical_calculation')) return T.gravityPair;
  const e = earth.measurement.experiment, m = moon.measurement.experiment;
  if (!e || !m || !e.vacuum || !m.vacuum || e.initialSpeed !== 0 || m.initialSpeed !== 0 || !Number.isFinite(e.height) || e.height <= 0 || e.height !== m.height) return T.gravityConditions;
  return Number.isFinite(m.dropTime) && e.dropTime > 0 && e.dropTime < m.dropTime ? null : T.gravityOrder;
}

function titanEvidence(a: Observation,b: Observation): string | null {
  const result = titanComparisonEvidence(a,b);
  if (result) return result;
  const radar = a.instrument === 'radar' ? a : b;
  return titanHasCompositionSource(radar) ? null : T.titanSource;
}

const conditions: Record<MissionId,(a: Observation,b: Observation) => string | null> = {
  'comet-measure-first':cometEscortEvidence,
  'venus-three-layers':venusProbeEvidence,
  'arrokoth-shape': evidencePair, rings: ringEvidence, magnetosphere: fieldEvidence, io: thermalEvidence, ice: iceEvidence, gravity: gravityEvidence,
  'earth-inclination': inclinationEvidence, 'earth-pressure': pressureEvidence, 'titan-cycle': titanEvidence,
  'jupiter-io-footprint': jupiterComparisonEvidence,
  'moon-phases': moonPhasesEvidence,
  'mars-seasons': marsSeasonsEvidence,
  ...BELT_EVIDENCE,
  ...JOVIAN_EVIDENCE,
  ...SOLAR_CONDITIONS,
  ...SURFACE_EVIDENCE,
  'landing-fuel':(a,b)=>probeLandingEvidence('landing-fuel',a,b),
  'landing-atmosphere':(a,b)=>probeLandingEvidence('landing-atmosphere',a,b),
  'landing-dock':(a,b)=>probeLandingEvidence('landing-dock',a,b),
  'landing-entry':(a,b)=>probeLandingEvidence('landing-entry',a,b),
};

export function missionEvidence(id: MissionId, records: readonly Observation[]): MissionVerdict {
  const [a,b] = records;
  let reason: string | null;
  if (id === 'comet-measure-first' && records.length < 2) {
    const current = a && cometEscortOf(a);
    reason = current && cometEscortRecordKind(current) === 'blind' ? COMET_ESCORT_JOURNAL.needInformed : COMET_ESCORT_JOURNAL.needBlind;
  } else if (records.length !== 2 || !a?.id || !b?.id || a.id === b.id) reason = T.chooseTwo;
  else if (isBeltMissionId(id) || isJovianMissionId(id) || id === 'comet-measure-first') reason = conditions[id](a,b);
  else if (!a.measurement?.scenario || !b.measurement?.scenario || [a,b].some(r => r.measurement.scenario === 'unavailable')) reason = T.previousMethod;
  else if (id !== 'ice' && a.measurement.scenario !== b.measurement.scenario) reason = T.scenario;
  else reason = conditions[id] ? conditions[id](a,b) : T.unknownMission;
  return { ok: !reason, reason: reason ?? T.valid, recordIds: reason ? [] : [a.id,b.id] };
}

export function validateMission(id: MissionId, records: readonly Observation[], answer: number): MissionVerdict {
  if (isBeltMissionId(id)) return beltMissionVerdict(id,records,answer);
  if (isJovianMissionId(id)) return jovianMissionVerdict(id,records,answer);
  const evidence = missionEvidence(id,records);
  if (!evidence.ok) return evidence;
  const correct = MISSIONS.find(m => m.id === id)?.answer === answer;
  let reason: string = correct ? T.submitted : T.review;
  if(isProbeLandingMissionId(id)){const mission=probeLandingMission(id)!;reason=correct?T.submitted+' '+mission.explanation:mission.review;}
  if (id === 'comet-measure-first') reason = correct ? T.submitted + ' ' + COMET_ESCORT_JOURNAL.explained : (answer === 0 ? COMET_ESCORT_JOURNAL.reviewMass : COMET_ESCORT_JOURNAL.reviewGravity);
  if(id==='venus-three-layers' && !correct && (answer===0||answer===2)) reason=VENUS.review[answer];
  if (id === 'titan-cycle' && !correct) {
    if (answer === 0) reason = T.titanReviewRain;
    if (answer === 2) reason = T.titanReviewRadar;
  }
  if (id === 'jupiter-io-footprint' && !correct) {
    if (answer === 0) reason = T.jupiterReviewOval;
    if (answer === 2) reason = T.jupiterReviewConnection;
  }
  if (id === 'moon-phases') {
    if (correct) reason = T.submitted + ' ' + T.moonPhasesExplain;
    else if (answer === 0) reason = T.moonPhasesReviewShadow;
    else if (answer === 2) reason = T.moonPhasesReviewGlow;
  }
  if (id === 'mars-seasons') {
    if (correct) reason = T.submitted + ' ' + T.marsSeasonsExplain;
    else if (answer === 0) reason = T.marsSeasonsReviewDistance;
    else if (answer === 2) reason = T.marsSeasonsReviewWater;
  }
  return { ...evidence, ok: correct, reason };
}
