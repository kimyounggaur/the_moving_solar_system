// Only registered scenes may be requested. URL data never becomes a code path.
const planets = new Set(['sun','mercury','venus','earth','mars','jupiter','saturn','uranus','neptune']);
const sky = new Set(['earth-moon','eclipse','seasonal-constellations','jupiter-moons','light']);

function parseTime(value) {
  // URLSearchParams decodes a literal '+' as a space, including in +09:00.
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(Z|[+ -]\d\d:\d\d)?$/.exec(value);
  if (!m) return null;
  const [,year,month,day,hour,minute,zone = '+09:00'] = m;
  if (+year < 1980 || +year > 2070 || +hour > 23 || +minute > 59) return null;
  const date = new Date(Date.UTC(+year, +month - 1, +day, +hour, +minute));
  if (date.getUTCFullYear() !== +year || date.getUTCMonth() !== +month - 1 || date.getUTCDate() !== +day) return null;
  let offset = 0;
  if (zone !== 'Z') {
    const h = Number(zone.slice(1,3)), min = Number(zone.slice(4));
    if (h > 14 || min >= 60 || (h === 14 && min)) return null;
    offset = (h * 60 + min) * (zone[0] === '-' ? -1 : 1);
  }
  const ms = date.getTime() - offset * 60000;
  return ms >= Date.UTC(1980,0,1) && ms < Date.parse('2071-01-01T00:00:00+09:00') ? ms : null;
}

export function parseClassroomLink(search) {
  const p = new URLSearchParams(search);
  if (p.has('capture') || p.has('t')) return null;
  const keys = ['go','lesson','view','date'];
  if (keys.some(k => p.getAll(k).length > 1)) return null;
  if (keys.slice(0,3).filter(k => p.has(k)).length !== 1) return null;
  if (p.has('date') && !p.has('view')) return null;
  const go = p.get('go'), lesson = p.get('lesson'), view = p.get('view');
  if (planets.has(go)) return { go };
  if (['moon-phases','comet-escort','comet-escort-3'].includes(lesson)) return { lesson };
  if (!sky.has(view)) return null;
  if (!p.has('date')) return { view };
  const utcMs = parseTime(p.get('date'));
  return utcMs === null ? null : { view, utcMs };
}
