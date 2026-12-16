// 3D를 쓸 수 없을 때의 화면: 궤도는 평면 레이더 지도, 진입·풍선·강하는 높이 단면, 땅은 그림 한 장. 숫자와 기록은 3D와 같다.
import * as C from './atmosphere';
import { loadImages, drawMiniMap, drawSection, lonToU, latToV } from './maps.js';

export async function createView2D(canvas, { onPickSite } = {}) {
  const imgs = await loadImages();
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, stage = 'intro', mapRect = { x: 0, y: 0, w: 0, h: 0 }, t = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  resize();
  function area() {            // 위 띠와 아래 판 사이에 보이는 곳
    const panel = canvas.ownerDocument.getElementById('panel');
    const bottom = panel && !panel.hidden && W < 760 ? panel.getBoundingClientRect().top : H;
    const right = panel && !panel.hidden && W >= 760 ? panel.getBoundingClientRect().left - 10 : W;
    const top = 92;
    return { x: 0, y: top, w: right, h: Math.max(120, bottom - top) };
  }
  function drawStars() {
    ctx.fillStyle = '#05070c'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 140; i++) { const x = (i * 97.13) % W, y = (i * 57.71 + i * i * 0.37) % H; ctx.fillStyle = `rgba(255,255,255,${0.2 + (i % 5) * 0.12})`; ctx.fillRect(x, y, 1.2, 1.2); }
  }
  function drawOrbit(S) {
    drawStars();
    const a = area(), mw = Math.min(a.w - 16, (a.h - 16) * 2), mh = mw / 2;
    mapRect = { x: a.x + (a.w - mw) / 2, y: a.y + (a.h - mh) / 2, w: mw, h: mh };
    ctx.drawImage(imgs.cloud, mapRect.x, mapRect.y, mw, mh);
    if (S.view === 'radar') {
      ctx.save(); ctx.beginPath(); ctx.rect(mapRect.x, mapRect.y, mw * S.sweep, mh); ctx.clip();
      ctx.drawImage(imgs.tinted, mapRect.x, mapRect.y, mw, mh);
      ctx.restore();
      if (S.sweep < 1) { ctx.fillStyle = 'rgba(255, 220, 150, .9)'; ctx.fillRect(mapRect.x + mw * S.sweep - 1, mapRect.y, 2, mh); }
    }
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.strokeRect(mapRect.x, mapRect.y, mw, mh);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(S.view === 'radar' ? '마젤란 레이더 지도 (평면, 색은 입힌 것)' : '광학: 구름 꼭대기 (교육용 모형)', mapRect.x + 4, mapRect.y - 6);
  }
  function drawSurface(S) {
    const a = area(), g = ctx.createLinearGradient(0, 0, 0, H);
    const {atmosphere,ground}=S.landing.card;
    g.addColorStop(0, atmosphere.sky.top); g.addColorStop(0.45, atmosphere.sky.horizon);
    g.addColorStop(0.46, ground.base); g.addColorStop(1, ground.dark);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const horizon = a.y + a.h * 0.42;
    for (let i = 0; i < 60; i++) {       // 판판한 바위 조각
      const k = (i * 0.618) % 1, row = (i * 0.377) % 1, yy = horizon + row * row * (a.y + a.h - horizon), sc = 0.15 + row * row * 1.4;
      ctx.fillStyle = `rgba(${120 + (i % 7) * 8}, ${92 + (i % 5) * 6}, ${70 + (i % 3) * 5}, .9)`;
      ctx.beginPath(); ctx.ellipse(k * W, yy, 60 * sc, 12 * sc, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#a9a99f'; ctx.fillRect(W / 2 - 40, a.y + a.h - 70, 80, 6);
    ctx.fillStyle = '#dfd8c7'; ctx.beginPath(); ctx.arc(W / 2, a.y + a.h - 45, 22, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#be9864'; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(W / 2, a.y + a.h - 14, 34, 8, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('땅의 모습: 교육용 모형 (평면 그림)', 10, a.y + 16);
  }
  return {
    kind: '2d',
    setStage(s) { stage = s; },
    resize,
    frame(S, dt) {
      t += dt;
      if (canvas.clientWidth !== W || canvas.clientHeight !== H) resize();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (stage === 'intro' || stage === 'journal') { drawStars(); const r = Math.min(W, H) * 0.22; ctx.save(); ctx.beginPath(); ctx.arc(W / 2, H * 0.36, r, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(imgs.cloud, W / 2 - r * 2, H * 0.36 - r, r * 4, r * 2); ctx.restore(); return; }
      if (stage === 'orbit') { drawOrbit(S); return; }
      if (stage === 'surface' || stage === 'end') { drawSurface(S); return; }
      drawStars();
      const a = area(), box = { x: 12, y: a.y + 6, w: a.w - 24, h: a.h - 12 };
      if (stage === 'entry') drawSection(ctx, box, S, { z: S.entry.z, icon: S.entry.phase === 'inflate' || S.entry.phase === 'float' ? 'balloon' : 'capsule', glow: S.entry.heat, xFrac: 0.5 });
      if (stage === 'balloon') {
        const B = S.balloon, t0 = B.track[0][2], span = Math.max(24, B.hours - t0);
        drawSection(ctx, box, S, { z: B.z, icon: 'balloon', xFrac: 0.15 + 0.7 * ((B.hours - t0) / span), track: B.track.map(([, z, h]) => [0.15 + 0.7 * ((h - t0) / span), z]) });
      }
      if (stage === 'descent') drawSection(ctx, box, S, { z: S.descent.z, icon: 'lander', xFrac: 0.55 });
    },
    projectSites(S) {
      return C.SITES.map(s => ({ id: s.id, x: mapRect.x + lonToU(s.lon) * mapRect.w, y: mapRect.y + latToV(s.lat) * mapRect.h, visible: S.view === 'radar' && S.sweep > lonToU(s.lon) && mapRect.w > 0, far: false }));
    },
    drawMiniMap: (cv, S, sub) => drawMiniMap(cv, S, sub, imgs),
    capturePanorama() { try { return canvas.toDataURL('image/jpeg', 0.7); } catch { return null; } },
    focusSite() {}, task() {}, taskProgress() {},
  };
}
