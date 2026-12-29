import type { LabId } from './light-lab/model';
import { RULEBOOK_CHAPTERS, type RulebookSection, type RulebookIllustration } from './content';
import { SOURCES } from '../exploration/catalog';
import { EVIDENCE_KIND_LABELS } from '../exploration/panel-text';
import { searchRulebook } from './search';
import './rulebook.css';
import { coachMenu } from '../coach-mark.js';

interface RulebookOptions {
  onCoach?: (id:string) => void;
  onClose?: () => void;
  sectionId?: string;
  returnFocus?: HTMLElement | null;
}

const chapters = RULEBOOK_CHAPTERS;
const lessonEntries: Record<string, { chapterId: string; sectionPrefix?: string }> = {
  earth: { chapterId: 'sun-earth', sectionPrefix: '지구' },
  mars: { chapterId: 'mars-io', sectionPrefix: '화성' },
  io: { chapterId: 'mars-io', sectionPrefix: '이오' },
  jupiter: { chapterId: 'jupiter-lesson' },
  titan: { chapterId: 'titan-lesson' },
  deimos: { chapterId: 'deimos-exploration', sectionPrefix: '데이모스에 직접 접근하기' },
  'deimos-photo': { chapterId: 'deimos-exploration', sectionPrefix: '화성 가장자리에 걸쳐 찍기' },
  'deimos-light': { chapterId: 'deimos-exploration', sectionPrefix: '조명 전환과 실제 관측 사진 비교' },
  'deimos-sol': { chapterId: 'deimos-exploration', sectionPrefix: '같은 시각의 하늘과 두 위성 비교' },
  phobos: { chapterId: 'phobos-exploration', sectionPrefix: '포보스에 직접 접근하기' },
  'phobos-photo': { chapterId: 'phobos-exploration', sectionPrefix: '스틱니 충돌구 촬영하기' },
  'mars-moons': { chapterId: 'phobos-exploration', sectionPrefix: '포보스는 왜 서쪽에서 뜰까?' },
  'phobos-transit': { chapterId: 'phobos-exploration', sectionPrefix: '태양 앞을 지나는 포보스' },
};
let activeDialog: HTMLDialogElement | null = null;
let lastChapter = 0;

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K, className = '', label = '',
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label) node.textContent = label;
  return node;
}

function button(className: string, label: string): HTMLButtonElement {
  const node = element('button', className, label);
  node.type = 'button';
  return node;
}

type LabOpener = (id: LabId, trigger: HTMLButtonElement, host: HTMLElement, preview: HTMLElement | null) => void;

type IllustrationViewer = (item: RulebookIllustration, trigger: HTMLButtonElement) => void;

function illustration(item: RulebookIllustration, onView: IllustrationViewer, eager = false): HTMLElement {
  const figure = element('figure', 'rb-figure');
  const frame = element('div', 'rb-figure-frame');
  const img = element('img');
  const expand = button('rb-expand-figure', '그림 확대');
  expand.dataset.testid = 'rulebook-figure-expand';
  expand.setAttribute('aria-label', '그림 확대 · ' + item.caption);
  expand.addEventListener('click', () => onView(item, expand));
  img.alt = item.alt;
  img.loading = eager ? 'eager' : 'lazy';
  img.decoding = 'async';
  img.addEventListener('error', () => {
    frame.classList.add('rb-image-unavailable');
    expand.disabled = true;
    img.remove();
    frame.append(element('p', '', item.alt), element('small', '', '그림을 불러오지 못했습니다. 아래 설명을 참고하세요.'));
  }, { once: true });
  img.src = item.src;
  frame.append(img);
  const caption = element('figcaption');
  caption.append(element('span', '', item.caption), expand);
  figure.append(frame, caption);
  return figure;
}

