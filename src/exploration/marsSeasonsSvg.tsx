import React, { memo } from 'react';
import {
  MARS_YEAR_SOLS, EARTH_YEAR_DAYS, marsLs, type MarsSeasonSample,
} from '../mars.js';
import {
  capPath, frostPath, latitudeLine, orbitPath, orbitPoint, sunPoint,
  marsSeasonBands, earthSeasonBands, marsStripX, earthStripX,
  marsSpoken, formatKm, SEASON_WORDS, type MarsSeasonsView,
} from './marsSeasons';
import { MARS_SEASONS_TEXT as T } from './mars-seasons-texts';

const DARK = 'var(--mars-space)';
const LINE = 'var(--mars-line)';
const INK = 'var(--exploration-text,#e2eef3)';
const MUTED = 'var(--mars-muted)';
const SUN = 'var(--mars-sun)';
const SURFACE = 'var(--mars-surface)';
const NIGHT = 'var(--mars-night)';
const FROST = 'var(--mars-frost)';
const WATER = 'var(--mars-water-ice)';
const CO2 = 'var(--mars-co2-ice)';
const AXIS = 'var(--mars-axis)';
const EARTH = 'var(--mars-earth)';
const SEASON_COLORS = ['var(--mars-spring)', 'var(--mars-summer)', 'var(--mars-autumn)', 'var(--mars-winter)'];
const TEXT_OUTLINE = { paintOrder: 'stroke', stroke: DARK, strokeWidth: 3 };
const SUN_POINT = sunPoint();
const ORBIT_PATH = orbitPath();
const SEASON_ARCS = SEASON_COLORS.map((_, index) =>
  Array.from({ length: 46 }, (_, i) => {
    const { x, y } = orbitPoint(index * 90 + i * 2);
    return (i === 0 ? 'M ' : 'L ') + x + ' ' + y;
  }).join(' '));
const DOTS = Array.from({ length: 23 }, (_, i) => orbitPoint(marsLs(i * 30)));

function outwardLabel(ls: number, offset = 14) {
  const point = orbitPoint(ls);
  const dx = point.x - SUN_POINT.x;
  const dy = point.y - SUN_POINT.y;
  const norm = Math.hypot(dx, dy);
  return {
    x: point.x + offset * dx / norm,
    y: point.y + offset * dy / norm,
    textAnchor: (dx / norm > 0.3 ? 'start' : dx / norm < -0.3 ? 'end' : 'middle') as 'start'|'end'|'middle',
  };
}

const SeasonLabels = memo(function SeasonLabels() {
  return <g fill={INK} {...TEXT_OUTLINE}>
    {['춘분', '하지', '추분', '동지'].map((name, i) => {
      const p = orbitPoint(i * 90);
      return <g key={name}>
        <circle cx={p.x} cy={p.y} r={2.5} stroke="none"/>
        <text {...outwardLabel(i * 90)} dominantBaseline="middle">{name}</text>
      </g>;
    })}
  </g>;
});

const LengthMarks = memo(function LengthMarks() {
  return <>
    {SEASON_ARCS.map((arc, i) => <path key={i} d={arc} fill="none" stroke={SEASON_COLORS[i]} strokeWidth={5}/>)}
    {DOTS.map((p, i) => <circle key={i} className="mars-seasons-dot" cx={p.x} cy={p.y} r={2.2} fill={INK}/>)}
    {([ [71, '가장 먼 곳'], [251, '가장 가까운 곳'] ] as const).map(([ls, label]) => {
      const p = orbitPoint(ls);
      const position = outwardLabel(ls, 13);
      // The long Korean labels are centered near the diamond rather than clipped at the SVG corners.
      const x = Math.min(245, Math.max(55, position.x));
      return <g key={ls} fill={SUN}>
        <path d={`M ${p.x} ${p.y-4} l 4 4 l -4 4 l -4 -4 Z`}/>
        <text x={x} y={position.y} textAnchor="middle" dominantBaseline="middle" {...TEXT_OUTLINE}>{label}</text>
      </g>;
    })}
  </>;
});

export function MarsOrbitDiagram({ sample, view }: {sample: MarsSeasonSample; view: MarsSeasonsView}) {
  const planet = orbitPoint(sample.ls);
  const sx = SUN_POINT.x, sy = SUN_POINT.y;
  const dx = planet.x - sx, dy = planet.y - sy;
  const norm = Math.hypot(dx, dy);
  const labelX = (sx + planet.x) / 2 + dy * 10 / norm;
  const labelY = (sy + planet.y) / 2 - dx * 10 / norm;
  return <svg className="mars-seasons-orbit-svg" data-testid="mars-seasons-orbit" viewBox="0 0 300 300"
    role="img" aria-label={'북쪽에서 내려다본 화성의 궤도. ' + marsSpoken(sample, view)}>
    <path d={ORBIT_PATH} stroke={LINE} fill="none" strokeWidth={1.5}/>
    {view === 'caps' && <SeasonLabels/>}
    {view === 'length' && <LengthMarks/>}
    {view === 'earth' && <>
      <circle data-testid="mars-seasons-earth-orbit" cx={sx} cy={sy} r={112 * 1.00000261 / 1.52371034} fill="none" stroke={EARTH} strokeDasharray="4 4" strokeWidth={1.4}/>
      <text x={sx+6} y={sy+87} fill={EARTH} textAnchor="middle" {...TEXT_OUTLINE}>지구 궤도(같은 축척)</text>
    </>}
    <line x1={sx} y1={sy} x2={planet.x} y2={planet.y} stroke={MUTED} strokeWidth={1.2} strokeDasharray="3 4"/>
    <text x={labelX} y={labelY} fill={MUTED} textAnchor="middle" dominantBaseline="middle" {...TEXT_OUTLINE}>{formatKm(sample.sunDistanceKm)}</text>
    <circle cx={sx} cy={sy} r={9} fill={SUN}/>
    <text x={sx} y={sy+23} fill={SUN} textAnchor="middle" {...TEXT_OUTLINE}>태양</text>
    <g transform={`translate(${planet.x} ${planet.y})`}>
      <circle r={7} fill={SURFACE} stroke={INK} strokeWidth={1}/>
      <path d="M 0 0 V 22 m -4 -5 l 4 5 l 4 -5" fill="none" stroke={AXIS} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" data-testid="mars-seasons-north-arrow"/>
    </g>
    <text x={planet.x} y={planet.y-11} fill={INK} textAnchor="middle" {...TEXT_OUTLINE}>화성</text>
  </svg>;
}

