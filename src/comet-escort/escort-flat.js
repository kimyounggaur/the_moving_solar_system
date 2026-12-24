import { createCometSystem } from '../comet-system.js';
import { escortVisualState } from './escort-scene.js';

const NS = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
let nextDiagramId = 0;
function node(tag, attrs = {}, parent) {
  const element = document.createElementNS(NS, tag);
  attr(element, attrs);
  if (parent) parent.append(element);
  return element;
}
function attr(element, attrs) {
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
  return element;
}
function label(parent, x, y, content, color = '#adc5cf', size = 10) {
  const t = node('text', {x,y,fill:color,'font-size':size,'text-anchor':'middle', 'font-family':'system-ui,sans-serif'}, parent);
  t.textContent = content;
  return t;
}
const shift = (a, b, scale) => [a[0] + b[0] * scale, a[1] + b[1] * scale];
const negate = a => [-a[0], -a[1]];
const xy = a => a.map(x => x.toFixed(3)).join(' ');
const norm = a => {
  const d = Math.hypot(...a) || 1;
  return a.map(x => x / d);
};
function driftShape(out, heading, length, width, bend = 0) {
  const across = [-out[1], out[0]];
  const end = shift(out.map(x => x * length), heading, bend);
  const near = shift(out.map(x => x * length * .46), heading, bend * .25);
  const middle = shift(out.map(x => x * length * .73), heading, bend * .65);
  return `M 0 0 Q ${xy(shift(near, across, width))} ${xy(end)} Q ${xy(shift(middle, across, -width * .48))} 0 0 Z`;
}
function makeShip(parent) {
  const group = node('g', {'aria-hidden':'true'}, parent);
  // Original vehicle's recognizable twin wings and single blue canopy,
  // simplified to a line diagram. Its forward direction is +X here.
  node('path', {d:'M -0.68 -0.15 L -0.5 -0.53 L 0.13 -0.31 L 0.01 -0.15 L 0.74 0 L 0.01 0.15 L 0.13 0.31 L -0.5 0.53 L -0.68 0.15 Z',fill:'#b8bbb5',stroke:'#f2eee5','stroke-width':'.07'}, group);
  node('path', {d:'M 0.08 -0.11 L 0.48 0 L 0.08 0.11 Z', fill:'#4b7b9d'}, group);
  node('path', {d:'M -0.68 -0.41 L -0.86 -0.41 L -0.86 -0.2 L -0.68 -0.2 M -0.68 0.41 L -0.86 0.41 L -0.86 0.2 L -0.68 0.2', fill:'#d79760',stroke:'#decdb5','stroke-width':'.06'}, group);
  return group;
}

