import type { WebGLRenderer, Scene, Camera, ColorRepresentation } from 'three';
export function createCloudVolume(renderer:WebGLRenderer):{
  render(scene:Scene,camera:Camera,args:{density?:number;tint?:ColorRepresentation;distance?:number;phase?:number;scale?:number;layer?:[number,number]}):boolean;
  dispose():void;
};
