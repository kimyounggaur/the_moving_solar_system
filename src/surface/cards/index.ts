import regions from './regional.json' with { type: 'json' };
import type {SurfaceBodyCard, SurfaceSite, VehicleKind, LandingData} from './types.ts';
import {MARS_CARD} from './mars/index.ts';
import {MOON_CARD} from './moon/index.ts';
import {hashString} from '../core/random.ts';
export {MARS_CARD, MOON_CARD};
export * from './types.ts';

type Air = NonNullable<SurfaceBodyCard['atmosphere']>;
function air(label:string, pressureBar:number, densityKgM3:number, grainTerminalMs:number, top:string, horizon:string, fogDensity:number):Air {
  return {label,pressureBar,densityKgM3,grainTerminalMs,sky:{top,horizon,fogDensity}};
}

type SiteOptions = {
  id:string; name:string; place:string; colors:[string,string,string];
  gmKm:number; radiusKm:number; au:number; dayHours:number; delaySeconds:number;
  families:VehicleKind[]; tasks?:SurfaceSite['tasks']; labels?:SurfaceSite['taskLabels'];
  atmosphere?:Air; visited?:boolean; coords?:[number,number]; skyFeature?:SurfaceSite['skyFeature'];
  sourceId:string; history?:string; year?:number; note:string; siteId?:string; landing?:LandingData;
};
function card(o:SiteOptions):SurfaceBodyCard {
  const {id,name,place,families,atmosphere,sourceId,note} = o;
  const [base,dark,light] = o.colors;
  const isProbe = families[0] === 'probe', isLander = families[0] === 'lander';
  const region = Object.hasOwn(regions,id) ? regions[id as keyof typeof regions] : undefined;
  const siteId = o.siteId ?? id + (isProbe ? '-clouds' : '-field');
  const tasks = o.tasks ?? (isProbe ? ['descent','environment','delay'] : isLander ? ['photo','sample','environment'] : ['photo','dust','delay']);
  const taskLabels = o.labels ?? (isProbe
    ? ['구름 아래로 강하','대기 압력 측정','명령 지연 확인']
    : isLander ? ['착륙지 파노라마 촬영','표면 시료 분석','주변 환경 측정']
      : ['지형 촬영','흙이 날아간 거리 재기','명령 지연 확인']);
  const unvisited = isProbe ? '대기에 직접 들어간 탐사정이 없는 곳이에요.' : '아직 아무도 내려앉지 않은 곳이에요.';
  return {
    bodyId:id, name, shortName:name, gmM3s2:o.gmKm*1e9, radiusM:o.radiusKm*1000,
    atmosphere:atmosphere ?? null, sunDistanceAu:o.au, solarDayHours:o.dayHours, delaySeconds:o.delaySeconds,
    power:o.au <= 1.6 && id !== 'venus' ? 'solar' : 'rtg', families,
    sites:[{
      id:siteId, name:place, mapId:siteId, mapVersion:1,
      label:isProbe ? '단단한 땅이 없는 행성의 대기 강하 모형' : name+'의 '+place+' 주변을 표현한 교육용 지형',
      latDeg:region?.latDeg ?? o.coords?.[0] ?? null, lonDeg:region?.lonDeg ?? o.coords?.[1] ?? null,
      assumed:!o.coords, visited:!!o.visited,
      sun:{azimuthDeg:120,altitudeDeg:23}, skyFeature:o.skyFeature,
      terrain:region ? {kind:'dem+detail',patch:region.patch,cellM:region.cellM,cellXM:region.cellXM,
        datum:region.datum,sha256:region.sha256,detail:'regional'} : {kind:'recipe',recipe:isProbe ? 'atmosphere' : id, seed:hashString(siteId),sizeM:[240,200]},
      spawn:{x:0,z:0,headingDeg:0}, tasks, taskLabels,
    }],
    realMissions:o.history ? [{year:o.year ?? null,text:o.history,sourceId}] : [],
    landing:o.landing,
    notes:o.visited ? [note] : [unvisited,note],
    sourceIds:[...new Set(['jpl-parameters','jpl-gm','jpl-satellites',sourceId,...(o.landing?.record?[o.landing.record.sourceId]:[]),...(region?[region.sourceId]:[])])],
    ground:{base,dark,light}, exposure:1,
    text:{briefTitle:name+' · '+place,description:note,duration:'약 5~8분',start:name+' 탐사 시작'},
  };
}
function marsInSky(distanceKm:number): SurfaceSite['skyFeature'] {
  return {name:'화성', azimuthDeg:12, altitudeDeg:38, diameterDeg:2*Math.asin(3389.5/distanceKm)*180/Math.PI};
}

