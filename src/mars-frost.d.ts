import type { Mesh, MeshStandardMaterial, Object3D, SphereGeometry } from 'three';

export type MarsFrostOptions = { radius: number; frame: Object3D };
export type MarsFrostState = { northEdgeDeg: number; southEdgeDeg: number; visible: boolean };
export interface MarsFrost {
  mesh: Mesh<SphereGeometry, MeshStandardMaterial>;
  setEdges(north: number, south: number): void;
  getState(): MarsFrostState;
  dispose(): void;
}
export function createMarsFrost(options: MarsFrostOptions): MarsFrost;
