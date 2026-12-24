import { SURFACE_CARDS } from '../surface/cards';
import { marsResult, type MarsRun } from '../surface/core/records';
import { validSurfaceResult } from '../surface/core/instruments/mars';
import { validArrokothEvidence } from '../kuiper-data.js';
import { anyAsteroidBeltOf } from './asteroidBeltComparison';
import { moonPhasesOf } from './earthMoonComparison';
import { marsSeasonsOf } from './marsSeasonsComparison';
import { isMarsSunsetMeasurement } from './marsSunset';
import { moonComparisonMeasurement } from './marsMoons';
import { deimosLightingMeasurement } from './deimosLighting';
import { jupiterMagneticOf } from './jupiterMagneticComparison';
import { anyJupiterSystemOf } from './jupiterSystemComparison';
import { deimosCompletedPhoto } from './deimos-native-capture';
import { phobosPhotoOf } from './phobos-native-capture';
import { validateSurfaceConclusion } from './mars-surface/storage';
import { MISSIONS, missionEvidence, validateMission } from './missions';
import type { MissionConclusion } from './journal';
import type { InstrumentId, MissionId, Observation } from './types';

export const DASHBOARD_KINDS = ['watch', 'measure', 'compare', 'explain'] as const;
export type DashboardKind = typeof DASHBOARD_KINDS[number];
export const DASHBOARD_LABELS: Record<DashboardKind, string> = {
  watch: '보기', measure: '재기', compare: '견주기', explain: '밝히기',
};
export const DASHBOARD_WEIGHTS: Record<DashboardKind, number> = {
  watch: 1, measure: 2, compare: 3, explain: 5,
};
export const DASHBOARD_CROSS_BODY_ID = 'cross-body';
export type DashboardTask = {
  id: string; kind: DashboardKind; bodyId: string; label: string;
  activityId?: string; siteId?: string; surfaceTaskId?: string;
  missionId?: MissionId;
};
export type DashboardCount = { done: number; total: number };
export type DashboardCounts = Record<DashboardKind, DashboardCount>;
export type DashboardProgress = {
  score: number; maxScore: number; counts: DashboardCounts;
  bodies: Record<string, DashboardCounts>; next: DashboardTask[];
  completed: ReadonlySet<string>;
};
type Predicate = (record: Observation) => boolean;
type Rule = { task: DashboardTask; matches: Predicate };

const route = (instrument: InstrumentId, feature: string) => 'dashboard-observe:'+instrument+':'+feature;
const features = (...ids: string[]): Predicate => r => ids.includes(r.featureId ?? '');
const byInstrument = (...ids: InstrumentId[]): Predicate => r => ids.includes(r.instrument);
const plain = (r: Observation) => !r.measurement.solarTime && !r.measurement.moonPhases
  && !r.measurement.marsSunset && !r.measurement.marsSeasons && !r.measurement.marsMoons
  && !r.measurement.deimosLighting && !r.measurement.jupiterMagnetic;
const isWatch = (r: Observation) => !r.measurement.surface && !r.measurement.marsSurface
  && !r.measurement.landing && !r.measurement.probeLanding && !r.measurement.landingDescent && !r.measurement.cometEscort && !(r.bodyId==='moon' && r.world?.region==='mare-tranquillitatis');
function watch(bodyId:string, key:string, label:string, matches:Predicate, activityId?:string, sourceBody=bodyId):Rule {
  return { task:{ id:'watch:'+bodyId+':'+key, kind:'watch', bodyId, label, activityId },
    matches:r => r.bodyId===sourceBody && isWatch(r) && matches(r) };
}

/** 37 fixed topic-level stamps, not 37 individual photographs.
 * Multiple scans of the same topic never increase its stamp.
 * Related demonstrations share a topic (e.g. the five Jupiter-system lessons).
 */
