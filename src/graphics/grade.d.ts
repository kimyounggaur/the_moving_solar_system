import type { Material, Data3DTexture } from 'three';
export function gradeMaterial(material:Material,bodyId:string,enabled?:boolean,high?:boolean):void;
export function gradeColor(rgb:number[],bodyId:string):number[];
export function createGradeLut(bodyId:string,n?:number):Data3DTexture;
