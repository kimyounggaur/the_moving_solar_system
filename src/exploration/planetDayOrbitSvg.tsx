import React, {useId,useMemo} from 'react';
import type {PlanetDaySample} from '../inner-planets.js';
import {daySample,flagAngleDeg,orbitLayout,orbitPoint,orbitTrace,passageSun,passageTrace,planetDayStatus,skyStripSun,surfaceAngleDeg,type PlanetDayFlag,type PlanetDayPlanet} from './planetDay';
import {PLANET_DAY_TEXT as t} from './planet-day-texts';

const coords=(list:readonly {cx:number;cy:number}[])=>list.map(p=>p.cx.toFixed(3)+','+p.cy.toFixed(3)).join(' ');
export function PlanetDayOrbitSvg({planet,day,flag,label}:{planet:PlanetDayPlanet;day:number;flag:PlanetDayFlag;label?:string}) {
  const geometry=orbitLayout(planet),point=orbitPoint(planet,day);
  const angle=Math.atan2(geometry.sunY-point.cy,geometry.sunX-point.cx)*180/Math.PI;
  const bright=planet==='mercury'?'#cfc8c0':'#e0cda3',dark=planet==='mercury'?'#2a2f38':'#2f2a22';
  return <svg data-testid="planet-day-orbit" className="planet-day-orbit-svg" viewBox="0 0 300 300" role="img" aria-label={label??t[planet].title+' 궤도와 자전 그림'}>
    <rect width="300" height="300" rx="8" fill="#101826"/>
    <ellipse cx={geometry.cx} cy={geometry.cy} rx={geometry.rx} ry={geometry.ry} fill="none" stroke="#64748b" strokeWidth="1.5"/>
    {Math.abs(day)>=geometry.yearDays?<ellipse cx={geometry.cx} cy={geometry.cy} rx={geometry.rx} ry={geometry.ry} stroke="#ddb47f" strokeWidth="3" fill="none"/>:
      <polyline points={coords(orbitTrace(planet,day))} stroke="#ddb47f" strokeWidth="3" fill="none"/>}
    {planet==='mercury'&&<>
      <text x="260" y="108" textAnchor="end" fill="#e4d3b5" fontSize="10">{t.orbitLabels[0]}</text>
      <text x="40" y="108" textAnchor="start" fill="#e4d3b5" fontSize="10">{t.orbitLabels[1]}</text>
    </>}
    <circle cx={geometry.sunX} cy={geometry.sunY} r="11" fill="#ffd68b" stroke="#fff0b4" strokeWidth="1"/>
    <text x={geometry.sunX} y={geometry.sunY+28} fill="#fff0b4" fontSize="11" textAnchor="middle">{t.orbitLabels[2]}</text>
    <circle data-testid="planet-day-orbit-world" cx={point.cx} cy={point.cy} r="18" fill={dark} stroke="#e1d6c4" strokeWidth="1"/>
    <g transform={`translate(${point.cx} ${point.cy}) rotate(${angle})`}>
      <path d="M0 -18A18 18 0 0 1 0 18Z" fill={bright}/>
    </g>
    {[0,120,240].map(longitude=>{
      const radians=-surfaceAngleDeg(planet,day,longitude)*Math.PI/180;
      return <circle key={longitude} cx={point.cx+12*Math.cos(radians)} cy={point.cy+12*Math.sin(radians)} r="2" fill="#b77115" stroke="#fbdb9f" strokeWidth=".75"/>;
    })}
    <g data-testid="planet-day-flag-pin" data-angle={flagAngleDeg(planet,day,flag)} transform={`translate(${point.cx} ${point.cy}) rotate(${-flagAngleDeg(planet,day,flag)})`}>
      <path d="M18 0H30" stroke="#fff5c5" strokeWidth="1.6"/>
      <path d="M30 0V-9L40 -5.5L30 -2" fill="#f2cb63" stroke="#fff5c5" strokeWidth="1"/>
    </g>
  </svg>;
}
export function PlanetDaySkyStrip({planet,sample}:{planet:PlanetDayPlanet;sample:PlanetDaySample}) {
  const sun=skyStripSun(sample),clip=useId();
  return <svg className="planet-day-sky-svg" data-testid="planet-day-sky" viewBox="0 0 300 110" role="img" aria-label={planetDayStatus(planet,sample)}>
    <defs><clipPath id={clip}><rect width="300" height="92"/></clipPath></defs>
    <rect width="300" height="92" rx="7" fill={sun.night?'#101a2b':'#35445d'}/>
    <path d="M30 92 Q150 -48 270 92" fill="none" stroke="#c2cde1" strokeDasharray="3 4" opacity=".6"/>
    <text x="150" y="12" textAnchor="middle" fill="#e8eef7" fontSize="10">{t.skyLabels[2]}</text>
    <rect y="92" width="300" height="18" fill="#5c4e40"/>
    <path d="M30 92H270" stroke="#e2cba8" strokeWidth="1.4"/>
    {sun.night?<><circle data-testid="planet-day-sky-sun" cx={sun.cx} cy={sun.cy} r={sun.r} fill="#a1957d" opacity=".5" stroke="#e0d1b2" strokeDasharray="2 2"/>
      <text x="150" y="54" textAnchor="middle" fill="#d8e4f3" fontSize="15">{t.skyLabels[3]}</text></>:
      <g clipPath={`url(#${clip})`}><circle data-testid="planet-day-sky-sun" cx={sun.cx} cy={sun.cy} r={sun.r} fill="#ffe08e" stroke="#fff1c8" strokeWidth=".8"/></g>}
    <text x="18" y="105" fill="#fff1db" fontSize="11">{t.skyLabels[0]}</text>
    <text x="282" y="105" fill="#fff1db" fontSize="11" textAnchor="end">{t.skyLabels[1]}</text>
    <text x="150" y="89" fill="#e8eef7" fontSize="10" textAnchor="middle">{t.localTimes[sample.localTime]}</text>
  </svg>;
}

