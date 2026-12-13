import { dateJD } from '../../src/real-orbits/calendar.js';
import { features, des, request } from './requests.mjs';

// Fixed reference list from the lesson plan. The refresh report nominates
// additional objects near perihelion; review names and stories before adding.
const korean = {
  '1P':'핼리', '2P':'엥케', '3I':'아틀라스', 'C/1995 O1':'헤일–밥', 'C/2026 W1':'쑨–가오',
  '67P':'추류모프–게라시멘코', 'C/2014 UN271':'베르나르디넬리–번스타인', 'C/2024 G3':'아틀라스',
  '2I':'보리소프', '9P':'템펠 1', '10P':'템펠 2', '12P':'폰스–브룩스', '13P':'올베르스',
  '19P':'보렐리', '21P':'자코비니–치너', '29P':'슈바스만–바흐만 1', '46P':'비르타넨',
  '55P':'템펠–터틀', '81P':'빌트 2', '96P':'맥홀츠 1', '103P':'하틀리 2', '109P':'스위프트–터틀',
  'C/1996 B2':'햐쿠타케', 'C/2017 K2':'판스타스', 'C/2020 F3':'네오와이즈', 'C/2022 E3':'ZTF',
  'C/2023 A3':'쯔진산–아틀라스', 'C/2025 A6':'레몬', 'C/2025 R2':'SWAN',
  'C/2026 A2':'복', 'C/2026 P3':'SWAN',
};
const stories = {
  '1P':'약 76년마다 돌아오는 혜성이에요. 1986년에 태양 가까이를 지나 해왕성 궤도 너머까지 갔어요.',
  '2P':'약 3.3년마다 돌아와요. 짧은 기간에도 여러 차례 태양 가까이를 지나는 모습을 볼 수 있어요.',
  '3I':'태양계 밖에서 날아온 성간 혜성이에요. 2025년 10월 말에 태양 가까이를 지나갔어요.',
  '2I':'2019년에 태양 가까이를 지나간 성간 혜성이에요. 태양 주위를 되풀이해 돌지 않아요.',
  'C/1995 O1':'1997년의 큰 혜성이에요. 그해 봄을 골라 태양과 얼마나 가까워졌는지 살펴보세요.',
  'C/2026 W1':'2026년 12월에 지구 궤도보다 태양에 더 가까이 접근했어요.',
  '67P':'유럽우주국의 로제타 탐사선이 약 2년 동안 곁에서 관측했어요.',
  'C/2014 UN271':'태양에 가장 가까워져도 토성의 평균 궤도보다 더 바깥에 있어요.',
  'C/2024 G3':'2025년 1월에 태양 가까이를 지난 뒤 핵이 부서졌어요. 그 전의 모습만 지도에 표시해요.',
  '9P':'딥 임팩트 탐사선이 충돌 실험으로 혜성 내부 물질을 조사했어요.',
  '81P':'스타더스트 탐사선이 이 혜성의 먼지를 모아 지구로 가져왔어요.',
  '10P':'2026년 여름, 이 혜성이 가장 가까이 간 곳은 지구와 화성의 평균 궤도 사이였어요.',
  '12P':'태양계의 행성들이 도는 평면에 비해 궤도가 약 74도 기울어져 있어요.',
  '13P':'2024년 여름에 태양 가까이를 지났어요. 같은 해 봄의 폰스–브룩스와 비교해 보세요.',
  '19P':'2026년의 궤도를 옆에서 보면 지구 궤도와 약 29도 기울어져 있어요.',
  '21P':'2025년 3월에 태양에 가장 가까이 갔을 때 거리는 약 1 AU였어요.',
  '29P':'목성 궤도 바깥을 돌아요. 궤도가 거의 원이라 태양과의 거리 변화가 작아요.',
  '46P':'2018년과 2024년을 번갈아 보세요. 한 바퀴를 돈 뒤 어느 방향으로 접근할까요?',
  '55P':'행성들과 반대 방향으로 돌아요. 같은 방향으로 도는 핼리와 궤도를 비교해 보세요.',
  '96P':'2028년 5월 무렵에 수성의 평균 궤도보다도 안쪽으로 들어와요.',
  '103P':'2023년 가을을 골라 보세요. 태양과의 거리가 1 AU 가까이로 줄어들어요.',
  '109P':'1992년 말에 태양 곁을 지났어요. 2070년까지 한 바퀴를 다 돌지 못해요.',
  'C/1996 B2':'1996년 봄에 태양 가까이를 지났어요. 근일점은 수성의 평균 궤도 안쪽이에요.',
  'C/2017 K2':'행성들의 궤도면을 거의 수직으로 지나가요. 시점을 돌려 살펴보세요.',
  'C/2020 F3':'2020년 여름, 태양에서 약 0.29 AU 떨어진 곳까지 다가갔어요.',
  'C/2022 E3':'2023년 1월에 태양 가까이를 지났을 때 거리는 약 1.1 AU였어요.',
  'C/2023 A3':'2024년 9월 근일점에서 태양까지의 거리는 수성의 평균 궤도 반지름과 비슷했어요.',
  'C/2025 A6':'2025년 11월에 태양에서 약 0.53 AU까지 다가왔어요.',
  'C/2025 R2':'2025년 9월에 태양을 지난 길이 행성들의 궤도면과 거의 나란해요.',
  'C/2026 A2':'2026년 12월에 화성의 평균 궤도보다 멀리서 태양 곁을 지나가요.',
  'C/2026 P3':'2026년 9월 초에 수성의 평균 궤도 안쪽까지 들어왔어요.',
};
const heads = new Set(['1P','2P','67P','3I','C/2026 W1','C/2014 UN271']);
const gone = new Map([['C/2024 G3',{
  jd: dateJD('2025-01-19'), label:'2025년 1월에 부서짐',
  note:'1월 18~19일 무렵 핵이 부서졌어요. 이후의 궤도만으로 온전한 혜성의 위치를 말할 수 없어요.',
}]]);
const fields = 'full_name,pdes,spkid,class,epoch,q,e,i,om,w,tp,last_obs';
export function unpackCatalog(body) {
  if (body.signature?.version !== '1.0' || body.fields?.join(',') !== fields ||
      !body.data?.length || body.data.length !== Number(body.count)) throw new Error('Check SBDB format/version');
  return body.data.map(row => {
    const [name,id,,kind,...values] = row;
    if (row.length !== 12 || !name || !id || !kind) throw new Error('Invalid SBDB row');
    return { n: name.trim(), id, c:kind, el:values.slice(0,7).map(v=>v == null ? NaN : Number(v)), lo:values[7] };
  });
}
export const loadCatalog = () => request('sbdb', 'https://ssd-api.jpl.nasa.gov/sbdb_query.api',
  { 'sb-kind':'c', fields, 'full-prec':'true' }, unpackCatalog);

