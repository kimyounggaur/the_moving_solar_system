import React from 'react';
import type { Point2 } from './venusPhases';

export type OrbitEllipse={a:number;e?:number;stroke:string;label?:string};
export type OrbitBody={position:Point2;name:string;color:string;size?:number;flagAngle?:number};
export function OrbitDiagram({orbits,bodies,scale=108,eyeRay=false}:{orbits:readonly OrbitEllipse[];bodies:readonly OrbitBody[];scale?:number;eyeRay?:boolean}) {
  const cx=180,cy=130;
  const point=(p:Point2):Point2=>[cx+p[0]*scale,cy-p[1]*scale];
  const sun=point([0,0]);
  const observer=bodies.find(body=>body.name==='지구'),planet=bodies.find(body=>body.name!=='지구');
  const start=observer&&point(observer.position),end=planet&&point(planet.position);
  return <svg className="inner-orbit-svg" viewBox="0 0 360 260" role="img" aria-label="실제 반지름 비율을 사용한 위에서 본 궤도 모형. 천체 크기는 확대했습니다.">
    <defs><radialGradient id="inner-solar-glow"><stop stopColor="#fff2a0"/><stop offset=".75" stopColor="#ffc556"/><stop offset="1" stopColor="#e37f33"/></radialGradient></defs>
    <path d="M30 130h300M180 14v232" stroke="#263644" strokeDasharray="2 7"/>
    {orbits.map(o=><ellipse key={o.label??o.a} cx={cx-o.a*(o.e??0)*scale} cy={cy} rx={o.a*scale} ry={o.a*scale*Math.sqrt(1-(o.e??0)**2)} fill="none" stroke={o.stroke} strokeWidth="1.4"/>)}
    {eyeRay&&start&&end&&<g fill="none" strokeWidth="1.5" strokeDasharray="4 4"><path d={`M ${start.join(' ')} L ${sun.join(' ')}`} stroke="#e7b864"/><path d={`M ${start.join(' ')} L ${end.join(' ')}`} stroke="#94defa"/></g>}
    <circle cx={cx} cy={cy} r="11" fill="url(#inner-solar-glow)"/><text x={cx+15} y={cy-13} fill="#f7d596">태양</text>
    {bodies.map(body=>{
      const [x,y]=point(body.position),r=body.size??9;
      const toward=Math.atan2(cy-y,cx-x)*180/Math.PI;
      const flag=body.flagAngle;
      return <g key={body.name}>
        <circle cx={x} cy={y} r={r} fill="#202833" stroke={body.color} strokeWidth="1.4"/>
        <path d={`M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0 L ${-r} 0Z`} transform={`translate(${x} ${y}) rotate(${toward+90})`} fill={body.color}/>
        {flag!==undefined&&<g transform={`translate(${x} ${y}) rotate(${-flag*180/Math.PI})`}>
          <path d={`M${r-3} 0H${r+12}v-8h-9v8`} fill="#ffbc68" stroke="#fff1d5" strokeWidth="1.5"/>
        </g>}
        <text x={x} y={y+r+15} fill="#e1edf4" textAnchor="middle">{body.name}</text>
      </g>;
    })}
    <text x="16" y="248" fill="#a0b8c7">궤도 실제 비율 · 천체 확대</text>
  </svg>
}