const watchRules: readonly Rule[] = [
  watch('sun','channels','태양 가시광·극자외선 원반 관측',r=>byInstrument('optical','thermal')(r)&&features('visible','euv')(r),route('optical','visible')),
  watch('sun','wind','태양풍 입자 기록',byInstrument('particle'),'sun-recommended'),
  watch('mercury','day-night','수성 낮과 밤의 표면 관측',features('day','night'),'mercury-recommended'),
  watch('venus','radar','금성 구름 아래 산악 단면 A → B',r=>r.featureId==='radar' && !r.measurement.venusProbe,'venus-profile'),
  watch('venus','reverse','금성 구름 아래 산악 단면 B → A',features('radar_reverse'),route('radar','radar_reverse')),
  watch('earth','field','지구 자기장과 자기권 관측',byInstrument('magnetometer'),'earth-recommended'),
  watch('earth','surface','지구 표면·중력 관측',r=>plain(r)&&byInstrument('optical','gravity')(r),route('optical','surface')),
  watch('earth','particles','지구 주변 입자 신호 관측',byInstrument('particle'),route('particle','outside')),
  watch('earth','seasonal-sky','계절에 따라 바뀌는 밤하늘 기록',r=>r.measurement.solarTime?.id==='seasonal-constellations','solar-time:seasonal-constellations'),
  watch('moon','crater','달 충돌구 관측',features('crater','rim_a','rim_b'),route('optical','crater')),
  watch('moon','day-night','달의 낮과 밤·중력 관측',r=>plain(r)&&features('day','night','gravity')(r),route('thermal','night')),
  watch('moon','phases','달의 위상 기록',r=>!!moonPhasesOf(r),'moon-recommended'),
  watch('moon','eclipse','일식이 있는 삭과 없는 삭 관측',r=>r.measurement.solarTime?.id==='eclipse-comparison','solar-time:eclipse-comparison'),
  watch('mars','orbit','화성 표면·중력 관측',r=>plain(r)&&features('spectral','gravity')(r),route('spectrometer','spectral')),
  watch('mars','sunset','화성 푸른 노을 기록',r=>isMarsSunsetMeasurement(r.measurement.marsSunset),'mars-recommended'),
  watch('mars','seasons','화성 계절 기록',r=>!!marsSeasonsOf(r),'mars-seasons'),
  watch('mars','moons','두 화성 위성의 뜨는 방향 기록',r=>r.measurement.marsMoons?.kind==='rise-comparison'&&!!moonComparisonMeasurement(r.measurement.marsMoons),'mars-moons'),
  watch('mars','transit','포보스의 태양 통과 기록',r=>r.measurement.marsMoons?.kind==='solar-transit'&&!!moonComparisonMeasurement(r.measurement.marsMoons),'phobos-transit'),
  watch('mars','lighting','같은 지형, 다른 빛 기록',r=>!!r.measurement.deimosLighting&&!!deimosLightingMeasurement(r.measurement.deimosLighting),'deimos-lighting'),
  watch('mars','same-sol','한 솔 뒤, 같은 현지 시각 기록',r=>r.measurement.marsMoons?.kind==='same-sol-comparison'&&!!moonComparisonMeasurement(r.measurement.marsMoons),'deimos-same-sol'),
  watch('jupiter','storm','목성 대적점 관측',features('great_red_spot'),route('optical','great_red_spot')),
  watch('jupiter','field','목성 자기권·포획 입자 관측',r=>plain(r)&&features('magnetic','radiation')(r),route('particle','radiation')),
  watch('jupiter','aurora','이오의 오로라 발자국 기록',r=>!!jupiterMagneticOf(r),'jupiter-recommended'),
  {task:{id:'watch:jupiter:system',kind:'watch',bodyId:'jupiter',label:'목성계 현상·위성 위치 관측',activityId:'jovian-resonance'},
    matches:r=>isWatch(r) && (r.bodyId==='jupiter-system' && !!anyJupiterSystemOf(r) || r.bodyId==='jupiter' && r.measurement.solarTime?.id==='galilean-positions')},
  watch('io','volcano','이오 화산·주변 지형 관측',features('hotspot','control'),'io-recommended'),
  watch('europa','ice','유로파의 얼음 균열·분출 가설 관측',features('fissure','hypothesis'),'europa-recommended'),
  watch('europa','signal','유로파의 얼음층 신호 관측',features('radar','spectral'),route('radar','radar')),
  watch('saturn','rings','토성 고리 전체 관측',features('ring_overview'),'saturn-recommended'),
  watch('saturn','particles','토성 고리 입자 근접 관측',features('ring_particle'),route('optical','ring_particle')),
  watch('enceladus','plume','엔셀라두스 남극과 분출 관측',features('plume','fissure','control'),'enceladus-recommended'),
  watch('uranus','spectrum','천왕성 대기 관측',features('spectral'),'uranus-recommended'),
  watch('neptune','rings-spectrum','해왕성의 희미한 고리·대기 관측',features('ring_overview','spectral'),'neptune-recommended'),
  watch('titan','watershed','타이탄의 하천과 호수 관측',features('watershed'),'titan-recommended'),
  watch('phobos','stickney','포보스 스틱니 충돌구 촬영',r=>!!phobosPhotoOf(r),'phobos-optical'),
  watch('deimos','limb','화성 가장자리와 데이모스 촬영',r=>!!deimosCompletedPhoto([r]),'deimos-optical'),
  watch('arrokoth','shape','아로코스 모양 촬영',validArrokothEvidence,'kuiper-end'),
  watch('asteroid-belt','belt','소행성대의 세계와 운동 관측',r=>!!anyAsteroidBeltOf(r),'belt-map'),
];