// The 19 named worlds provide 20 destinations, including the original
// Jezero lesson and a separate experiment field on the surveyed Mars map.
export const SURFACE_CARDS: readonly SurfaceBodyCard[] = [
  card({
    id:'earth',name:'지구',place:'탐사선 시험장',siteId:'earth-test',visited:true,
    gmKm:398600.44,radiusKm:6371,au:1,dayHours:24,delaySeconds:0,
    colors:['#998766','#625744','#d4c799'],atmosphere:air('지구 표준 대기',1.01325,1.225,7.8,'#396fc1','#cde7ff',.003),
    families:['wheeled','rotor','hopper'],tasks:['fall','dust','flight'],labels:['공의 낙하 시간 재기','흙이 날아간 거리 재기','회전익으로 이륙'],
    sourceId:'nssdc-earth',note:'지구의 중력과 공기를 다른 천체와 비교할 수 있는 가상의 시험장이에요.',
  }),
  card({
    id:'mercury',name:'수성',place:'충돌구 평원',gmKm:22031.86855,radiusKm:2439.4,au:.387,dayHours:175.9*24,delaySeconds:678,
    colors:['#878076','#4e473f','#c8bdac'],families:['wheeled'],sourceId:'mercury-facts',
    history:'메신저가 궤도에서 수성의 지형을 관측했어요.',note:'공기의 효과가 거의 없어요. 태양이 천천히 지는 평원을 가정했어요.',
  }),
  card({
    id:'venus',name:'금성',place:'베네라 13호 착륙지',siteId:'venera13',coords:[-7.5,303],visited:true,
    gmKm:324858.592,radiusKm:6051.8,au:.723,dayHours:116.8*24,delaySeconds:248,
    colors:['#a66634','#653522','#edb965'],atmosphere:air('고온·고압의 이산화탄소 대기',92,65.2,1.1,'#944817','#e9a23f',.018),
    families:['lander'],labels:['판처럼 깨진 돌 촬영','시료 분석','지표 환경 관측'],sourceId:'venus-venera',
    history:'베네라 13호가 지표에서 약 127분간 신호를 보냈어요.',year:1982,note:'착륙선의 작동 시간은 베네라 13호의 기록을 참고한 수업용 시계예요.',
  }),
  MOON_CARD, MARS_CARD,
  card({
    id:'phobos',name:'포보스',place:'홈줄 지대',gmKm:.0007087,radiusKm:11.08,au:1.524,dayHours:7.65,delaySeconds:544,
    colors:['#80716b','#413833','#b2a597'],families:['hopper','wheeled'],skyFeature:marsInSky(9376),sourceId:'phobos-nasa',
    tasks:['photo','hop','delay'],labels:['홈줄과 화성 촬영','도약으로 중력 비교','명령 지연 확인'],
    note:'불규칙한 모양 때문에 실제 중력은 위치마다 달라요. 여기서는 구형의 평균값을 써요.',
  }),
  card({
    id:'deimos',name:'데이모스',place:'완만한 평원',gmKm:.0000962,radiusKm:6.27,au:1.524,dayHours:30.35,delaySeconds:544,
    colors:['#8a7767','#403531','#c3af9b'],families:['hopper','wheeled'],skyFeature:marsInSky(23463),sourceId:'deimos-nasa',
    tasks:['photo','hop','delay'],labels:['평원 촬영','낮은 중력에서 도약','명령 지연 확인'],
    note:'구형 근사값으로 계산해요. 작고 불규칙한 실제 위성에서는 위치에 따라 중력이 달라요.',
  }),
  card({
    id:'io',name:'이오',place:'용암 평원',gmKm:5959.91547,radiusKm:1821.49,au:5.204,dayHours:42.48,delaySeconds:2436,
    colors:['#d8a431','#763826','#ffec8c'],families:['lander'],sourceId:'io-jiram',
    history:'주노가 적외선으로 뜨거운 곳을 찾았어요.',note:'화산 근처를 가정했어요. 남은 시간은 교육용 시계예요.',
  }),
  card({
    id:'europa',name:'유로파',place:'퓌일 충돌구 둘레',gmKm:3202.7121,radiusKm:1560.8,au:5.204,dayHours:85.3,delaySeconds:2436,
    colors:['#c7d7da','#78584a','#ecfcff'],families:['lander'],sourceId:'europa-reason',
    labels:['얼음 균열 촬영','얼음 시료 분석','표면 환경 측정'],note:'표면 얼음의 갈라진 선을 표현했어요. 얼음 아래 환경은 가설이며 남은 시간은 교육용이에요.',
  }),
  card({
    id:'ganymede',name:'가니메데',place:'얼음 홈 지대',gmKm:9887.83275,radiusKm:2631.2,au:5.204,dayHours:172,delaySeconds:2436,
    colors:['#948e80','#514c44','#dfddd2'],families:['wheeled'],sourceId:'habitable-zone-ocean-worlds',
    note:'어두운 지형과 밝은 홈 지대가 맞닿은 자리를 가정했어요.',
  }),
  card({
    id:'callisto',name:'칼리스토',place:'오래된 충돌구 평원',gmKm:7179.2834,radiusKm:2410.3,au:5.204,dayHours:402.1,delaySeconds:2436,
    colors:['#786961','#413937','#c7bfb4'],families:['wheeled'],sourceId:'habitable-zone-callisto',
    note:'충돌구가 많은 평원을 가정했어요. 밝은 얼음과 어두운 지면을 살펴보세요.',
  }),
  card({
    // Revised trajectory (EGU2015-162-2), 192.335° W converted to east longitude.
    id:'titan',name:'타이탄',place:'하위헌스 자갈밭',siteId:'huygens',coords:[-10.573,167.665],visited:true,
    gmKm:8978.1371,radiusKm:2574.76,au:9.58,dayHours:16*24,delaySeconds:4500,
    colors:['#ab6a34','#624020','#f5c584'],atmosphere:air('짙은 질소 대기와 메테인',1.47,5.14,.84,'#a56620','#e5aa53',.025),
    families:['rotor','wheeled','hopper'],tasks:['photo','spectra','flight'],labels:['둥근 자갈 촬영','모래와 얼음 분광 비교','상공 비행과 고도 측정'],sourceId:'titan-huygens-pebbles',
    landing:{entryMs:18000/3.6,record:{mission:'하위헌스',year:2005,sourceId:'titan-huygens-descent',lines:[
      '3분 만에 시속 18,000 km에서 1,400 km로 줄었어요.',
      '너무 느려서, 고도 약 120 km에서 작은 낙하산으로 바꿨어요.',
      '2시간 27분 동안 내려와 시속 약 18 km로 닿았어요.',
    ]}},
    history:'하위헌스가 둥근 자갈이 보이는 땅에 내렸어요.',year:2005,note:'짙은 연무로 지표에는 햇빛이 조금만 닿아요. 드래곤플라이처럼 회전익으로 이동하는 실험이에요.',
  }),
  card({
    id:'enceladus',name:'엔셀라두스',place:'남극 줄무늬 지대',gmKm:7.2103,radiusKm:252.1,au:9.58,dayHours:32.89,delaySeconds:4500,
    colors:['#bddeed','#568090','#f1faff'],families:['lander'],sourceId:'enceladus-cassini',
    history:'카시니가 남극의 분출을 관측했어요.',note:'남극 균열 근처를 가정했어요. 작동 시간은 교육용 시계예요.',
  }),
  card({
    id:'pluto',name:'명왕성',place:'얼음 평원',gmKm:869.6,radiusKm:1188.3,au:39.48,dayHours:153.3,delaySeconds:18120,
    colors:['#b78d74','#644d41','#eed9c6'],families:['wheeled'],sourceId:'jpl-parameters',
    note:'뉴허라이즌스가 관측한 반구의 가상 평원이에요. 매우 희박한 대기의 저항은 생략했어요.',
  }),
  card({
    id:'charon',name:'카론',place:'적도 부근의 평원',gmKm:105.88,radiusKm:606,au:39.48,dayHours:153.3,delaySeconds:18120,
    colors:['#888491','#483f4a','#d2cdce'],families:['wheeled'],sourceId:'jpl-satellites',
    note:'뉴허라이즌스가 관측한 반구에 착륙한 상황을 가정했어요.',
  }),
  ...([
    ['jupiter','목성',126686531.9,69911,5.204,9.93,2436,.16,'#745b4b','#f4c998','nssdc-jupiter'],
    ['saturn','토성',37931206.2,58232,9.58,10.7,4500,.19,'#8d7a54','#f5dd9b','habitable-zone-planet-facts'],
    ['uranus','천왕성',5793951.3,25362,19.2,17.24,9240,.42,'#438992','#b7e6e4','ice-giants'],
    ['neptune','해왕성',6835099.5,24622,30.07,16.1,14820,.45,'#254393','#7db8f6','neptune-facts'],
  ] as const).map(([id,name,gmKm,radiusKm,au,dayHours,delaySeconds,density,top,horizon,sourceId])=>card({
    id,name,gmKm,radiusKm,au,dayHours,delaySeconds,sourceId,place:'구름층 진입점',
    families:['probe'],visited:id==='jupiter',colors:[top,top,horizon],
    atmosphere:air('수소와 헬륨 주성분 · 1 bar 기준',1,density,0,top,horizon,.02),
    history:id==='jupiter' ? '갈릴레오 탐사정이 목성 대기에서 약 58분간 자료를 보냈어요.' : undefined,
    year:id==='jupiter' ? 1995 : undefined,
    landing:id==='jupiter'?{entryMs:47400,record:{mission:'갈릴레오 탐사정',year:1995,sourceId:'galileo-probe-entry',peakG:228,lines:[
      '1 bar 위 약 450 km에서 초속 약 47 km로 들어갔어요.',
      '약 1분 뒤 몸무게의 228배나 되는 힘을 견뎠어요.',
      '낙하산을 펴고 8초 뒤 열 방패를 떼어 냈어요.',
      '58분 동안 자료를 보냈어요.',
    ]}}:undefined,
    note:'단단한 지표가 없어요. 압력 1 bar에서 시작해 내려가며 공기의 밀도가 변하는 과정을 모형으로 관찰해요.',
  })),
];

export function getSurfaceCard(bodyId:string) {
  return SURFACE_CARDS.find(card=>card.bodyId===bodyId);
}
export function findSurfaceSite(bodyId:string, siteId?:string) {
  const card = getSurfaceCard(bodyId);
  return siteId === undefined ? card?.sites[0] : card?.sites.find(site=>site.id===siteId);
}
