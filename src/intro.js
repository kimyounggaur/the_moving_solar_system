// 网页开场：像素化抖动月面 + 加载进度显影 + 点击消散进入
import { ditherDraw, ditherDrawWave, cellForProgress } from './dither.js';

/**
 * @param {object} api { onEnter: 进入主场景回调, getProgress: () => 0..1, reduceMotion: bool }
 */
export function startIntro(api) {
  const intro = document.getElementById('intro');
  if (!intro) return { finish: () => {} };
  const cv = document.getElementById('introBg');
  const status = document.getElementById('introStatus');
  const go = document.getElementById('introGo');
  const survey = document.getElementById('intro-exploration');
  const center = intro.querySelector('.intro-center');

  const img = new Image();
  img.src = './assets/system/tex/moon.webp';
  let ready = false;
  let finished = false;
  let dissolving = false;
  let progress = 0;
  let raf = 0;
  const t0 = performance.now();

  const fit = () => {
    // 以 0.66 倍分辨率绘制（CSS 放大）——抖动美学下无损观感，消散动画更流畅
    cv.width = Math.floor(innerWidth * 0.66);
    cv.height = Math.floor(innerHeight * 0.66);
  };
  fit();
  addEventListener('resize', fit);

  img.onload = () => {
    ready = true;
    const loop = (now) => {
      if (finished || dissolving) return;   // 消散期间由 dloop 独占绘制
      progress = api.getProgress();
      const cell = api.reduceMotion ? 2 : cellForProgress(progress);
      const dx = 0.5 + Math.sin((now - t0) / 9000) * 0.03;
      const dy = 0.5 + Math.cos((now - t0) / 11000) * 0.03;
      ditherDraw(cv, img, { cell, levels: 4, exposure: 0.82, dx, dy });
      if (progress >= 1) {
        status.textContent = '준비 완료 · 눌러서 입장하세요';
        go.classList.add('show');
        survey?.classList.add('show');
      } else {
        status.textContent = `장면 준비 ${Math.round(progress * 100)}퍼센트`;
      }
      if (progress < 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  };
  img.onerror = () => {
    status.textContent = '눌러서 입장하세요';
    go.classList.add('show');
    survey?.classList.add('show');
    progress = 1;
  };

  let entered = false;
  function enter(event, surveyRequested = false) {
    if (entered || progress < 1 || dissolving) return;
    entered = true;
    // Audio activation must stay in the accepted trusted click stack, before
    // the introduction's delayed dissolve. The debug finish hook stays silent.
    if (event?.isTrusted) api.onGesture?.();
    dissolving = true;
    go.disabled = true;
    if (survey) survey.disabled = true;
    // 文字先淡出，随后画面按单元格消散
    center.style.opacity = '0';
    center.style.transform = 'translateY(-10px)';
    center.style.transition = 'opacity 0.22s ease, transform 0.22s ease';
    status.style.opacity = '0';
    status.style.transition = 'opacity 0.22s ease';
    const d0 = performance.now();
    const dur = api.reduceMotion ? 0 : 820;
    const dloop = (now) => {
      const k = dur === 0 ? 1 : Math.min(1, (now - d0) / dur);
      if (ready) ditherDrawWave(cv, img, { cell: 4, levels: 4, exposure: 0.82, p: k });
      if (k < 1) {
        raf = requestAnimationFrame(dloop);
      } else {
        finished = true;
        cancelAnimationFrame(raf);
        api.onEnter(surveyRequested);
        intro.remove();
      }
    };
    setTimeout(() => { raf = requestAnimationFrame(dloop); }, 200);
  }
  go.onclick = enter;
  if (survey) survey.onclick = event => enter(event, true);

  // 测试钩子：直接绘制某一消散进度帧（慢渲染环境下用于验证视觉效果）
  window.__dissolveTo = (k) => {
    if (!ready || entered) return;   // 仅绘制调试帧，不占用消散状态
    ditherDrawWave(cv, img, { cell: 4, levels: 4, exposure: 0.82, p: k });
  };

  return { finish: enter };
}
