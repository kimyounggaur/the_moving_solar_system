import { createCometSystem, COMET_CONFIG } from '../comet-system.js';
import { T } from './escort-texts.js';
import { escortSceneLayout } from './escort-scene-layout.js';

const system = createCometSystem();
const points = Array.from({length:97},(_,i) => system.sampleAt(i*180/96).trueAnomaly);
const segments = [0,85.32,90,94.68];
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
  function render(view={}){
    const {time=0,action='watch',progress=0,phase='brief',ships=1,running=false}=view;
    const s=system.sample(time);
    const layout=escortSceneLayout(view,s.activity);
    const {dust,distance,fitDistance,waitingRange,push,eased,laserReady}=layout;
    const {ctx,w,h}=fitCanvas(canvas);
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='#060e19';ctx.fillRect(0,0,w,h);
    for(let i=0;i<65;i++){ctx.fillStyle=i%8===0?'#e4f4ff':'#4c6684';ctx.fillRect((i*.618033%1)*w,(i*.414214%1)*h,i%8===0?1.7:.8,i%8===0?1.7:.8);}
    const side=Math.PI/2-.1;
    const direction=push?side+(action==='front'?-1:1)*Math.PI*.5*eased:action==='weigh'?(running?progress:.2)*2*Math.PI:side;
    const tailReach=s.activity>.015?Math.max(dust*2,fitDistance*.72,17):0;
    // Fit the complete approach arc, dust ring and tail before movement begins,
    // using the same radius-to-distance scale throughout a rendered frame.
    const bounds={left:Math.max(dust,push&&action==='back'?fitDistance:0),right:Math.max(dust,tailReach,push&&action==='front'?fitDistance:0),
      top:dust,bottom:Math.max(dust,waitingRange,phase==='burst'?fitDistance:0)};
    if(!push){bounds.left=Math.max(bounds.left,distance);bounds.right=Math.max(bounds.right,distance);bounds.top=Math.max(bounds.top,distance);bounds.bottom=Math.max(bounds.bottom,distance);}
    if(ships===2){bounds.top=Math.max(bounds.top,fitDistance*.4);bounds.bottom=Math.max(bounds.bottom,fitDistance*.4);}
    const margin=Math.min(16,w*.1,h*.12);
    const scale=Math.max(.01,Math.min((w-2*margin)/(bounds.left+bounds.right),(h-2*margin)/(bounds.top+bounds.bottom),Math.min(w,h)/27));
    const x=w*.5+(bounds.left-bounds.right)*scale*.5,y=h*.5+(bounds.top-bounds.bottom)*scale*.5,nucleus=scale;
    const shipX=x+Math.cos(direction)*distance*scale,shipY=y+Math.sin(direction)*distance*scale;
    const secondDirection=direction+(action==='back'?-1:1)*.32;
    const secondPoint=push?[x+Math.cos(secondDirection)*distance*scale,y+Math.sin(secondDirection)*distance*scale]:[shipX+10,shipY+12];
    if(s.activity>.015){
      for(const [color,dy,thick] of [['#55b8ff',-5,4],['#d7ba83',13,7]]){
        const reach=tailReach*scale, offset=dy*Math.min(1,h/125);
        const grad=ctx.createLinearGradient(x,y,x+reach,y);grad.addColorStop(0,color);grad.addColorStop(1,'#00000000');
        ctx.strokeStyle=grad;ctx.lineWidth=thick*Math.max(.4,s.activity);ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+reach*.5,y+offset,x+reach,y+offset*2);ctx.stroke();
      }
    }
    ctx.strokeStyle='#e3b16d';ctx.lineWidth=1;ctx.setLineDash([4,5]);ctx.beginPath();ctx.arc(x,y,dust*scale,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
    if(action==='weigh'){ctx.strokeStyle='#9eeaff';ctx.beginPath();ctx.arc(x,y,3*scale,0,Math.PI*2);ctx.stroke();}
    ctx.fillStyle='#918d84';ctx.strokeStyle='#d4d0bf';ctx.beginPath();
    for(let i=0;i<15;i++){const a=i/15*2*Math.PI,rr=nucleus*(.83+.17*Math.sin(57*i));let px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;i?ctx.lineTo(px,py):ctx.moveTo(px,py);}
    ctx.closePath();ctx.fill();ctx.stroke();
    function shipAt(px,py){ctx.save();ctx.translate(px,py);ctx.rotate(Math.atan2(y-py,x-px)+Math.PI/2);ctx.scale(.8,.8);ctx.fillStyle='#d1e3ec';ctx.strokeStyle='#6d91ab';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(-7,8);ctx.lineTo(-3,5);ctx.lineTo(3,5);ctx.lineTo(7,8);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();}
    if(laserReady){
      const beam=(px,py,angle)=>{
        const sx=x+Math.cos(angle)*nucleus,sy=y+Math.sin(angle)*nucleus;
        ctx.strokeStyle='#ffba70';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(sx,sy);ctx.stroke();
        ctx.fillStyle='#fff3b3';ctx.beginPath();ctx.arc(sx,sy,2,0,2*Math.PI);ctx.fill();
      };
      beam(shipX,shipY,direction);
      if(ships===2)beam(...secondPoint,secondDirection);
      // Small, quiet illustrative outgassing marks at the lit surface.
      ctx.fillStyle='#e5dbc0';
      for(let i=0;i<7;i++){const t=(i*.618+progress*2)%1,spread=t*4;
        ctx.globalAlpha=.65*(1-t);ctx.beginPath();ctx.arc(x+Math.cos(direction)*(nucleus+4+t*12)+Math.sin(direction)*Math.sin(i*13)*spread,y+Math.sin(direction)*(nucleus+4+t*12)-Math.cos(direction)*Math.sin(i*13)*spread,1.1,0,2*Math.PI);ctx.fill();}
      ctx.globalAlpha=1;
    }
    shipAt(shipX,shipY);if(ships===2)shipAt(...secondPoint);
    if(phase==='burst'&&progress>.43&&progress<.58){ctx.fillStyle='#fff6c8';ctx.globalAlpha=.42;ctx.beginPath();ctx.arc(x,y,nucleus*2,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
    return { ...layout,activity:s.activity,beamVisible:laserReady };
  }
  return { render,dispose(){canvas.remove();} };
}
