import './solar-ui.css';
import { SOLAR_ROTATION_COPY } from './solar-rotation.js';

const TOGGLES = [
  ['enabled', '태양 활동 강조 보기'],
  ['surface', '표면'],
  ['corona', '코로나'],
  ['prominences', '홍염'],
  ['animate', '활동 움직임'],
];
const DEMO_NAMES = { flare: '플레어', cme: '코로나 질량 방출' };
const PHASE_NAMES = { rise: '시작', peak: '최대', fade: '감쇠', ended: '완료' };

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function setPressed(button, pressed) {
  const value = String(pressed);
  if (button.getAttribute('aria-pressed') !== value) button.setAttribute('aria-pressed', value);
}

export function createSolarUI({ activity, onObserve, onChange }) {
  const element = document.createElement('section');
  element.id = 'solar-panel';
  element.setAttribute('aria-labelledby', 'solar-title');
  element.innerHTML = `
    <h3 id="solar-title">태양 관측</h3>
    <p class="solar-note">관측 구조를 보기 쉽게 색·크기·시간을 조정했습니다.</p>
    <p id="solar-prominence-hint" class="solar-note" hidden>태양 활동 강조와 홍염 표시를 켜면 홍염을 옆에서 볼 수 있어요.</p>
    <button type="button" class="chip solar-wide" id="solar-enabled" aria-pressed="true">태양 활동 강조 보기 · 켜짐</button>
    <div class="solar-grid solar-layers" role="group" aria-label="태양 표시 레이어">
      <button type="button" class="chip" id="solar-surface" aria-pressed="true">표면 · 켜짐</button>
      <button type="button" class="chip" id="solar-corona" aria-pressed="true">코로나 · 켜짐</button>
      <button type="button" class="chip" id="solar-prominences" aria-pressed="true">홍염 · 켜짐</button>
    </div>
    <button type="button" class="chip solar-wide" id="solar-animate" aria-pressed="true">활동 움직임 · 켜짐</button>
    <div class="solar-grid" role="group" aria-label="태양 활동 강도">
      <button type="button" class="chip" id="solar-quiet" aria-pressed="true">평온</button>
      <button type="button" class="chip" id="solar-active" aria-pressed="false">활발</button>
    </div>
    <div class="solar-grid solar-observe" role="group" aria-label="태양 관측 지점">
      <button type="button" class="chip" id="solar-observe-surface">표면 관찰</button>
      <button type="button" class="chip" id="solar-observe-prominence" aria-describedby="solar-prominence-hint">홍염 관찰</button>
      <button type="button" class="chip" id="solar-observe-activity">활동 영역 보기</button>
      <button type="button" class="chip" id="solar-observe-rotation">${SOLAR_ROTATION_COPY.labels.highlightTitle}</button>
    </div>
    <div class="solar-grid solar-demos" role="group" aria-label="태양 활동 시범">
      <button type="button" class="chip" id="solar-flare">플레어 시범 재생</button>
      <button type="button" class="chip" id="solar-cme">질량 방출 시범</button>
      <button type="button" class="chip solar-wide" id="solar-stop" disabled>시범 중지</button>
    </div>
    <p class="solar-demo-status" id="solar-demo-status">관측할 시범을 선택하세요.</p>
    <p class="solar-note">시범 효과음은 관측 장면을 설명하는 연출음입니다.</p>
    <p class="solar-note" id="solar-pause-hint" hidden></p>
    <p class="solar-announcement" id="solar-announcement" role="status" aria-live="polite" aria-atomic="true"></p>
    <details class="solar-explanation">
      <summary>태양 활동 알아보기</summary>
      <dl>
        <dt>쌀알무늬</dt><dd>광구의 대류와 관련된 작은 밝은 영역과 어두운 경계입니다.</dd>
        <dt>흑점</dt><dd>주변 광구보다 온도가 낮아 어둡게 보이는 영역입니다. 태양 자전을 따라 이동합니다.</dd>
        <dt>홍염</dt><dd>자기장에 지탱된 플라즈마 구조입니다. 원판 앞에서 보면 필라멘트라고 부릅니다.</dd>
        <dt>플레어</dt><dd>한 활동 영역에서 빛과 복사가 급격히 증가하는 현상입니다.</dd>
        <dt>코로나 질량 방출</dt><dd>코로나의 플라즈마와 자기장이 우주로 방출되는 현상입니다. 시범에서는 구름의 팽창과 이동을 관찰합니다.</dd>
      </dl>
    </details>`;

  const buttons = Object.fromEntries([...element.querySelectorAll('button')].map(button => [button.id, button]));
  const status = element.querySelector('#solar-demo-status');
  const hint = element.querySelector('#solar-pause-hint');
  const announcement = element.querySelector('#solar-announcement');
  let lastAnnouncement = 'none';
  let isPaused = false;

  function changed(cue = false) {
    update(isPaused);
    onChange?.({ cue });
  }

  for (const [option] of TOGGLES) {
    buttons['solar-' + option].addEventListener('click', () => {
      activity.setOptions({ [option]: !activity.options[option] });
      changed(true);
    });
  }
  for (const [id, intensity] of [['quiet', 'quiet'], ['active', 'active']]) {
    buttons['solar-' + id].addEventListener('click', () => {
      const different = activity.options.intensity !== intensity;
      activity.setOptions({ intensity });
      changed(different);
    });
  }
  for (const name of ['surface', 'prominence', 'activity', 'rotation']) {
    buttons['solar-observe-' + name].addEventListener('click', () => onObserve?.(name));
  }
  for (const type of ['flare', 'cme']) {
    buttons['solar-' + type].addEventListener('click', () => {
      activity.startDemo(type, 0);
      lastAnnouncement = '';
      changed();
    });
  }
  buttons['solar-stop'].addEventListener('click', () => {
    activity.stopDemo();
    lastAnnouncement = 'none';
    setText(announcement, '시범을 중지했습니다.');
    changed();
  });

  function update(paused = false) {
    isPaused = Boolean(paused);
    const state = activity.sample();
    const options = state.options ?? activity.options;
    const demo = state.demo;
    const runningDemo = Boolean(demo && demo.phase !== 'ended');
    for (const [option, label] of TOGGLES) {
      const button = buttons['solar-' + option];
      const on = Boolean(options[option]);
      setPressed(button, on);
      setText(button, label + (on ? ' · 켜짐' : ' · 꺼짐'));
      button.disabled = option !== 'enabled' && !options.enabled;
    }
    for (const intensity of ['quiet', 'active']) {
      const button = buttons['solar-' + intensity];
      setPressed(button, options.intensity === intensity);
      button.disabled = !options.enabled;
    }
    buttons['solar-observe-prominence'].disabled = !options.enabled || !options.prominences;
    element.querySelector('#solar-prominence-hint').hidden = !buttons['solar-observe-prominence'].disabled;
    buttons['solar-observe-activity'].disabled = !options.enabled || !options.surface;
    buttons['solar-flare'].disabled = !options.enabled;
    buttons['solar-cme'].disabled = !options.enabled;
    buttons['solar-stop'].disabled = !runningDemo;
    const phaseKey = demo ? demo.type + '-' + demo.phase : 'none';
    const demoText = demo ? (DEMO_NAMES[demo.type] ?? '태양 활동') + ' · ' + (PHASE_NAMES[demo.phase] ?? '진행') : '관측할 시범을 선택하세요.';
    setText(status, demoText);
    if (phaseKey !== lastAnnouncement) {
      setText(announcement, demo ? demoText : '시범이 끝났습니다.');
      lastAnnouncement = phaseKey;
    }
    const waiting = runningDemo && (isPaused || !options.animate);
    hint.hidden = !waiting;
    if (waiting) setText(hint, isPaused ? '재생하면 시범이 진행됩니다.' : '활동 움직임을 켜면 시범이 진행됩니다.');
  }

  update(false);
  return { element, update };
}
