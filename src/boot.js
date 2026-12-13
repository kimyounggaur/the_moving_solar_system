// Keep the entry and its recovery controls usable when WebGL cannot start.
import('./app.js').catch(error => {
  console.error('태양계 장면을 시작하지 못했습니다.', error);
  const intro = document.getElementById('intro');
  intro.dataset.phase = 'failed';
  for (const id of ['experience', 'ui', 'exploration-host']) document.getElementById(id).inert = true;
  for (const id of ['introGo', 'intro-exploration']) document.getElementById(id).disabled = true;
  document.getElementById('introStatus').textContent = '3D 화면을 시작하지 못했어요. 다시 시도하거나 WebGL 2를 지원하는 브라우저에서 열어 주세요.';
  const retry = document.getElementById('intro-retry');
  const flat = document.createElement('button');
  flat.id = 'landing-flat';
  flat.textContent = '달 착륙지 그림으로 보기';
  flat.onclick = async () => {
    flat.disabled = true;
    try {
      const { runLanding } = await import('./landing/landing-ui.js');
      await runLanding({ reduced: true });
    } catch {
      document.getElementById('introStatus').textContent = '달 착륙지 자료를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
    } finally {
      flat.disabled = false;
      flat.focus();
    }
  };
  retry.after(flat);
  const sky = document.createElement('button');
  sky.id = 'real-sky-flat';
  sky.textContent = '오늘의 태양계 · 평면 지도';
  sky.onclick = async () => {
    sky.disabled = true;
    let observation;
    function close(error) {
      observation?.dispose();
      delete window.__realSky;
      intro.inert = false;
      intro.style.display = '';
      sky.disabled = false;
      sky.focus({ preventScroll: true });
      if (error) document.getElementById('introStatus').textContent = '오늘의 태양계를 준비하지 못했습니다. 다시 열어 주세요.';
    }
    try {
      const { createRealSkyObservation } = await import('./real-sky-observation.js');
      observation = createRealSkyObservation({ flat: true, onExit: () => close(), onError: close });
      await observation.enter();
      if (!sky.disabled) return;
      intro.inert = true;
      intro.style.display = 'none';
      window.__realSky = observation.debug;
    } catch (error) {
      close(error);
    }
  };
  retry.before(sky);
  const guide = document.createElement('button');
  guide.id = 'habitable-zone-flat-guide';
  guide.textContent = '골디락스 영역 · 롤북 보기';
  guide.type = 'button';
  guide.onclick = async () => {
    guide.disabled = true;
    guide.setAttribute('aria-busy', 'true');
    const ready = () => {
      guide.disabled = false;
      guide.removeAttribute('aria-busy');
    };
    try {
      const { loadRulebook } = await import('./exploration/load-rulebook.ts');
      const { openRulebook } = await loadRulebook();
      if (!openRulebook({ sectionId: 'habitable-zone', returnFocus: guide, onClose: ready })) ready();
    } catch {
      ready();
      document.getElementById('introStatus').textContent = '롤북 그림을 준비하지 못했어요. 연결을 확인하고 다시 눌러 주세요.';
      guide.focus({ preventScroll: true });
    }
  };
  retry.before(guide);
  retry.hidden = false;
  retry.onclick = () => location.reload();
  retry.focus({ preventScroll: true });
});
