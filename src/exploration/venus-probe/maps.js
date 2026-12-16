// 지도와 단면 그리기(평면). 3D 화면의 작은 지도와 3D가 안 될 때의 화면이 함께 쓴다.
import * as C from './atmosphere';

export async function loadImages(light=true) {
  const load = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error(src)); im.src = src; });
  const [radar, cloud, height] = await Promise.all([load((light ? './venus-probe/radar_1k.jpg':'./venus-probe/radar_2k.jpg')), load('./assets/system/tex/venus_atmo.webp'), load('./venus-probe/height_1k.png')]);
  const tinted = document.createElement('canvas');
  tinted.width = 1024; tinted.height = 512;
  const t = tinted.getContext('2d');
  t.drawImage(radar, 0, 0, 1024, 512);
  t.globalCompositeOperation = 'multiply'; t.fillStyle = '#ffb46a'; t.fillRect(0, 0, 1024, 512);
  t.globalCompositeOperation = 'source-over';
  return { radar, cloud, height, tinted };
}

/** 경도(동경, 0~360) → 지도의 가로 비율. 지도는 −180~180이다. */
export function lonToU(lon) { return (C.wrap180(lon) + 180) / 360; }
export function latToV(lat) { return (90 - lat) / 180; }

/** 풍선 작은 지도: 레이더 지도 위에 밤쪽 그늘, 풍선의 길, 착륙지. */
export function drawMiniMap(cv, S, subLon, imgs) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
  const latTop = 70, latBot = -70;                           // 가운데 띠만
  const sy = latToV(latTop) * 512, sh = (latToV(latBot) - latToV(latTop)) * 512;
  ctx.drawImage(imgs.tinted, 0, sy, 1024, sh, 0, 0, W, H);
  // 밤쪽: 해 아래 점에서 90° 넘게 떨어진 경도 (적도 기준 근사)
  ctx.fillStyle = 'rgba(5, 8, 20, 0.62)';
  for (let x = 0; x < W; x += 2) {
    const lon = -180 + 360 * (x + 1) / W;
    const hour = C.localSolarHour(lon, subLon);
    if (!C.isDay(hour)) ctx.fillRect(x, 0, 2, H);
  }
  // 해 아래 선
  const xs = lonToU(subLon) * W;
  ctx.strokeStyle = 'rgba(255, 214, 140, .85)'; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(xs, 0); ctx.lineTo(xs, H); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ffd68c'; ctx.font = '600 15px system-ui, sans-serif'; ctx.fillText('해 아래', Math.min(W - 52, xs + 4), 16);
  // 착륙지
  const site = C.siteById(S.siteId ?? 'venera13');
  const yOf = lat => (latToV(lat) * 512 - sy) / sh * H;
  const px = lonToU(site.lon) * W, py = yOf(site.lat);
  ctx.strokeStyle = '#fff3dc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff3dc'; ctx.fillText(site.short, Math.min(W - 80, px + 9), py + 5);
  // 풍선의 길 (위도는 적도에 둔다: 바람은 동서로 분다)
  const B = S.balloon, yb = yOf(-3);
  ctx.lineWidth = 3;
  let prev = null;
  for (const [lon, z] of B.track) {
    const x = lonToU(lon) * W;
    if (prev && Math.abs(x - prev[0]) < W / 2) {
      ctx.strokeStyle = (C.tempC(z) <= 50 && C.tempC(z) >= 0) ? '#66d39a' : '#ffb27a';
      ctx.beginPath(); ctx.moveTo(prev[0], yb); ctx.lineTo(x, yb); ctx.stroke();
    }
    prev = [x];
  }
  const bx = lonToU(B.lon) * W;
  ctx.fillStyle = '#e9e4d8'; ctx.beginPath(); ctx.arc(bx, yb - 9, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e9e4d8'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(bx, yb - 2); ctx.lineTo(bx, yb + 4); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(0, H - 22, W, 22);
  ctx.fillStyle = '#eef2fa'; ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('← 서쪽으로 (바람)   ·   어두운 쪽 = 밤   ·   마젤란 레이더 지도', 8, H - 7);
}

/** 3D가 안 될 때의 단면: 높이 0~80 km, 온도 색, 구름층, 초록 띠, 탐사선 아이콘. */
export function drawSection(ctx, box, S, opts = {}) {
  const { x, y, w, h } = box, zMax = 80;
  const Y = z => y + h - (z / zMax) * h;
  for (let k = 0; k < h; k += 2) {           // 온도 색 (차가움 파랑 → 뜨거움 주황)
    const z = (1 - k / h) * zMax, T = C.tempC(z), f = Math.min(1, Math.max(0, (T + 60) / 520));
    ctx.fillStyle = `rgb(${Math.round(40 + 190 * f)}, ${Math.round(70 + 60 * f - 50 * f * f)}, ${Math.round(140 - 110 * f)})`;
    ctx.fillRect(x, y + k, w, 2);
  }
  ctx.fillStyle = 'rgba(245, 232, 200, .32)'; ctx.fillRect(x, Y(C.CLOUDS.top), w, Y(C.CLOUDS.base) - Y(C.CLOUDS.top));
  ctx.fillStyle = 'rgba(245, 232, 200, .12)'; ctx.fillRect(x, Y(C.CLOUDS.base), w, Y(C.CLOUDS.hazeBottom) - Y(C.CLOUDS.base));
  ctx.strokeStyle = '#66d39a'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]);
  ctx.strokeRect(x + 1, Y(C.EARTH_LIKE.hi), w - 2, Y(C.EARTH_LIKE.lo) - Y(C.EARTH_LIKE.hi)); ctx.setLineDash([]);
  ctx.fillStyle = '#d5f5e3'; ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'right'; ctx.fillText('지구와 닮은 층 0~50°C', x + w - 8, Y(C.EARTH_LIKE.hi) - 5); ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('구름 48~68 km', x + 50, Y(64));
  ctx.fillText('연무', x + 50, Y(40));
  ctx.fillStyle = '#3b2616'; ctx.fillRect(x, Y(0), w, y + h - Y(0) + 4);
  for (const z of [0, 10, 20, 30, 40, 50, 60, 70, 80]) {
    ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillText(z + ' km', x + 4, Y(z) + (z === 80 ? 12 : -2));
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(x + 44, Y(z), w - 48, 1);
  }
  const ix = x + w * (opts.xFrac ?? 0.55), iy = Y(Math.min(zMax, opts.z ?? 54));
  if (opts.track) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.setLineDash([3, 4]); ctx.beginPath(); opts.track.forEach(([fx, z], i) => { const px = x + w * fx, py = Y(z); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.stroke(); ctx.setLineDash([]); }
  ctx.save(); ctx.translate(ix, iy);
  if (opts.icon === 'balloon') { ctx.fillStyle = '#e9e4d8'; ctx.beginPath(); ctx.arc(0, -16, 11, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#e9e4d8'; ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(0, 6); ctx.stroke(); ctx.fillStyle = '#be9864'; ctx.fillRect(-3, 6, 6, 6); }
  else if (opts.icon === 'lander') { ctx.fillStyle = '#a9a99f'; ctx.fillRect(-15, -12, 30, 3); ctx.fillStyle = '#dfd8c7'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#be9864'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 11, 11, 3, 0, 0, Math.PI * 2); ctx.stroke(); }
  else { ctx.fillStyle = '#be9864'; ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(11, -6); ctx.lineTo(0, 9); ctx.closePath(); ctx.fill(); if (opts.glow) { ctx.fillStyle = `rgba(255,150,60,${opts.glow})`; ctx.beginPath(); ctx.arc(0, 8, 14, 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
}
