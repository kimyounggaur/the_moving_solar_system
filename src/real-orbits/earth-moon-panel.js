import { loadAstronomy } from './load-astronomy.js';
import { createLunarView } from './lunar-view.js';
import { createEclipseLesson } from './eclipse-lesson.js';
import { createJupiterView } from './jupiter-today-view.js';
import './earth-moon.css';

const names = { 'earth-moon':'지구와 달', eclipse:'삭 비교', jupiter:'목성 위성' };

export function createEarthMoonPanel(api) {
  let mounted = null, generation = 0, section, opener, view, detail, lastMs;
  const abort = new AbortController();
  function close(restore = true) {
    generation++;
    mounted?.dispose?.();
    mounted = null;
    section?.remove();
    section = null;
    if (restore && opener?.isConnected) opener.focus({preventScroll:true});
    opener = null;
  }
  function update(force = false) {
    if (!mounted) return;
    const utcMs = force ? api.snapshot().utcMs : api.frame?.utcMs ?? api.snapshot().utcMs;
    if (!Number.isFinite(utcMs) || (!force && lastMs === utcMs)) return;
    lastMs = utcMs;
    mounted.update(utcMs,force);
  }
  async function show(next, event) {
    mounted?.dispose?.();
    mounted = null;
    const token = ++generation;
    view = next;
    lastMs = null;
    section.querySelectorAll('[data-world]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.world === view)));
    detail.innerHTML = '<p role="status">천문 계산 자료를 준비하고 있어요.</p>';
    section.scrollTop = 0;
    try {
      const A = await loadAstronomy();
      const events = view==='jupiter' ? [] : await Promise.resolve(api.getEvents?.()??[]).catch(() => []);
      if (token !== generation) return;
      const context = { A, host:detail, api, event, events, refresh:() => update(true) };
      mounted = view==='jupiter' ? createJupiterView(context) : view==='eclipse' ? createEclipseLesson(context) : createLunarView(context);
      update(true);
    } catch (error) {
      if (token !== generation) return;
      mounted?.dispose?.();
      mounted = null;
      detail.innerHTML = '<p role="alert">천문 계산 자료를 열지 못했어요. 기본 날짜 지도는 계속 사용할 수 있어요.</p><button type="button">다시 시도</button>';
      detail.querySelector('button').onclick = () => show(next,event);
    }
  }
  function open(next = 'earth-moon', event) {
    if (abort.signal.aborted) return;
    if (!section) {
      opener = document.activeElement;
      section = document.createElement('section');
      section.className = 'st-world';
      section.setAttribute('aria-label','천체 상세 관측');
      section.innerHTML = `<nav aria-label="관측 대상">
        ${Object.entries(names).map(([key,label])=>`<button type="button" data-world="${key}">${label}</button>`).join('')}
        <button type="button" data-dismiss aria-label="상세 관측 닫기">닫기</button></nav>
        <div class="st-detail-body"></div>`;
      detail = section.querySelector('.st-detail-body');
      section.querySelector('[data-dismiss]').onclick = () => api.closeDetail();
      section.querySelectorAll('[data-world]').forEach(b => {
        b.onclick = () => show(b.dataset.world);
      });
      api.root.append(section);
    }
    const key = Object.hasOwn(names,next) ? next : 'earth-moon';
    section.querySelector('[data-world="'+key+'"]').focus({preventScroll:true});
    return show(key,event);
  }
  function dispose() {
    close(false);
    abort.abort();
  }
  api.signal?.addEventListener('abort',dispose,{once:true});
  return { open, close, update:() => update(), dispose };
}
