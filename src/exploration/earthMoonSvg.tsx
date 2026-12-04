import React, { memo } from 'react';
import type { MoonPhaseSample } from '../earth-moon.js';
import {
  earthDisc, flagPath, ghostMoonSteps, moonBand, moonDisc, moonLabelPoint,
  moonSpoken, observerPoint, orbitPoint, seenArc, sightLine, stripX, type MoonPhaseView,
} from './moonPhases';
import { MOON_PHASES_TEXT as T } from './moon-phases-texts';

export { moonDisc } from './moonPhases';

type SampleProp = {sample:MoonPhaseSample};
const DARK = 'var(--moon-space)';
const INK = 'var(--exploration-text)';
const MUTED = 'var(--moon-muted)';
const SUN = 'var(--moon-sun)';
const LIT = 'var(--moon-lit)';
const MOON_DARK = 'var(--moon-dark)';
const EARTH_LIT = 'var(--moon-earth-lit)';
const EARTH_DARK = 'var(--moon-earth-dark)';
const SEEN = 'var(--moon-seen)';
const FLAG = 'var(--moon-flag)';
const OUTLINE = 'var(--moon-outline)';
const LINE = 'var(--moon-line)';
const textOutline = {paintOrder:'stroke',stroke:DARK,strokeWidth:3};

const SunRays = memo(function SunRays() {
  return <>
    <g stroke={SUN} strokeWidth={1.6} fill={SUN}>
      {[62,106,150,194,238].map(y=><g key={y}>
        <line x1={6} y1={y} x2={26} y2={y}/>
        <path d={'M 32 '+y+' l -8 -4 v 8 z'} stroke="none"/>
      </g>)}
    </g>
    <text x={8} y={26} fill={SUN}>{T.sunlight}</text>
  </>;
});
const OrbitFrame = memo(function OrbitFrame() {
  return <>
    <circle cx={158} cy={150} r={100} fill="none" stroke={LINE} strokeWidth={1.2} strokeDasharray="3 5"/>
    <path d="M 222.5 73.1 L 232.3 77.3 L 226.7 82.9 Z" fill={OUTLINE}/>
    <text x={250} y={60} fill={MUTED} textAnchor="middle">{T.orbitDirection}</text>
  </>;
});
const OrbitNames = memo(function OrbitNames() {
  return <g fill={MUTED} textAnchor="middle" {...textOutline}>
    <text x={84} y={154}>{T.newShort}</text>
    <text x={158} y={226}>{T.firstQuarterShort}</text>
    <text x={224} y={154}>{T.fullShort}</text>
    <text x={158} y={84}>{T.lastQuarterShort}</text>
  </g>;
});
const EarthClock = memo(function EarthClock() {
  return <g data-testid="moon-phases-clock" fill={INK} {...textOutline}>
    <text x={136} y={154} textAnchor="end">{T.noon}</text>
    <text x={158} y={181} textAnchor="middle">{T.eighteen}</text>
    <text x={180} y={154}>{T.midnight}</text>
    <text x={158} y={127} textAnchor="middle">{T.six}</text>
  </g>;
});
const Earth = memo(function Earth() {
  return <>
    <circle cx={158} cy={150} r={15} fill={EARTH_DARK} stroke={OUTLINE} strokeWidth={1}/>
    <path d="M 158 135 A 15 15 0 0 0 158 165 Z" fill={EARTH_LIT}/>
  </>;
});
const Shadow = memo(function Shadow() {
  return <g data-testid="moon-phases-shadow-band">
    <polygon points="160,136 300,140 300,160 160,164" fill="#000" stroke={LINE} strokeWidth={1} opacity={.85}/>
    <text x={204} y={131} fill={MUTED} textAnchor="middle">{T.earthShadow}</text>
  </g>;
});

