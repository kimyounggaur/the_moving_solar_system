type Direction={x:number;y:number;z:number};
export function aboveTerrainSun(eye:Direction,sun:Direction,height:(x:number,z:number)=>number,angularRadius?:number,maxRange?:number):number;