const numericTasks: ReadonlySet<string> = new Set(['fall','delay','hop','flight','bump','descent','environment']);
function recordedSurfaceTask(r:Observation, bodyId:string, siteId:string, taskId:string):boolean {
  if (r.bodyId!==bodyId) return false;
  if (siteId==='jezero-classroom') {
    const result=marsResult(r.measurement);
    return !!result && r.measurement.scenario==='jezero-surface-v1' &&
      ({photo:'opticalPhoto',spectra:'rockPair',radar:'radarLine'} as Record<string,string>)[taskId]===result.kind
      && validSurfaceResult(result,r.photo,true);
  }
  const data=r.measurement.surface;
  if (!data || data.format!=='experiment' || data.schema!==2 || data.bodyId!==bodyId
    || data.siteId!==siteId || !data.runId || !data.mapId || !Number.isInteger(data.mapVersion) || data.mapVersion<=0 || r.measurement.scenario!=='surface-v2'
    || data.result?.taskId!==taskId || data.result.kind!==taskId || !data.result.summary) return false;
  if (taskId==='photo') return !!r.photo?.size;
  // The application marks escaped dust as an explicit experiment result too.
  if (taskId==='dust') return data.result.value===undefined || Number.isFinite(data.result.value);
  if (numericTasks.has(taskId)) return typeof data.result.value==='number' && Number.isFinite(data.result.value) && data.result.value>=0;
  return true;
}

/** 60 guided tasks come from the live site catalog, including gas-giant descent
 * and both Mars sites. A further 3 are the existing lunar landing lesson.
 */
