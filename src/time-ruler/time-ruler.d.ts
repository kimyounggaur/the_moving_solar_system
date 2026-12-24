export interface TimeBand { low:number; high:number }
export interface TimePoint { originalMin:number; currentMin:number; originalHit:boolean; hit:boolean }
export interface TimeRulerModel { band?:TimeBand; origin?:TimeBand; preview?:TimeBand; kind?:'wide'|'touching'|'clear'; shifted?:boolean; points?:readonly TimePoint[]; whiteMin?:number; scanMin?:number; note?:string }
export const amount:(value:number,places?:number)=>string;
export const minutesText:(value:number,places?:number)=>string;
export const signedText:(value:number,places?:number)=>string;
export function bandText(low:number,high:number):string;
export function bandText(band:TimeBand):string;
export const chanceOf:(overlap:number,width?:number)=>number;
export const chanceWhy:(overlap:number,width?:number)=>string;
export const positionOf:(minute:number,extent?:number)=>number;
export function createTimeRuler(options?:{dots?:boolean;glide?:boolean;prefix?:string}):{element:HTMLElement;draw:(model:TimeRulerModel)=>void};
