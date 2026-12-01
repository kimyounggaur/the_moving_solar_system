import './pluto-ui.css';

const OBSERVATIONS = ['default', 'heart', 'charon', 'pair'];

function setPressed(button, pressed) {
  const value = String(pressed);
  if (button.getAttribute('aria-pressed') !== value) button.setAttribute('aria-pressed', value);
}

function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

export function createPlutoUI({ onObserve, onChange }) {
  const element = document.createElement('section');
  element.id = 'pluto-panel';
  element.setAttribute('aria-labelledby', 'pluto-title');
  element.innerHTML = `
    <h3 id="pluto-title">명왕성 관측</h3>
    <div class="pluto-grid" role="group" aria-label="명왕성과 카론의 관측 지점">
      <button type="button" class="chip" id="pluto-observe-default">명왕성 전체</button>
      <button type="button" class="chip" id="pluto-observe-heart">하트 지형 보기</button>
      <button type="button" class="chip" id="pluto-observe-charon">카론 보기</button>
      <button type="button" class="chip" id="pluto-observe-pair">둘 함께 보기</button>
    </div>
    <div class="pluto-grid pluto-layers" role="group" aria-label="명왕성계 표시 요소">
      <button type="button" class="chip" id="pluto-barycenter" aria-pressed="false">공통 중심 표시 · 꺼짐</button>
      <button type="button" class="chip" id="pluto-haze" aria-pressed="true">푸른 연무 표시 · 켜짐</button>
    </div>
    <p class="pluto-note">공전과 함께 마주 보는 자세가 움직입니다.</p>
    <p class="pluto-note" id="pluto-surface-note">미관측 영역은 주변 지형을 참고한 시각화이며 실제 관측 지형이 아닙니다.</p>
    <details class="pluto-explanation">
      <summary>명왕성과 카론 알아보기</summary>
      <dl>
        <dt>명왕성</dt>
        <dd>명왕성은 해왕성 바깥 영역을 도는 왜행성입니다. 밝은 하트 모양 지형과 어두운 지형을 관찰할 수 있습니다.</dd>
        <dt>카론</dt>
        <dd>카론은 명왕성의 위성입니다. 북극의 붉은빛과 밝은 표면을 살펴보세요.</dd>
        <dt>공통 무게중심과 상호 조석 고정</dt>
        <dd>둘은 공통 무게중심을 돌며 서로 같은 면을 바라봅니다. 공통 중심 표시를 켜고 두 천체가 움직이는 경로를 비교해 보세요.</dd>
      </dl>
    </details>`;

  const buttons = Object.fromEntries([...element.querySelectorAll('button')].map(button => [button.id, button]));
  const options = { haze: true, barycenter: false };

  for (const name of OBSERVATIONS) {
    buttons['pluto-observe-' + name].addEventListener('click', () => onObserve?.(name));
  }
  buttons['pluto-barycenter'].addEventListener('click', () => onChange?.({ barycenter: !options.barycenter }));
  buttons['pluto-haze'].addEventListener('click', () => onChange?.({ haze: !options.haze }));

  function update(next = options) {
    if (typeof next.haze === 'boolean') options.haze = next.haze;
    if (typeof next.barycenter === 'boolean') options.barycenter = next.barycenter;
    setPressed(buttons['pluto-barycenter'], options.barycenter);
    setPressed(buttons['pluto-haze'], options.haze);
    setText(buttons['pluto-barycenter'], '공통 중심 표시' + (options.barycenter ? ' · 켜짐' : ' · 꺼짐'));
    setText(buttons['pluto-haze'], '푸른 연무 표시' + (options.haze ? ' · 켜짐' : ' · 꺼짐'));
  }

  update();
  return { element, update };
}
