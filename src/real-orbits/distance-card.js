import { enlargement, formatDistance, planetComparison } from './light-pulse.js';
import { MEAN_AU } from '../orbit-scale-data.js';

const put = (node, value) => { if (node.textContent !== value) node.textContent = value; };

// One marker and one constant pixels-per-AU scale. Dots are oversized for
// legibility. These coordinates must never be used to infer a body size.
export function makeRuler(range = 32) {
  const el = document.createElement('div');
  el.className = 'st-light-rule';
  el.setAttribute('aria-hidden', 'true');
  const tick = document.createElement('i');
  tick.className = 'st-light-marker';
  el.append(tick);
  const start = document.createElement('span');
  const end = document.createElement('span');
  start.textContent = '태양';
  el.append(start,end);
  function configure(next) {
    range = next;
    end.textContent = next+' AU';
    for (const dot of el.querySelectorAll('b')) dot.remove();
    for (const au of Object.values(MEAN_AU)) {
      const dot = document.createElement('b');
      dot.style.left = (100*au/range)+'%';
      el.append(dot);
    }
  }
  configure(range);
  function update(au) {
    if (!Number.isFinite(au)) return;
    const next = Math.max(32, Math.ceil(au/5)*5);
    if (au > range || (next < range && au < range - 6)) configure(next);
    tick.style.left = Math.min(100,100*au/range)+'%';
  }
  return {el, update};
}

export function createDistanceCard(host, flight = false) {
  const block = document.createElement('div');
  block.className = 'st-body-scale';
  block.hidden = true;
  const rulerId = flight ? 'flight-scale-ruler' : 'rs-scale-ruler';
  block.innerHTML = `
    <div class="st-distance-row">
      <button type="button" class="st-next-unit" title="AU, km, 빛의 시간 순서로 바꾸기"></button>
      <button type="button" class="st-scale" aria-expanded="false" aria-controls="${rulerId}">실제 비율 자</button>
    </div>
    <div id="${rulerId}" class="st-scale-panel" hidden>
      <strong></strong>
      <div class="st-ruler-caption">거리만 실제 비율 · 천체 기호 확대</div>
      <div class="st-compare"></div>
      <small></small>
    </div>`;
  const placement = flight ? host.querySelector('#native-card-actions') : host.querySelector('#rs-more');
  if (placement) placement.before(block);
  else host.append(block);
  const button = block.querySelector('.st-next-unit');
  const show = block.querySelector('.st-scale');
  const details = block.querySelector('.st-scale-panel');
  const ruler = makeRuler();
  details.querySelector('strong').after(ruler.el);
  const units = ['AU','km','빛의 시간'];
  let unit = 0, current;
  function refresh() {
    if (!current) return;
    const { name, origin, au, solarAU } = current;
    const value = formatDistance(au, unit);
    put(button, origin+' → '+name+' · '+value+(au == null ? '' : ' ↻'));
    const description = (flight ? '비행 모형의 실제 거리 환산' : '이 시각의 계산 거리')+
      ' · '+origin+'에서 '+name+'까지 '+value+(au == null ? '' : ' · '+units[(unit+1)%3]+'로 바꾸기');
    if (button.getAttribute('aria-label') !== description) button.setAttribute('aria-label', description);
    if (button.disabled !== (au == null)) button.disabled = au == null;
    if (!details.hidden) {
      const valid = Number.isFinite(solarAU);
      put(details.querySelector('strong'), valid ? '태양 → '+name+' · '+formatDistance(solarAU,0) : '지역별 축척이 달라 환산할 수 없어요.');
      ruler.el.hidden = !valid;
      details.querySelector('.st-ruler-caption').hidden = !valid;
      if (valid) ruler.update(solarAU);
    }
  }
  function expand(value) {
    details.hidden = !value;
    show.setAttribute('aria-expanded',String(value));
    if (value) refresh();
  }
  button.onclick = () => { unit = (unit+1)%3; refresh(); };
  show.onclick = () => expand(details.hidden);
  function update(next) {
    if (next?.id !== current?.id) {
      unit = 0;
      expand(false);
      if (next) {
        const ratio = enlargement(next.cfg);
        const scale = ratio && ratio > 1 ? (ratio < 100 ? Math.round(ratio) : Math.round(ratio / 10) * 10) : null;
        put(show, scale ? '크기 약 '+scale.toLocaleString('ko-KR')+'배 · 비율 자' : '거리와 크기');
        const comparison = planetComparison(next.id);
        put(details.querySelector('.st-compare'), comparison ?? '지름·중력·자전 비교값 미상');
        const basis = flight ? '우주선과 천체의 모형 좌표를 따로 환산한 어림값입니다.' :
          '계산한 순간 거리입니다. 지구는 지구–달 무게중심 기준입니다.';
        put(details.querySelector('small'), basis+(comparison ? ' 비교 자료 · NASA/JPL' : '')+
          (scale ? (next.id === 'sun' ? ' 지구 궤도 대비 확대 배율입니다.' : ' 크기는 궤도 반지름 대비 확대 배율입니다.') : ''));
      }
    }
    current = next;
    if (block.hidden !== !next) block.hidden = !next;
    refresh();
  }
  return {update, dispose:() => block.remove()};
}
