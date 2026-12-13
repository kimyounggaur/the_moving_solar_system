import { zodiac } from './sky-names.js';

export function readTransitions(bytes) {
  if(bytes.byteLength!==11835) throw Error('Invalid seasonal crossing catalogue');
  const view=new DataView(bytes.buffer??bytes,bytes.byteOffset??0,bytes.byteLength);
  let last=-Infinity;
  return Array.from({length:view.byteLength/5},(_,i)=>{
    const utcMs=view.getUint32(i*5,true)*1000, key=view.getUint8(i*5+4);
    const sun=zodiac[key>>4],night=zodiac[key&15];
    if(!sun || !night || utcMs<=last) throw Error('Invalid crossing');
    last=utcMs;
    return {utcMs,sun,night};
  });
}
export function constellationsAt(rows,ms) {
  if(!Number.isFinite(ms) || ms<rows[0].utcMs || ms>=Date.UTC(2071,0))throw RangeError('Seasonal date outside catalogue');
  let low=0,high=rows.length;
  while(low+1<high) {
    const mid=(low+high)>>1;
    if(rows[mid].utcMs<=ms) low=mid;
    else high=mid;
  }
  return rows[low];
}