function sunGrazer(body, jd) {
  return body.el[1] < .1 && body.el[6] < jd && (!body.lo || dateJD(body.lo) < body.el[6]);
}

export function select(rows, date, manual = new Map()) {
  const jd = dateJD(date);
  const start = new Date(Date.parse(date));
  start.setUTCFullYear(start.getUTCFullYear()-2);
  const cutoff = start.toISOString().slice(0,10);
  const selected = new Map(features.map(id => [des(id),id]));
  const excluded = [], recent = [], counts = {lost:0,fragment:0,old:0,overlap:0,sungrazer:0,manual:0};
  const featured = features.map(id => {
    const row = rows.find(row => row.id === des(id));
    if (!row) throw new Error('Missing featured comet '+id);
    if (!gone.has(id) && sunGrazer(row,jd)) throw new Error('Review possible breakup of '+id);
    const name = id === '3I' ? '3I/ATLAS' : id === '2I' ? '2I/Borisov' : row.n;
    const ko = korean[id]+' (' + id + ')';
    const story = stories[id];
    if (!korean[id] || !story) throw new Error('Review lesson text for '+id);
    return { id, name, ko, kind:row.c, head:heads.has(id), story, gone:gone.get(id) || null, sets:[row.el] };
  });
  for (const row of rows) {
    if (/^\d*D\//.test(row.n)) { counts.lost++; continue; }
    if (row.id.includes('-')) { counts.fragment++; continue; }
    if (!row.lo || row.lo < cutoff) { counts.old++; continue; }
    if (selected.has(row.id)) { counts.overlap++; continue; }
    if (sunGrazer(row,jd)) {
      counts.sungrazer++; excluded.push({name:row.n,why:'태양을 스친 뒤 다시 관측되지 않음'}); continue;
    }
    if (manual.has(row.id)) { counts.manual++; excluded.push({name:row.n,why:manual.get(row.id)}); continue; }
    if (!row.el.every(Number.isFinite)) throw new Error('Missing orbital fields for '+row.id);
    recent.push({...row, src:'sbdb'});
  }
  const candidates = recent.filter(x=>x.el[1]<2 && Math.abs(x.el[6]-jd)<=60).map(x=>x.n);
  return {featured,recent,excluded,counts,candidates};
}
