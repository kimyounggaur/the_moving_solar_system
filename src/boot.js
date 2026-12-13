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
  retry.hidden = false;
  retry.onclick = () => location.reload();
  retry.focus({ preventScroll: true });
});
