// The size buttons and the drawer contents keep their DOM identity across resizing.
export function installPanelSize(panel, heading, onResize) {
  const controls = document.createElement('div');
  controls.className = 'native-sheet-sizes';
  const fold = document.createElement('button');
  const expand = document.createElement('button');
  fold.type = expand.type = 'button';
  const title = heading.querySelector('h2,h3')?.textContent || '패널';
  function apply(size) {
    panel.dataset.size = size;
    fold.textContent = size === 'collapsed' ? '펼치기' : '접기';
    fold.setAttribute('aria-label', title + ' ' + fold.textContent);
    fold.setAttribute('aria-expanded', String(size !== 'collapsed'));
    expand.textContent = size === 'expanded' ? '기본 크기' : '크게';
    expand.setAttribute('aria-label', title + ' ' + expand.textContent);
    expand.setAttribute('aria-pressed', String(size === 'expanded'));
    if (onResize) onResize();
  }
  fold.onclick = () => apply(panel.dataset.size === 'collapsed' ? 'default' : 'collapsed');
  expand.onclick = () => apply(panel.dataset.size === 'expanded' ? 'default' : 'expanded');
  controls.append(fold, expand);
  heading.insertBefore(controls, heading.querySelector('button'));
  apply('default');
}
