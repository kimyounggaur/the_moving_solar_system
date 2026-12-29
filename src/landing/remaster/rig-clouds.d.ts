import type {Scene,Group} from 'three';
import type {CloudHandoff} from '../../graphics/clouds.js';

export const GAS_CLOUDS: Record<string,{seed:number,dark:number,light:number,speed:number,width:number}>;
export function makeGasClouds(scene:Scene, id:string, mobile:boolean, secondStage?:boolean,handoff?:CloudHandoff): {
  group:Group;
  update(view:{height:number,pressure:number,depth:number,reduced:boolean,sceneTime:number,dt?:number}):void;
  cloudSnapshot():CloudHandoff|undefined;
  dispose():void;
};
