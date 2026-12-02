import type { Scene, PerspectiveCamera, Group, Vector3 } from 'three';
import type { FlightPose } from './flight-core.mjs';
import type { CameraMode, Axes } from './types';
export function createShipView(options: {
  scene: Scene; camera: PerspectiveCamera; reduceMotion: boolean;
  cameraArmFraction?: (eye:Vector3,end:Vector3)=>number;
}): {
  ship: Group;
  readonly mode: CameraMode;
  readonly activeCamera: PerspectiveCamera;
  readonly cockpitFov: number;
  setMode(mode: CameraMode, now?: number, immediate?: boolean): void;
  update(now: number, pose: FlightPose, axes?: Partial<Axes>): void;
  resize(): void;
  zoomBy(factor: number): void;
  resetZoom(): void;
};