const surfaceRules: readonly Rule[] = SURFACE_CARDS.flatMap(card=>card.sites.flatMap(site=>site.tasks.map((taskId,index):Rule=>{
  const activityId=card.bodyId==='mars' && site.id!=='jezero-classroom'?'surface-mars-lab':'surface-'+card.bodyId;
  return {task:{id:'measure:'+card.bodyId+':'+site.id+':'+taskId,kind:'measure',bodyId:card.bodyId,
    label:site.taskLabels[index],activityId,siteId:site.id,surfaceTaskId:taskId},
    matches:r=>recordedSurfaceTask(r,card.bodyId,site.id,taskId)};
})));
function landing(body:Observation) {
  return body.bodyId==='moon' && body.measurement.scenario==='lunar-landing-v1' && !!body.measurement.landing
    && ['soft','rough'].includes(body.measurement.landing.result) && Number.isFinite(body.measurement.landing.speed)
    && body.measurement.landing.speed>=0;
}
const landingRules:readonly Rule[] = [
  {task:{id:'measure:moon:landing',kind:'measure',bodyId:'moon',label:'고요의 바다 착륙 기록',activityId:'moon-landing'},matches:landing},
  {task:{id:'measure:moon:landing-photo',kind:'measure',bodyId:'moon',label:'달 착륙지 풍경 촬영',activityId:'moon-landing'},matches:r=>landing(r)&&!!r.photo?.size},
  {task:{id:'measure:moon:landing-drop',kind:'measure',bodyId:'moon',label:'달 착륙지 중력 낙하 실험',activityId:'moon-landing'},
    matches:r=>r.bodyId==='moon'&&r.world?.region==='mare-tranquillitatis'&&r.instrument==='gravity'&&!!r.measurement.experiment
      && r.measurement.experiment.height>0&&Number.isFinite(r.measurement.experiment.dropTime)&&r.measurement.experiment.dropTime>0},
];

const missionBodies:Partial<Record<MissionId,string>> = {
  'comet-measure-first':'comet',
  'arrokoth-shape':'arrokoth',rings:'saturn',magnetosphere:'earth',io:'io',ice:'europa',gravity:'moon',
  'earth-inclination':'earth','earth-pressure':'earth','titan-cycle':'titan','jupiter-io-footprint':'jupiter',
  'moon-phases':'moon','mars-seasons':'mars','venus-three-layers':'venus',
  'belt-crossing':'asteroid-belt','kirkwood-gap':'asteroid-belt','vesta-meteorite':'asteroid-belt',
  'jupiter-trojans':'asteroid-belt','dimorphos-deflection':'asteroid-belt',
  'laplace-resonance':'jupiter','light-travel-time':'jupiter','jupiter-cloud-day':'jupiter','jupiter-oblate':'jupiter','jupiter-ring-glow':'jupiter',
  'seasonal-constellations':'earth','eclipse-comparison':'moon','galilean-positions':'jupiter',
};
const missionTasks = MISSIONS.flatMap((m):DashboardTask[] => (['compare','explain'] as const).map(kind=>({
  id:kind+':'+m.id,kind,missionId:m.id,bodyId:missionBodies[m.id]??DASHBOARD_CROSS_BODY_ID,label:m.title,
})));
const JEZERO_EXPLANATION:DashboardTask={id:'explain:jezero',kind:'explain',bodyId:'mars',
  label:'예제로 탐구 설명 기록',activityId:'surface-mars',siteId:'jezero-classroom'};
const evidenceRules = [...watchRules,...surfaceRules,...landingRules];
export const DASHBOARD_TASKS:readonly DashboardTask[] = [...evidenceRules.map(rule=>rule.task),...missionTasks,JEZERO_EXPLANATION];

