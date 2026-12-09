import type { ReactNode } from 'react';

export function orbitPoint(cx: number, cy: number, radius: number, degrees: number) {
  const angle = degrees * Math.PI / 180;
  return { x: cx + radius * Math.cos(angle), y: cy - radius * Math.sin(angle) };
}

export function JovianScienceCard({ title, lines, children }: {
  title: string; lines?: readonly string[]; children?: ReactNode;
}) {
  return <details className="jovian-card">
    <summary>{title}</summary>
    {lines?.map(line => <p key={line}>{line}</p>)}
    {children}
  </details>;
}
