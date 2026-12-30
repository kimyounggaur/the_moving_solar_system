export const EFFECT_IDS: readonly string[];
export interface SkyFlags {active:boolean;mainEarth:boolean;volume:boolean;disable:Set<string>}
export function resolveSkyFlags(env?:Record<string,unknown>):SkyFlags;
export const skyFlags:SkyFlags;
