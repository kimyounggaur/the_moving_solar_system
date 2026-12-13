import { solarCone, earthShadowShader, lunarCone, lunarShadowShader, eclipseInfo, eclipseContact } from './eclipse-geometry.js';
import { createSeoulObserver, earthAxes, earthShader, groundPoint, SEOUL, loadMaps, texel } from './earth-today.js';
import { earthMoonAt, lunarDisc, MOON_RADIUS_KM, EARTH_RADIUS_KM } from './earth-moon.js';

export const km = value => Math.round(value).toLocaleString('ko-KR') + ' km';
export const kst = ms => new Date(ms+32400000).toISOString().slice(0,16).replace('T',' ');
export function setText(host,selector,value) {
  const node = host.querySelector(selector);
  if (node.textContent !== value) node.textContent = value;
}

function disc(ctx,x,y,r,fill) {
  ctx.beginPath();
  ctx.arc(x,y,r,0,Math.PI*2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawOrbit(canvas,state) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const {sunAu:sun, offsetAu:moon} = state;
  const s = Math.atan2(sun.y,sun.x);
  const m = Math.atan2(moon.y,moon.x);
  ctx.clearRect(0,0,300,300);
  ctx.strokeStyle = '#436984';
  ctx.lineWidth = 2;
  ctx.beginPath();ctx.arc(150,150,101,0,Math.PI*2);ctx.stroke();
  ctx.save();
  ctx.translate(150,150);
  ctx.rotate(-s);
  ctx.fillStyle = '#ffcc71';
  ctx.beginPath();ctx.moveTo(149,0);ctx.lineTo(126,-10);ctx.lineTo(126,10);ctx.fill();
  ctx.restore();
  disc(ctx,150,150,24,'#57a8eb');
  disc(ctx,150+101*Math.cos(m),150-101*Math.sin(m),12,'#eee6dc');
}

// Orthographic shading. The normal field is constant as time advances.
export function sphere(canvas) {
  const size = canvas.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  const image = ctx.createImageData(size,size);
  const points = [];
  for (let j=0;j<size;j++) for (let i=0;i<size;i++) {
    const x = (2*i+1)/size - 1, y = 1 - (2*j+1)/size;
    const zz = 1-x*x-y*y;
    if (zz < 0) continue;
    const z = Math.sqrt(zz);
    points.push({x,y,z,lon:Math.atan2(x,z),lat:Math.asin(y),i:4*(i+size*j)});
  }
  return shader => {
    for (const p of points) {
      shader(p,image.data);
      image.data[p.i+3] = 255;
    }
    ctx.putImageData(image,0,0);
  };
}

function moonShader(light,maps,shadow) {
  return (p,out) => {
    const {x,y,z,i} = p;
    const albedo = 0.10+0.9*Math.sqrt(Math.max(0,x*light.x+y*light.y+z*light.z));
    const v = maps ? Math.min(255,maps.moon[texel(p,0)]*1.25) : 245;
    out[i] = v*albedo; out[i+1] = v*.98*albedo; out[i+2] = v*.95*albedo;
    shadow?.(p,out);
  };
}

function drawRuler(canvas,state) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const diameter = canvas.width/35;
  const y = canvas.height/2;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#58809e';
  ctx.fillRect(diameter,y-1,diameter*33,2);
  for (let i=1;i<=33;i++) {
    const h = i % 5 === 0 ? 12 : 5;
    ctx.fillRect(diameter*(1+i),y-h,2,h*2);
  }
  disc(ctx,diameter,y,diameter/2,'#72c9ff');
  disc(ctx,diameter*(1+state.diameters),y,diameter/2*MOON_RADIUS_KM/EARTH_RADIUS_KM,'#fff0d2');
}

