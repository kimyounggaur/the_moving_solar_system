// One host, one active detail. Additional experiments load on demand. The
// earth, eclipse and Jupiter routes share the same switchable detail panel.
const loadWorld = async () => (await import('./real-orbits/earth-moon-panel.js')).createEarthMoonPanel;
export const experiments = [
  {id:'earth-moon', key:'world', label:'지구와 달', description:'서울의 낮과 밤, 달까지의 거리, 일식과 월식', load:loadWorld},
  {id:'light', key:'light', label:'햇빛 보내기', description:'태양에서 여덟 행성까지 빛이 가는 시간'},
  {id:'seasonal-constellations', key:'stars', label:'계절 별자리', description:'세 달 간격으로 낮과 밤의 두 방향을 비교해요.',
    load:async () => (await import('./sky-season-lesson.js')).createStarsPanel},
  {id:'eclipse', key:'world', label:'왜 매달 일식이 없을까', description:'2027년의 삭을 두 번 관측하고 비교해요.', load:loadWorld},
  {id:'jupiter', key:'world', label:'목성 위성', description:'하루 뒤 갈릴레이 위성 네 개의 배치를 비교해요.', load:loadWorld},
];
