// No animation loop. Count a batch of synchronous render passes as one image.
export function createFrameWindow() {
  const times = [];
  return {
    clear() { times.length = 0; },
    add(t) {
      if (t <= times.at(-1)) return;
      times.push(t);
      while (times[0] < t - 2000) times.shift();
    },
    read() {
      const durations = times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b);
      const frames = durations.length;
      if (!frames) return { fps: null, p95: null, frames: 0 };
      return { frames, fps: frames * 1000 / (times.at(-1) - times[0]),
        p95: durations[Math.ceil(frames * .95) - 1] };
    }
  };
}

export function textureBytes(texture) {
  if (texture.isCompressedTexture) return texture.mipmaps?.reduce((sum, mip) => sum + (mip.data?.byteLength || 0), 0) || 0;
  const images = Array.isArray(texture.image) ? texture.image : [texture.image];
  const channels = ({1028: 1, 1029: 1, 1030: 2, 1022: 3})[texture.format] ?? 4;
  const bpc = texture.type === 1016 ? 2 : texture.type === 1015 ? 4 : 1;
  return Math.round(images.reduce((sum, im) => sum + (im?.width || 0) * (im?.height || 0) *
    (im?.depth || 1), 0) * channels * bpc * (texture.generateMipmaps ? 4 / 3 : 1));
}

export function measureTextures(scenes) {
  const seen = new Set();
  function visit(t) { if (t?.isTexture) seen.add(t); }
  for (const scene of scenes) {
    visit(scene.background);
    visit(scene.environment);
    scene.traverse(o => {
      if (!o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const mat of mats) {
        for (const t of Object.values(mat)) visit(t);
        if (mat.uniforms) for (const item of Object.values(mat.uniforms)) visit(item?.value);
      }
    });
  }
  let bytes = 0;
  for (const t of seen) bytes += textureBytes(t);
  return { bytes, count: seen.size };
}

let current;
export function attachPerfRenderer(renderer, name) {
  const detach = current?.attach(renderer, name);
  return () => detach?.();
}
export function noteUpdate() { current?.update(); }
export function isPerfEnabled() { return !!current; }
export function togglePerformance(renderer, getState, enabled) {
  current?.dispose();
  current = null;
  if (!enabled) return;
  const sample = createFrameWindow(), roots = new Set(), disposers = new Set();
  const panel = document.createElement('aside');
  panel.id = 'st-perf';
  panel.setAttribute('aria-label','성능 보기');
  panel.innerHTML = '<output aria-live="off"></output><div><button type="button">기록 복사</button> <button type="button">접기</button></div>';
  const [copy, fold] = panel.querySelectorAll('button');
  const out = panel.querySelector('output');
  document.body.append(panel);
  let last = null, label = '', lastAt = 0, line = '', updates = 0, passes = 0, active = renderer;
  let calls = 0, triangles = 0, queued = false, memory = {bytes:0, count:0}, measuredAt = -Infinity;
  const reset = () => { sample.clear(); roots.clear(); lastAt = 0; measuredAt = -Infinity; last = null; memory = {bytes:0, count:0}; };
  const present = () => {
    if (!panel.isConnected) return;
    const now = performance.now();
    const state = getState();
    const svg = document.querySelector('.jovian-screen');
    const scene = svg ? '목성계 · SVG' : label || state.scene;
    if (now - lastAt > 2000 || scene !== last?.scene) sample.clear();
    if (roots.size && now - measuredAt > 1200) {
      memory = measureTextures(roots);
      measuredAt = now;
      roots.clear();
    }
    const {fps, p95, frames} = sample.read();
    const m = active.info.memory;
    const bytes = Math.max(memory.bytes, active === renderer ? state.textureBytes || 0 : 0);
    const kind = state.mobile ? '휴대' : 'PC';
    const summary = !frames ? '그리기 대기' : `${fps.toFixed(1)} FPS · p95 ${p95.toFixed(1)} ms`;
    const content = [
      `${scene} · ${kind} · ${innerWidth}×${innerHeight}`,
      svg ? '평면 · GPU 집계 제외' : summary,
      ...(svg ? [] : [
        `${last?.calls ?? 0} 호출 · ${(last?.triangles || 0).toLocaleString()} 삼각형`,
        `그림 ${m.textures} · 도형 ${m.geometries} · 추정 ${(bytes / 1048576).toFixed(1)} MiB`,
        `DPR ${active.getPixelRatio().toFixed(2)} · ${state.quality} · ${state.level ?? 0}단계`,
        ...(state.adaptive ? [`유효 평균 ${state.adaptive.average.toFixed(1)} ms · ${state.adaptive.observe ? '비교 ' : ''}판정 ${state.adaptive.level}단계`] : []),
        `갱신 ${updates} · 렌더 ${passes} · ${state.target || '자유'} FPS 목표`
      ])
    ];
    line = [state.build || 'local', new Date().toISOString(), ...content, '최근 2초'].join(' | ');
    out.textContent = content.join('\n');
  };
  const attach = (target, name = '') => {
    const render = target.render;
    target.render = function(scene, camera) {
      const before = target.info.render;
      const previousCalls = before.calls, previousTriangles = before.triangles;
      const result = render.call(target, scene, camera);
      if (target !== active) { active = target; reset(); }
      roots.add(scene);
      label = name;
      const info = target.info.render;
      calls += info.calls - (target.info.autoReset ? 0 : previousCalls);
      triangles += info.triangles - (target.info.autoReset ? 0 : previousTriangles);
      if (!queued) {
        queued = true;
        queueMicrotask(() => {
          if (!panel.isConnected) return;
          const now = performance.now(), scene = label || getState(true).scene;
          if (scene !== last?.scene) sample.clear();
          sample.add(now);
          last = {scene, calls, triangles};
          calls = triangles = 0;
          queued = false;
          lastAt = now;
          passes++;
        });
      }
      return result;
    };
    const detach = () => {
      target.render = render;
      if (target === active) { active = renderer; reset(); label = ''; }
      disposers.delete(detach);
    };
    disposers.add(detach);
    return detach;
  };
  const timer = setInterval(present, 500);
  document.addEventListener('visibilitychange', reset);
  copy.onclick = async () => {
    present();
    try { await navigator.clipboard.writeText(line); copy.textContent = '복사 완료'; }
    catch {
      let field = panel.querySelector('input');
      if (!field) {
        field = document.createElement('input');
        field.readOnly = true;
        field.setAttribute('aria-label', '성능 기록을 선택해 복사하세요');
        panel.append(field);
      }
      field.value = line;
      field.select();
    }
  };
  fold.onclick = () => { out.hidden = !out.hidden; fold.textContent = out.hidden ? '펼치기' : '접기'; };
  current = { attach, update(){updates++;}, dispose() {
    clearInterval(timer);
    document.removeEventListener('visibilitychange',reset);
    for (const detach of disposers) detach();
    panel.remove();
  }};
  attach(renderer);
  present();
}