export function MoonOrbitDiagram({sample,view,shadow}:SampleProp&{view:MoonPhaseView;shadow:boolean}) {
  const e = sample.elongationDeg;
  const moon = orbitPoint(e);
  const observer = observerPoint(e);
  const label = moonLabelPoint(e);
  return <svg className="moon-phases-orbit-svg" viewBox="0 0 300 300" role="img"
    data-testid="moon-phases-orbit" aria-label={'북쪽에서 내려다본 지구와 달. '+moonSpoken(sample,view)}>
    <SunRays/>
    {view==='shape'&&shadow&&<Shadow/>}
    <OrbitFrame/>
    {view!=='sky'&&<OrbitNames/>}
    {view==='face'&&ghostMoonSteps(e).map(ghost=><g key={ghost.id} transform={`translate(${ghost.cx} ${ghost.cy})`}>
      <circle r={9} fill="none" stroke={LINE} strokeWidth={1}/>
      <path d={flagPath(ghost.elongation)} transform="scale(.84)" fill={FLAG} opacity={.45}/>
    </g>)}
    <line {...sightLine(e)} stroke={SEEN} strokeWidth={1} strokeDasharray="2 4" opacity={.8}/>
    {view==='sky'&&<EarthClock/>}
    <Earth/>
    {view==='sky'&&<circle data-testid="moon-phases-observer" cx={observer.cx} cy={observer.cy}
      r={3.2} fill={SUN} stroke={DARK} strokeWidth={1}/>}
    {view!=='sky'&&<text x={158} y={183} textAnchor="middle" fill={INK} {...textOutline}>{T.earth}</text>}
    <g data-testid="moon-phases-moon" transform={`translate(${moon.cx} ${moon.cy})`}>
      <circle r={11} fill={MOON_DARK} stroke={OUTLINE} strokeWidth={1}/>
      <path d="M 0 -11 A 11 11 0 0 0 0 11 Z" fill={LIT}/>
      {view!=='face'&&<path data-testid="moon-phases-seen" d={seenArc(e)} fill="none" stroke={SEEN} strokeWidth={3} strokeLinecap="round"/>}
      {view==='face'&&<path data-testid="moon-phases-flag" d={flagPath(e)} fill={FLAG} stroke={DARK} strokeWidth={.8}/>}
    </g>
    <text x={label.x} y={label.y} textAnchor="middle" fill={INK} {...textOutline}>{T.moon}</text>
    <text x={292} y={292} textAnchor="end" textLength={280} lengthAdjust="spacingAndGlyphs" fill={MUTED} className="moon-phases-orbit-caption">{T.orbitCaption}</text>
  </svg>;
}

export function MoonFromEarth({sample}:SampleProp) {
  const disc=moonDisc(48,sample.elongationDeg);
  return <svg className="moon-phases-aux-svg" role="img" viewBox="0 0 150 150" aria-label={T.auxShape+'. '+moonSpoken(sample,'shape')}>
    <g transform="translate(75 75)">
      <circle r={48} fill={MOON_DARK} stroke={OUTLINE} strokeWidth={1}/>
      <g transform={disc.flip?'scale(-1 1)':undefined}>
        <path data-testid="moon-phases-disc" d={disc.d} fill={LIT}/>
      </g>
    </g>
  </svg>;
}

export function EarthFromMoon({sample}:SampleProp) {
  const disc=earthDisc(48,sample.elongationDeg);
  return <svg className="moon-phases-aux-svg" role="img" viewBox="0 0 150 150" aria-label={T.auxFace+'. '+moonSpoken(sample,'face')}>
    <g transform="translate(75 75)">
      <circle r={48} fill={EARTH_DARK} stroke={OUTLINE} strokeWidth={1}/>
      <g transform={disc.flip?'scale(-1 1)':undefined}>
        <path data-testid="moon-phases-earth-disc" d={disc.d} fill={EARTH_LIT}/>
      </g>
    </g>
    <circle cx={132} cy={132} r={13.1} stroke={LIT} strokeWidth={1} strokeDasharray="2 3" fill="none"/>
  </svg>;
}

const SkyClock = memo(function SkyClock() {
  const ticks=[{hour:12,label:T.noon},{hour:18,label:T.eighteen},{hour:0,label:T.midnight},{hour:6,label:T.six},{hour:12,label:T.noon}];
  return <>
    <rect x={10} y={44} width={300} height={20} fill="#2a4a66"/>
    <rect x={85} y={44} width={150} height={20} fill="#0a121b"/>
    <g textAnchor="middle">
      <text x={47} y={58} fill="#cfe3f2">{T.day}</text>
      <text x={160} y={58} fill="#a8bac7">{T.night}</text>
      <text x={273} y={58} fill="#cfe3f2">{T.day}</text>
    </g>
    {ticks.map(({hour,label},i)=>{
      const x=i===4?310:stripX(hour);
      return <g key={i}><line x1={x} x2={x} y1={64} y2={70} stroke={OUTLINE} strokeWidth={1}/>
        <text x={x} y={84} textAnchor={i===0?'start':i===4?'end':'middle'} fill={MUTED}>{label}</text></g>;
    })}
  </>;
});
export function MoonSkyStrip({sample}:SampleProp) {
  const faint=sample.phase==='new';
  const transit=stripX(sample.transitHour);
  return <svg className="moon-phases-aux-svg moon-phases-sky-svg" viewBox="0 0 320 92" role="img" aria-label={T.auxSky+'. '+moonSpoken(sample,'sky')}>
    <SkyClock/>
    <g data-testid="moon-phases-band">
      {moonBand(sample.riseHour).map(([x1,x2],i)=><rect key={i} x={x1} y={22} width={Math.max(0,x2-x1)} height={14}
        rx={3} fill={faint?'none':LIT} stroke={LIT} strokeWidth={1} strokeDasharray={faint?'3 3':undefined} opacity={faint?.6:.95}/>)}
    </g>
    {!faint&&<g data-testid="moon-phases-transit">
      <line x1={transit} x2={transit} y1={18} y2={40} stroke={SUN} strokeWidth={1.5}/>
      <text x={Math.min(290,Math.max(30,transit))} y={14} textAnchor="middle" fill={SUN}>{T.highest}</text>
    </g>}
  </svg>;
}
