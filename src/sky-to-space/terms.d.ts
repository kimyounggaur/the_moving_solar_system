export interface SkyTerm { id:string;ko:string;en:string;aliases:readonly string[];question:string;summary:string;preset:{heightM:number;heightsKm:readonly number[];sunElevationDeg:number};requires:readonly string[];offState:string;fallbackText:string;sourcePage:number }
export const TERMS:readonly SkyTerm[];
