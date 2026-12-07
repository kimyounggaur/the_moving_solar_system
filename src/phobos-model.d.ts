import type { BufferGeometry, Vector3 } from 'three';
export const PHOBOS_MAX_RADIUS_KM: number;
export const PHOBOS_MODEL_VERSION: string;
export function createPhobosGeometry(radius: number, longitudeSegments?: number, latitudeSegments?: number): BufferGeometry;
export function phobosShapeDirection(unit: Vector3, radius?: number): Vector3;
export function createStickneyLandmarks(radius: number, geometry: BufferGeometry): { rim: Vector3[]; floor: Vector3[]; center: Vector3 };
