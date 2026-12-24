import { MODEL_VERSION, replay, type EscortRecord } from '../comet-escort/escort-core.js';
import { DEFAULT_SETTINGS } from './catalog';
import { COMET_ESCORT_JOURNAL as T, COMET_ESCORT_SOURCE_IDS } from './comet-escort-texts';
import type { Measurement, Observation } from './types';

export type CometEscortMeasurement = EscortRecord;
export const COMET_ESCORT_FEATURE = 'comet-escort';
export type EscortRecordKind = keyof typeof T.labels;

// Classification uses the actual selected actions rather than net shift. Two opposing
// pushes can cancel in the result while still constituting an uninformed decision.
export function escortRecordKind(data:EscortRecord):EscortRecordKind {
  if (data.card) return 'card';
  if (!data.early && data.actions.slice(0,2).some(a=>a==='front'||a==='back')) return 'blind';
  return data.actions.some(a=>a==='front'||a==='back') ? 'informed' : 'measure';
}

export function cometEscortOf(record:Observation):EscortRecord|null {
  if (record?.bodyId!=='comet'||record.featureId!==COMET_ESCORT_FEATURE||record.instrument!=='gravity') return null;
  const m=record.measurement;
  if (m?.kind!=='hypothesis_reconstruction'||m.scenario!==MODEL_VERSION) return null;
  const data=replay(m.cometEscort);
  if (!data) return null;
  if (!Array.isArray(m.values)||m.values.length!==3||m.values[0]!==data.blindMin||m.values[1]!==data.informedMin||m.values[2]!==data.finalOffsetMin) return null;
  if (!Array.isArray(m.sourceIds)||m.sourceIds.length!==COMET_ESCORT_SOURCE_IDS.length||COMET_ESCORT_SOURCE_IDS.some(id=>!m.sourceIds.includes(id)))return null;
  return data;
}

export function escortRecordName(data:EscortRecord):string {
  return `판 ${data.round} · 혜성 ${data.caseId} · ${T.labels[escortRecordKind(data)]}`;
}

function pushBand(data:EscortRecord):string {
  const pushIndices=data.actions.flatMap((a,i)=>a==='front'||a==='back'?[i]:[]);
  const widths=[
    ...(!data.early&&pushIndices.some(i=>i<2)?[data.bandBeforeMin]:[]),
    ...(data.card||pushIndices.some(i=>data.early||i>=2)?[data.bandAfterMin]:[]),
  ];
  return widths.length?widths.map(width=>`${width}분`).join(' · '):'밀지 않음';
}

const minutes=(value:number)=>`${Math.abs(value).toFixed(1)}분${value<0?' 일찍':value>0?' 늦게':''}`;

export function buildCometEscortMeasurement(raw:unknown):Measurement {
  const data=replay(raw);
  if (!data) throw new Error(T.invalid);
  return {
    cometEscort:data, title:escortRecordName(data), kind:'hypothesis_reconstruction', scenario:MODEL_VERSION, quality:'valid',
    unit:'분', labels:['모르는 채 민 양','재고 나서 민 양','지나는 때'], values:[data.blindMin,data.informedMin,data.finalOffsetMin],
    sourceIds:COMET_ESCORT_SOURCE_IDS,
    summary:`가설 재현 · ${T.outcome[data.outcome]} · 혜성은 ${data.finalOffsetMin===0?'지구와 같은 시각에':`지구보다 ${minutes(data.finalOffsetMin)}`} 지나요.`,
    details:[
      {label:'혜성',value:`지름 ${data.diameterM} m`},
      {label:'무게 재기',value:data.weighed?'측정함':'측정하지 않음'},
      {label:'띠',value:`${data.bandBeforeMin}분 → ${data.bandAfterMin}분`},
      {label:'밀 때 띠',value:pushBand(data)},
      {label:'모르는 채 민 양',value:minutes(data.blindMin)},
      {label:'재고 나서 민 양',value:minutes(data.informedMin)},
      {label:'카드로 민 양',value:minutes(data.cardMin)},
      {label:'지나는 때',value:minutes(data.finalOffsetMin)},
      {label:'결과',value:T.outcome[data.outcome]},
    ],
  };
}

export function cometEscortObservation(raw:unknown,id:string,createdAt=new Date().toISOString()):Observation {
  const measurement=buildCometEscortMeasurement(raw);
  // The mission renders a separate education scene, so its journal world sample
  // describes that fixed scene without pretending it is a flight snapshot.
  const world:Observation['world']={bodyId:'comet',featureId:COMET_ESCORT_FEATURE,ship:[0,0,4],camera:[2,2,7],center:[0,0,0],sun:[10,0,0],surfaceDistance:3,radius:1,time:180,aimed:true,visible:true,available:true,mode:3,region:'교육용 임무 장면',viewKind:'fixed'};
  return {id,createdAt,bodyId:'comet',featureId:COMET_ESCORT_FEATURE,instrument:'gravity',world,settings:{...DEFAULT_SETTINGS,hypothesis:true},measurement,evidenceIds:[...measurement.sourceIds]};
}

export async function saveCometEscort(raw:unknown):Promise<{id:string,persistent:boolean}> {
  const id='comet-escort-'+(globalThis.crypto?.randomUUID?.()??Date.now()+'-'+Math.random().toString(36).slice(2));
  const record=cometEscortObservation(raw,id);
  const {saveObservation}=await import('./journal');
  return {id,...await saveObservation(record)};
}

export function cometEscortEvidence(a:Observation,b:Observation):string|null {
  const first=cometEscortOf(a), second=cometEscortOf(b);
  if (!first||!second) return T.invalid;
  if (first.round!==second.round) return T.sameRound;
  const kinds=[escortRecordKind(first),escortRecordKind(second)];
  if(!kinds.includes('blind')) return T.missingBlind;
  if(!kinds.includes('informed')) return T.missingInformed;
  return null;
}

export function incompleteEscortEvidence(records:readonly Observation[]):string {
  const kinds=records.flatMap(r=>{const data=cometEscortOf(r);return data?[escortRecordKind(data)]:[];});
  return kinds.includes('blind') ? T.missingInformed : T.missingBlind;
}

export function escortMissionRecords(records:readonly Observation[]):Observation[] {
  return records.filter(r=>Boolean(cometEscortOf(r))).sort((a,b)=>(b.createdAt??'').localeCompare(a.createdAt??''));
}

export function suggestedEscortRecords(records:readonly Observation[]):string[]|null {
  const sorted=escortMissionRecords(records);
  for (let i=0;i<sorted.length;i++) {
    for(let j=i+1;j<sorted.length;j++) if(!cometEscortEvidence(sorted[i],sorted[j]))return [sorted[i].id,sorted[j].id];
  }
  return null;
}
