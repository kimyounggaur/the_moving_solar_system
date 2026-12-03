import { RULEBOOK_CHAPTERS, type RulebookChapter, type RulebookSection, type RulebookIllustration } from './content';
import './rulebook.css';

interface RulebookOptions {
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

function articleSection(section: RulebookSection, index: number, onView: IllustrationViewer): HTMLElement {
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
  if (section.illustrations.length) {
    const grid = element('div', 'rb-figures');
    grid.dataset.count = String(section.illustrations.length);
    for (const [i, item] of section.illustrations.entries()) {
      grid.append(illustration(item, onView, index === 0 && i === 0));
    }
    node.append(grid);
  }
  if (section.tip) {
    const tip = element('aside', 'rb-tip');
    tip.append(element('strong', '', '관측 포인트'), element('p', '', section.tip));
    node.append(tip);
  }
  return node;
}

function searchText(chapter: RulebookChapter, section: RulebookSection): string {
  return [chapter.title, chapter.subtitle, section.title, ...section.paragraphs,
    ...(section.steps ?? []), section.tip ?? '',
    ...section.illustrations.flatMap(item => [item.alt, item.caption])].join(' ');
}

function normalized(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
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
  let imageView: { panel: HTMLElement; trigger: HTMLButtonElement } | null = null;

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
  search.placeholder = '천체, 장비, 조작법 검색';
  search.autocomplete = 'off';
  const clear = button('rb-clear-search', '검색 지우기');
  clear.hidden = true;
  clear.addEventListener('click', () => {
    search.value = '';
    setQuery('');
    search.focus();
  });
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

  function renderChapter(focus = false, sectionIndex?: number) {
    const chapter = chapters[chapterIndex];
    const intro = element('div', 'rb-intro');
    intro.append(element('p', 'rb-reading-position', String(chapterIndex + 1).padStart(2, '0') + ' / ' + String(chapters.length).padStart(2, '0')));
    const heading = element('h2', 'rb-chapter-title', chapter.title);
    heading.tabIndex = -1;
    intro.append(heading, element('p', 'rb-subtitle', chapter.subtitle));
    content.replaceChildren(intro);
    for (const [index, section] of chapter.sections.entries()) content.append(articleSection(section, index, openIllustration));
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
    query = value.trim();
    clear.hidden = !query;
    if (!query) {
      renderChapter();
      return;
    }
    const terms = query.split(/\s+/).map(normalized).filter(Boolean);
    const intro = element('div', 'rb-intro');
    intro.append(element('h2', 'rb-chapter-title', '검색 결과'));
    const results = element('div', 'rb-search-results');
    let count = 0;
    for (const [chapterPosition, chapter] of chapters.entries()) {
      for (const [sectionIndex, section] of chapter.sections.entries()) {
        const haystack = normalized(searchText(chapter, section));
        if (!terms.every(term => haystack.includes(term))) continue;
        const found = button('rb-search-result', '');
        found.append(element('span', 'rb-result-context', chapter.title),
          element('strong', '', section.title));
        const excerpt = section.paragraphs[0] ?? section.steps?.[0] ?? '';
        if (excerpt) found.append(element('span', 'rb-result-excerpt', excerpt));
        found.addEventListener('click', () => selectChapter(chapterPosition, sectionIndex));
        results.append(found);
        count++;
      }
    }
    intro.append(element('p', 'rb-subtitle', '“' + query + '” 검색 · ' + count + '개 항목'));
    if (!count) results.append(element('p', 'rb-empty-search', '일치하는 설명이 없습니다. 행성 이름, 시점, 장비 이름 등을 검색해 보세요.'));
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
      } else dialog.close();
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
    } finally {
      if (launcher && launcher.isConnected) {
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
    } else dialog.close();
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
  if (startSection > 0) {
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
