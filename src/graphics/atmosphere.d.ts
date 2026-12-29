import type {Vector3, Mesh, SphereGeometry, ShaderMaterial, ColorRepresentation} from 'three';
export function atmosphereProfile(id:string): Readonly<{fogMultiplier:number;g:number}>;
export function aerialTransmittance(distanceM:number,density:number):number;
export function skyColor(viewY:number,mu:number,sunY:number,g:number,top:readonly number[],horizon:readonly number[]):number[];
export const skyPhaseGLSL: string;
export function skyLookup(top:number[],horizon:number[],sunY:number,g:number):Uint8Array;
export function makeScatteringDome(args:{bodyId:string;top:ColorRepresentation;horizon:ColorRepresentation;sun:Vector3;mobile?:boolean;radius?:number;space?:ColorRepresentation}):
  {mesh:Mesh<SphereGeometry,ShaderMaterial>;setBlend(value:number):void};
