import { ATMOSPHERE_EXAMPLES, BODY_NAMES, FLIGHT_FRAMES, cloudDensity, contrastAt, OCCLUDER_RADIUS, visibleSunFraction, shadowLength, type LabState } from './model.ts';

const n = (x: number) => Math.round(x * 100) / 100;
const label = (x: number, y: number, value: string, fill = '#e7eef2') => `<text x="${x}" y="${y}" fill="${fill}" font-size="19" font-weight="600" text-anchor="middle">${value}</text>`;
const marker = (x: number, y: number, caption: string, fade = 1) => `<g opacity="${n(fade)}"><path d="M${x} ${y} v-31" stroke="#e9f4fa" stroke-width="3"/><circle cx="${x}" cy="${y-31}" r="6" fill="#ffe0a5" stroke="#221c19" stroke-width="2"/>${label(x,y+22,caption)}</g>`;
function outer(content: string, bg = '#0b1520'): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 340" preserveAspectRatio="xMidYMid meet" focusable="false" aria-hidden="true" font-family="system-ui, sans-serif"><rect width="640" height="340" rx="12" fill="${bg}"/>${content}</svg>`;
}

export function labDiagram(state: LabState): string {
  switch (state.id) {
    case 'L01': {
      const p = ATMOSPHERE_EXAMPLES[state.body], far = contrastAt(150,state.body,state.effect), near = contrastAt(10,state.body,state.effect);
      const sky = state.effect ? p.sky : '#09101a', horizon = state.effect ? p.horizon : '#0b121a';
      return outer(`<defs><linearGradient id="lb-sky" x2="0" y2="1"><stop offset="0%" stop-color="${sky}"/><stop offset="100%" stop-color="${horizon}"/></linearGradient></defs>
        <rect width="640" height="255" fill="url(#lb-sky)"/><circle cx="105" cy="63" r="15" fill="#fff0bc" opacity="${state.effect&&state.body==='titan'?.2:1}"/>
        <g opacity="${n(.15 + .85*far)}"><path d="M0 190 L66 145 109 171 192 123 280 163 363 112 418 140 473 118 560 181 640 152 V340 H0Z" fill="${p.far}"/>${marker(440,186,'150 m',far*.85+.15)}</g>
        <path d="M0 256 95 236 143 251 220 230 298 265 400 242 548 273 640 236 V340 H0Z" fill="${p.terrain}"/>
        <path d="m173 276 18 -22 32 1 14 19 -31 10z" fill="#57473e" stroke="#bdb1a6" stroke-width="2"/>${marker(202,273,'10 m',near)}
        <g fill="#ffffff" opacity=".15"><path d="M0 334 352 239 450 245 120 340H0Z"/></g>
        <rect x="458" y="18" width="162" height="54" rx="10" fill="#111b25" opacity=".9"/>${label(539,51,BODY_NAMES[state.body]+' · 20°')}`,sky);
    }
    case 'L02': {
      const length = shadowLength(state.angle);
      const x = 225, y = 260, height = 55, end = x + height*length;
      return outer(`<rect y="${y}" width="640" height="80" fill="#625c51"/><path d="M30 ${y}H610" stroke="#a9a499" stroke-width="2"/>
        <rect x="${x-4}" y="${y-height}" width="8" height="${height}" fill="#ffd9a2"/><path d="M${x} ${y} H${n(end)}" stroke="#0b1319" stroke-width="9" stroke-linecap="round"/>
        <path d="M${x-68} ${n(y-height-68*Math.tan(state.angle*Math.PI/180))} L${n(end)} ${y}" stroke="#eac487" stroke-dasharray="7 6" fill="none" stroke-width="2"/>
        <path d="M${x-22} ${y-height} v${height}" stroke="#a9d8e9" stroke-width="2"/>${label(x-49,y-height/2+7,'1 m')}
        <path d="M${x} 288H${n(end)}m0-6v12M${x} 282v12" stroke="#ffda9d" stroke-width="2"/>
        ${label(Math.max(x+38,(x+end)/2),317,length.toFixed(2)+' m','#ffdda2')}${label(475,48,state.angle+'°',' #ffd9a2')}`, '#172738');
    }
    case 'L03': {
      const density = state.effect ? cloudDensity(state.body,state.level) : 0;
      const palette = state.body==='venus' ? ['#915c34','#e4b87c'] : ['#755138','#d6aa84'];
      const cloud = Array.from({length: 19},(_,i) => {
        const x=(i*83)%730-45, y=37+(i*53)%257;
        return `<ellipse cx="${x}" cy="${y}" rx="${95+(i%3)*38}" ry="${21+(i%4)*9}" fill="${palette[1]}" opacity="${n(density*(.26+(i%3)*.1))}"/>`;
      }).join('');
      return outer(`<rect width="640" height="340" fill="${palette[0]}"/><path d="M0 80 Q154 49 315 80 T640 80 M0 210 Q154 176 315 210 T640 210" fill="none" stroke="#efcd8b" stroke-width="24" opacity=".34"/>
        <g opacity="${n(1-density*.45)}"><path d="M226 95 Q320 7 414 95 L323 149H317Z" fill="#d8d7d0" stroke="#534638" stroke-width="3"/><path d="M226 95 296 194 M414 95 344 194" stroke="#f3e6cb" stroke-width="2"/>
        <path d="M297 194 H343L359 229 343 249 H297L281 229Z" fill="#a5b7b9" stroke="#343e42" stroke-width="4"/><ellipse cx="320" cy="228" rx="17" ry="12" fill="#53666d"/></g>${cloud}
        <path d="M72 92V248l-9 -15m9 15 9 -15" stroke="#fff0dd" stroke-width="4" fill="none"/>${label(72,284,'강하')}
        <path d="M546 87 V251" stroke="#d8efed" stroke-width="3"/>${Array.from({length:5},(_,i)=>`<path d="M534 ${97+i*38} h24" stroke="#d8efed" stroke-width="2"/>`).join('')}${label(546,281,state.body==='venus'?'고도':'기압')}
        <rect x="183" y="298" width="274" height="31" rx="8" fill="#17212a"/>${label(320,320,BODY_NAMES[state.body]+' · '+ (state.effect?'구름 표시':'구름 숨김'))}`);
    }
    case 'L04': {
      const frame=FLIGHT_FRAMES[state.step], x=90+frame.x*138, y=245+frame.y*117;
      const trail=FLIGHT_FRAMES.slice(0,state.step+1).map(p=>`${90+p.x*138},${245+p.y*117}`).join(' ');
      const dots=FLIGHT_FRAMES.slice(0,state.step+1).map(p=>`<circle cx="${90+p.x*138}" cy="${245+p.y*117}" r="5" fill="#74dce5"/>`).join('');
      const stars=Array.from({length:22},(_,i)=>`<circle cx="${19+(i*83)%600}" cy="${22+(i*47)%295}" r="${i%3===0?1.5:1}" fill="#6d8496"/>`).join('');
      return outer(`${stars}${state.effect&&state.layer==='path'? `<polyline points="${trail}" fill="none" stroke="#74dce5" stroke-width="3" stroke-linecap="round"/>${dots}`:''}
        <g transform="translate(${x} ${y}) rotate(-17)">
        ${state.effect&&state.layer==='thrust'&&frame.power?`<path d="M-23 -7 L${-23-frame.power*54} 0 -23 7Z" fill="#e7ad70" opacity=".9"/><path d="M-23 -3 L${-23-frame.power*37} 0 -23 3Z" fill="#fff0a8"/>`:''}
        <path d="M-24 -17 L-8 -12 29 0 -8 12 -24 17 -18 0Z" fill="#94b2be" stroke="#dbf1f4" stroke-width="2"/><path d="M8 -7 18 0 8 7Z" fill="#2a4c60"/></g>
        <rect x="28" y="18" width="224" height="45" rx="8" fill="#1d3042"/>${label(140,47,state.step+'초 · 출력 '+Math.round(frame.power*100)+'%')}`);
    }
    case 'L05': {
      const profile='M20 230 L90 211 143 213 207 192 264 167 302 130 357 108 400 119 463 151 512 150 620 181';
      const fill = profile+' V280 H20Z';
      return outer(`<defs><clipPath id="lb-relief"><path d="${fill}"/></clipPath></defs>
        <g stroke="#425765" stroke-width="1">${Array.from({length:7},(_,i)=>`<path d="M20 ${37+i*39}H620"/>`).join('')}</g>
        <path d="${fill}" fill="${state.mode==='height'?'#263c4b':'#9a5a42'}"/>
        ${state.mode==='detail'? `<g clip-path="url(#lb-relief)" fill="none" stroke="#ebac7d" stroke-width="2" opacity=".7">${Array.from({length:12},(_,i)=>`<path d="M20 ${112+i*14} Q184 ${98+i*12} 317 ${63+i*13} T620 ${106+i*13}"/>`).join('')}</g>`:''}
        ${state.mode==='height'? `<g clip-path="url(#lb-relief)" stroke="#6fa7bb" stroke-width="2" fill="none">${Array.from({length:7},(_,i)=>`<path d="M20 ${43+i*39} H620"/>`).join('')}</g>`:''}
        <path d="${profile}" fill="none" stroke="#efdfbd" stroke-width="3"/><path d="M357 108v-34" stroke="#ffe4b1" stroke-width="3"/><circle cx="357" cy="108" r="7" fill="#ffe4b1"/>${label(357,58,'표식 A')}
        <path d="M357 108V280H20" stroke="#d7eeff" stroke-width="2" stroke-dasharray="7 5" fill="none"/>${label(357,316,'같은 높이 H · 같은 위치 x')}`);
    }
    case 'L06': {
      const fraction = visibleSunFraction(state.separation), radius = 86, x=194, y=170;
      return outer(`<defs><radialGradient id="lb-sun"><stop offset="0%" stop-color="#ffebb4"/><stop offset="100%" stop-color="#ffd28b"/></radialGradient><radialGradient id="lb-bloom"><stop offset="0%" stop-color="#e9b47b" stop-opacity=".85"/><stop offset="100%" stop-color="#ffb35e" stop-opacity="0"/></radialGradient></defs>
        ${state.effect&&fraction>0?`<circle cx="${x}" cy="${y}" r="${radius+78}" fill="url(#lb-bloom)" opacity="${n(fraction*.7)}"/>`:''}
        <circle cx="${x}" cy="${y}" r="${radius}" fill="url(#lb-sun)"/>
        <circle cx="${n(x+state.separation*radius)}" cy="${y}" r="${n(radius*OCCLUDER_RADIUS)}" fill="#162632" stroke="#a6c0d1" stroke-width="2.5"/>
        <circle cx="${x}" cy="${y}" r="3" fill="#e6f7fa"/><circle cx="${n(x+state.separation*radius)}" cy="${y}" r="3" fill="#e6f7fa"/>
        <path d="M${x} ${y}H${n(x+state.separation*radius)}" stroke="#e6f7fa" stroke-dasharray="5 6" stroke-width="2"/>${label(320,313,'태양 원반의 '+Math.round(fraction*100)+'%가 보여요')}`);
    }
  }
}
