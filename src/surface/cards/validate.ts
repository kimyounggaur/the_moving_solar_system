import { TASK_LABELS, VEHICLE_LABELS, type SurfaceBodyCard, type SurfaceSite } from './types';

export function validateCards(
  cards:readonly SurfaceBodyCard[],
  sources:Readonly<Record<string,unknown>>,
  verifyPatch?:(site:SurfaceSite)=>void,
) {
  const bodies=new Set<string>(), maps=new Set<string>();
  for(const card of cards) {
    const fail=(reason:string):never=>{ throw new Error(card.bodyId+' · '+reason); };
    if(!card.bodyId || bodies.has(card.bodyId))fail('천체 이름이 없거나 중복됩니다.');
    bodies.add(card.bodyId);
    if(![card.gmM3s2,card.radiusM,card.sunDistanceAu,card.solarDayHours].every(v=>Number.isFinite(v)&&v>0))
      fail('천체 상수 오류');
    if(!card.families.length||card.families.some(v=>!Object.hasOwn(VEHICLE_LABELS,v)))fail('탐사선 종류 오류');
    if(card.families.some(v=>v==='rotor'||v==='probe') && !(card.atmosphere && card.atmosphere.densityKgM3>0))
      fail('공기 없는 곳에는 회전익과 대기 탐사정을 쓸 수 없습니다.');
    if(!card.sourceIds.length || [...card.sourceIds,...card.realMissions.map(m=>m.sourceId)].some(id=>!Object.hasOwn(sources,id)))
      fail('출처 목록에 없는 자료입니다.');
    if(!card.sites.length)fail('착륙지가 없습니다.');
    for(const site of card.sites) {
      if(!site.label.trim()||!site.id||!site.mapId||maps.has(site.mapId))fail('착륙지 이름 또는 지도 오류');
      maps.add(site.mapId);
      if(!site.assumed && (site.latDeg===null||site.lonDeg===null||!Number.isFinite(site.latDeg)||!Number.isFinite(site.lonDeg)
        ||Math.abs(site.latDeg)>90||Math.abs(site.lonDeg)>360))fail('실제 착륙지 좌표 오류');
      if(!site.visited && !card.notes.some(n=>n.includes('내려앉지') || n.includes('탐사정이 없는')))fail('미착륙 안내가 없습니다.');
      if(site.tasks.length!==3 || new Set(site.tasks).size!==3 || site.tasks.some(id=>!Object.hasOwn(TASK_LABELS,id)) ||
        site.taskLabels.length!==3 || site.taskLabels.some(label=>!label.trim()))fail('현장 과제 오류');
      const spec=site.terrain;
      if(spec.kind!=='recipe'){
        if(!/^[a-z0-9-]+\/[a-z0-9-]+$/.test(spec.patch)||!/^[\da-f]{64}$/.test(spec.sha256))fail('고도 자료 식별 오류');
        verifyPatch?.(site);
      }
    }
  }
}
