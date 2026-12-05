import type { Group, Object3D, Vector3 } from 'three';

export type AxisFrameOptions = { holder: Object3D; body: Object3D; tiltDeg: number; name?: string };
export interface AxisFrame {
  frame: Group;
  updateTransform(): void;
  axisWorld(out?: Vector3): Vector3;
  dispose(): void;
}
export function createAxisFrame(options: AxisFrameOptions): AxisFrame;
