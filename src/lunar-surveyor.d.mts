import type { Object3D, WebGLRenderer } from 'three';

export function createLunarSurveyor(options: {
  attitude: Object3D;
  legacyModel: readonly Object3D[];
  thrusters: { setPortsVisible?(visible: boolean): void };
  reduceMotion?: boolean;
  deferAssets?: boolean;
  onChange?: () => void;
}): {
  readonly cockpitReady: boolean;
  readonly materialQuality: 'full' | 'economy';
  readonly decorationAnimating: boolean;
  setMode(mode: 1 | 2 | 3 | 4): void;
  startAssets(): void;
  update(now: number): void;
  setOptical(active: boolean): void;
  shutter(now?: number): void;
  renderCockpit(renderer: WebGLRenderer): boolean;
  dispose(): void;
};
