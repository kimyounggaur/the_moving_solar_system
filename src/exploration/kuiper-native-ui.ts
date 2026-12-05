import { saveObservation } from './journal';
import type { Observation } from './types';
import type { GeometryEvidence } from './kuiper-render';
import './kuiper-native-ui.css';

type Assessment = { evidence: GeometryEvidence | null; reason: string };
type Snapshot = {
  active: boolean;
  mode: number;
  eligible: boolean;
  assessment: Assessment | null;
  progress: number;
  completed: boolean;
  persistent?: boolean;
  sessionId: string | null;
  travelMode?: 'direct' | 'warp';
};
type CaptureResult = { observation: Observation | null; reason: string };
type Callbacks = {
  onEnterCockpit(): void;
  onCapture(): Promise<CaptureResult>;
  onOpenJournal(origin: HTMLElement): void;
  onPauseChange(paused: boolean): void;
  onFocusFlight(): void;
  onPhotoSaved(observation: Observation, persistent: boolean): void;
};

function write(element: HTMLElement, value: string) {
  if (element.textContent !== value) element.textContent = value;
}

/** Native optical controls borrow the active scene; no observation camera or renderer is created here. */
export function createKuiperNativeUI(callbacks: Callbacks) {
  const panel = document.createElement('section');
  panel.id = 'kuiper-native-optics';
  panel.hidden = true;
  panel.setAttribute('aria-label', '아로코스 광학 관측');
  panel.innerHTML = `
    <div class="kuiper-native-optical-actions">
      <button id="kuiper-native-optical" type="button">광학 장비</button>
      <button id="kuiper-native-shutter" type="button" hidden disabled>촬영</button>
      <button id="kuiper-native-journal" type="button">일지 · 0/2</button>
    </div>
    <p id="kuiper-native-optical-message" role="status" aria-live="polite" aria-atomic="true"></p>`;
  (document.getElementById('kuiper-optics-slot') ?? document.getElementById('ui')!).append(panel);
  const optical = panel.querySelector<HTMLButtonElement>('#kuiper-native-optical')!;
  const shutter = panel.querySelector<HTMLButtonElement>('#kuiper-native-shutter')!;
  const journal = panel.querySelector<HTMLButtonElement>('#kuiper-native-journal')!;
  const message = panel.querySelector<HTMLElement>('#kuiper-native-optical-message')!;

  const frame = document.createElement('div');
  frame.id = 'kuiper-native-optical-frame';
  frame.hidden = true;
  frame.setAttribute('aria-hidden', 'true');
  frame.innerHTML = '<span></span><span></span><span></span><span></span>';
  document.getElementById('ui')!.append(frame);

  const preview = document.createElement('dialog');
  preview.className = 'kuiper-native-preview';
  preview.setAttribute('aria-labelledby', 'kuiper-native-preview-title');
  preview.innerHTML = `
    <h2 id="kuiper-native-preview-title">촬영됨 · 저장 전</h2>
    <figure><img alt=""><figcaption></figcaption></figure>
    <p role="status" aria-live="polite" class="preview-status"></p>
    <div class="kuiper-native-preview-actions">
      <button type="button" data-action="save" class="primary">일지에 저장</button>
      <button type="button" data-action="again">다시 촬영</button>
      <button type="button" data-action="exit">나가기</button>
    </div>
    <div class="kuiper-native-exit-options" hidden>
      <p>아직 사진을 저장하지 않았어요.</p>
      <button type="button" data-action="save-exit" class="primary">저장 후 나가기</button>
      <button type="button" data-action="discard">저장하지 않고 나가기</button>
      <button type="button" data-action="stay">계속 보기</button>
    </div>`;
  document.body.append(preview);
  const image = preview.querySelector('img')!;
  const caption = preview.querySelector('figcaption')!;
  const previewStatus = preview.querySelector<HTMLElement>('.preview-status')!;
  const actions = preview.querySelector<HTMLElement>('.kuiper-native-preview-actions')!;
  const exitOptions = preview.querySelector<HTMLElement>('.kuiper-native-exit-options')!;
  const buttons = Array.from(preview.querySelectorAll<HTMLButtonElement>('button'));
  let snapshot: Snapshot | null = null;
  let opened = false;
  let paused = false;
  let busy = false;
  let disposed = false;
  let generation = 0;
  let pending: Observation | null = null;
  let photoUrl: string | null = null;
  let notice = '';
  let noticeUntil = 0;
  const showNotice = (value: string, duration = 2500) => { notice = value; noticeUntil = performance.now() + duration; };

  function pause(value: boolean) {
    if (paused === value) return;
    paused = value;
    callbacks.onPauseChange(value);
  }

  function viewName(record: Observation) {
    return record.measurement.arrokoth?.view === 'end' ? '끝에서 촬영' : '옆에서 촬영';
  }

  function render() {
    if (disposed) return;
    const active = Boolean(snapshot?.active);
    const cockpit = snapshot?.mode === 1;
    panel.hidden = !active;
    frame.hidden = !active || !opened || !cockpit || busy || preview.open;
    const evidence = snapshot?.assessment?.evidence;
    frame.dataset.ready = String(Boolean(snapshot?.eligible && evidence));
    write(optical, !cockpit ? '조종석 광학 시야로' : opened ? '광학 닫기' : '광학 장비');
    optical.setAttribute('aria-pressed', String(opened && cockpit));
    optical.disabled = busy;
    shutter.hidden = !opened || !cockpit;
    shutter.disabled = busy || !snapshot?.eligible || !evidence;
    journal.disabled = busy;
    write(journal, (snapshot?.travelMode === 'warp' ? '일지 · 워프 후 관측 ' : '일지 · 이번 비행 ') + (snapshot?.progress ?? 0) + '/2');
    const status = notice || (snapshot?.completed
      ? snapshot.persistent === false ? '이번 탭에서 완료 · 저장 재시도' : '이번 비행 완료'
      : opened && cockpit
        ? !snapshot?.eligible ? '표적 가까이에서 천천히 감속하세요.'
          : evidence ? (evidence.view === 'end' ? '끝' : '옆') + ' · 촬영 가능한 구도'
            : snapshot?.assessment?.reason || '표적을 중앙에 맞추세요.'
        : '교육용 근접 확대 모형');
    write(message, status);
  }

  function releasePhoto() {
    image.removeAttribute('src');
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = null;
    pending = null;
  }

  function closePreview(focus = true) {
    releasePhoto();
    if (preview.open) preview.close();
    actions.hidden = false;
    exitOptions.hidden = true;
    buttons.forEach(button => { button.disabled = false; });
    busy = false;
    pause(false);
    render();
    if (focus && !disposed) callbacks.onFocusFlight();
  }

  function clear() {
    generation++;
    opened = false;
    notice = '';
    closePreview(false);
  }

  function requestExit() {
    if (busy || !pending) return;
    actions.hidden = true;
    exitOptions.hidden = false;
    exitOptions.querySelector<HTMLButtonElement>('[data-action="stay"]')!.focus();
  }

  optical.addEventListener('click', () => {
    notice = '';
    if (snapshot?.mode !== 1) {
      opened = true;
      callbacks.onEnterCockpit();
    } else opened = !opened;
    render();
    callbacks.onFocusFlight();
  });

  journal.addEventListener('click', () => {
    if (!busy) callbacks.onOpenJournal(journal);
  });

  shutter.addEventListener('click', async () => {
    if (busy || !opened || !snapshot?.eligible || !snapshot.assessment?.evidence || snapshot.mode !== 1) return;
    const epoch = ++generation;
    const sessionId = snapshot.sessionId;
    busy = true;
    notice = '촬영 중…';
    pause(true);
    render();
    try {
      const result = await callbacks.onCapture();
      if (epoch !== generation || disposed) return;
      if (!result.observation?.photo?.size || snapshot?.sessionId !== sessionId ||
          result.observation.measurement.arrokoth?.navigationMode !== 'continuous-flight' ||
          result.observation.measurement.arrokoth.navigationSessionId !== sessionId) {
        showNotice(result.reason || '유효한 사진을 얻지 못했어요. 다시 촬영하세요.', 4000);
        closePreview();
        return;
      }
      pending = result.observation;
      photoUrl = URL.createObjectURL(pending.photo!);
      image.src = photoUrl;
      image.alt = '아로코스 ' + viewName(pending);
      caption.textContent = viewName(pending) + (pending.measurement.arrokoth?.travelMode === 'warp' ? ' · 워프 후 직접 비행 · 교육용 근접 확대 모형' : ' · 직접 비행 · 교육용 근접 확대 모형');
      previewStatus.textContent = '사진을 확인한 후 일지에 저장하세요.';
      notice = '';
      busy = false;
      preview.showModal();
      render();
      preview.querySelector<HTMLButtonElement>('[data-action="save"]')!.focus();
    } catch {
      if (epoch !== generation || disposed) return;
      showNotice('사진을 만들지 못했어요. 광학 시야를 확인하고 다시 촬영하세요.', 4000);
      closePreview();
    }
  });

  async function savePending(exit: boolean) {
    if (busy || !pending) return;
    const record = pending;
    const epoch = generation;
    busy = true;
    buttons.forEach(button => { button.disabled = true; });
    previewStatus.textContent = '저장 중…';
    try {
      const result = await saveObservation(record);
      callbacks.onPhotoSaved(record, result.persistent);
      if (epoch !== generation || disposed) return;
      showNotice(result.persistent ? '일지에 저장됨' : '이 탭에 임시 보관 · 일지에서 저장 다시 시도', 4000);
      if (exit) opened = false;
      closePreview();
    } catch {
      if (epoch !== generation || disposed) return;
      busy = false;
      buttons.forEach(button => { button.disabled = false; });
      previewStatus.textContent = '저장하지 못했어요. 다시 시도하거나 사진을 취소할 수 있어요.';
    }
  }

  preview.addEventListener('click', event => {
    const action = (event.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.action;
    if (busy || !action) return;
    switch (action) {
      case 'save': void savePending(false); break;
      case 'save-exit': void savePending(true); break;
      case 'again': notice = ''; closePreview(); break;
      case 'exit': requestExit(); break;
      case 'discard': opened = false; notice = ''; closePreview(); break;
      case 'stay': exitOptions.hidden = true; actions.hidden = false; actions.querySelector<HTMLButtonElement>('button')!.focus(); break;
    }
  });
  preview.addEventListener('cancel', event => {
    event.preventDefault();
    requestExit();
  });

  return {
    get opticalOpen() { return opened; },
    update(value: Snapshot) {
      if (disposed) return;
      const changedSession = !!snapshot && snapshot.sessionId !== value.sessionId;
      const deactivated = !!snapshot?.active && !value.active;
      if (changedSession || deactivated) {
        snapshot = value;
        clear();
      } else {
        if (notice && !busy && performance.now() >= noticeUntil) notice = '';
        snapshot = value;
      }
      render();
    },
    clear,
    dispose() {
      if (disposed) return;
      clear();
      disposed = true;
      panel.remove();
      frame.remove();
      preview.remove();
    },
  };
}
