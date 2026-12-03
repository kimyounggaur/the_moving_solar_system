import './ship-instruments.css';

const pairs = [
  { key: 'main', names: ['main-left', 'main-right'], label: '주엔진', short: '주' },
  { key: 'reverse', names: ['reverse-left', 'reverse-right'], label: '역추진', short: '역' },
  { key: 'descent', names: ['descent-left', 'descent-right'], label: '상부 분사', short: '상' },
  { key: 'lift', names: ['lift-left', 'lift-right'], label: '하부 분사', short: '하' },
];

const amount = (output, name) => {
  const value = output?.[name];
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
};

// View-only. The frame's effective thrust values are the sole input.
export function createThrusterInstrument(parent) {
  const root = document.createElement('section');
  root.className = 'ship-thrust-instrument';
  root.hidden = true;
  root.setAttribute('aria-label', '추진구 상태');
  root.innerHTML = `
    <strong class="ship-thrust-heading">추진 상태</strong>
    <svg class="ship-thrust-map" viewBox="0 0 104 86" aria-hidden="true">
      <g class="ship-thrust-structure">
        <path d="M52 4 59 13 63 30 60 49 44 49 41 30 45 13Z"/>
        <path d="M33 16h7l3 6v24l-3 5H30l-3-5V22ZM64 16h7l6 6v24l-3 5H64l-3-5V22Z"/>
        <path d="M41 25H32M63 25h9M41 36H32M63 36h9"/>
        <path d="M31 65h42v11H31zM43 65l3-4h12l3 4"/>
      </g>
      <g class="ship-thrust-labels" text-anchor="middle"><text x="13" y="24">역</text><text x="13" y="48">주</text><text x="13" y="66">상</text><text x="13" y="85">하</text></g>
      <circle class="ship-thrust-dot" data-nozzle="reverse-left" cx="35" cy="20" r="3.7"/>
      <circle class="ship-thrust-dot" data-nozzle="reverse-right" cx="69" cy="20" r="3.7"/>
      <circle class="ship-thrust-dot" data-nozzle="main-left" cx="35" cy="49" r="3.7"/>
      <circle class="ship-thrust-dot" data-nozzle="main-right" cx="69" cy="49" r="3.7"/>
      <circle class="ship-thrust-dot" data-nozzle="descent-left" cx="35" cy="64" r="3.7"/>
      <circle class="ship-thrust-dot" data-nozzle="descent-right" cx="69" cy="64" r="3.7"/>
      <circle class="ship-thrust-dot" data-nozzle="lift-left" cx="35" cy="81" r="3.7"/>
      <circle class="ship-thrust-dot" data-nozzle="lift-right" cx="69" cy="81" r="3.7"/>
    </svg>
    <div class="ship-thrust-compact" aria-hidden="true">${pairs.map(pair =>
      `<span class="ship-thrust-pair"><b>${pair.short}</b>${pair.names.map(name => `<i class="ship-thrust-dot" data-nozzle="${name}"></i>`).join('')}</span>`).join('')}
    </div>
    <span class="ship-thrust-readout">대기</span>`;
  parent.appendChild(root);
  const dots = [...root.querySelectorAll('[data-nozzle]')];
  const readout = root.querySelector('.ship-thrust-readout');

  function update(output, visible = true) {
    if (root.hidden === visible) root.hidden = !visible;
    if (!visible) output = undefined;
    for (const dot of dots) {
      const level = amount(output, dot.dataset.nozzle);
      const active = level > 0;
      if (dot.classList.contains('is-active') !== active) dot.classList.toggle('is-active', active);
      const intensity = String(Math.round(level * 100) / 100);
      if (dot.style.getPropertyValue('--thrust-level') !== intensity) dot.style.setProperty('--thrust-level', intensity);
    }
    const labels = [];
    for (const pair of pairs) {
      const left = amount(output, pair.names[0]) > 0;
      const right = amount(output, pair.names[1]) > 0;
      if (left || right) labels.push(pair.label + (left === right ? '' : left ? ' 좌' : ' 우'));
    }
    const text = labels.join(' · ') || '대기';
    if (readout.textContent !== text) readout.textContent = text;
  }

  return { update, dispose: () => root.remove() };
}
