import type { SurfaceBodyCard } from '../types';

// Synchronous rotation approximation without the Moon's libration.
const lat = .67416, lon = 23.47314, rad = Math.PI/180;
export const MOON_CARD: SurfaceBodyCard = {
  bodyId:'moon', name:'달', shortName:'달', gmM3s2: 4.9028e12, radiusM: 1737400,
  atmosphere:null, sunDistanceAu:1, solarDayHours:29.5*24, delaySeconds:1.4, power:'solar',
  families:['wheeled','hopper'],
  sites:[{
    id:'apollo11', mapId:'apollo11', mapVersion:1, name:'고요의 바다 · 아폴로 11호',
    label:'고요의 바다에 있는 아폴로 11호 착륙지 주변의 LROC 고도 자료와 교육용 암석',
    latDeg:lat, lonDeg:lon, assumed:false, visited:true, sun:{azimuthDeg:90, altitudeDeg:10.8},
    skyFeature:{
      name:'지구', azimuthDeg:270-Math.atan2(Math.sin(lat*rad)*Math.cos(lon*rad),Math.sin(lon*rad))/rad,
      altitudeDeg: Math.asin(Math.cos(lat*rad)*Math.cos(lon*rad))/rad,
      diameterDeg: 2*Math.asin(6371000/384400000)/rad,
    },
    terrain:{
      kind:'dem+detail', patch:'moon/apollo11-v1', cellM:2, datum:'Moon 1737400 m', detail:'mare-microcraters',
      sha256:'918d4dd65d5b97542e1a6bf3fd03b776772073c70c8124ca70a2fcbb2cb8520c',
    },
    spawn:{x:0,z:0,headingDeg:0},
    tasks:['photo','spectra','dust'], taskLabels:['충돌구 가장자리의 돌 촬영','바다와 고지 흙의 분광 비교','진공에서 흙이 날아간 거리 재기'],
  }],
  realMissions:[
    {year:1969,text:'아폴로 11호가 고요의 바다에 내렸어요.',sourceId:'apollo-landing-sites'},
    {year:1970,text:'루노호트 1호가 달 위를 달렸어요.',sourceId:'moon-facts'},
    {year:1971,text:'아폴로 15호의 우주인이 월면차를 몰았어요.',sourceId:'apollo-landing-sites'},
    {year:2019,text:'위투 2호가 달 뒷면을 탐사했어요.',sourceId:'moon-facts'},
  ],
  notes:['달의 바다는 물이 아닌 어두운 현무암 평원이에요. 작은 충돌구와 돌은 모형이에요.'],
  sourceIds:['jpl-satellites','apollo-landing-sites','moon-facts','surface-apollo11-lroc'],
  ground:{base:'#8b8e94', dark:'#53555d', light:'#dad7cc'}, exposure:1,
  text:{briefTitle:'고요의 바다에서 지구를 찾아요', description:'회색 평원을 달리며 돌과 흙이 어떻게 다른지 살펴보세요.', duration:'약 6~8분',start:'달 탐사 시작'},
};
