import { createDrive, DRIVE_STEP, NO_INPUT, type DriveInput, type SurfacePose } from '../../core/vehicles/wheeled';
import { MAP_BOUNDS, OBSTACLES, ROUTE, SITES, TARGETS, terrainHeight, type SurfaceTargetId } from '../../core/terrain/recipe';
import type { DriveSnapshot, SurfaceScene, SurfaceSceneOptions, SurfaceView, SurfaceZoom } from '../mars-scene';

const DEG=Math.PI/180;
const angleTo=(x:number,z:number,px:number,pz:number)=>Math.atan2(x-px,pz-z)/DEG;
function clamp(n:number,min:number,max:number){return Math.min(max,Math.max(min,n));}
function wrap(n:number){return ((n+180)%360+360)%360-180;}

/** Draws a deliberately schematic two-dimensional reconstruction; used only when
 * WebGL or its model is unavailable, with the same local drive and sensor rules. */
export function createLightweightSurfaceScene(canvas:HTMLCanvasElement,options:SurfaceSceneOptions={}):SurfaceScene & {goToSite(id:'A'|'B'|'C0'|'C1'):void}{
  const context=canvas.getContext('2d');
  if(!context)throw new Error('경량 지도도 표시할 수 없습니다.');
  let drive=createDrive(options.initialPose), input=NO_INPUT, radar=false;
  let view:SurfaceView='rear',zoom:SurfaceZoom=1,yaw=0,pitch=0;
  let disposed=false,frame=0,last=0,accumulator=0;

  function snapshot():DriveSnapshot{
    const state=drive.snapshot(),heading=(state.pose.headingDeg+yaw)*DEG,tilt=pitch*DEG;
    return {...state,view,zoom,cameraDirection:[Math.sin(heading)*Math.cos(tilt),Math.sin(tilt),-Math.cos(heading)*Math.cos(tilt)],cameraFov:60/zoom};
  }
  function hitTest(u=.5,v=.5){
    const state=snapshot(),p=state.pose;
    if(view!=='mast')return null;
    const actualYaw=p.headingDeg+yaw+(u-.5)*state.cameraFov;
    const actualPitch=pitch+(.5-v)*state.cameraFov;
    const hits=(Object.entries(TARGETS) as [SurfaceTargetId,typeof TARGETS[SurfaceTargetId]][]).map(([id,t])=>{
      const x=t.x-p.x,z=t.z-p.z,y=t.y-(p.y+2);
      const d=Math.hypot(x,z),distanceM=Math.hypot(d,y);
      return {id,pointM:[t.x,t.y,t.z] as [number,number,number],distanceM,angle:Math.hypot(wrap(angleTo(t.x,t.z,p.x,p.z)-actualYaw),Math.atan2(y,d)/DEG-actualPitch)};
    }).filter(h=>h.angle<=3.0/zoom&&h.distanceM<=45).sort((a,b)=>a.angle-b.angle);
    return hits[0]??null;
  }

  function drawMap(ctx:CanvasRenderingContext2D,w:number,h:number,state:DriveSnapshot){
    ctx.fillStyle='#5e4234';ctx.fillRect(0,0,w,h);
    const scale=Math.min(w/(MAP_BOUNDS.width+10),h/(MAP_BOUNDS.depth+18)),ox=w/2-60*scale,oz=h/2-50*scale+6;
    ctx.save();ctx.translate(ox,oz);ctx.scale(scale,scale);
    ctx.fillStyle='#b38166';ctx.fillRect(0,0,120,100);
    ctx.strokeStyle='rgba(95,60,38,.5)';ctx.lineWidth=.25;
    for(let i=10;i<100;i+=8){ctx.beginPath();ctx.moveTo(0,i);ctx.bezierCurveTo(20,i-12,70,i+10,120,i);ctx.stroke();}
    ctx.strokeStyle='#f0ce9b';ctx.lineWidth=1;ctx.setLineDash([2,1.2]);ctx.beginPath();
    ROUTE.forEach((p,i)=>i===0?ctx.moveTo(p.x,p.z):ctx.lineTo(p.x,p.z));ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle='#fcf097';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(SITES.C0.x,SITES.C0.z);ctx.lineTo(SITES.C1.x,SITES.C1.z);ctx.stroke();
    for(const rock of OBSTACLES){ctx.fillStyle='#704431';ctx.beginPath();ctx.arc(rock.x,rock.z,rock.radius,0,Math.PI*2);ctx.fill();}
    ctx.font='bold 4px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const [id,p] of Object.entries(SITES)){
      ctx.fillStyle='#4b3027';ctx.beginPath();ctx.arc(p.x,p.z,3.5,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#fff1cc';ctx.fillText(id==='spawn'?'S':id,p.x,p.z);
    }
    const p=state.pose;ctx.save();ctx.translate(p.x,p.z);ctx.rotate(p.headingDeg*DEG);ctx.fillStyle='#c3f4f0';ctx.strokeStyle='#143b3d';ctx.lineWidth=.45;ctx.beginPath();ctx.moveTo(0,-3);ctx.lineTo(2.4,2.2);ctx.lineTo(-2.4,2.2);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    ctx.restore();
    ctx.font='14px sans-serif';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='#fff8e9';ctx.fillText('경량 모의 관측 · 예제로 교육용 지도',12,12);
  }

  function drawMast(ctx:CanvasRenderingContext2D,w:number,h:number){
    const target=hitTest();
    const sky=ctx.createLinearGradient(0,0,0,h*.6);sky.addColorStop(0,'#b8ab96');sky.addColorStop(1,'#ecc298');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h*.6);
    ctx.fillStyle='#ac7955';ctx.fillRect(0,h*.55,w,h*.45);
    ctx.fillStyle='#94705b';ctx.beginPath();ctx.moveTo(0,h*.58);ctx.lineTo(w*.14,h*.41);ctx.lineTo(w*.4,h*.51);ctx.lineTo(w*.75,h*.35);ctx.lineTo(w,h*.5);ctx.lineTo(w,h*.75);ctx.lineTo(0,h*.7);ctx.closePath();ctx.fill();
    if(target){
      const left=w*.14,right=w*.86,top=h*.22,bottom=h*.83;
      ctx.save();ctx.beginPath();ctx.moveTo(left,bottom);ctx.lineTo(left*.9,h*.55);ctx.lineTo(w*.25,top);ctx.lineTo(w*.64,top*.94);ctx.lineTo(right,h*.47);ctx.lineTo(right,bottom);ctx.closePath();ctx.clip();
      const rockColors=target.id==='A'?['#725041','#9d6b4f','#c18b62','#6f503d']:target.id==='B-light'?['#e6b88b','#bb8f63','#d6a174']:['#705b50','#4f4740','#8a6d55'];
      ctx.fillStyle=rockColors[0];ctx.fillRect(left*.6,top*.6,right,bottom);
      for(let n=0;n<9;n++){
        ctx.strokeStyle=rockColors[n%rockColors.length];ctx.lineWidth=h*.05+(n%2)*h*.025;
        ctx.beginPath();ctx.moveTo(0,h*.33+n*h*.048);ctx.bezierCurveTo(w*.32,h*.38+n*h*.046,w*.61,h*.28+n*h*.065,w,h*.42+n*h*.046);ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle='rgba(29,22,18,.82)';ctx.fillRect(0,h-30,w,30);ctx.fillStyle='#fff7e9';ctx.textAlign='left';ctx.textBaseline='middle';ctx.font=`${Math.min(18,w/30)}px sans-serif`;ctx.fillText('경량 모의 관측 · 생성한 지형 그림',10,h-15);
  }

  function draw(){
    const width=Math.max(1,Math.floor(canvas.clientWidth)),height=Math.max(1,Math.floor(canvas.clientHeight));
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    if(view==='mast')drawMast(context!,width,height);else drawMap(context!,width,height,snapshot());
  }
  function loop(now:number){
    if(disposed)return;
    if(document.hidden){last=0;accumulator=0;frame=requestAnimationFrame(loop);return;}
    if(!last)last=now;
    accumulator+=Math.min(.084,Math.max(0,(now-last)/1000));last=now;
    let steps=0;
    while(accumulator>=DRIVE_STEP&&steps<5){drive.step(input,radar);options.onStep?.(snapshot());accumulator-=DRIVE_STEP;steps++;}
    draw();frame=requestAnimationFrame(loop);
  }
  function resetTick(){drive.stop();input=NO_INPUT;options.onStep?.(snapshot());accumulator=0;last=0;}
  function dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(frame);options.signal?.removeEventListener('abort',dispose);}
  options.signal?.addEventListener('abort',dispose,{once:true});
  frame=requestAnimationFrame(loop);
  return {
    setInput(next:DriveInput){input=next;},
    setRadarLimit(enabled:boolean){radar=enabled;},stop:resetTick,
    recover(){drive.recover();resetTick();return snapshot();},
    setView(next:SurfaceView){view=next;zoom=1;},
    setZoom(next:SurfaceZoom){zoom=next;},
    aimAt(x:number,z:number,y=terrainHeight(x,z)+1){
      const p=drive.snapshot().pose;yaw=wrap(angleTo(x,z,p.x,p.z)-p.headingDeg);pitch=clamp(Math.atan2(y-p.y-2,Math.hypot(x-p.x,z-p.z))/DEG,-60,60);
    },
    turnMast(yawDelta:number,pitchDelta:number){yaw=wrap(yaw+yawDelta);pitch=clamp(pitch+pitchDelta,-60,60);},
    hitTest,
    capture(){
      if(disposed)return Promise.resolve(null);
      const still=document.createElement('canvas');still.width=960;still.height=540;
      const ctx=still.getContext('2d');if(!ctx)return Promise.resolve(null);
      drawMast(ctx,still.width,still.height);
      return new Promise<Blob|null>(resolve=>still.toBlob(resolve,'image/png'));
    },
    snapshot,dispose,
    goToSite(id:'A'|'B'|'C0'|'C1'){
      const site=SITES[id],target=id==='A'?TARGETS.A:id==='B'?TARGETS['B-light']:SITES.C1;
      const pose:SurfacePose={...site,y:terrainHeight(site.x,site.z),headingDeg:id.startsWith('C')?90:angleTo(target.x,target.z,site.x,site.z)};
      drive=createDrive(pose);yaw=0;pitch=0;resetTick();
    }
  };
}
