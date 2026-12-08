import { useEffect, useRef, type ReactNode } from 'react';
import { beltPosition, type BeltPoint } from '../asteroid-belt.js';

export const beltXY = (x: number, y: number, scale: number) => [180 + x * scale, 180 - y * scale] as const;
export function beltPolar(aAU: number, angleDeg: number, scale: number) {
  const rad = angleDeg * Math.PI / 180;
  return beltXY(aAU * Math.cos(rad), aAU * Math.sin(rad), scale);
}

export function BeltPlot({ points, years, scale, side = false, visible = true, children, ...props }: {
  points: readonly BeltPoint[]; years: number; scale: number; side?: boolean; visible?: boolean;
  children: ReactNode; 'aria-label': string; 'data-testid'?: string;
  [key: `data-${string}`]: string | number | undefined;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 360, 360);
    if (!visible) return;
    ctx.fillStyle = '#cdbb9d';
    ctx.globalAlpha = .8;
    for (const point of points) {
      if (point.gap !== null) continue;
      const pos = beltPosition(point, years);
      const [x, y] = beltXY(pos.x, side ? pos.h : pos.y, scale);
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }, [points, years, scale, side, visible]);
  return <div className="belt-chart belt-map-chart" role="img" {...props}>
    <canvas ref={canvas} width={720} height={720} aria-hidden="true"/>
    <svg viewBox="0 0 360 360" aria-hidden="true">{children}</svg>
  </div>;
}

export function BeltOrbitGuide({ scale, side = false }: { scale: number; side?: boolean }) {
  const radii = [2.1 * scale, 3.2 * scale];
  return <g fontSize="10" fontFamily="system-ui" fill="#c3cddd">
    {side ? <>
      <line x1={180 - 1.52 * scale} y1="180" x2={180 + 1.52 * scale} y2="180" stroke="#c1583a" strokeWidth="1.2"/>
      {radii.flatMap((r, i) => [-1, 1].map(sign => <g key={i + ':' + sign}><line x1={180 + sign * r} y1="130" x2={180 + sign * r} y2="230" stroke="#5b6b85" strokeDasharray="3 4"/><text textAnchor="middle" x={180 + sign*r} y="244">{i ? '3.2 AU' : '2.1 AU'}</text></g>))}
    </> : <>
      <circle cx="180" cy="180" r={1.52 * scale} stroke="#c1583a" strokeWidth="1.2" strokeOpacity=".85" fill="none"/>
      {radii.map((r, i) => <g key={i}><circle cx="180" cy="180" r={r} fill="none" stroke="#5b6b85" strokeDasharray="3 4"/><text x="181" y={180-r+12}>{i ? '3.2 AU' : '2.1 AU'}</text></g>)}
    </>}
    <circle cx="180" cy="180" r="4" fill="#ffd27a"/>
    <text x="187" y="175" fill="#ffd995">태양</text>
    <text textAnchor="middle" x="180" y={side ? 202 : 180 + 1.52 * scale - 6} fill="#eab19e">화성 궤도 1.52 AU</text>
  </g>;
}
