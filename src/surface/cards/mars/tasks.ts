import { SITES } from '../../core/terrain/recipe';
import type { SurfaceInstrument } from '../../core/instruments/mars';

type Goal = 'A' | 'B' | 'C' | 'journal';
type View = 'rear' | 'mast' | 'top';
type Tool = SurfaceInstrument | 'journal';

export const C_LINE = { x: 71, z: 42, length: 20, halfWidth: 1.5, spacing: 0.25, depthM: 4, rows: 64, count: 80 } as const;
export const ROCK_SIGNALS = {
  'B-light': [0.25, 0.70, 0.40, 0.35],
  'B-dark': [0.55, 0.32, 0.65, 0.28]
} as const;
export const MARS_SURFACE_SOURCES = {
  kodiak: 'https://science.nasa.gov/resource/perseverance-captures-image-of-kodiak/',
  instruments: 'https://science.nasa.gov/mission/mars-2020-perseverance/science-instruments/',
  radar: 'https://science.nasa.gov/resource/perseverances-traverse-seen-from-above-and-below/'
} as const;

export const TOOLS: { id: Tool; icon: string; title: string; sub: string }[] = [
  { id: 'optical', icon: '◎', title: '광학 관측', sub: 'Mastcam-Z' },
  { id: 'spectrometer', icon: '◇', title: '암석 분석', sub: 'SuperCam' },
  { id: 'radar', icon: '≋', title: '지하 탐사', sub: 'RIMFAX' },
  { id: 'journal', icon: '▤', title: '탐사 일지', sub: '관측 증거' },
];
export const VIEWS: { id: View; title: string }[] = [
  { id: 'rear', title: '로버 뒤' }, { id: 'mast', title: '마스트' }, { id: 'top', title: '위에서' },
];
export const GOALS: Record<Goal, { title: string; site?: { x: number; z: number }; tip: string }> = {
  A: { title: 'A · 층이 드러난 바위', site: SITES.A, tip: '겹겹의 줄을 촬영하고 특징을 표시하세요.' },
  B: { title: 'B · 비교 암석', site: SITES.B, tip: '밝은 표면과 어두운 표면의 신호를 비교하세요.' },
  C: { title: 'C · 레이더 주행로', site: SITES.C0, tip: '측정을 시작하고 두 표식 사이를 천천히 달려요.' },
  journal: { title: '탐사 일지', tip: '서로 다른 두 지점의 증거로 관찰과 해석을 설명하세요.' },
};
