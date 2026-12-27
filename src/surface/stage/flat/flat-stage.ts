import { hashString, mulberry32 } from '../../core/random';
import { DEG, type StageMount, type StageView, type Location } from '../types';
import { discArt } from '../sky';
import { DECK_HEIGHT, RAMP_LENGTH, RAMP_START, craneDisplayHeight, landingLayout, rampPitch } from '../landing-layout';

function drawCraft(ctx:CanvasRenderingContext2D,{rig,power}:{rig:StageMount['rig'];power:string}, view:StageView, phase:number) {
  ctx.lineWidth=.046;
  ctx.strokeStyle='#202936';
  if(rig==='probe'){
    const open=view.landing?.kind==='probe'?view.landing.chute:1;
    ctx.save();ctx.translate(0,-.34);ctx.scale(.13+.87*open,.33+.67*open);ctx.translate(0,.34);
    if(view.landing?.kind==='probe'&&view.landing.phase!=='probe-chute'&&open===0)ctx.globalAlpha=0;
    ctx.beginPath();
    ctx.moveTo(-1.3,-2.56);ctx.lineTo(0,-.25);ctx.lineTo(1.3,-2.56);ctx.stroke();
    for(let j=0;j<6;j++) {
      ctx.fillStyle=j%2?'#faf4d9':'#e75f2e';
      ctx.beginPath();ctx.ellipse(0,-2.56,1.31,.78,0,Math.PI+j*Math.PI/6,Math.PI+(j+1)*Math.PI/6);
      ctx.lineTo(0,-2.56);ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle='#efefe0';
    ctx.beginPath();ctx.ellipse(0,-.31,.54,.31,0,0,2*Math.PI);ctx.fill();ctx.stroke();
    ctx.fillStyle='#f07827';ctx.fillRect(-.52,-.39,1.04,.12);
    return;
  }
  if(rig==='wheeled') {
    for(const [i,name] of (['LR','LM','LF'] as const).entries()) {
      const x=(i-1)*.71;
      ctx.beginPath();ctx.moveTo(x*.55,-.56);ctx.lineTo(x,-.25);ctx.stroke();
      ctx.save();ctx.translate(x,-.25);ctx.rotate(view.landing?.kind==='legs'?landingLayout(view.landing,rig).forward/.238:view.state.wheels[name].rollRad);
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

function flame(ctx:CanvasRenderingContext2D,x:number,y:number,strength:number,elapsed:number,index:number){
  if(strength<=0)return;
  const length=(.35+strength*1.1)*(1+.09*Math.sin(elapsed*39+index*2.4));
  for(const [width,extent,color] of [[.20,length,'#ff9228cc'],[.10,length*.51,'#fff4ba']] as const){
    ctx.fillStyle=color;
    ctx.beginPath();ctx.moveTo(x-width,y);ctx.lineTo(x+width,y);ctx.lineTo(x,y+extent);ctx.closePath();ctx.fill();
  }
}

function drawLanding(ctx:CanvasRenderingContext2D,mount:StageMount,view:StageView) {
  const l=view.landing;
  if(!l)return;
  const layout=landingLayout(l,mount.rig);
  ctx.lineWidth=.048;ctx.lineJoin='round';ctx.strokeStyle='#293648';
  if(layout.onPlatform){
    ctx.fillStyle='#9dabb9';ctx.fillRect(-RAMP_START,-DECK_HEIGHT,2*RAMP_START,.16);
    ctx.fillStyle='#263344';ctx.fillRect(-1.18,-DECK_HEIGHT+.16,2.36,.10);
    ctx.fillStyle='#ff792b';ctx.fillRect(-1.29,-DECK_HEIGHT-.013,.12,.027);
    for(const s of [-1,1]){
      ctx.strokeStyle='#b3bdc3';ctx.lineWidth=.10;
      ctx.beginPath();ctx.moveTo(s*.87,-.66);ctx.lineTo(s*1.54,-.05);ctx.stroke();
      ctx.strokeStyle='#c5a064';ctx.lineWidth=.05;
      ctx.beginPath();ctx.moveTo(s*.48,-.43);ctx.lineTo(s*1.54,-.05);ctx.stroke();
      ctx.fillStyle='#293648';ctx.fillRect(s*1.54-.22,-.08,.44,.08);
      flame(ctx,s*.98,-.30,l.flame,l.elapsed,s);
    }
    ctx.save();ctx.translate(RAMP_START,-DECK_HEIGHT);
    ctx.rotate(-rampPitch(l.rollout));
    ctx.fillStyle='#a8b6c7';ctx.fillRect(0,-.025,RAMP_LENGTH,.058);
    ctx.fillStyle='#c17447';for(let j=0;j<8;j++)ctx.fillRect((j+.5)*RAMP_LENGTH/8,0,.045,.032);
    ctx.restore();
  }else if(l.kind==='legs'){
    for(const x of [-.55,.55])flame(ctx,x,-.24,l.flame,l.elapsed,x);
  }
  if(l.kind==='crane'&&l.flyAway<1){
    const y=-(craneDisplayHeight(l)-l.heightM),x=l.craneOffsetM;
    if(l.ropeM>0&&l.flyAway<=0){
      ctx.strokeStyle='#faf0d9';ctx.lineWidth=.036;
      for(const s of [-1,0,1]){
        ctx.beginPath();ctx.moveTo(s*.44,-1.07);ctx.lineTo(x+s*.52,y+.24);ctx.stroke();
      }
    }
    ctx.save();ctx.translate(x,y);ctx.rotate(l.flyAway*.12);
    ctx.fillStyle='#293648';ctx.fillRect(-.85,-.22,1.7,.48);
    ctx.fillStyle='#c5a064';ctx.fillRect(-.77,-.37,1.54,.15);
    ctx.fillStyle='#eee9d9';ctx.fillRect(-.52,-.55,1.04,.18);
    for(const s of [-1,1]){
      ctx.fillStyle='#c5a064';ctx.fillRect(s*.96-.23,-.10,.46,.36);
      ctx.fillStyle='#495564';ctx.fillRect(s*.96-.18,.26,.36,.16);
      flame(ctx,s*.96,.45,l.flame,l.elapsed,s);
      if(l.phase==='crane-brake')flame(ctx,s*1.22,.45,l.flame*.8,l.elapsed,s+3);
    }
    ctx.restore();
  }
  if(l.kind==='chute'){
    ctx.save();ctx.rotate((1-l.chute)*1.35);ctx.scale(1,Math.max(.18,l.chute));
    ctx.strokeStyle='#b2c0c9';ctx.lineWidth=.022;
    for(const x of [-2.1,-1.04,0,1.04,2.1]){
      ctx.beginPath();ctx.moveTo(x,-4.5);ctx.lineTo(x*.2,-1.05);ctx.stroke();
    }
    for(let i=0;i<12;i++){
      ctx.fillStyle=i%2?'#f3eee0':'#ff792b';
      ctx.beginPath();ctx.ellipse(0,-4.5,2.1,1.34,0,Math.PI+i*Math.PI/12,Math.PI+(i+1)*Math.PI/12);
      ctx.lineTo(0,-4.5);ctx.fill();
    }
    ctx.restore();
  }
  if(l.kind==='probe'&&l.shield>0){
    const separation=Math.max(0,l.shield-1);
    ctx.save();ctx.translate(separation*1.1,separation*4.2);ctx.rotate(-separation*1.9);
    ctx.fillStyle='#43515e';ctx.beginPath();
    ctx.moveTo(-.69,.03);ctx.lineTo(.69,.03);ctx.lineTo(.31,.34);ctx.lineTo(-.31,.34);ctx.closePath();ctx.fill();
    ctx.fillStyle='#d4ac64';ctx.fillRect(-.69,-.005,1.38,.062);
    ctx.fillStyle='#b45936';ctx.fillRect(-.28,.34,.56,.07);
    ctx.restore();
  }
  if(l.kind!=='probe'&&l.dust>0){
    ctx.fillStyle=mount.card.ground.light;ctx.globalAlpha=l.dust*.72;
    for(let i=0;i<28;i++){
      const r=1.2+1.6*((i*.347+l.elapsed*.41)%1);
      const x=Math.sin(i*2.399963+l.elapsed*.7)*r;
      const y=l.heightM-.085-l.dust*(.15+.63*Math.abs(Math.sin(i*4.3+l.elapsed*1.3)));
      ctx.beginPath();ctx.arc(x,y,.045+l.dust*.04,0,Math.PI*2);ctx.fill();
    }
    ctx.globalAlpha=1;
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
    const l=view.landing;
    const layout=l?landingLayout(l,rig):null;
    const scale=l
      ? isProbe ? Math.min(w/9,h/13) : Math.min(w/(layout!.onPlatform?13:12), h/(8+1.4*(above+layout!.overhead)))
      : Math.min(w/12,h/(7+1.5*above));
    const origin=l?w*.5:w*.42, baseline=l?(isProbe?h*.48:h*.78):h*.69;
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
      if(!l){
        ctx.beginPath();
        for(const p of trace)ctx.lineTo(u(p.x,p.z),v(p.y)-2);
        ctx.strokeStyle='#57ead9';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.stroke();ctx.setLineDash([]);
      }
      ctx.fillStyle='#fdebae';
      for(const p of view.dust??[]){ctx.beginPath();ctx.arc(u(p.x,p.z),v(p.y),2.5,0,Math.PI*2);ctx.fill();}
    } else {
      const deep=l?0:Math.min(1,Math.max(0,Math.log(Math.max(1,state.pressureBar))/Math.log(20)));
      ctx.fillStyle=card.ground.light;ctx.globalAlpha=.18+deep*.12;
      for(const [x,y,b] of stars.slice(0,30)){
        ctx.beginPath();
        ctx.ellipse(x*w,(((y+(view.depthM??state.depthM)*.00008)%1+1)%1)*h,(.07+b*.19)*w,.025*h,0,0,Math.PI*2);
        ctx.fill();
      }
      ctx.globalAlpha=1;
      if(!l){
        ctx.fillStyle=card.ground.dark;ctx.globalAlpha=deep*.65;ctx.fillRect(0,0,w,h);
        ctx.fillStyle=card.ground.light;ctx.globalAlpha=.35*Math.min(1,Math.max(0,(state.pressureBar-2)/3));
        for(const [x,y,b] of stars.slice(30)){
          ctx.fillRect(x*w,(((y+state.depthM*.00017)%1+1)%1)*h,1+b,1+b);
        }
        ctx.globalAlpha=1;
      }
    }
    if(l?.kind==='rotor')phase=l.elapsed*13;
    else if(state.flying)phase+=dt*13;
    if(l){
      ctx.save();ctx.translate(origin,v(pose.y));ctx.scale(scale,scale);
      drawLanding(ctx,mount,view);ctx.restore();
    }
    ctx.save();
    const offset=layout?.forward??0;
    const deck=layout?.deck??0;
    const actualY=layout?.onPlatform?Math.max(station(offset),pose.y+deck):pose.y;
    ctx.translate(origin+offset*scale,v(actualY));
    if(l?.kind==='drop'){
      if(l.heightM<.1)ctx.translate(0,-.68*Math.abs(Math.sin(l.tiltRad))*scale);
      ctx.rotate(-l.tiltRad);
    }else if(layout?.onPlatform&&offset>RAMP_START&&offset<RAMP_START+RAMP_LENGTH){
      ctx.rotate(Math.atan2(DECK_HEIGHT,RAMP_LENGTH));
    }else if(!l&&!state.air&&!state.flying&&!isProbe){
      ctx.rotate(-Math.atan2(station(.7)-station(-.7),1.4));
    }
    ctx.scale(scale,scale);
    drawCraft(ctx,{rig,power:card.power},view,phase);
    ctx.restore();
  }
  return {frame};
}