export function createEscortFlat({container} = {}) {
  if (!container?.append) throw new TypeError('혜성 곁 그림의 표시 영역이 필요해요.');
  const system = createCometSystem();
  const id = `escort-diagram-${++nextDiagramId}`;
  const svg = node('svg', {class:'escort-flat-scene', role:'img', 'aria-labelledby':`${id}-title`,
    preserveAspectRatio:'none', xmlns:NS}, container);
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;overflow:hidden;pointer-events:none;background:#050b13';
  node('title', {id:`${id}-title`},svg).textContent = '혜성 곁 그림. 혜성 핵과 꼬리, 먼지 구역, 함께 비행하는 우주선.';
  const defs = node('defs',{},svg);
  const comaGradient = node('radialGradient',{id:`${id}-coma`},defs);
  node('stop',{offset:'0%','stop-color':'#cde5e9','stop-opacity':'.45'},comaGradient);
  node('stop',{offset:'100%','stop-color':'#cde5e9','stop-opacity':'0'},comaGradient);
  const nucleusGradient = node('radialGradient',{id:`${id}-nucleus`,cx:'30%',cy:'22%'},defs);
  node('stop',{offset:'0%','stop-color':'#a5a8a1'},nucleusGradient);
  node('stop',{offset:'65%','stop-color':'#696961'},nucleusGradient);
  node('stop',{offset:'100%','stop-color':'#302f2f'},nucleusGradient);
  const stars = node('g',{'aria-hidden':'true'},svg);
  for (let i=0;i<90;i++) node('circle',{cx:((i*.61803398875)%1)*1000,cy:((i*.41421356237)%1)*1000,
    r:(i%4===0?1.5:.8),fill:i%4===0?'#d8e4e9':'#8c9ba6',opacity:i%3===0?'.8':'.45'},stars);
  const world = node('g',{},svg);
  const dustTail = node('path',{fill:'#cbb99b',opacity:'.20'},world);
  const ionTail = node('path',{fill:'#91dbff',opacity:'.52'},world);
  const coma = node('circle',{r:3.8,fill:`url(#${id}-coma)`},world);
  const dustRing = node('circle',{fill:'none',stroke:'#aac9cd','stroke-width':'.09','stroke-dasharray':'.19 .13',opacity:'.78'},world);
  const measureRing = node('circle',{r:3,fill:'none',stroke:'#a5e4ff','stroke-width':'.10','stroke-dasharray':'.22 .13'},world);
  const nucleus = node('g',{},world);
  node('path',{d:'M -0.91 0.14 L -0.73 -0.48 L -0.39 -0.91 L 0.16 -0.81 L 0.68 -0.58 L 0.97 -0.03 L 0.63 0.55 L 0.16 0.80 L -0.42 0.72 Z',fill:`url(#${id}-nucleus)`,stroke:'#b6b5a9','stroke-width':'.055'},nucleus);
  for (const [cx,cy,r] of [[-.42,-.37,.16],[.34,.17,.24],[-.36,.42,.13],[.12,-.52,.09]]) {
    node('ellipse',{cx,cy,rx:r,ry:r*.65,fill:'#464a47',stroke:'#8c8980','stroke-width':'.045'},nucleus);
  }
  const beams = [], heated = [], ships=[];
  for(let index=0;index<2;index++){
    beams.push(node('line',{stroke:'#ffab6b','stroke-width':'.12','stroke-linecap':'round'},world));
    heated.push(node('circle',{r:'.18',fill:'#ffca87'},world));
    ships.push(makeShip(world));
  }
  const vapor = node('g',{fill:'#f3d7ad',opacity:'.67'},world);
  const droplets = Array.from({length:18},()=>node('circle',{r:'.11'},vapor));
  const flash = node('circle',{r:1.0,fill:'#ffe5bd'},world);
  const show = (element, visible) => element.style.display = visible ? '' : 'none';
  function render(view = {}) {
    const {sample,time,phase,moving,burst,progress,action,dustRadius,shipRadius,reduced,ships:count} = escortVisualState(system,view);
    const bounds = container.getBoundingClientRect();
    const width = Math.max(1,bounds.width || container.clientWidth || 360);
    const height = Math.max(1,bounds.height || container.clientHeight || 360);
    const left = clamp((view.safeRect?.left ?? bounds.left) - bounds.left,0,width-1);
    const right = clamp((view.safeRect?.right ?? bounds.right) - bounds.left,left+1,width);
    const top = clamp((view.safeRect?.top ?? bounds.top) - bounds.top,0,height-1);
    const bottom = clamp((view.safeRect?.bottom ?? bounds.bottom)-bounds.top,top+1,height);
    const safeW=right-left,safeH=bottom-top;
    const fit=Math.max(dustRadius,shipRadius+1.7)+.75;
    const scale=Math.max(.1,Math.min(safeW,safeH)/(2*fit));
    attr(svg,{viewBox:`0 0 ${width} ${height}`});
    attr(stars,{transform:`scale(${width/1000} ${height/1000})`});
    attr(world,{transform:`translate(${(left+right)/2} ${(top+bottom)/2}) scale(${scale})`});
    const tangent=[-1,0];
    // Match the 3D camera's orbital-plane orientation; the heading points
    // left and the plane's cross direction points down.
    const cross=sample.normal.clone().cross(sample.heading).normalize();
    const out=norm([-sample.out.dot(sample.heading),sample.out.dot(cross)]);
    attr(dustRing,{r:dustRadius});
    show(measureRing,moving&&action==='weigh');
    attr(coma,{r:1+3*sample.activity,opacity:sample.activity});
    attr(ionTail,{d:driftShape(out,tangent,8+18*sample.activity,.70),opacity:sample.activity*.58});
    attr(dustTail,{d:driftShape(out,tangent,9+19*sample.activity,1.55,-4),opacity:sample.activity*.25});
    attr(nucleus,{transform:`rotate(${time*8})`});
    let direction=negate(out);
    if (burst) direction=view.side==='front'||action==='front'?tangent:negate(tangent);
    else if(action==='front'||action==='back') direction=action==='front'?tangent:negate(tangent);
    else if(moving&&action==='weigh') {const angle=TAU*(reduced?.4:progress);direction=[-Math.cos(angle),Math.sin(angle)];}
    const heating=moving&&(action==='front'||action==='back');
    for(let i=0;i<2;i++){
      let dir=direction;
      if(i===1)dir=norm(shift(direction,[-direction[1],direction[0]],.33));
      const pos=dir.map(x=>x*shipRadius), impact=dir.map(x=>x*.88);
      const bow=shift(pos,dir,-.72);
      const angle=Math.atan2(-dir[1],-dir[0])*180/Math.PI;
      attr(ships[i],{transform:`translate(${xy(pos)}) rotate(${angle})`});
      show(ships[i],i<count);
      show(beams[i],heating&&i<count);show(heated[i],heating&&i<count);
      attr(beams[i],{x1:bow[0],y1:bow[1],x2:impact[0],y2:impact[1]});
      attr(heated[i],{cx:impact[0],cy:impact[1]});
    }
    const flashAlpha=burst&&progress>=.35?Math.max(0,1-Math.abs(progress-.43)/.1):0;
    show(flash,flashAlpha>0);
    attr(flash,{cx:direction[0]*.8,cy:direction[1]*.8,opacity:flashAlpha*.7});
    show(vapor,heating||(burst&&progress>=.45&&progress<.98));
    for(let i=0;i<droplets.length;i++){
      const age=(i*.61803398875+(reduced?.5:progress)*2.3)%1;
      const p=shift(direction.map(x=>x*(1+age*3.5)),[-direction[1],direction[0]],.66*age*Math.sin(i*2.399963));
      attr(droplets[i],{cx:p[0],cy:p[1],opacity:(1-age)*.9});
    }
    return {dustRadius,shipRadius,activity:sample.activity,time,phase};
  }
  return {render,dispose(){svg.remove();}};
}

