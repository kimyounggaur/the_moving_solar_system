import { mulberry32 } from '../../surface/core/random.ts';

// All landmarks live in map metres. The last two values are yaw and half-width.
// Their silhouettes and collision circles remain identical on either device.
const GEOLOGY={
  moon:['mare-basalt','regolith-rim',[-16,-23,.48,5.2],[35,-41,-.34,8]],
  mars:['jezero-gravel','jezero-layer',[13,-24,.35,7],[24,-28,.4,6],[-43,-51,-.85,15]],
  mercury:['mercury-breccia','mercury-scarp',[-39,-51,-.53,19],[-12,-62,-.35,15],[26,-71,.2,24]],
  earth:['earth-scree','earth-windsock',[11,-14,.3,1]],
  venus:['venus-slab',null],
  titan:['titan-pebbles','titan-channel',[25,-22,.42,8],[39,-30,.48,9],[-22,26,.27,7]],
  phobos:['phobos-groove-edge','phobos-groove-edge',[-20,-19,-.95,8],[18,-25,-1.13,7]],
  deimos:['deimos-dust-shelf','deimos-dust-shelf',[-13,-22,.38,5],[16,-55,.24,11]],
  io:['cooled-lava','vent-rim',[280,-450,0,39]],
  europa:['ice-slab','double-ridge',[20,-19,1.15,8],[28,-35,1.13,9],[38,-54,1.1,13]],
  ganymede:['dark-block','groove-bank',[-22,-28,-1.04,10],[-38,-23,-1.05,9],[29,-39,-1.06,15]],
  callisto:['ejecta-block','crater-rim',[47,-56,.8,12],[63,-43,.49,9],[-64,55,.78,16]],
  enceladus:['ice-spall','stripe-edge',[-450,-260,0,25]],
  pluto:['frost-chip','plain-scallop',[-85,-143,.62,34],[-28,-169,.23,30]],
  charon:['angular-ice','scarp-wall',[-134,-162,.44,57],[-28,-193,.03,64],[84,-191,-.39,60]],
};
export const rockAsset=bodyId=>GEOLOGY[bodyId][0];

export function landmarksFor(bodyId,existing) {
  const [rock,asset,...sites]=GEOLOGY[bodyId];
  const landmarks=sites.map(([x,z,yaw,scale],i)=>({
    id:asset+'-'+i,asset,x,z,yaw,scale,required:true,collisionRadiusM:scale,
  }));
  const rocks=existing.map(r=>({...r}));
  if (bodyId==='pluto') rocks.unshift({x:4,z:-10,r:.48},{x:5,z:-11,r:.67});
  // Pin the first feature stone for photographs. Additional stones are
  // reconstructed from the site seed and never selected by visual quality.
  for (const [i,r] of rocks.slice(0,bodyId==='pluto'?2:1).entries()) {
    landmarks.push({id:rock+'-'+i,asset:rock,x:r.x,z:r.z,scale:r.r,yaw:0,required:true,collisionRadiusM:r.r});
  }
  for (const mark of landmarks) {
    if (mark.asset!==rock || !mark.id.startsWith(rock+'-') || mark.scale>2)
      rocks.push({x:mark.x,z:mark.z,r:mark.collisionRadiusM,landmark:true});
  }
  return {landmarks,rocks};
}

const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const channel=(x,z)=>x+.48*z-11;
function crater(x,z,cx,cz,r,depth) {
  const u=Math.hypot(x-cx,z-cz)/r;
  return u<1.6 ? depth*(.28*Math.exp(-(((u-1)/.17)**2))-(1-smooth((u-.16)/.84))) : 0;
}
function relief(id,x,z,d) {
  switch(id) {
    case 'mercury': return crater(x,z,105,105,57,13)+crater(x,z,-230,-180,143,28)+6*Math.tanh((x+z*.3+80)/10);
    case 'io': {
      const r=Math.hypot(x-280,z+450);
      return 58*Math.max(0,1-r/160)-18*Math.exp(-((r/21)**2));
    }
    case 'europa': return 1.1*Math.exp(-(((Math.abs(channel(x,z))-3)/2)**2));
    case 'ganymede': return 4.8*Math.sin((x-.49*z)*.071)*smooth((d-21)/90);
    case 'callisto': return crater(x,z,86,-93,53,10)+crater(x,z,-124,106,79,16)+crater(x,z,99,250,42,6)+crater(x,z,-390,-320,164,24);
    case 'enceladus': return -3.6*Math.exp(-Math.abs(Math.sin((x+.42*z)*.022))*8);
    case 'pluto': return 2.1*Math.sin(x*.003+Math.cos(z*.006))*smooth((d-100)/380);
    case 'charon': return 26*Math.tanh((z+205-.24*x)/27)+crater(x,z,180,180,54,11)-26;
    case 'phobos': return 2.5*Math.sin((x-.49*z)*.078)+crater(x,z,120,100,75,15);
    case 'deimos': return .65*Math.sin((x-z)*.008);
    case 'earth': return 1.2*Math.sin(x*.013)*Math.cos(z*.021);
    case 'mars': return 6*Math.sin(x*.007)*Math.cos(z*.008)+crater(x,z,-640,-410,245,40);
    case 'titan': return .67*Math.tanh((Math.abs(channel(x,z))-19)/2);
    default: return 0;
  }
}

