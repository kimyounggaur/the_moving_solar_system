import type {SurfaceSite} from '../../cards/types';

export type PatchMeta = {
  cellM:number; rows:number; cols:number; origin:{x:number; z:number};
  site:{latDeg:number;lonDeg:number}; datum:string; zeroM:number;
  nodata:number; verticalExaggeration:number;
  source:{sha256:string; id:string; url:string; product:string};
};
export type ElevationPatch = {
  meta:PatchMeta;
  height:(x:number,z:number)=>number;
};
type PatchSpec = Exclude<SurfaceSite['terrain'], {kind:'recipe'}>;

function cubic(a:number,b:number,c:number,d:number,t:number) {
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
}

/** North to south, west to east. Heights are metres relative to zeroM. */
export function decodeDem(meta:PatchMeta, bytes:ArrayBuffer):ElevationPatch {
  const {cellM,rows,cols,origin} = meta;
  if (!Number.isFinite(cellM) || cellM<=0 || !Number.isInteger(rows) || !Number.isInteger(cols)
    || rows<4 || cols<4 || rows*cols*2!==bytes.byteLength || meta.verticalExaggeration!==1
    || !Number.isFinite(origin.x) || !Number.isFinite(origin.z) || !Number.isFinite(meta.zeroM) || meta.nodata!==-32768) {
    throw Error('고도 자료의 격자 또는 축척을 확인하세요.');
  }
  const view=new DataView(bytes), grid=new Int16Array(rows*cols);
  for(let i=0;i<grid.length;i++){
    const value=view.getInt16(i*2,true);
    if(value===meta.nodata) throw Error('고도 자료에 빈칸이 있어요.');
    grid[i]=value;
  }
  // Mirror one sample at each edge. The end tangent is then exactly zero,
  // so the constant extension beyond the last surveyed point also stays C1.
  const mirror=(i:number, n:number)=>i<0 ? -i : i>=n ? 2*(n-1)-i : i;
  function row(j:number,i:number,t:number){
    const k=mirror(j,rows)*cols;
    return cubic(grid[k+mirror(i-1,cols)],grid[k+i],grid[k+mirror(i+1,cols)],grid[k+mirror(i+2,cols)],t);
  }
  function height(x:number,z:number){
    const u=Math.min(cols-1,Math.max(0,(x-origin.x)/cellM));
    const v=Math.min(rows-1,Math.max(0,(z-origin.z)/cellM));
    const i=Math.floor(u),j=Math.floor(v),t=u-i;
    return cubic(row(j-1,i,t),row(j,i,t),row(j+1,i,t),row(j+2,i,t),v-j)/100;
  }
  return {height,meta};
}

export async function readDem(spec:PatchSpec,site:SurfaceSite,signal?:AbortSignal) {
  const base=(import.meta.env?.BASE_URL ?? '/')+'surface/terrain/'+spec.patch;
  const [metadata,raster]=await Promise.all([fetch(base+'.json',{signal}),fetch(base+'.bin',{signal})]);
  if(!metadata.ok||!raster.ok)throw Error('착륙지의 고도 자료가 없어요.');
  const [meta,bytes]:[PatchMeta,ArrayBuffer]=await Promise.all([metadata.json(),raster.arrayBuffer()]);
  if(meta.source.sha256!==spec.sha256 || meta.datum!==spec.datum || meta.cellM!==spec.cellM ||
    meta.cols*meta.cellM!==240 || meta.rows*meta.cellM!==200 || meta.origin.x!==-120 || meta.origin.z!==-100 ||
    meta.site.latDeg!==site.latDeg || meta.site.lonDeg!==site.lonDeg) throw Error('착륙지와 고도 자료가 맞지 않아요.');
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  const digest=Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
  if(digest!==spec.sha256)throw Error('고도 자료가 손상됐어요.');
  signal?.throwIfAborted();
  return decodeDem(meta,bytes);
}
