import { useEffect, useRef, useState } from 'react';
import { RESONANCE_STEP_MS, RESONANCE_TONES_HZ, resonanceCounts } from './asteroidBelt';

export function ResonanceCounter({ p, q, innerName, outerName, reduced, suspended = false }: {
  p: number; q: number; innerName: string; outerName: string; reduced: boolean; suspended?: boolean;
}) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sound, setSound] = useState(false);
  const [answer, setAnswer] = useState<number | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const soundEnabled = useRef(false);
  const counts = resonanceCounts(p, q, step);
  const stepRef = useRef(step);

  function beep(hz: number) {
    const context = audio.current;
    if (!soundEnabled.current || context?.state !== 'running') return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const time = context.currentTime;
    oscillator.frequency.value = hz;
    gain.gain.setValueAtTime(.05, time);
    gain.gain.exponentialRampToValueAtTime(.001, time + .18);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    oscillator.start(time);
    oscillator.stop(time + .2);
  }

  function advance() {
    const previous = stepRef.current;
    const next = resonanceCounts(p, q, previous + 1);
    if (next.step !== previous) {
      stepRef.current = next.step;
      setStep(next.step);
      if (next.outerBeep) beep(RESONANCE_TONES_HZ.outer);
      if (next.innerBeep) beep(RESONANCE_TONES_HZ.inner);
    }
    if (next.done) setPlaying(false);
  }

  function reset() {
    stepRef.current = 0;
    setStep(0);
    setAnswer(null);
    setPlaying(false);
  }

  async function toggleSound() {
    if (soundEnabled.current) {
      soundEnabled.current = false;
      setSound(false);
      return;
    }
    try {
      const context = audio.current ?? new AudioContext();
      audio.current = context;
      soundEnabled.current = true;
      await context.resume();
      if (audio.current === context && soundEnabled.current) setSound(true);
    } catch {
      soundEnabled.current = false;
      setSound(false);
    }
  }

  useEffect(() => {
    reset();
    // Counter instances are keyed by their ratio in the parent.
  }, [p, q]);

  useEffect(() => {
    if (suspended || reduced) setPlaying(false);
  }, [suspended, reduced]);

  useEffect(() => {
    if (!playing || suspended || reduced) return;
    const timer = window.setInterval(advance, RESONANCE_STEP_MS);
    return () => window.clearInterval(timer);
  }, [playing, p, q, suspended, reduced]);

  useEffect(() => {
    const hide = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      soundEnabled.current = false;
      const context = audio.current;
      audio.current = null;
      if (context && context.state !== 'closed') void context.close().catch(() => {});
    };
  }, []);

  return <section className="belt-card belt-stack" data-testid="belt-counter" data-resonance={p + ':' + q} data-step={step} data-total={counts.total}>
    <h2 aria-live="polite">{innerName} {counts.innerLaps}바퀴 · {outerName} {counts.outerLaps}바퀴</h2>
    <svg className="belt-chart" style={{width:'100%',maxWidth:520}} viewBox="0 0 360 235" role="img" aria-label={innerName + ' ' + counts.innerLaps + '바퀴, ' + outerName + ' ' + counts.outerLaps + '바퀴'}>
      <circle cx={180} cy={117.5} r={9} fill="#ffd27a"/>
      <circle cx={180} cy={117.5} r={58} stroke="#7fd1ff" fill="none"/>
      <circle cx={180} cy={117.5} r={99} stroke="#c9a36b" fill="none"/>
      <g style={{ transformOrigin:'180px 117.5px', transform:'rotate(' + -counts.innerDeg + 'deg)', transition:reduced?'none':'transform .4s' }}>
        <circle cx={238} cy={117.5} r={5} fill="#7fd1ff"/>
      </g>
      <g style={{ transformOrigin:'180px 117.5px', transform:'rotate(' + -counts.outerDeg + 'deg)', transition:reduced?'none':'transform .4s' }}>
        <circle cx={279} cy={117.5} r={7} fill="#c9a36b"/>
      </g>
      <text x={10} y={17} fontSize={11} fill="#7fd1ff">{innerName}</text>
      <text x={10} y={33} fontSize={11} fill="#c9a36b">{outerName}</text>
    </svg>
    <div className="belt-controls">
      {!reduced && <button type="button" disabled={suspended} onClick={() => {
        if (playing) { setPlaying(false); return; }
        if (counts.done) reset();
        setPlaying(true);
      }}>{playing ? '정지' : '재생'}</button>}
      <button type="button" disabled={suspended || counts.done || playing} onClick={advance}>한 단계</button>
      <button type="button" disabled={suspended} onClick={reset}>처음부터</button>
      <button type="button" disabled={suspended} aria-pressed={sound} onClick={() => void toggleSound()}>{sound ? '소리 끄기' : '소리 켜기'}</button>
    </div>
    {counts.done && <div className="belt-stack">
      <p>같은 시간 동안 몇 바퀴 돌았나요?</p>
      <div className="belt-controls">
        <button type="button" aria-pressed={answer === 0} onClick={() => setAnswer(0)}>{innerName} {p}바퀴, {outerName} {q}바퀴</button>
        <button type="button" aria-pressed={answer === 1} onClick={() => setAnswer(1)}>{innerName} {q}바퀴, {outerName} {p}바퀴</button>
      </div>
      <p role="status">{answer === 0 ? '정답! ' + outerName + '이 ' + q + '바퀴 도는 동안 ' + innerName + '은 ' + p + '바퀴 돌아요.' : answer === 1 ? '바퀴 수를 다시 세어 보세요.' : ''}</p>
    </div>}
    <p className="belt-caption">시간을 줄인 교육용 모형이에요.</p>
  </section>;
}
