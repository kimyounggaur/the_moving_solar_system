export function createVersionCheck({ current, send, notify }) {
  let pending = false, announced = false;
  return async function check() {
    if (pending || announced) return;
    pending = true;
    try {
      const data = await send();
      if (!data || typeof data.id !== 'string' || !data.id || data.id === current ||
          !/^[0-9a-f]{7,64}$/i.test(data.sha)) return;
      notify();
      announced = true;
    } catch { /* Network and malformed responses are retried on the next trigger. */ }
    finally { pending = false; }
  };
}

export function watchUpdates(build, canReopen) {
  const url = new URL('version.json', document.baseURI);
  let last = -Infinity;
  const check = createVersionCheck({
    current: build.id,
    async send() {
      const response = await fetch(url, {cache:'no-store', signal: AbortSignal.timeout(12000)});
      return response.ok ? response.json() : null;
    },
    notify() {
      const notice = document.createElement('div');
      notice.className = 'solar-update';
      notice.setAttribute('role','status');
      notice.innerHTML = '<span>새 판이 있어요.</span><button type="button">다시 열기</button><button type="button">나중에</button>';
      const [reload,later] = notice.querySelectorAll('button');
      later.onclick = () => notice.remove();
      reload.onclick = () => {
        if (!canReopen() || document.querySelector('[aria-busy="true"]:not([hidden])')) {
          notice.querySelector('span').textContent = '저장과 관측을 마치고 비행 화면에서 다시 열어 주세요.';
          return;
        }
        if (confirm('저장하지 않은 내용은 사라질 수 있어요. 새 판으로 다시 열까요?')) location.reload();
      };
      document.body.append(notice);
    }
  });
  const visibleCheck = () => {
    if (document.hidden || performance.now() - last < 30000) return;
    last = performance.now();
    void check();
  };
  const timer = setInterval(visibleCheck, 3600000);
  document.addEventListener('visibilitychange',visibleCheck);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange',visibleCheck);
  };
}