export function MarsSideDiagram({sample}: {sample: MarsSeasonSample}) {
  const delta = sample.subsolarLatDeg;
  const radians = delta * Math.PI / 180;
  const ux = -Math.sin(radians), uy = -Math.cos(radians);
  const north = frostPath(sample.northCapEdgeDeg, 'north', delta);
  const south = frostPath(sample.southCapEdgeDeg, 'south', delta);
  return <svg className="mars-seasons-aux-svg" viewBox="0 0 150 150" role="img"
    aria-label={'옆에서 본 화성. ' + marsSpoken(sample, 'caps')}>
    {[55,75,95].map(y => <path key={y} d={`M 3 ${y} H 19 m -4 -3 l 4 3 l -4 3`} fill="none" stroke={SUN} strokeWidth={1.2}/>)}
    <circle cx={75} cy={75} r={50} fill={SURFACE} stroke={LINE} strokeWidth={.8}/>
    {north && <path data-testid="mars-seasons-north-frost" d={north} fill={FROST}/>}
    {south && <path data-testid="mars-seasons-south-frost" d={south} fill={FROST}/>}
    <path d={capPath(80, 'north', delta)} fill={WATER}/>
    <path d={capPath(85, 'south', delta)} fill={CO2}/>
    <path d="M 75 25 A 50 50 0 0 1 75 125 Z" fill={NIGHT} opacity={.6}/>
    <line {...latitudeLine(0, delta)} stroke={LINE} strokeWidth={1} strokeDasharray="3 3"/>
    <line {...latitudeLine(delta, delta)} stroke={SUN} strokeDasharray="3 3" strokeWidth={1}/>
    <circle cx={25} cy={75} r={2.5} fill={SUN}/>
    <line data-testid="mars-seasons-axis" x1={75+58*ux} y1={75+58*uy} x2={75-58*ux} y2={75-58*uy} stroke={AXIS} strokeWidth={1.5}/>
    <g fill={AXIS} textAnchor="middle" dominantBaseline="middle" {...TEXT_OUTLINE}>
      <text x={75+68*ux} y={75+68*uy}>북</text>
      <text x={75-68*ux} y={75-68*uy}>남</text>
    </g>
  </svg>;
}

type Band = ReturnType<typeof marsSeasonBands>[number];

function SeasonStrip({ bands, title, marker, y, unit, pointerColor, titleY = y - 12, labelY = y + 34 }: {
  bands: Band[] | readonly Band[];
  title: string;
  marker: number;
  y: number;
  unit: string;
  pointerColor: string;
  titleY?: number;
  labelY?: number;
}) {
  return <g>
    <text x={16} y={titleY} fill={INK}>{title}</text>
    {bands.map((band, i) => <g key={i}>
      <rect x={band.x} y={y} width={band.width} height={18} fill={SEASON_COLORS[i]} stroke={DARK} strokeWidth={.6}/>
      <text x={band.x+band.width/2} y={labelY} fill={INK} textAnchor="middle"
        textLength={band.width < 70 ? band.width - 6 : undefined} lengthAdjust="spacingAndGlyphs">{SEASON_WORDS[i]} {band.length.toFixed(1)}{unit}</text>
    </g>)}
    <path d={`M ${marker-4} ${y-8} h 8 l -4 6 Z`} fill={pointerColor}/>
    <line x1={marker} y1={y} x2={marker} y2={y+18} stroke={pointerColor} strokeWidth={2}/>
  </g>;
}

export function MarsSeasonStrips({sample,sol,compareEarth}: {
  sample: MarsSeasonSample; sol: number; compareEarth: boolean;
}) {
  return <svg className="mars-seasons-aux-svg mars-seasons-strip" viewBox={compareEarth?'0 0 320 132':'0 0 320 92'}
    role="img" aria-label={marsSpoken(sample,compareEarth?'earth':'length')}>
    <SeasonStrip bands={marsSeasonBands()} title={`화성의 한 해 ${MARS_YEAR_SOLS.toFixed(1)}솔`} marker={marsStripX(sol)} y={30} labelY={compareEarth ? 58 : 64} unit="솔" pointerColor="#fff"/>
    {compareEarth && <SeasonStrip bands={earthSeasonBands()} title={`지구의 한 해 ${EARTH_YEAR_DAYS.toFixed(1)}일`} marker={earthStripX(sample.ls)} y={84} titleY={75} unit="일" pointerColor={EARTH}/>}
  </svg>;
}

export const marsFigureCaptions = {caps:T.auxCaps,length:T.auxLength,earth:T.auxEarth};
