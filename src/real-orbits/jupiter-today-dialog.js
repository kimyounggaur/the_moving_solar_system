import { createSceneClock } from './scene-clock.js';
import { loadAstronomy } from './load-astronomy.js';
import { createJupiterView } from './jupiter-today-view.js';
import './earth-moon.css';

// The existing Jovian lesson can itself be nested inside another exploration
// screen. A modal keeps that model, its unsaved notes and camera alive.
export function openJupiterToday(onClose) {
  const dialog = document.createElement('dialog');
  dialog.className = 'st-world st-jupiter-dialog';
  dialog.setAttribute('aria-label','목성 위성의 오늘 배치');
  dialog.innerHTML = '<nav><button data-dismiss type="button" autofocus>목성계로 돌아가기</button></nav><div class="st-detail-body"></div>';
  const host = dialog.querySelector('.st-detail-body');
  const api = createSceneClock({maxExclusiveMs:Date.parse('2071-01-01T00:00:00+09:00')});
  let view, closed=false;
  function close() {
    if (closed) return;
    closed = true;
    view?.dispose();
    dialog.close();
    dialog.remove();
    onClose();
  }
  dialog.onclose = close;
  dialog.querySelector('button').onclick = close;
  document.body.append(dialog);
  dialog.showModal();
  async function open() {
    host.innerHTML = '<p role="status">목성의 위성 위치를 계산하고 있어요.</p>';
    try {
      const A = await loadAstronomy();
      if (!closed) view = createJupiterView({A,host,api});
    } catch {
      if (closed) return;
      host.innerHTML = '<p role="alert">위성 자료를 불러오지 못했어요.</p><button type="button">다시 시도</button>';
      host.querySelector('button').onclick = open;
    }
  }
  void open();
  return close;
}
