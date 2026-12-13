// The compact catalogue uses integer seconds and relative contact offsets.
// Never derive a scientific timestamp from the rounded minute shown in a card.
export const KINDS = ['solar','lunar','supermoon','opposition','inferior','season','perihelion'];
export const TYPES = ['total','annular','partial','penumbral'];
export const SEASONS = ['mar_equinox','jun_solstice','sep_equinox','dec_solstice'];
export const VISIBILITY = ['none','part','peak'];
export const eventId = ({kind,bodyId,subtype,peakUtcSec}) => [kind,bodyId || subtype || '',peakUtcSec].join('/');
export function decodeEvents(source) {
  if (source?.v !== 1 || source.time !== 'UTC' || !Array.isArray(source.rows) ||
      !Array.isArray(source.bodies) || !source.rows.length) throw new TypeError('Invalid event catalogue');
  let peak = 0;
  const seen = new Set();
  return source.rows.map(([delta,k,a,b,c,d,e,f,g,h,i,j],index) => {
    if (!Number.isSafeInteger(delta) || (index && delta < 0) || !KINDS[k]) throw new Error('Invalid event order');
    peak += delta;
    const row = {kind:KINDS[k],peakUtcSec:peak};
    if (k===0) {
      row.subtype=TYPES[a];
      if (b !== null) row.pointDeg = {lat:b/1000, lon:c/1000};
      row.seoul = d ? {visibility:VISIBILITY[d],subtype:TYPES[e],peakUtcSec:peak+f,
        altitudeDeg:g/100, obscuration01:h/100000, contactsUtcSec:[peak+i,peak+j]} : {visibility:'none'};
    } else if (k===1) {
      row.subtype=TYPES[a];
      row.totalSec=b*2;
      const offsets = [e,f,b].filter(Boolean);
      row.seoul = {visibility:VISIBILITY[c],subtype:row.subtype,peakUtcSec:peak,altitudeDeg:d/100,
        contactsUtcSec:[...offsets.map(x=>peak-x),...offsets.reverse().map(x=>peak+x)]};
    } else if (k===2) row.distanceKm=a;
    else if (k===5) row.subtype=SEASONS[a];
    else {
      row.bodyId=source.bodies[a];
      if (k===3 || k===6) row.distanceKm=b;
    }
    row.id=eventId(row);
    if (seen.has(row.id) || !Number.isSafeInteger(peak) || (k<2 && !row.seoul.visibility) ||
        ((k<2||k===5) && !row.subtype) || ([3,4,6].includes(k) && !row.bodyId) ||
        ([2,3,6].includes(k) && !(row.distanceKm>0))) throw new TypeError('Invalid event record');
    seen.add(row.id);
    return row;
  });
}

export function adjacentEvent(list, utcSec, direction, currentId) {
  if (currentId) {
    const i = list.findIndex(row=>row.id===currentId);
    if (i>=0) return list[i+direction] ?? null;
  }
  // Upper bound for next, lower bound for previous.
  let low=0, high=list.length;
  while(low<high) {
    const mid=(low+high)>>>1;
    const time=list[mid].peakUtcSec;
    if (time < utcSec || (direction > 0 && time === utcSec)) low=mid+1;
    else high=mid;
  }
  return list[low-(direction<0 ? 1 : 0)] ?? null;
}

let catalog;
export function getEvents() {
  return catalog ??= fetch(import.meta.env.BASE_URL+'real-orbits/events.json')
    .then(response=>{
      if (!response.ok) throw new Error('events.json '+response.status);
      return response.json();
    }).then(decodeEvents).catch(error=>{catalog=null;throw error;});
}