function articleSection(section: RulebookSection, index: number, onView: IllustrationViewer, onLab: LabOpener): HTMLElement {
  const node = element('section', 'rb-section');
  const heading = element('h3', '', section.title);
  heading.id = 'rulebook-section-' + index;
  heading.tabIndex = -1;
  node.setAttribute('aria-labelledby', heading.id);
  node.append(heading);
  for (const paragraph of section.paragraphs) node.append(element('p', 'rb-paragraph', paragraph));
  if (section.steps?.length) {
    const list = element('ol', 'rb-steps');
    for (const step of section.steps) list.append(element('li', '', step));
    node.append(list);
  }
  let preview: HTMLElement | null = null;
  if (section.illustrations.length) {
    const grid = element('div', 'rb-figures');
    grid.dataset.count = String(section.illustrations.length);
    for (const [i, item] of section.illustrations.entries()) {
      grid.append(illustration(item, onView, index === 0 && i === 0));
    }
    preview = grid;
    node.append(grid);
  }
  if (section.labId) {
    const open = button('light-lab-start', '실험 시작');
    open.dataset.testid = 'light-lab-start-' + section.labId;
    open.setAttribute('aria-describedby', heading.id);
    open.setAttribute('aria-expanded', 'false');
    const host = element('div', 'light-lab-host');
    host.id = 'light-lab-host-' + section.labId;
    host.hidden = true;
    open.setAttribute('aria-controls', host.id);
    open.addEventListener('click', () => onLab(section.labId!, open, host, preview));
    node.insertBefore(open, preview);
    node.insertBefore(host, preview);
  }
  if (section.tip) {
    const tip = element('aside', 'rb-tip');
    tip.append(element('strong', '', '관측 포인트'), element('p', '', section.tip));
    node.append(tip);
  }
  if (section.sourceIds?.length) {
    const sources = element('details', 'rb-sources');
    const summary = element('summary', '', '출처 카드 · 공개 관측 자료와 연구 모형');
    sources.append(summary);
    for (const id of section.sourceIds) {
      const source = SOURCES[id];
      if (!source) continue;
      const card = element('article', 'rb-source-card');
      card.append(
        element('strong', '', source.title),
        element('small', '', [source.provider, source.observedAt, EVIDENCE_KIND_LABELS[source.kind]].filter(Boolean).join(' · ')),
        element('p', '', source.description),
      );
      const link = element('a', '', '출처 열기 ↗');
      link.href = source.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', source.title + ' 출처 열기');
      card.append(link);
      sources.append(card);
    }
    node.append(sources);
  }
  return node;
}

export function isRulebookOpen(): boolean {
  return !!activeDialog;
}

export function closeRulebook(): void {
  if (activeDialog?.open) activeDialog.close();
}

/**
 * A single native modal is shared by both flight modes. Each launcher can
 * suspend its own controls and supply a matching resume action.
 */
