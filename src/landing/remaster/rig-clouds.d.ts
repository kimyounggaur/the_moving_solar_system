import type {Scene,Group} from 'three';

export const GAS_CLOUDS: Record<string,{seed:number,dark:number,light:number,speed:number,width:number}>;
export function makeGasClouds(scene:Scene, id:string, mobile:boolean, secondStage?:boolean): {
  group:Group;
  update(view:{height:number,pressure:number,depth:number,reduced:boolean,sceneTime:number}):void;
  dispose():void;
};
