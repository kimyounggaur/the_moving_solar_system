// Plot the game's actual guidance curve. Requires Playwright, Chromium and Korean fonts.
import { createRequire } from 'node:module';
import { writeFile } from 'node:fs/promises';
import { MOON, recommended } from '../src/landing/landing-core.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined });
try {
  const page = await browser.newPage();
  const image = await page.evaluate(({ speeds, soft }) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    const cyan = '#75e4f8', ink = '#eff6ff', gold = '#ffd481', muted = '#b5cbe0';
    const text = (value, x, y, size, color = ink, align = 'left') => {
      ctx.fillStyle = color;
      ctx.font = 'bold ' + size + 'px "Noto Sans CJK KR", sans-serif';
      ctx.textAlign = align;
      ctx.fillText(value, x, y);
    };
    function line(x1, y1, x2, y2, color, width = 2) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.fillStyle = '#0b1725';
    ctx.fillRect(0, 0, 1200, 720);
    text('달에 가까워질수록 천천히', 54, 78, 46);
    text('권장 하강 속도  (m/s)', 54, 151, 27, cyan);
    text('고요의 바다   /   마지막 150 m', 1140, 73, 25, muted, 'right');
    const x = h => 1110 - 6.6 * h, y = v => 570 - 29 * v;
    for (const speed of [0, 3, 6, 9, 12]) {
      line(x(150), y(speed), x(0), y(speed), '#29445c');
      text(speed, 90, y(speed) + 9, 26, muted, 'right');
    }
    for (const h of [150, 100, 50, 20, 0]) {
      line(x(h), y(12), x(h), y(0), '#29445c');
      text(h + ' m', x(h), 616, 26, muted, 'center');
    }
    const fill = ctx.createLinearGradient(0, y(12), 0, y(0));
    fill.addColorStop(0, '#3bd3f342');
    fill.addColorStop(1, '#3bd3f306');
    ctx.beginPath();
    for (let h = 150; h >= 0; h--) ctx.lineTo(x(h), y(speeds[h]));
    ctx.strokeStyle = cyan;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.lineTo(x(0), y(0));
    ctx.lineTo(x(150), y(0));
    ctx.fillStyle = fill;
    ctx.fill();
    for (const h of [100, 50, 20, 0]) {
      ctx.beginPath();
      ctx.arc(x(h), y(speeds[h]), 10, 0, Math.PI * 2);
      ctx.fillStyle = gold;
      ctx.fill();
      text(Number(speeds[h].toFixed(1)), x(h), y(speeds[h]) - 25, 32, gold, 'center');
    }
    text('남은 높이', 120, 684, 28, ink);
    text('부드러운 착륙   ·   닿을 때 초속 ' + soft + ' m 이하', 1110, 684, 28, gold, 'right');
    return canvas.toDataURL('image/webp', .94);
  }, { speeds: Array.from({ length: 151 }, (_, h) => recommended(h)), soft: MOON.soft });
  await writeFile(new URL('../public/rulebook/moon-landing-speed.webp', import.meta.url),
    Buffer.from(image.split(',')[1], 'base64'));
} finally {
  await browser.close();
}
