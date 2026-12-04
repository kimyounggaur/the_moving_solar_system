import type { Observation } from './exploration/types';
export const NEPTUNE:number;
export const auToU:(au:number)=>number;
export const distribution:(count?:number,seed?:number)=>number[][];
export const plutoLine:()=>number[][];
export const arrokothPoint:number[];
export const direction:(q:number,gap:number)=>'end'|'side'|null;
export const evidencePair:(a:Observation,b:Observation)=>string|null;