export function PlanetDayPassage({flag,tau}:{flag:PlanetDayFlag;tau:number}) {
  const sample=daySample('mercury',tau,flag),sun=passageSun(flag,sample);
  const trace=useMemo(()=>passageTrace(flag),[flag]);
  const count=Math.floor((tau+8)*4)+1;
  const clip=useId();
  return <svg className="planet-day-passage-svg" viewBox="0 0 240 120" data-testid="planet-day-passage-window" role="img" aria-label="근일점의 해와 발자취 확대 창">
    <defs><clipPath id={clip}><rect width="240" height="90"/></clipPath></defs>
    <rect width="240" height="120" fill="#142537" rx="7"/>
    {flag==='A'?<>
      <path d="M120 0V120" fill="none" stroke="#cbd5df" strokeDasharray="2 4"/>
      <text x="8" y="12" fill="#dbe8f3" fontSize="9">{t.passageLabels[0]}</text>
      <circle data-testid="planet-day-passage-sun" cx={sun.cx} cy={sun.cy} r={sun.r} fill="#ffe08e" stroke="#fff4ce" strokeWidth="1"/>
    </>:<>
      <g clipPath={`url(#${clip})`}><circle data-testid="planet-day-passage-sun" cx={sun.cx} cy={sun.cy} r={sun.r} fill="#ffe08e" stroke="#fff4ce" strokeWidth="1"/></g>
      <rect y="90" width="240" height="30" fill="#65503e"/>
      <path d="M0 90H240" stroke="#fff0c8" strokeWidth="1.1"/>
      <text x="8" y="114" fill="#fff1db" fontSize="9">{t.passageLabels[1]}</text>
    </>}
    <polyline data-testid="planet-day-trace" points={coords(trace)} stroke="#b3c7da" strokeWidth="1.5" strokeOpacity=".45" fill="none"/>
    {count>1&&<polyline points={coords(trace.slice(0,count))} stroke="#ffc470" strokeWidth="2" fill="none"/>}
  </svg>;
}