/** Miniature orbit map: the Sun occupies a real focus and the marker follows
 * the same orbit clock as the large scene; no separate animation or renderer. */
export function createEscortOrbitMap({container} = {}) {
  if (!container?.append) throw new TypeError('혜성 궤도 지도의 표시 영역이 필요해요.');
  const system=createCometSystem();
  const svg=node('svg',{class:'escort-orbit-map',viewBox:'0 0 210 130',role:'img',
    'aria-label':'태양과 혜성의 궤도 및 네 구간'},container);
  svg.style.cssText='display:block;width:100%;height:auto;max-height:150px;overflow:visible';
  const cx=104,cy=65,rx=82,ry=rx*Math.sqrt(1-.8**2);
  node('ellipse',{cx,cy,rx,ry,fill:'none',stroke:'#678895','stroke-width':'1.3'},svg);
  node('circle',{cx:cx+rx*.8,cy,r:5,fill:'#ffd591'},svg);
  label(svg,cx+rx*.8,cy+16,'태양','#f4d6a7',9);
  const points=[42.66,87.66,92.34,137.34].map(time=>system.sample(time).eccentricAnomaly);
  for(let i=0;i<4;i++){
    const theta=points[i];
    const x=cx+(rx+10)*Math.cos(theta),y=cy+(ry+10)*Math.sin(theta);
    node('circle',{cx:x,cy:y,r:6,fill:'#102831',stroke:'#91b9c8','stroke-width':'.8'},svg);
    label(svg,x,y+3.4,String(i+1),'#dbeaf2',9);
  }
  for(const time of [0,85.32,90,94.68]){
    const theta=system.sample(time).eccentricAnomaly;
    node('circle',{cx:cx+rx*Math.cos(theta),cy:cy+ry*Math.sin(theta),r:1.7,fill:'#87a8b4'},svg);
  }
  const marker=node('circle',{r:4.5,fill:'#b1edff',stroke:'#153343','stroke-width':'1.3'},svg);
  function render(view = {}) {
    const time=typeof view==='number'?view:view.time;
    const theta=system.sample(clamp(Number.isFinite(time)?time:0,0,180)).eccentricAnomaly;
    attr(marker,{cx:cx+rx*Math.cos(theta),cy:cy+ry*Math.sin(theta)});
  }
  render();
  return {render,dispose(){svg.remove();}};
}
