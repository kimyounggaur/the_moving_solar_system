import React, { useId } from 'react';
import { INNER_PLANETS, earthViewSample, type EarthViewSample, type InnerPlanetId } from '../inner-planets.js';
import { VENUS_PHASES_TEXT as P } from './inner-lesson-texts';
import { horizonPoint, litPath, orbitPoint, phaseStatus, skyText, telescopeDisc } from './venusPhases';

type OrbitProps = {kind:'earthView';planet:InnerPlanetId;day:number;label?:string};
export function InnerOrbitSvg({planet,day,label}:OrbitProps) {
  const sample = earthViewSample(planet,day);
  const {cx,cy} = orbitPoint(planet,day);
  const a = INNER_PLANETS[planet].a;
  const tangentX = 132 * a * Math.sqrt(1 - a*a), tangentY = 150 + 132*a*a;
  const arcAngle = -Math.PI/2 - sample.elongationDeg*Math.PI/180;
  const arcX = 150 + 34*Math.cos(arcAngle), arcY = 282 + 34*Math.sin(arcAngle);
  const middle = -Math.PI/2 - sample.elongationDeg*Math.PI/360;
  const towardSun = Math.atan2(150-cy,150-cx)*180/Math.PI;
  const angle = Math.round(Math.abs(sample.elongationDeg));
  return <svg className="inner-phase-orbit-svg" role="img" viewBox="0 0 300 300" aria-label={label??phaseStatus(sample)}>
    <circle cx="150" cy="150" r="132" fill="none" stroke="#58748c" strokeDasharray="3 5"/>
    {(['mercury','venus'] as const).map(id=><circle key={id} cx="150" cy="150" r={id==='venus'?95.5:51.1} fill="none" stroke={id===planet?'#d5ba8f':'#526576'} strokeWidth={id===planet?1.4:1} strokeDasharray={id===planet?undefined:'3 5'}/>)}
    <g fill="none" strokeWidth="1" strokeDasharray="3 5">
      <path d={`M 150 282 L ${150-tangentX} ${tangentY} M 150 282 L ${150+tangentX} ${tangentY}`} stroke="#738fa5" opacity=".9"/>
      <path d="M 150 282 L 150 150" stroke="#ab9b75"/>
    </g>
    <path d={`M 150 282 L ${cx} ${cy}`} fill="none" stroke="#97e3ef" strokeWidth="1.5"/>
    {Math.abs(sample.elongationDeg)>=3&&<g fill="none" stroke="#ffe0a5">
      <path d={`M 150 248 A 34 34 0 0 ${sample.elongationDeg>0?0:1} ${arcX} ${arcY}`} strokeWidth="1.2"/>
      <text x={150+48*Math.cos(middle)} y={282+48*Math.sin(middle)} fill="#ffe4b8" stroke="none" fontSize="12" textAnchor="middle">{angle}°</text>
    </g>}
    <circle cx="150" cy="150" r="7" fill="#ffc97b" stroke="#ffe5bc" strokeWidth=".6"/>
    <circle cx="150" cy="282" r="5" fill="#8bbdec" stroke="#cce9ff" strokeWidth=".6"/>
    <g transform={`translate(${cx} ${cy})`}>
      <circle r="6" fill="#334051" stroke="#a9b2bb" strokeWidth=".5"/>
      <path d="M 0 -6 A 6 6 0 0 1 0 6 L 0 -6 Z" transform={`rotate(${towardSun})`} fill={planet==='venus'?'#f4ecd2':'#cfc8c0'}/>
    </g>
    <g fill="#b9d1df" textAnchor="middle" fontSize="10.5">
      <text x="150" y="38">{P.orbitLabels[0]}</text><text x="150" y="263">{P.orbitLabels[1]}</text>
      <text x="39" y="150">{P.orbitLabels[2]}</text><text x="261" y="150">{P.orbitLabels[3]}</text>
      <text x="150" y="297">{P.orbitLabels[4]}</text>
    </g>
  </svg>;
}
export function TelescopeDisk({sample,card=false}:{sample:EarthViewSample;card?:boolean}) {
  const disc = telescopeDisc(sample.planetId,sample), center=card?60:75;
  const r=card?sample.diameterArcsec*.8:disc.r;
  const size=card?120:150;
  return <svg viewBox={`0 0 ${size} ${size}`} className="inner-phase-telescope-svg" role="img" aria-label={`${P.size(sample.diameterArcsec)} · ${P.lit(sample.litFraction)}`}>
    <g transform={`translate(${center} ${center})`}>
      <circle r={r} fill="#1a2230" stroke="#3a4658" strokeWidth=".75"/>
      <path data-testid={card?undefined:'venus-phases-lit'} d={card?litPath(r,sample.phaseAngleDeg):disc.d} fill={sample.planetId==='venus'?'#f4ecd2':'#cfc8c0'} transform={disc.flip?'scale(-1,1)':undefined}/>
    </g>
  </svg>;
}
export function VenusHorizon({sample}:{sample:EarthViewSample}) {
  const id=useId();
  const point=horizonPoint(sample), morning=sample.elongationDeg<0;
  return <svg viewBox="0 0 150 150" className="inner-phase-horizon-svg" role="img" aria-label={`${P.elongation(sample.elongationDeg)} · ${skyText(sample.apparition)}`}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor={morning?'#10233c':'#20283f'}/><stop offset="1" stopColor={morning?'#a47572':'#b27d62'}/></linearGradient></defs>
    <rect width="150" height="128" fill={`url(#${id})`}/>
    <circle cx="75" cy="134" r="12" fill="#ffe09e"/>
    <path d="M0 128 H150 V150 H0 Z" fill="#202a35"/>
    <path d="M0 128 H150" stroke="#eec68b" strokeWidth="1.2"/>
    <circle cx={point.cx} cy={point.cy} r="3.8" fill="#fff4d4" opacity={point.dim ? .25 : 1}/>
    {point.dim&&<text x="75" y="18" textAnchor="middle" fill="#fff4d4" fontSize="8.5">{P.skyHidden}</text>}
    <text x="75" y="144" textAnchor="middle" fontSize="12" fill="#fff8da">{morning?P.horizonEast:P.horizonWest}</text>
  </svg>;
}

export { PlanetDayOrbitSvg, PlanetDaySkyStrip, PlanetDayPassage } from './planetDayOrbitSvg';
