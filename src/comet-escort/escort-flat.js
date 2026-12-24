import { createCometSystem, COMET_CONFIG } from '../comet-system.js';
import { T, num } from './escort-texts.js';

const system = createCometSystem();
const r = COMET_CONFIG.radius;
const points = Array.from({length:97},(_,i) => system.sampleAt(i*180/96).trueAnomaly);
const segments = [0,85.32,90,94.68];
const center = direction => 0.5 + 0.4*direction;
function fitCanvas(canvas){
  const w=canvas.clientWidth||1,h=canvas.clientHeight||1,dpr=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpr,0,0,dpr,0,0);
  return {ctx,w,h};
}
function orbitCoords(anomaly){
  const e=COMET_CONFIG.eccentricity,a=1,b=Math.sqrt(1-e*e);
  const ecc=Math.atan2(Math.sqrt(1-e*e)*Math.sin(anomaly), e+Math.cos(anomaly));
  return [a*(Math.cos(ecc)-e),-b*Math.sin(ecc)];
}
export function renderOrbit(canvas,time) {
  const {ctx,w,h}=fitCanvas(canvas);
  ctx.clearRect(0,0,w,h);
  const project=angle=>{const [x,y]=orbitCoords(angle);return [w*.5+(x+.8)*w*.40,h*.53+y*h*.68];};
  ctx.lineWidth=1.5;ctx.strokeStyle='#6583a0';ctx.beginPath();
  points.forEach((a,i)=>{const p=project(a);i?ctx.lineTo(...p):ctx.moveTo(...p);});ctx.closePath();ctx.stroke();
  const sx=w*.5+.8*w*.40,sy=h*.53;
  ctx.fillStyle='#ffc771';ctx.beginPath();ctx.arc(sx,sy,4,0,2*Math.PI);ctx.fill();
  ctx.font='10px system-ui';ctx.fillStyle='#b7c9db';ctx.fillText(T.sun,sx-14,sy-7);
  for(let i=0;i<4;i++){
    const a=system.sampleAt(segments[i]).trueAnomaly,[x,y]=project(a);ctx.fillStyle='#b9d7ea';ctx.fillText(T.stageLabels[i],x-7,y+13);
  }
  const current=project(system.sampleAt(time).trueAnomaly);ctx.fillStyle='#a9e3ff';ctx.strokeStyle='#fff';ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(...current,4,0,2*Math.PI);ctx.fill();ctx.stroke();
}
export function createEscortFlat(host) {
  const canvas=document.createElement('canvas');
  canvas.className='ce-flat';canvas.setAttribute('role','img');canvas.setAttribute('aria-label',T.no3D);
  host.append(canvas);
  function render({time=0,action='watch',progress=0,phase='brief',ships=1,running=false}){
    const s=system.sample(time);
    const dust=3*(1+3*s.activity);
    const {ctx,w,h}=fitCanvas(canvas);
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#060e19';ctx.fillRect(0,0,w,h);
    for(let i=0;i<65;i++){ctx.fillStyle=i%8===0?'#e4f4ff':'#4c6684';ctx.fillRect((i*.618033%1)*w,(i*.414214%1)*h,i%8===0?1.7:.8,i%8===0?1.7:.8);}
    const x=w*.43,y=h*.48,unit=Math.min(w,h)/Math.max(27,dust*2.2),nucleus=unit;
    let direction=action==='front'?-.1:action==='back'?Math.PI-.1:action==='weigh'?progress*2*Math.PI:1.8;
    let distance=action==='weigh'?3:dust+1;
    if(phase==='burst')distance+=Math.max(0,22-distance)*Math.min(1,progress*4);
    const scale=phase==='burst'?Math.min(unit,Math.min(w,h)/50):unit;
    const shipX=x+Math.cos(direction)*distance*scale,shipY=y+Math.sin(direction)*distance*scale;
    if(s.activity>.015){
      for(const [color,dy,thick] of [['#55b8ff',-5,4],['#d7ba83',13,7]]){
        const grad=ctx.createLinearGradient(x,y,x+w*.49,y);grad.addColorStop(0,color);grad.addColorStop(1,'#00000000');
        ctx.strokeStyle=grad;ctx.lineWidth=thick* Math.max(.4,s.activity);ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+w*.24,y+dy,x+w*.48,y+dy*2);ctx.stroke();
      }
    }
    ctx.strokeStyle='#e3b16d';ctx.lineWidth=1;ctx.setLineDash([4,5]);ctx.beginPath();ctx.arc(x,y,dust*scale,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    if(action==='weigh'){ctx.strokeStyle='#9eeaff';ctx.beginPath();ctx.arc(x,y,3*scale,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#918d84';ctx.strokeStyle='#d4d0bf';ctx.beginPath();
    for(let i=0;i<15;i++){const a=i/15*2*Math.PI,rr=nucleus*(.83+.17*Math.sin(57*i));let px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}
    ctx.closePath();ctx.fill();ctx.stroke();
    function shipAt(px,py){ctx.save();ctx.translate(px,py);ctx.rotate(Math.atan2(y-py,x-px)+Math.PI/2);ctx.fillStyle='#d1e3ec';ctx.strokeStyle='#6d91ab';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(-7,8);ctx.lineTo(-3,5);ctx.lineTo(3,5);ctx.lineTo(7,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
    shipAt(shipX,shipY);if(ships===2)shipAt(shipX+10,shipY+12);
    if(running && ['front','back'].includes(action)){
      ctx.strokeStyle='#ffba70';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(shipX,shipY);ctx.lineTo(x+Math.cos(direction)*nucleus,y+Math.sin(direction)*nucleus);ctx.stroke();
    }
    if(phase==='burst'&&progress>.43&&progress<.58){ctx.fillStyle='#fff6c8';ctx.globalAlpha=.42;ctx.beginPath();ctx.arc(x,y,nucleus*2,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
    return { dust,distance,activity:s.activity };
  }
  return { render,dispose(){canvas.remove();} };
}
