import type {VenusProbeState} from './flow';
export function mountProbe(win:Window,options:{signal:AbortSignal;reduced:boolean;forceFallback:boolean;save:(s:VenusProbeState)=>Promise<boolean>}):Promise<void>;
