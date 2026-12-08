import type { BufferGeometry, Vector3, Mesh, Camera, Texture } from 'three';
export const DEIMOS_MAX_RADIUS_KM: number;
export const DEIMOS_MODEL_VERSION: string;
export function createDeimosGeometry(radius: number, longitudeSegments?: number, latitudeSegments?: number): BufferGeometry;
export function deimosShapeDirection(unit: Vector3, radius?: number): Vector3;
export interface DeimosModel {
  mesh: Mesh;
  radius: number;
  version: string;
  readonly ready: boolean;
  readonly state: 'idle' | 'loading' | 'ready' | 'failed';
  readonly lod: 'high' | 'low';
  update(camera: Camera, height: number): void;
  retry(): void;
  dispose(): void;
}
export function createDeimosModel(radius: number, options?: {
  load?: (url: string) => Texture | Promise<Texture>;
  onChange?: () => void;
  textureUrl?: string;
}): DeimosModel;