function emptyCounts():DashboardCounts {
  return {watch:{done:0,total:0},measure:{done:0,total:0},compare:{done:0,total:0},explain:{done:0,total:0}};
}
function suggestions(done:ReadonlySet<string>,bodies:Record<string,DashboardCounts>) {
  const missing = DASHBOARD_TASKS.filter(task=>!done.has(task.id));
  const active = (id:string) => DASHBOARD_KINDS.reduce((sum,kind)=>sum+(bodies[id]?.[kind].done??0),0);
  const byPriority=(a:DashboardTask,b:DashboardTask)=>active(b.bodyId)-active(a.bodyId)
    || (a.bodyId==='moon'?-1:0)-(b.bodyId==='moon'?-1:0);
  const next:DashboardTask[]=[];
  // An already submitted, evidence-valid comparison is the most actionable unfinished task.
  const explain=missing.find(t=>t.kind==='explain'&&t.missionId&&done.has('compare:'+t.missionId));
  if(explain)next.push(explain);
  for(const kind of ['watch','measure','compare','explain'] as const){
    if(next.length>=3)break;
    const candidate=missing.filter(t=>t.kind===kind&&!next.includes(t)).sort(byPriority)[0];
    if(candidate)next.push(candidate);
  }
  // Near completion, more than one outstanding task may belong to the same kind.
  for(const task of missing.sort(byPriority)) {
    if(next.length>=3)break;
    if(!next.includes(task))next.push(task);
  }
  return next;
}
function summarize(completedIds:ReadonlySet<string>):DashboardProgress {
  const counts=emptyCounts(),bodies:Record<string,DashboardCounts>={},completed=new Set<string>();
  let score=0,maxScore=0;
  for(const task of DASHBOARD_TASKS){
    const kind=task.kind,weight=DASHBOARD_WEIGHTS[kind];
    const local=(bodies[task.bodyId]??=emptyCounts())[kind];
    counts[kind].total++;local.total++;maxScore+=weight;
    if(completedIds.has(task.id)){completed.add(task.id);counts[kind].done++;local.done++;score+=weight;}
  }
  return {score,maxScore,counts,bodies,completed,next:suggestions(completed,bodies)};
}
function readableRecord(r:Observation) {
  return !!r?.id && typeof r.bodyId==='string' && !!r.measurement && typeof r.measurement.scenario==='string'
    && !!r.measurement.scenario && !r.measurement.scenario.includes('unavailable')
    && r.measurement.quality!=='missing' && r.measurement.quality!=='saturated';
}
function safe<T>(fn:()=>T):T|undefined {
  try { return fn(); } catch { return undefined; }
}

/** Read-only derivation: no new IndexedDB store, localStorage, or journal writes. */
export function computeDashboard(records:readonly Observation[],conclusions:readonly MissionConclusion[],runs:readonly MarsRun[]=[]):DashboardProgress {
  const clean=records.filter(readableRecord);
  const byId=new Map(clean.map(r=>[r.id,r]));
  const done=new Set<string>();
  for(const rule of evidenceRules) if(clean.some(r=>safe(()=>rule.matches(r))))done.add(rule.task.id);
  const missions=new Map(MISSIONS.map(m=>[m.id,m]));
  for(const row of conclusions){
    const mission=row&&missions.get(row.id);
    if(!mission||!Array.isArray(row.recordIds)||typeof row.explanation!=='string'||!row.explanation.trim()
      ||!Number.isInteger(row.answer)||row.answer<0||row.answer>=mission.options.length)continue;
    const evidence=row.recordIds.map(id=>byId.get(id));
    if(evidence.some(r=>!r))continue;
    const pair=evidence as Observation[];
    if(!safe(()=>missionEvidence(row.id,pair).ok))continue;
    done.add('compare:'+row.id);
    if(row.completed===true&&safe(()=>validateMission(row.id,pair,row.answer).ok))done.add('explain:'+row.id);
  }
  if(runs.some(run=>run?.conclusion&&safe(()=>validateSurfaceConclusion(run.conclusion!,clean,run).ok)))done.add(JEZERO_EXPLANATION.id);
  return summarize(done);
}

// A fictional lunar lesson: 3 orbital topics, landing and 2 surface tasks,
// one attempted comparison. Demonstration uses only task IDs, never real rows.
export const DASHBOARD_DEMO_COMPLETED:ReadonlySet<string> = new Set([
  'watch:moon:crater','watch:moon:phases','watch:moon:eclipse','measure:moon:landing',
  'measure:moon:apollo11:photo','measure:moon:apollo11:dust','compare:moon-phases',
]);
export function previewDashboard(completed:ReadonlySet<string>=DASHBOARD_DEMO_COMPLETED):DashboardProgress {
  return summarize(completed);
}
