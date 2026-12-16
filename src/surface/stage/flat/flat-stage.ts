import { hashString, mulberry32 } from '../../core/random';
import { DEG, type StageMount, type StageView, type Location } from '../types';
import { discArt } from '../sky';

function drawCraft(ctx:CanvasRenderingContext2D,{rig,power}:{rig:StageMount['rig'];power:string}, view:StageView, phase:number) {
  ctx.lineWidth=.046;
  ctx.strokeStyle='#202936';
  if(rig==='probe'){
    ctx.beginPath();
    ctx.moveTo(-1.3,-2.56);ctx.lineTo(0,-.25);ctx.lineTo(1.3,-2.56);ctx.stroke();
    for(let j=0;j<6;j++) {
      ctx.fillStyle=j%2?'#faf4d9':'#e75f2e';
      ctx.beginPath();ctx.ellipse(0,-2.56,1.31,.78,0,Math.PI+j*Math.PI/6,Math.PI+(j+1)*Math.PI/6);
      ctx.lineTo(0,-2.56);ctx.fill();
    }
    ctx.fillStyle='#efefe0';
    ctx.beginPath();ctx.ellipse(0,-.31,.54,.31,0,0,2*Math.PI);ctx.fill();ctx.stroke();
    ctx.fillStyle='#f07827';ctx.fillRect(-.52,-.39,1.04,.12);
    return;
  }
  if(rig==='wheeled') {
    for(const [i,name] of (['LR','LM','LF'] as const).entries()) {
      const x=(i-1)*.71;
      ctx.beginPath();ctx.moveTo(x*.55,-.56);ctx.lineTo(x,-.25);ctx.stroke();
      ctx.save();ctx.translate(x,-.25);ctx.rotate(view.state.wheels[name].rollRad);
      for(const [radius,fill] of [[.25,'#101823'],[.158,'#a2aebe'],[.107,'#232d39'],[.065,'#fa883c']] as const){
        ctx.fillStyle=fill;ctx.beginPath();ctx.arc(0,0,radius,0,2*Math.PI);ctx.fill();
      }
      ctx.fillStyle='#c9d4dc';ctx.fillRect(-.016,-.213,.032,.09);ctx.restore();
    }
  } else {
    const length = view.state.air?1.17:.86;
    for(const side of [-1,1]){
      ctx.beginPath();ctx.moveTo(.48*side,-.52);ctx.lineTo(side*length,0);
      ctx.lineTo(side*(length+.13),0);ctx.stroke();
    }
  }
  ctx.fillStyle='#f4f3df';ctx.fillRect(-.75,-.91,1.5,.41);
  ctx.strokeRect(-.75,-.91,1.5,.41);
  ctx.fillStyle='#fe751c';ctx.fillRect(-.75,-.77,1.5,.107);
  ctx.fillStyle='#303f50';ctx.fillRect(.43,-1.51,.091,.61);
  ctx.fillStyle='#eeede9';ctx.fillRect(.328,-1.65,.33,.211);ctx.strokeRect(.328,-1.65,.33,.211);
  ctx.fillStyle='#36638a';ctx.fillRect(.63,-1.62,.09,.14);
  if(power==='solar') {
    ctx.fillStyle='#18356d';ctx.fillRect(-.64,-1,.88,.1);
    ctx.fillStyle='#78a0c1';for(let i=0;i<6;i++) ctx.fillRect(-.62+.16*i,-1,.018,.1);
  } else {
    ctx.fillStyle='#bd9655';ctx.fillRect(-.76,-1.17,.55,.22);
    ctx.fillStyle='#202e40';for(let i=0;i<6;i++) ctx.fillRect(-.775+.1*i,-1.21,.045,.29);
  }
  if(rig==='rotor'){
    ctx.fillStyle='#132231';ctx.fillRect(-.046,-2,.092,1.11);
    for(let j=0;j<2;j++){
      const radius=(view.big?2.58:1.36)*Math.max(.15,Math.abs(Math.cos(phase+j*Math.PI/2)));
      ctx.fillRect(-radius,-2+j*.17,2*radius,.046);
      ctx.fillStyle='#f67523';ctx.fillRect(radius-.12,-2+j*.17,.12,.06);ctx.fillStyle='#132231';
    }
  }
}

