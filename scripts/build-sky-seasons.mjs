// Astronomy Engine 2.1.19. Sample at half-day intervals, refine every IAU crossing to one second.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { zodiac } from '../src/sky-names.js';
const A=createRequire(import.meta.url)('astronomy-engine');
const start=Date.UTC(1980,0,1)/1000, end=Date.UTC(2071,0,1)/1000;
function pairAt(sec) {
  const dir=A.EquatorFromVector(A.GeoVector('Sun',new Date(sec*1000),true));
  const sa=zodiac.indexOf(A.Constellation(dir.ra,dir.dec).symbol);
  const sb=zodiac.indexOf(A.Constellation((dir.ra+12)%24,-dir.dec).symbol);
  if(sa<0 || sb<0)throw Error('Unexpected constellation');
  return sa*16+sb;
}
const rows=[[start,pairAt(start)]];
for(let lo=start;lo<end-1;lo+=43200) {
  const hi=Math.min(lo+43200,end-1),next=pairAt(hi);
  let left=lo;
  while(next!==rows.at(-1)[1]){
    let right=hi;
    while(right-left>1) {
      const t=Math.floor((left+right)/2);
      if(pairAt(t)===rows.at(-1)[1]) left=t;
      else right=t;
    }
    rows.push([right,pairAt(right)]);
    left=right;
  }
}
const buffer=Buffer.alloc(rows.length*5);
rows.forEach(([sec,pair],i)=>{buffer.writeUInt32LE(sec,i*5);buffer[i*5+4]=pair;});
writeFileSync('public/sky/seasons.bin',buffer);
console.log('IAU pair crossings',rows.length,'bytes',buffer.length);