export function openRulebook(options: RulebookOptions = {}): boolean {
  if (activeDialog) return false;
  const launcher = options.returnFocus === undefined
    ? document.activeElement instanceof HTMLElement ? document.activeElement : null
    : options.returnFocus;
  const lessonEntry = options.sectionId ? lessonEntries[options.sectionId] : undefined;
  const initial = chapters.findIndex(chapter => chapter.id === (lessonEntry?.chapterId ?? options.sectionId));
  let chapterIndex = initial < 0 ? lastChapter : initial;
  const startSection = lessonEntry?.sectionPrefix
    ? chapters[chapterIndex].sections.findIndex(section => section.title.startsWith(lessonEntry.sectionPrefix!))
    : -1;
  let tocOpen = false;
  let query = '';
  let closed = false;
  let coachId: string | undefined;
  let imageView: { panel: HTMLElement; trigger: HTMLButtonElement } | null = null;
  let labView: { controller: AbortController; trigger: HTMLButtonElement; host: HTMLElement; preview: HTMLElement | null } | null = null;


  const dialog = element('dialog', 'rulebook-dialog');
  dialog.id = 'rulebook-dialog';
  dialog.dataset.testid = 'rulebook-dialog';
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'rulebook-title');

  const header = element('header', 'rb-header');
  const title = element('h2', 'rb-title', '롤북 · 탐사 가이드');
  title.id = 'rulebook-title';
  title.tabIndex = -1;
  const tocToggle = button('rb-toc-toggle', '목차');
  tocToggle.setAttribute('aria-expanded', 'false');
  tocToggle.setAttribute('aria-controls', 'rulebook-chapters');
  tocToggle.dataset.testid = 'rulebook-toc-toggle';
  const close = button('rb-close', '닫기');
  close.dataset.testid = 'rulebook-close';
  close.addEventListener('click', () => dialog.close());

  const searchGroup = element('div', 'rb-search');
  const search = element('input');
  search.type = 'search';
  search.id = 'rulebook-search';
  search.dataset.testid = 'rulebook-search';
  search.setAttribute('aria-label', '탐사 가이드 검색');
  search.placeholder = '천체, 기능, 단축키 검색';
  search.autocomplete = 'off';
  const clear = button('rb-clear-search', '검색 지우기');
  clear.hidden = true;
  function resetSearch() {
    search.value = '';
    setQuery('');
    search.focus();
  }
  clear.addEventListener('click', resetSearch);
  search.setAttribute('aria-controls', 'rulebook-content');
  searchGroup.append(search, clear);
  header.append(title, searchGroup, tocToggle, close);

  const body = element('div', 'rb-body');
  const sidebar = element('nav', 'rb-sidebar');
  sidebar.id = 'rulebook-chapters';
  sidebar.setAttribute('aria-label', '롤북 목차');
  sidebar.dataset.testid = 'rulebook-chapters';
  sidebar.append(element('p', 'rb-sidebar-title', '목차'));
  const chapterList = element('div', 'rb-chapter-list');
  const chapterButtons = chapters.map((chapter, index) => {
    const control = button('rb-chapter', '');
    control.dataset.chapter = chapter.id;
    control.dataset.testid = 'rulebook-chapter-' + chapter.id;
    control.append(element('span', 'rb-chapter-number', String(index + 1).padStart(2, '0')),
      element('span', 'rb-chapter-name', chapter.title));
    control.addEventListener('click', () => selectChapter(index));
    chapterList.append(control);
    return control;
  });
  sidebar.append(chapterList);

  const content = element('article', 'rb-content');
  content.id = 'rulebook-content';
  content.dataset.testid = 'rulebook-content';
  content.setAttribute('aria-label', '탐사 가이드 본문');
  content.tabIndex = 0;
  const status = element('p', 'rb-status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');

  const footer = element('footer', 'rb-footer');
  const prev = button('rb-navigation', '이전 장');
  const next = button('rb-navigation rb-navigation-next', '다음 장');
  const position = element('span', 'rb-position');
  prev.dataset.testid = 'rulebook-prev';
  next.dataset.testid = 'rulebook-next';
  prev.addEventListener('click', () => selectChapter(chapterIndex - 1));
  next.addEventListener('click', () => selectChapter(chapterIndex + 1));
  footer.append(prev, position, next);
  body.append(sidebar, content);
  dialog.append(header, body, status, footer);

  function setToc(open: boolean) {
    tocOpen = open;
    dialog.dataset.tocOpen = String(open);
    tocToggle.setAttribute('aria-expanded', String(open));
    if (open) chapterButtons[chapterIndex]?.focus({ preventScroll: true });
  }

  function closeLab(focus = false) {
    if (!labView) return;
    const { controller, trigger, host, preview } = labView;
    labView = null;
    controller.abort();
    host.hidden = true;
    host.replaceChildren();
    trigger.parentElement?.removeAttribute('data-lab-open');
    trigger.hidden = false;
    trigger.setAttribute('aria-expanded','false');
    if (preview) preview.hidden = false;
    if (focus && trigger.isConnected) {
      trigger.focus({preventScroll: true});
      trigger.scrollIntoView({behavior:'auto',block:'nearest'});
    }
  }
  async function openLab(id: LabId, trigger: HTMLButtonElement, host: HTMLElement, preview: HTMLElement | null) {
    closeLab();
    const controller = new AbortController();
    labView = { controller, trigger, host, preview };
    host.hidden = false;
    trigger.setAttribute('aria-expanded','true');
    const pending = element('p', 'rb-paragraph', '실험을 준비하고 있어요.');
    pending.setAttribute('role','status');
    const cancel = button('light-lab-close','실험 닫기');
    cancel.dataset.testid = 'light-lab-close';
    cancel.addEventListener('click', () => closeLab(true), {signal:controller.signal});
    host.replaceChildren(pending,cancel);
    trigger.hidden = true;
    if (preview) preview.hidden = true;
    cancel.focus({preventScroll:true});
    try {
      const { mountLightLab } = await import('./light-lab/runtime');
      if (controller.signal.aborted || closed || !dialog.open || !host.isConnected) return;
      mountLightLab(id, {host, signal: controller.signal, onClose: () => closeLab(true)});
      trigger.parentElement?.setAttribute('data-lab-open','true');
    } catch {
      if (controller.signal.aborted || closed || !host.isConnected) return;
      if (preview) preview.hidden = false;
      pending.textContent = '지금은 그림과 설명으로 비교할 수 있어요.';
    }
  }
  function renderChapter(focus = false, sectionIndex?: number) {
    closeLab();
    const chapter = chapters[chapterIndex];
    const intro = element('div', 'rb-intro');
    intro.append(element('p', 'rb-reading-position', String(chapterIndex + 1).padStart(2, '0') + ' / ' + String(chapters.length).padStart(2, '0')));
    const heading = element('h2', 'rb-chapter-title', chapter.title);
    heading.tabIndex = -1;
    intro.append(heading, element('p', 'rb-subtitle', chapter.subtitle));
    if (options.onCoach) {
      const coach = coachMenu(id => { coachId = id; dialog.close(); }, chapter.id);
      if (coach) intro.append(coach);
    }
    content.replaceChildren(intro);
    for (const [index, section] of chapter.sections.entries()) content.append(articleSection(section, index, openIllustration, openLab));
    content.scrollTop = 0;
    lastChapter = chapterIndex;
    for (const [index, control] of chapterButtons.entries()) {
      if (index === chapterIndex) control.setAttribute('aria-current', 'page');
      else control.removeAttribute('aria-current');
    }
    position.textContent = (chapterIndex + 1) + ' / ' + chapters.length + '장';
    prev.disabled = chapterIndex === 0;
    next.disabled = chapterIndex === chapters.length - 1;
    footer.hidden = false;
    status.textContent = chapter.title;
    if (sectionIndex !== undefined) {
      const sectionHeading = content.querySelector<HTMLElement>('#rulebook-section-' + sectionIndex);
      sectionHeading?.focus({ preventScroll: true });
      sectionHeading?.scrollIntoView({ behavior: 'auto', block: 'start' });
      const starter = sectionHeading?.parentElement?.querySelector<HTMLButtonElement>('.light-lab-start');
      if (starter) {
        starter.focus({preventScroll: true});
        starter.scrollIntoView({behavior:'auto',block:'nearest'});
      }
    } else if (focus) heading.focus({ preventScroll: true });
  }

  function selectChapter(index: number, sectionIndex?: number) {
    if (index < 0 || index >= chapters.length) return;
    chapterIndex = index;
    search.value = '';
    query = '';
    clear.hidden = true;
    setToc(false);
    renderChapter(true, sectionIndex);
  }

  function setQuery(value: string) {
    closeLab();
    query = value.trim();
    clear.hidden = !query;
    if (!query) {
      renderChapter();
      return;
    }
    const matches = searchRulebook(query);
    const intro = element('div', 'rb-intro');
    intro.append(element('h2', 'rb-chapter-title', '검색 결과'));
    const results = element('div', 'rb-search-results');
    const chapterGroups = new Map<string, HTMLElement>();
    for (const match of matches) {
      const found = button('rb-search-result', '');
      found.dataset.chapter = match.chapterId;
      found.dataset.section = String(match.sectionIndex);
      found.append(element('span', 'rb-result-context', match.chapterTitle + ' · 설명 읽기'),
        element('strong', '', match.sectionTitle));
      if (match.matchedFeatures.length) {
        const labels = match.matchedFeatures.slice(0, 6).join(' · ');
        const remaining = match.matchedFeatures.length - 6;
        found.append(element('span', 'rb-result-features', '관련 기능 · ' + labels + (remaining > 0 ? ' 외 ' + remaining + '개' : '')));
      }
      if (match.excerpt) found.append(element('span', 'rb-result-excerpt', match.excerpt));
      found.addEventListener('click', () => selectChapter(match.chapterIndex, match.sectionIndex));
      let group = chapterGroups.get(match.chapterId);
      if (!group) {
        group = element('section', 'rb-result-group');
        const groupTitle = element('h3', 'rb-group-title', match.chapterTitle);
        groupTitle.id = 'rb-result-group-' + match.chapterId;
        group.setAttribute('aria-labelledby', groupTitle.id);
        group.append(groupTitle);
        chapterGroups.set(match.chapterId, group);
        results.append(group);
      }
      group.append(found);
    }
    const count = matches.length;
    intro.append(element('p', 'rb-subtitle', '“' + query + '” 검색 · ' + count + '개 항목'));
    if (matches[0]?.approximate) intro.append(element('p', 'rb-subtitle', '정확히 일치하는 항목이 없어 비슷한 기능 이름을 표시합니다.'));
    if (!count) {
      const empty = element('div', 'rb-empty-search');
      const reset = button('rb-empty-reset', '전체 목차로 돌아가기');
      reset.addEventListener('click', () => {
        resetSearch();
        if (window.matchMedia('(max-width: 780px)').matches) setToc(true);
        else chapterButtons[chapterIndex].focus();
      });
      empty.append(element('p', '', '일치하는 설명이 없습니다. 천체 이름, 장비 또는 단축키로 다시 찾아보세요.'), reset);
      results.append(empty);
    }
    content.replaceChildren(intro, results);
    content.scrollTop = 0;
    footer.hidden = true;
    status.textContent = count + '개 검색 결과';
    setToc(false);
  }

  function openIllustration(item: RulebookIllustration, trigger: HTMLButtonElement) {
    if (imageView) return;
    const panel = element('section', 'rb-zoom-view');
    panel.dataset.testid = 'rulebook-image-viewer';
    const heading = element('h2', '', '확대 그림');
    heading.id = 'rulebook-image-title';
    const toolbar = element('div', 'rb-zoom-toolbar');
    const fit = button('rb-zoom-mode', '화면에 맞춤');
    fit.dataset.testid = 'rulebook-image-fit';
    const actual = button('rb-zoom-mode', '원본 크기');
    actual.dataset.testid = 'rulebook-image-actual';
    const done = button('rb-zoom-close', '그림 닫기');
    done.dataset.testid = 'rulebook-image-close';
    toolbar.append(heading, fit, actual, done);

    const viewport = element('div', 'rb-image-viewport');
    viewport.tabIndex = 0;
    viewport.setAttribute('aria-label', '확대 그림 보기 영역. 원본 크기에서는 스크롤하여 이동할 수 있습니다.');
    const large = element('img');
    large.alt = item.alt;
    large.decoding = 'async';
    large.addEventListener('error', () => {
      actual.disabled = true;
      large.remove();
      viewport.append(element('p', '', item.alt), element('p', '', '그림을 불러오지 못했습니다.'));
    }, { once: true });
    large.src = item.src;
    viewport.append(large);
    const caption = element('p', 'rb-zoom-caption', item.caption);

    function setFit(value: boolean) {
      viewport.dataset.fit = String(value);
      fit.setAttribute('aria-pressed', String(value));
      actual.setAttribute('aria-pressed', String(!value));
      viewport.scrollTop = 0;
      viewport.scrollLeft = 0;
    }

    fit.addEventListener('click', () => setFit(true));
    actual.addEventListener('click', () => setFit(false));
    done.addEventListener('click', closeIllustration);
    setFit(true);
    panel.append(toolbar, viewport, caption);
    imageView = { panel, trigger };
    dialog.dataset.imageOpen = 'true';
    for (const layer of [header, body, footer]) layer.inert = true;
    dialog.setAttribute('aria-labelledby', heading.id);
    dialog.append(panel);
    done.focus({ preventScroll: true });
  }

  function closeIllustration() {
    if (!imageView) return;
    const { panel, trigger } = imageView;
    imageView = null;
    panel.remove();
    delete dialog.dataset.imageOpen;
    for (const layer of [header, body, footer]) layer.inert = false;
    dialog.setAttribute('aria-labelledby', title.id);
    let attempts = 0;
    const restore = () => {
      if (imageView || !dialog.open || !trigger.isConnected) return;
      trigger.focus({ preventScroll: true });
      if (document.activeElement !== trigger && ++attempts < 10) requestAnimationFrame(restore);
    };
    requestAnimationFrame(restore);
  }

  search.addEventListener('input', () => setQuery(search.value));
  tocToggle.addEventListener('click', () => setToc(!tocOpen));
  renderChapter();

  // A document-level flight listener may also watch Escape, arrows, number
  // keys or Space. Isolate these events from the underlying flight while
  // preserving browser defaults (typing, scrolling, button activation).
  function isolateKeys(event: KeyboardEvent) {
    if (!dialog.open) return;
    event.stopImmediatePropagation();
    if (event.type !== 'keydown') return;
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      if (imageView) closeIllustration();
      else if (tocOpen && window.matchMedia('(max-width: 780px)').matches) {
        setToc(false);
        tocToggle.focus({ preventScroll: true });
      } else if (labView) closeLab(true);
      else dialog.close();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = Array.from(dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex="0"]',
    )).filter(node => !node.hidden && !node.closest('[inert]') && node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    const outside = !(active instanceof Node && dialog.contains(active));
    if (event.shiftKey && (active === title || active === first || outside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || outside)) {
      event.preventDefault();
      first.focus();
    }
  }

  function cleanup(notify: boolean) {
    if (closed) return;
    closed = true;
    closeLab();
    window.removeEventListener('keydown', isolateKeys, true);
    window.removeEventListener('keyup', isolateKeys, true);
    window.removeEventListener('keypress', isolateKeys, true);
    if (activeDialog === dialog) {
      activeDialog = null;
      delete document.documentElement.dataset.rulebookOpen;
    }
    dialog.remove();
    if (!notify) return;
    try {
      options.onClose?.();
      if (coachId) options.onCoach?.(coachId);
    } finally {
      if (!coachId && launcher && launcher.isConnected) {
        let attempts = 0;
        let interacted = false;
        const stopRestoration = () => { interacted = true; };
        const finishRestoration = () => {
          window.removeEventListener('pointerdown', stopRestoration, true);
          window.removeEventListener('keydown', stopRestoration, true);
        };
        const launcherPanel = launcher.closest('[role="dialog"]');
        // The classroom may focus its own heading as it becomes active
        // again. A new user input, however, cancels a pending restoration.
        window.addEventListener('pointerdown', stopRestoration, true);
        window.addEventListener('keydown', stopRestoration, true);
        const restore = () => {
          if (interacted || isRulebookOpen() || !launcher.isConnected) {
            finishRestoration();
            return;
          }
          if (launcher.getClientRects().length > 0 && !launcher.closest('[inert]')) {
            const focused = document.activeElement;
            const classroomHeading = focused instanceof HTMLElement && focused.tabIndex === -1 &&
              focused.matches('h1,h2,h3,h4,h5,h6,[role="heading"]') &&
              launcherPanel !== null && focused.closest('[role="dialog"]') === launcherPanel;
            if (focused && focused !== document.body && focused !== document.documentElement &&
                focused !== launcher && focused.id !== 'viewport' && !classroomHeading) {
              finishRestoration();
              return;
            }
            launcher.focus({ preventScroll: true });
          }
          if (document.activeElement !== launcher && ++attempts < 60) requestAnimationFrame(restore);
          else finishRestoration();
        };
        requestAnimationFrame(restore);
      }
    }
  }

  dialog.addEventListener('close', () => cleanup(true), { once: true });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (imageView) closeIllustration();
    else if (tocOpen && window.matchMedia('(max-width: 780px)').matches) {
      setToc(false);
      tocToggle.focus({ preventScroll: true });
    } else if (labView) closeLab(true);
    else dialog.close();
  });
  document.body.append(dialog);
  activeDialog = dialog;
  document.documentElement.dataset.rulebookOpen = 'true';
  try {
    dialog.showModal();
  } catch {
    cleanup(false);
    return false;
  }
  window.addEventListener('keydown', isolateKeys, true);
  window.addEventListener('keyup', isolateKeys, true);
  window.addEventListener('keypress', isolateKeys, true);
  if (startSection >= 0) {
    const sectionHeading = content.querySelector<HTMLElement>('#rulebook-section-' + startSection);
    // Allow the modal's initial layout to settle before positioning the
    // requested subsection, rather than scrolling the underlying document.
    if (sectionHeading) requestAnimationFrame(() => {
      if (!dialog.open || !sectionHeading.isConnected) return;
      sectionHeading.focus({ preventScroll: true });
      content.scrollTop += sectionHeading.getBoundingClientRect().top -
        content.getBoundingClientRect().top - 16;
    });
  } else title.focus({ preventScroll: true });
  return true;
}
