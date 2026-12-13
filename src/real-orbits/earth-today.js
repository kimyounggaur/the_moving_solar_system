import { dot, unit } from './earth-moon.js';

const RAD = Math.PI/180;
const DEG = 180/Math.PI;
const TURN = 2*Math.PI;
const KST = 9*3600000;
const dayMs = 86400000;
export const SEOUL = Object.freeze({lat:37.57,lon:126.98});

export function greenwichMeanDeg(ms) {
  // UT1 approximated by UTC. This is a mean angle, not apparent GAST.
  const delta = ms/dayMs + 2440587.5 - 2451545;
  return ((280.46061837+360.98564736629*delta)%360+360)%360;
}

export function createSeoulObserver(A) {
  const obs = new A.Observer(SEOUL.lat,SEOUL.lon,0);
  const days = new Map();
  return function observe(ms) {
    const midnight = Math.floor((ms+KST)/dayMs)*dayMs-KST;
    if (!days.has(midnight)) {
      const riseMs = A.SearchRiseSet('Sun',obs,1,new Date(midnight),1)?.date.getTime();
      const setMs = A.SearchRiseSet('Sun',obs,-1,new Date(midnight),1)?.date.getTime();
      if (!(riseMs < setMs)) return null;
      if (days.size > 366) days.delete(days.keys().next().value);
      days.set(midnight,{riseMs,setMs,minutes:(setMs-riseMs)/60000});
    }
    const day = days.get(midnight);
    const t = A.MakeTime(new Date(ms));
    const equator = A.Equator('Sun',t,obs,true,true);
    const altitudeDeg = A.Horizon(t,obs,equator.ra,equator.dec).altitude;
    const state = Math.abs(ms-day.riseMs) < 30000 ? '일출'
      : Math.abs(ms-day.setMs) < 30000 ? '일몰'
      : ms >= day.riseMs && ms < day.setMs ? '낮' : '밤';
    return { ...day, altitudeDeg, state };
  };
}

// The Earth globe uses true equator/equinox of date, hence apparent sidereal
// time for rendering. The J2000 ecliptic projection is only used in the orbit inset.
export function earthAxes(A,state,focus) {
  const t = state.sun.t;
  const rotation = A.Rotation_EQJ_EQD(t);
  const sun = unit(A.RotateVector(rotation,state.sun));
  const gast = A.SiderealTime(t)*15*RAD;
  const azimuth = focus === 'seoul' ? gast + SEOUL.lon*RAD :
    focus === 'sun' ? Math.atan2(sun.y,sun.x) : 0;
  const right = {x:-Math.sin(azimuth),y:Math.cos(azimuth),z:0};
  const front = {x:Math.cos(azimuth),y:Math.sin(azimuth),z:0};
  return {
    alpha:gast-azimuth, gast, right, front, rotation,
    light:{ x:dot(sun,right), y:sun.z, z:dot(sun,front) },
  };
}
export function groundPoint({alpha},{lat,lon}) {
  const phi = lat*RAD, lambda = lon*RAD + alpha;
  return {x:Math.cos(phi)*Math.sin(lambda),y:Math.sin(phi),z:Math.cos(phi)*Math.cos(lambda)};
}
export function earthFixed(A,axes,position,t) {
  const v = unit(A.RotateVector(axes.rotation,{...position,t}));
  return {
    lon: ((Math.atan2(v.y,v.x)-axes.gast+5*Math.PI)%TURN-Math.PI)*DEG,
    lat:Math.asin(v.z)*DEG,
  };
}

// Sample the existing decoded textures into small CPU buffers. No second GL
// context and no ownership of the application's texture/material objects.
export async function loadMaps() {
  const { getBaseTexture } = await import('../textures.js');
  async function read(id) {
    const image = (await getBaseTexture(id)).image;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0,512,256);
    return ctx.getImageData(0,0,512,256).data;
  }
  const [day,night,cloud,moon] = await Promise.all(['earth_day','earth_night','earth_clouds','moon'].map(read));
  return {day,night,cloud,moon};
}

export function texel(p,alpha) {
  const u = Math.floor(512*(.5+(p.lon-alpha)/TURN)) & 511;
  const v = Math.max(0,Math.min(255,Math.floor(256*(.5-p.lat/Math.PI))));
  return 4*(512*v + u);
}

export function earthShader(axes,maps,shadow) {
  const light = axes.light;
  const marker = groundPoint(axes,SEOUL);
  return (p,out) => {
    const {x,y,z,i} = p;
    const incidence = x*light.x + y*light.y + z*light.z;
    const day = Math.sqrt(Math.min(1,Math.max(0,incidence+.018)));
    const glow = Math.max(.05,1-z);
    const dark = shadow ? shadow(p) : 1;
    if (maps) {
      const j = texel(p,axes.alpha);
      const cloud = maps.cloud[j]*.31;
      for (let c=0;c<3;c++) {
        out[i+c] = (maps.day[j+c]*(.18+.9*day) + cloud*day)*dark +
          maps.night[j+c]*(1-day)*.8 + glow*(c+1)*9;
      }
    } else {
      out[i]=18+day*26*dark;
      out[i+1]=45+day*100*dark;
      out[i+2]=80+day*155*dark;
    }
    if (marker.z>0) {
      const d = (x-marker.x)**2+(y-marker.y)**2;
      if (d<.0036) {
        out[i]=d<.0016?255:22;
        out[i+1]=d<.0016?205:25;
        out[i+2]=d<.0016?80:35;
      }
    }
  };
}
