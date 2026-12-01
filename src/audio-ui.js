import './audio-ui.css';

/** Keep the header and a reusable settings row in sync with actual audio output. */
export function createAudioUI({ audio }) {
  const button = document.getElementById('audio-toggle');
  const buttonState = document.getElementById('audio-toggle-state');
  const status = document.getElementById('audio-status');
  const settings = document.createElement('section');
  settings.id = 'audio-settings';
  settings.setAttribute('aria-labelledby', 'audio-settings-title');
  settings.innerHTML = `
    <h3 id="audio-settings-title">소리</h3>
    <div class="audio-volume-label"><label for="audio-volume">효과음 음량</label><output id="audio-volume-value" for="audio-volume">30%</output></div>
    <input id="audio-volume" type="range" min="0" max="100" step="1" value="30" aria-describedby="audio-volume-help">
    <p class="kv" id="audio-volume-help">상단 소리 버튼으로 켜고 끕니다. 음량 0%는 무음입니다.</p>`;
  const slider = settings.querySelector('#audio-volume');
  const value = settings.querySelector('#audio-volume-value');
  let disposed = false;
  let pending = false;
  let gestureId = 0;

  function update(state = audio.getState()) {
    if (disposed) return;
    const active = Boolean(state.active);
    button.setAttribute('aria-pressed', String(active));
    button.disabled = Boolean(state.captureMode);
    buttonState.textContent = active ? '켜짐' : '꺼짐';
    button.title = state.captureMode ? '고정 촬영에서는 소리를 재생하지 않습니다' : active ? '소리 끄기' : '소리 켜기';
    button.setAttribute('aria-label', active ? '소리 켜짐 · 끄기' : '소리 꺼짐 · 켜기');
    slider.value = String(state.volume);
    value.value = `${state.volume}%`;
    slider.setAttribute('aria-valuetext', `${state.volume}%`);
    const retry = !state.captureMode && state.enabled && state.volume > 0 && state.needsGesture;
    const message = retry ? '소리를 다시 켜려면 소리 버튼을 눌러 주세요' : '';
    if (status.textContent !== message) status.textContent = message;
    status.hidden = !message;
  }

  function toggle(event) {
    if (!event.isTrusted || disposed || audio.getState().captureMode) return;
    const id = ++gestureId;
    if (audio.getState().active || pending) {
      pending = false;
      audio.setEnabled(false);
      return;
    }
    pending = true;
    audio.setEnabled(true);
    // Creation and resume must happen synchronously in this trusted click stack.
    let result;
    try {
      result = audio.unlockFromGesture();
    } catch {
      pending = false;
      update();
      return;
    }
    Promise.resolve(result).then(unlocked => {
      if (disposed || id !== gestureId) return;
      pending = false;
      if (unlocked && audio.getState().active) audio.playCue('sound-on');
      update();
    }, () => {
      if (disposed || id !== gestureId) return;
      pending = false;
      update();
    });
  }

  function changeVolume() {
    audio.setVolume(Number(slider.value));
  }

  button.addEventListener('click', toggle);
  slider.addEventListener('input', changeVolume);
  const unsubscribe = audio.subscribe(update);

  return {
    mountSettings(container) {
      container.appendChild(settings);
      update();
    },
    dispose() {
      disposed = true;
      gestureId++;
      unsubscribe?.();
      button.removeEventListener('click', toggle);
      slider.removeEventListener('input', changeVolume);
      settings.remove();
    },
  };
}