export function createLunarView({ A, host, api, refresh, events, event }) {
  host.innerHTML = `<header><h2>지구에서 본 달</h2><time></time></header>
    <div data-phase hidden></div><div class="st-facts"><div>중심 거리<strong data-distance></strong></div>
      <div>지구 지름 기준<strong data-count></strong></div>
      <div>밝은 부분<strong data-lit></strong></div></div>
    <div class="st-globes">
      <figure><canvas width="180" height="180" data-earth aria-hidden="true"></canvas>
        <figcaption data-marker></figcaption>
        <button type="button" data-center>서울을 앞으로</button></figure>
      <figure><canvas width="300" height="300" data-orbit aria-hidden="true"></canvas>
        <figcaption>황도 북쪽에서 본 달<br>금색은 태양 방향</figcaption></figure>
      <figure><canvas width="160" height="160" data-moon aria-hidden="true"></canvas>
        <figcaption>지구에서 보는 밝은 면<br>위쪽은 하늘의 북쪽</figcaption></figure>
    </div>
    <p data-geometry></p>
    <p class="st-note">위치는 계산값 · 궤도는 보기 쉽게 줄인 모형이에요.</p>
    <figure class="st-real-scale"><figcaption>지구–달 실제 비율 자 · 한 칸은 12,742 km</figcaption>
      <canvas width="1050" height="46" aria-hidden="true"></canvas></figure>
    <section class="st-seoul" aria-label="서울의 낮과 밤">
      <h3 data-seoul></h3><p data-day></p>
      <p class="st-note">서울 37.57°N · 126.98°E · 지형과 날씨를 뺀 계산값<br>구름은 오늘의 날씨가 아니에요.</p></section>
    <small>물리식 계산 · <a href="./real-orbits/astronomy-LICENSE.txt" target="_blank" rel="noopener">Astronomy Engine · MIT ↗</a></small>`;
  const moon = sphere(host.querySelector('[data-moon]'));
  const earth = sphere(host.querySelector('[data-earth]'));
  const observe = createSeoulObserver(A);
  const catalogue = events.filter(e=>e.kind==='solar'||e.kind==='lunar');
  if (event && ['lunar','solar'].includes(event.kind)) catalogue.unshift(event);
  let previous = -Infinity, focus = 'rotate', maps = null, closed = false;
  const center = host.querySelector('[data-center]');
  center.onclick = () => {
    focus = focus === 'rotate' ? 'seoul' : 'rotate';
    center.textContent = focus === 'rotate' ? '서울을 앞으로' : '자전 보기';
    refresh();
  };
  if (!api.flat) loadMaps().then(value => {
    if (!closed) { maps = value; refresh(); }
  }).catch(() => {});
  return {
    dispose() { closed = true; maps = null; },
    update(utcMs, force) {
      // The shared clock owns all timing. Throttle only during playback.
      const now = performance.now();
      if (!force && now-previous < 75 && api.snapshot().mode === 'travel') return;
      if (!force && now-previous < 900 && api.snapshot().mode === 'live') return;
      previous = now;
      const emb = api.frame?.planets?.find(p=>p.id==='earth')?.state;
      const state = earthMoonAt(A,utcMs,emb);
      setText(host,'time',kst(utcMs)+' KST');
      setText(host,'[data-distance]',km(state.distanceKm));
      setText(host,'[data-count]',state.diameters.toFixed(2)+'배');
      setText(host,'[data-lit]',(100*state.litFraction).toFixed(1)+'%');
      drawOrbit(host.querySelector('[data-orbit]'),state);
      const current = catalogue.find(e=>Math.abs(e.peakUtcSec*1000-utcMs) < 6*3600000);
      const axes = earthAxes(A,state,current?.kind==='solar' && focus==='rotate' ? 'sun' : focus);
      const solar = solarCone(A,state,axes);
      const lunar = lunarCone(state);
      const shade = lunarShadowShader(state,lunar,current?.kind==='lunar' ? current : null);
      moon(moonShader(lunarDisc(state),maps,shade));
      earth(earthShader(axes,maps,earthShadowShader(solar)));
      const info = host.querySelector('[data-phase]');
      info.hidden = !current;
      if (current) {
        const active = eclipseContact(current,utcMs);
        setText(host,'[data-phase]',eclipseInfo(current)+(active?' · 접촉 구간':'')+
          ' · 정밀 예보는 천문 기관 자료를 확인하세요.');
      }
      const center = solar.center;
      const point = center ? '중심축 교점 '+Math.abs(center.lat).toFixed(1)+(center.lat<0?'°S, ':'°N, ')+Math.abs(center.lon).toFixed(1)+(center.lon<0?'°W':'°E')+' · 그림자 크기는 키워 그렸어요.' : '';
      setText(host,'[data-geometry]', solar.hits ?
        '일식 · 그림자 축 거리 '+km(solar.axisMissKm)+' · '+(point||'반그림자만 닿아요.') :
        shade ? '월식 · 그림자 축 거리 '+km(lunar.axisMissKm)+' · 본그림자 색은 교육용 모형이에요.' :
        !catalogue.length ? '사건 자료는 다시 열 때 불러올 수 있어요.' : '');
      const front = groundPoint(axes,SEOUL).z>0;
      setText(host,'[data-marker]',front ? '금색 점 · 서울' : '서울은 뒷면에 있어요');
      const day = observe(utcMs);
      setText(host,'[data-seoul]',day ? '서울 · '+day.state+' '+kst(utcMs).slice(-5) : '서울 계산을 확인하지 못했어요.');
      const minutes = day && Math.round(day.minutes);
      setText(host,'[data-day]',day ? '일출 '+kst(day.riseMs).slice(-5)+' · 일몰 '+kst(day.setMs).slice(-5)+
        ' · 낮 길이 '+Math.floor(minutes/60)+'시간 '+minutes%60+'분 · 태양 고도 '+day.altitudeDeg.toFixed(1)+'°' : '');
      drawRuler(host.querySelector('.st-real-scale canvas'),state);
    }
  };
}
