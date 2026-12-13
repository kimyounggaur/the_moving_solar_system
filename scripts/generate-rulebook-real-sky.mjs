// Recreate the three field-guide diagrams with the same rules used on the map.
// Requires Playwright, Chromium and Korean fonts.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { activity, orbitPoints } from '../src/real-orbits/comet-look.js';
import { recentOpacity } from '../src/real-orbits/calendar.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE || undefined});
try {
  const page = await browser.newPage();
  // Approximate q and e are from the 2026-12-10 reference table (appendix A-1).
  // Orient both orbital planes toward the reader, independently of sky coordinates.
  const epoch = 2461384.5;
  const plane = (q, e) => orbitPoints({el:[epoch, q, e, 0, 0, 0, epoch]}, epoch, 720, e < 1 ? 36 : 12);
  const files = await page.evaluate(({ paths, fade, levels }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 720;
    const c = canvas.getContext('2d');
    const images = {};
    const ink = '#f2f8ff', muted = '#adc5db', amber = '#ffd37a', blue = '#85dcff', peach = '#ffae77';
    const grid = '#34526a';
    function text(s, x, y, size = 28, color = ink, align = 'left') {
      c.font = 'bold ' + size + 'px "Noto Sans CJK KR", sans-serif';
      c.fillStyle = color;
      c.textAlign = align;
      c.fillText(s, x, y);
    }
    function path(points, color, width = 2) {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.strokeStyle = color;
      c.lineWidth = width;
      c.stroke();
    }
    function circle(x, y, r, color) {
      c.beginPath();
      c.arc(x, y, r, 0, 2 * Math.PI);
      c.fillStyle = color;
      c.fill();
    }
    function sun(x, y, r) {
      const glow = c.createRadialGradient(x, y, r, x, y, 5*r);
      glow.addColorStop(0, '#ffc05c88');
      glow.addColorStop(1, '#ff862600');
      circle(x, y, r*5, glow);
      circle(x, y, r, amber);
    }
    function arrow(x, y, theta, color) {
      c.save();
      c.translate(x,y);
      c.rotate(theta);
      path([[-16,-9],[0,0],[-16,9]], color, 5);
      c.restore();
    }
    function start(title, note) {
      const bg = c.createLinearGradient(0, 0, 1200, 720);
      bg.addColorStop(0, '#142d46');
      bg.addColorStop(1, '#06101d');
      c.fillStyle = bg;
      c.fillRect(0, 0, 1200, 720);
      text(title, 56, 80, 46);
      text(note, 1144, 76, 25, muted, 'right');
      path([[56,117],[1144,117]], grid);
      path([[56,600],[1144,600]], grid);
    }
    function save(id, caption) {
      text(caption, 600, 672, 31, ink, 'center');
      images[id] = canvas.toDataURL('image/webp', .94).split(',')[1];
    }

    start('최근 혜성은 언제 보일까요?', '점의 밝기   /   자료 표시 규칙');
    text('이전 날짜', 63, 181, 28, muted);
    text('자료 기준일', 600, 181, 32, amber, 'center');
    text('이후 날짜', 1137, 181, 28, muted, 'right');
    const x = days => 600 + 1.12 * days;
    for (let i = -440; i <= 440; i += 10) {
      c.globalAlpha = fade[Math.abs(i)];
      for (let line = 0; line < 6; line++) circle(x(i) + 3*Math.sin(i+line), 258 + line*33 + 8*Math.cos(i+line), 3.7, line % 2 ? blue : peach);
    }
    c.globalAlpha = 1;
    path([[66,476],[1134,476]], muted, 3);
    for (const days of [-365,-300,0,300,365]) {
      const color = days === 0 ? amber : muted;
      path([[x(days),215],[x(days),490]], color, days === 0 ? 5 : 2);
      text((days > 0 ? '+' : '') + days + '일', x(days), Math.abs(days) === 365 ? 570 : 528, 26, color, 'center');
    }
    text('숨김', 113, 347, 28, muted, 'center');
    text('숨김', 1087, 347, 28, muted, 'center');
    save('window', '앞뒤 300일까지 모두 표시해요. 그 뒤부터 흐려져 365일이면 사라져요.');

    start('돌아오는 길과 떠나는 길', '각 궤도를 정면으로 본 모습');
    path([[600,150],[600,570]], grid);
    for (let i = 0; i < 2; i++) {
      const color = i ? peach : blue, cx = i ? 876 : 318;
      text(i ? '3I/아틀라스' : '핼리', cx, 190, 37, color, 'center');
      const sx = i ? 876 : 532, sy = 363;
      const points = paths[i].map(({x, y}) => i ? [sx + y*19,sy - x*19] : [sx + 12.4*x, sy - 12.4*y]);
      path(points, color, 5);
      const n = i ? points.length - 1 : 158;
      const [ax,ay] = points[n], [bx,by] = points[n-2];
      arrow(ax,ay,Math.atan2(ay-by,ax-bx),color);
      sun(sx,sy,9);
      text('태양', sx, sy+50, 23, amber, 'center');
      text(i ? '열린 쌍곡선' : '닫힌 타원', cx, 535, 32, ink, 'center');
      text(i ? '이심률 약 6.12' : '이심률 약 0.97', cx, 576, 25, muted, 'center');
    }
    save('orbit', '노란 점은 태양이에요. 두 궤도는 모양을 비교하기 위해 따로 확대했어요.');

    start('태양에서 멀어질수록', '코마와 이온 꼬리   /   교육용 모형');
    for (const [i, value] of levels.entries()) {
      const y = 205 + 158*i;
      const cx = 322 + i*255;
      path([[85,y],[1113,y]], grid);
      sun(98,y,26);
      if (value > 0) {
        const tail = c.createLinearGradient(cx,y,cx+value*364,y);
        tail.addColorStop(0,'#94edff');
        tail.addColorStop(1,'#199cff00');
        c.fillStyle = tail;
        c.beginPath();
        c.moveTo(cx,y);
        c.lineTo(cx+value*364,y-34);
        c.lineTo(cx+value*364,y+34);
        c.fill();
        const glow = c.createRadialGradient(cx,y,1,cx,y,50*value);
        glow.addColorStop(0, '#e7fcff');
        glow.addColorStop(1, '#4cdfff00');
        circle(cx,y,50*value,glow);
      }
      circle(cx,y,9,ink);
      text(i+1+' AU', cx, y+64, 28, blue, 'center');
      text(['활동 최대','절반','활동 없음'][i], 1130, y-24, 31, ink, 'right');
    }
    save('tails', '이온 꼬리는 태양 반대쪽으로 뻗어요. 실제 밝기는 혜성마다 달라요.');
    return images;
  }, { paths: [plane(.571,.9680), plane(1.352,6.1235)],
    fade: Array.from({ length: 441 }, (_, i) => recentOpacity(2461384.5+i,2461384.5)),
    levels: [1,2,3].map(activity) });
  for (const [id, bytes] of Object.entries(files)) {
    await writeFile(new URL('../public/rulebook/real-sky-'+id+'.webp', import.meta.url), Buffer.from(bytes, 'base64'));
  }
} finally {
  await browser.close();
}