export function groundTone(id,x,z) {
  switch(id) {
    case 'io': return .44*Math.sin(x*.019+Math.sin(z*.04)*2)-.68*Math.exp(-Math.abs(Math.sin((x+z*.38)*.2))*9);
    case 'europa': return -.92*Math.exp(-Math.abs(channel(x,z))*.53)+.12*Math.sin(z*.023);
    case 'ganymede': return .45*Math.tanh((x-.5*z)/18)+.23*Math.sin((x-.49*z)*.071);
    case 'enceladus': return -.66*Math.exp(-Math.abs(Math.sin((x+.42*z)*.022))*8)+.12;
    case 'pluto': return .22*(Math.cos(x*.0033)+Math.cos(z*.0031)+Math.cos((x+z)*.0024));
    case 'charon': return .24*Math.sin((x-z)*.009);
    case 'phobos': return .20*Math.sin((x-.49*z)*.078);
    case 'deimos': return .13*Math.sin((x-z)*.015);
    case 'earth': return .11*Math.sin(x*.019)*Math.cos(z*.018);
    case 'mars': return .20*Math.sin(x*.16+z*.09)+.15*Math.sin(x*.016+z*.009);
    case 'titan': return .23*Math.tanh((Math.abs(channel(x,z))-19)/2);
    case 'callisto': return relief(id,x,z,0)*.027;
    default: return .1*Math.sin(x*.039+z*.015);
  }
}

// Original lunar bowls only outside the LROC patch. The distant horizon
// retains spherical curvature; local relief already includes it on model maps.
function lunarBasin(seed) {
  const random=mulberry32(seed), craters=[];
  for(let i=0;i<64;i++) {
    const a=random()*Math.PI*2,d=180*46**random(),r=d*(.07+.17*random());
    craters.push([Math.cos(a)*d,Math.sin(a)*d,r,.26*Math.min(r,140)]);
  }
  return (x,z,d)=>{
    let h=2.7*Math.sin(x*.007+z*.008)*Math.cos(z*.005)+9*Math.sin(x*.002-z*.001)*Math.sin(z*.0013);
    for(const c of craters) if (Math.abs(Math.hypot(c[0],c[1])-d)<c[2]*1.6) h+=crater(x,z,...c);
    return h;
  };
}

export function makeRelief(body,source,dockFrame,seed) {
  const {bodyId:id,radiusM}=body;
  const survey=source.surveyExtentM;
  const lunar=id==='moon'?lunarBasin(seed):null;
  const fade=survey?Math.max(115,source.provenance.cellM):0;
  return (x,z)=>{
    const d=Math.hypot(x,z);
    const near=source.height(x,z);
    if (dockFrame) {
      const synthetic=near+d*d/(2*radiusM)+smooth((d-18)/52)*relief(id,x,z,d);
      return dockFrame.height(x,z)+synthetic*(1-smooth((d-530)/335));
    }
    if (survey) {
      const outside=Math.max(0,survey[0]-x,survey[1]-z,x-survey[2],z-survey[3]);
      if ((id==='moon'||id==='mars') && !outside) return near;
      const blend=smooth(outside/fade);
      const curve=-d*d/(radiusM+Math.sqrt(Math.max(0,radiusM**2-d*d)));
      const distant=lunar?lunar(x,z,d):relief(id,x,z,d);
      if (id==='moon'||id==='mars') return near+(curve+distant-near)*blend;
      return near+(curve-near)*blend+distant*smooth((d-18)/52);
    }
    return near+relief(id,x,z,d)*smooth((d-18)/52);
  };
}
