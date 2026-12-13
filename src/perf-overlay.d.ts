import type { WebGLRenderer } from 'three';
export function attachPerfRenderer(renderer:WebGLRenderer, name:string):()=>void;
export function noteUpdate(): void;
