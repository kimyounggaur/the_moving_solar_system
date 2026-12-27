import type {AssetLease} from './contracts';
export function loadAssets(id:string,mobile:boolean,signal:AbortSignal,mode:'surface'|'crane'|'venus'|'landing'):Promise<AssetLease|null>;
export function mobileTier():boolean;
export function limitedLoad(signal:AbortSignal, start:(active:AbortSignal)=>Promise<AssetLease|null>, ms?:number):Promise<AssetLease|null>;
