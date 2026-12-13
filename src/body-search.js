// Lucian UX/UI Prompt #429 · MIT License (c) 2026 Seokwoooo · https://lucianlabs.dev/uxui-prompt/#429
import { setFlightGoalBadge } from './celestial-travel-ui.js';

const normalize = value => (value ?? '').normalize('NFKC').trim().toLowerCase();

// NFKC yields leading consonants for keyboard queries such as ㅎㅅ.
const initials = value => normalize(value).replace(/[가-힣]/g, syllable =>
  String.fromCharCode(0x1100 + Math.floor((syllable.charCodeAt(0) - 0xac00) / 588)));

export function findRegisteredBodies(order, byId, text) {
  const query = normalize(text);
  const useInitials = /^[ᄀ-ᄒ]+$/.test(query);
  const direct = [];
  const related = [];
  for (const id of order) {
    const body = byId.get(id);
    if (!body) continue;
    const names = [body.name, id, body.cfg.en].map(normalize).filter(Boolean);
    if (names.some(name => name.includes(query)) || (useInitials && initials(body.name).includes(query))) direct.push(body);
    else {
      const host = byId.get(body.cfg.of);
      const terms = [body.cfg.kind, host?.name, host?.id, host?.cfg.en];
      if (terms.some(term => normalize(term).includes(query)) || (useInitials && initials(host?.name).includes(query))) related.push(body);
    }
  }
  return [...direct, ...related];
}

export function installBodySearch({ selector, planetList, order, byId, choose }) {
  const input = selector.querySelector('#body-search');
  const list = selector.querySelector('#body-matches');
  const clear = selector.querySelector('#body-search-clear');
  const status = selector.querySelector('#body-search-status');
  const stepper = selector.querySelector('.stepper');
  let active = -1;

  function activate(index, scroll = true) {
    list.children[active]?.setAttribute('aria-selected', 'false');
    active = index;
    const item = list.children[index];
    if (!item) {
      input.removeAttribute('aria-activedescendant');
      return;
    }
    item.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', item.id);
    if (scroll) item.scrollIntoView({ block: 'nearest' });
  }

  function render(showAll = false) {
    const query = input.value.trim();
    const searching = Boolean(query || showAll);
    const matches = searching ? findRegisteredBodies(order, byId, query) : [];
    list.replaceChildren();
    active = -1;
    planetList.hidden = stepper.hidden = searching;
    clear.hidden = !searching;
    list.hidden = !matches.length;
    input.setAttribute('aria-expanded', String(!list.hidden));
    status.textContent = searching
      ? matches.length ? `검색 결과 ${matches.length}개` : '일치하는 천체가 없습니다. 검색어를 지우고 다시 찾아보세요.'
      : '';
    for (const body of matches) {
      const option = document.createElement('div');
      option.role = 'option';
      option.id = `body-match-${body.id}`;
      option.dataset.body = body.id;
      option.setAttribute('aria-selected', 'false');
      const name = document.createElement('strong');
      const meta = document.createElement('span');
      name.textContent = body.name;
      if (body.cfg.en && body.cfg.en !== body.name) {
        const second = document.createElement('small');
        second.lang = 'en';
        second.textContent = body.cfg.en;
        name.append(' ', second);
      }
      const host = byId.get(body.cfg.of);
      meta.textContent = host ? `${host.name}의 위성` : body.cfg.kind;
      option.append(name, meta);
      if (selector.dataset.flightTarget === body.id) setFlightGoalBadge(option, true);
      list.append(option);
    }
    activate(matches.length ? 0 : -1, false);
    list.scrollTop = 0;
  }

  function reset() {
    input.value = '';
    render();
  }
  input.addEventListener('input', () => render());
  input.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229) {
      // Escape during Hangul composition belongs to the editor, not the flight UI.
      event.stopPropagation();
      return;
    }
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
      event.preventDefault();
      const down = event.key === 'ArrowDown';
      if (list.hidden && !input.value.trim()) {
        render(true);
        if (!down) activate(list.children.length - 1);
      } else if (list.children.length) {
        activate((active + (down ? 1 : -1) + list.children.length) % list.children.length);
      }
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      if (!event.repeat) choose(list.children[active].dataset.body, 'search');
    } else if (event.key === 'Escape') {
      event.preventDefault();
      selector.querySelector('#native-selector-close').click();
    }
  });
  list.addEventListener('click', event => {
    const option = event.target.closest('[role="option"]');
    if (option) choose(option.dataset.body, 'search');
  });
  clear.onclick = () => { reset(); input.focus(); };
  return { reset, focus: () => input.focus({ preventScroll: true }) };
}