/** A physical section along the current heading, with an equal scale on both axes. */
export function createFlatStage(canvas:HTMLCanvasElement, mount:StageMount) {
  const {card,terrain,site,rig}=mount;
  const ctx=canvas.getContext('2d');
  if(!ctx) throw new Error('평면 무대를 준비할 수 없습니다.');
  const context=ctx;
  const sky=card.atmosphere?.sky;
  const skyDisc=site.skyFeature?discArt(site.skyFeature.name):null;
  const random=mulberry32(hashString(site.id));
  const stars=Array.from({length:700},()=>[random(),random(),random()]);
  let phase=0;
  function frame(dt:number, view:StageView, trace:Location[]) {
    const ctx=context, w=canvas.width, h=canvas.height;
    const state=view.state, pose=state.pose;
    const heading=pose.headingDeg*DEG;
    const forwardX=Math.sin(heading), forwardZ=-Math.cos(heading);
    const station=(d:number)=>terrain.height(pose.x+forwardX*d,pose.z+forwardZ*d);
    const isProbe=rig==='probe';
    const y0=isProbe?pose.y:station(0);
    const above=Math.max(0,pose.y-y0);
    const scale=Math.min(w/12,h/(7+1.5*above));
    const origin=w*.42, baseline=h*.69;
    const u=(x:number,z:number)=>origin+((x-pose.x)*forwardX+(z-pose.z)*forwardZ)*scale;
    const v=(y:number)=>baseline-(y-y0)*scale;
    const g=ctx.createLinearGradient(0,0,0,h*.8);
    g.addColorStop(0,sky?.top??'#020615');g.addColorStop(1,sky?.horizon??'#081324');
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    if(!sky){
      ctx.fillStyle='white';
      for(const [x,y,b] of stars){ctx.globalAlpha=.32+b*.64;ctx.fillRect(x*w,y*h,.8+b,.8+b);}
      ctx.globalAlpha=1;
    }
    if(view.view==='sky') {
      const radius=site.skyFeature?Math.tan(site.skyFeature.diameterDeg*.5*DEG)/Math.tan(31*DEG)*h*.5:h*.07;
      if(skyDisc) ctx.drawImage(skyDisc,w*.5-radius,h*.46-radius,radius*2,radius*2);
      else {
        const glow=ctx.createRadialGradient(w*.5,h*.46,0,w*.5,h*.46,5*radius);
        glow.addColorStop(0,'#fffbe4');glow.addColorStop(.14,'#ffeedc9c');glow.addColorStop(1,'#f2c78100');
        ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      }
      return;
    }
    if(!isProbe) {
      ctx.beginPath();ctx.moveTo(0,h);
      for(let i=0;i<=w+3;i+=3) ctx.lineTo(i,v(station((i-origin)/scale)));
      ctx.lineTo(w,h);ctx.closePath();
      const soil=ctx.createLinearGradient(0,baseline-22,0,h);
      soil.addColorStop(0,card.ground.light);soil.addColorStop(.28,card.ground.base);soil.addColorStop(1,card.ground.dark);
      ctx.fillStyle=soil;ctx.fill();
      ctx.lineWidth=2;ctx.strokeStyle=card.ground.light;ctx.stroke();
      if(view.testTrack) {
        ctx.fillStyle='#fff9dc';
        for(let z=-1.5;z<=1.51;z+=.5)ctx.fillRect(u(0,z),v(terrain.height(0,z)),scale*.145,scale*.16);
      }
      ctx.beginPath();
      for(const p of trace)ctx.lineTo(u(p.x,p.z),v(p.y)-2);
      ctx.strokeStyle='#57ead9';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([]);
      ctx.fillStyle='#fdebae';
      for(const p of view.dust??[]){ctx.beginPath();ctx.arc(u(p.x,p.z),v(p.y),2.5,0,Math.PI*2);ctx.fill();}
    } else {
      ctx.fillStyle=card.ground.light;ctx.globalAlpha=.18;
      for(const [x,y,b] of stars.slice(0,30)){
        ctx.beginPath();
        ctx.ellipse(x*w,((y+(view.depthM??state.depthM)*.00008)%1)*h,(.07+b*.19)*w,.025*h,0,0,Math.PI*2);
        ctx.fill();
      }
      ctx.globalAlpha=1;
    }
    if(state.flying) phase+=dt*13;
    ctx.save();
    ctx.translate(origin,v(pose.y));
    if(!state.air&&!state.flying&&!isProbe)ctx.rotate(-Math.atan2(station(.7)-station(-.7),1.4));
    ctx.scale(scale,scale);
    drawCraft(ctx,{rig,power:card.power},view,phase);
    ctx.restore();
  }
  return {frame};
}
