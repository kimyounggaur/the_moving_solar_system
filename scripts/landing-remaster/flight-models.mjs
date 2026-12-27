import * as T from 'three';
import { model, PI, sides, around, polar, two, alloy, steel, carbon, gold,
  foil, glass, ivory, orange, teal, dark, red } from './model-kit.mjs';

const up = [0,0,0], along = [PI/2,0,0], cross = [0,0,PI/2];
const radial = a => [0,-a,0];

export function hull(mobile) {
  const h = model('Hull', mobile, 'coating');
  // A tapered pressure shell. Elliptical station frames leave the keel clear for engines.
  const stations = [[-5,.52,.36,-.25],[-4.35,1.14,.7,-.13],[-2.7,1.66,1.12,.03],
    [-1.85,1.86,1.34,.07],[1,2.04,1.33,.04],[3.7,1.81,1.16,0],[4.4,1.42,1,0],[5,1.32,.96,0]];
  const divisions = mobile ? 12 : 36;
  const station = ([z,w,d,y],a) => [w*Math.cos(a), y+d*Math.sin(a), z];
  for (let j=1; j<stations.length; j++) {
    const start = stations[j-1], end = stations[j];
    const vertices = [], indices = [];
    around(divisions,(a,i) => {
      vertices.push(...station(start,a),...station(end,a));
      const m=i*2,n=(m+2)%(2*divisions);
      indices.push(m,n,n+1,m,n+1,m+1);
      if (!mobile && i%3===0) h.bar(station(start,a),station(end,a),.017,alloy);
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setIndex(indices); geo.computeVertexNormals();
    h.add(geo, v => v.y<-.6 ? carbon : j===6 ? gold : j===7 ? steel : ivory);
    h.add(new T.TorusGeometry(1,.022, mobile?4:8,divisions).scale(end[1],end[2],1),
      j===4 ? orange : steel,[0,end[3],end[0]]);
  }
  h.add(new T.CircleGeometry(1,divisions).scale(.52,.36,1),carbon,[0,-.25,-5],[0,PI,0]);
  h.add(new T.CircleGeometry(1,divisions).scale(1.32,.96,1),carbon,[0,0,5]);
  const windows = h.node('Visor',up,'glass');
  windows.globe([0,.62,-2.94],[1.37,.84,1.52],glass,[-.34,0,0]);
  for (const s of sides) {
    const side = s===-1 ? 'L' : 'R';
    h.bar([s*.08,.49,-4.28],[s*.08,1.54,-2.38],.058,alloy);
    h.bar([s*1.15,.63,-3.8],[s*1.45,1.05,-2.1],.075,ivory);
    h.box([s*2,-.1,.74],[.8,.75,5.73],carbon,[0,-s*.16,0]);
    const tank = h.node('Outrigger'+side,[s*2.67,-.03,1.12],'coating');
    tank.tube(up,.73,.73,4.5,ivory,along, mobile?12:32);
    for (const z of sides) {
      tank.globe([0,0,2.22*z],[.73,.73,.63],z>0 ? gold : steel);
      for (const dz of [1.84,2.16]) tank.tube([0,0,z*dz],.751,.751,.103,steel,along);
      tank.box([s*.73,.03,1.44*z],[.04,.33,.52],orange);
      tank.bar([s*.56,-.45,z*1.08],[s*.56,-.45,z*1.9],.06,alloy);
    }
    tank.tube([0,0,2.72],.52,.5,.19,steel,along);
    tank.tube([0,0,2.825],.42,.43,.04,carbon,along);
    tank.ring([0,0,2.86],.37,.031,teal,up);
    tank.box([s*.705,.05,0],[.13,.51,2.12],carbon);
    for (let k=-6;k<=6;k++) tank.box([s*.79,.05,k*.155],[.09,.45,.05],alloy,[0,-s*.38,0]);
    if (!mobile) for(let k=-5;k<=5;k++) {
      tank.box([0,.738,k*.35],[.57,.059,.3],steel);
      tank.box([0,.77,k*.35],[.51,.02,.26],glass);
    }
    h.bar([s*1.42,.85,2],[s*2.64,.4,2.58],.113,gold);
    h.bar([s*1.42,.85,.2],[s*2.64,.4,-.11],.113,gold);
    h.tube([s*2.74,-.66,1],.53,.49,.32,steel);
    h.node('Thruster'+side,[s*2.74,-.82,1]);
  }
  h.node('ThrusterMain',[0,-1.2,1.9]); h.node('ShieldSocket',[0,-1.5,0]);
  h.tube([0,-1.06,1.9],.73,.65,.28,gold);
  for (const [name,x,z] of [['Fore',0,-2.8],['Port',-2.3,1.5],['Starboard',2.3,1.5]]) {
    h.node(name+'Mount',[x,-.65,z]);
    h.box([x,-.58,z],[.63,.45,.56],gold);
    h.tube([x,-.65,z],.16,.16,.71,steel,cross);
  }
  h.box([0,1.33,1.57],[1.78,.24,2.06],alloy);
  h.tube([0,1.51,1.42],.71,.79,.15,carbon);
  h.tube([0,1.62,1.42],.64,.64,.09,ivory);
  h.bolts([0,1.66,1.42],.52,.045,16);
  h.box([0,1.69,1.42],[.55,.055,.12],orange);
  h.tube([0,0,5.025],.84,.85,.12,alloy,along);
  h.ring([0,0,5.125],.72,.105,carbon,up);
  h.tube([0,0,5.12],.54,.54,.09,gold,along,8);
  h.box([0,0,5.18],[.51,.11,.04],ivory);
  const dish = h.node('Communication',[0,1.11,3.38],'alloy',[.31,0,0]);
  dish.tube([0,.25,0],.09,.18,.54,steel);
  dish.tube([0,.68,0],.78,.12,.29,ivory);
  dish.tube([0,.86,0],.086,.053,.54,carbon);
  dish.globe([0,1.17,0],[.11,.1,.11],gold);
  around(3,a=>dish.bar(polar(a,.72,.82),[0,1.12,0],.016,alloy));
  return h;
}

export function cockpit(mobile) {
  const h=model('Frame',mobile,'coating');
  h.node('Eye');
  for (const s of sides) {
    h.bar([s*.39,-.24,-.48],[s*.32,.36,-.47],.031,carbon);
    h.bar([s*.4,-.24,-.45],[s*.33,.36,-.44],.011,alloy);
    h.box([s*.46,-.04,-.425],[.112,.42,.051],steel,[0,-s*.27,s*.1]);
    for (let i=0;i<6;i++) {
      h.box([s*(.444-i*.005),-.17+i*.055,-.39],[.068,.043,.014],carbon);
      h.box([s*(.456-i*.005),-.17+i*.055,-.378],[.026,.006,.01],i===0 ? orange : ivory);
    }
    // Light wells for the flight overlay. No hard-coded readings.
    h.box([s*.305,-.298,-.424],[.24,.136,.084],carbon,[-.33,-s*.09,0]);
    h.box([s*.305,-.284,-.382],[.204,.091,.012],glass,[-.33,-s*.09,0]);
    if(!mobile) for (let i=0;i<12;i++)
      h.tube([s*(.385-i*.006),-.223+i*.051,-.447],.004,.005,.008,ivory,along,6);
  }
  h.box([0,.351,-.48],[.76,.075,.078],carbon);
  h.box([0,-.262,-.465],[.87,.046,.067],steel);
  h.box([0,-.393,-.422],[.88,.045,.073],carbon);
  h.bar([-.19,-.249,-.436],[0,-.411,-.403],.013,carbon);
  h.bar([.19,-.249,-.436],[0,-.411,-.403],.013,carbon);
  return h;
}

export function gear(mobile) {
  const m=model('Mount',mobile), b=m.node('Barrel'), piston=b.node('Shock',[0,-1,0]);
  const ankle=piston.node('Ankle',[0,-.88,0]), shoe=ankle.node('Shoe');
  shoe.node('Contact',[0,-.12,0]);
  m.tube(up,.145,.145,.56,carbon,cross);
  for (const s of sides) {
    m.tube([s*.28,0,0],.112,.112,.054,gold,cross);
    b.bar([s*.224,0,0],[s*.1,-.61,0],.043,alloy);
    b.bar([s*.142,-.21,0],[s*.142,-.89,0],.023,steel);
  }
  b.tube([0,-.49,0],.139,.115,.95,ivory);
  for (const y of [-.18,-.64,-.89]) b.tube([0,y,0],.15,.15,.074,steel);
  b.tube([0,-.72,0],.137,.137,.093,orange);
  b.tube([0,-.961,0],.135,.131,.065,carbon);
  piston.tube([0,-.327,0],.081,.081,1.07,alloy);
  piston.tube([0,-.74,0],.104,.095,.13,gold);
  piston.bar([0,-.73,.04],[0,-.21,.13],.024,carbon);
  ankle.tube(up,.09,.09,.35,steel,cross);
  shoe.tube([0,-.059,0],.126,.264,.087,alloy);
  shoe.tube([0,-.11,0],.26,.26,.02,carbon);
  shoe.bolts([0,-.065,0],.169,.021,10);
  return m;
}

export function nozzle(mobile) {
  const n=model('Nozzle',mobile);
  n.node('Exhaust',[0,-.65,0]);
  n.tube([0,-.05,0],.41,.39,.1,steel);
  n.tube([0,-.175,0],.35,.173,.16,gold);
  n.tube([0,-.437,0],.17,.434,.38,carbon);
  const rim=n.node('Throat',[0,-.624,0],'rubber');
  rim.tube(up,.377,.403,.035,dark);
  n.ring([0,-.615,0],.427,.035,alloy);
  n.bolts([0,-.1,0],.366,.025,14);
  around(mobile?6:14,a=>n.bar(polar(a,.28,-.115),polar(a,.223,-.33),.024,alloy));
  if(!mobile) for(let i=0;i<8;i++) n.ring([0,-.307-i*.039,0],.214+i*.027,.011,steel);
  return n;
}

export function clamp(mobile) {
  const h=model('Clamp',mobile);
  h.box([0,.11,0],[.76,.115,.21],steel);
  h.node('Latch',[0,.14,.115]).box(up,[.29,.057,.074],orange);
  for (const s of sides) {
    const jaw=h.node(s<0 ? 'JawL':'JawR',[s*.31,.087,0]);
    jaw.tube(up,.097,.097,.26,carbon,along);
    jaw.tube([0,0,.133],.057,.057,.03,alloy,along,6);
    jaw.box([s*.056,-.093,0],[.084,.201,.158],gold,[0,0,s*.42]);
    jaw.box([s*.035,-.176,0],[.16,.045,.177],steel);
    for(const z of sides) jaw.box([-.02*s,-.156,z*.05],[.065,.043,.04],ivory);
  }
  return h;
}

export function anchor(mobile) {
  const h=model('Anchor',mobile);
  h.tube([0,.163,0],.089,.128,.27,carbon);
  h.tube([0,.049,0],.138,.14,.06,orange);
  const pin=h.node('AnchorSlide');
  pin.tube([0,.14,0],.063,.063,.24,alloy);
  pin.tube([0,.045,0],.079,0,.09,steel);
  pin.node('Contact');
  return h;
}

export function shield(mobile) {
  const h=model('Mount',mobile), plate=h.node('Shield',up,'insulation');
  const segments=mobile ? 24 : 64;
  plate.tube([0,-.45,0],4.78,3.87,.71,carbon,up,segments);
  plate.tube([0,-1,0],3.88,2.74,.42,steel,up,segments);
  plate.tube([0,-1.26,0],2.75,.94,.22,carbon,up,segments);
  plate.ring([0,-.12,0],4.71,.11,gold,undefined,segments);
  plate.ring([0,-.97,0],3.47,.051,carbon,undefined,segments);
  around(8,a=>{
    plate.box(polar(a,4.4,.02),[.19,.25,.4],alloy,radial(a));
    plate.bar(polar(a,.4,-.01),polar(a,4.34,-.018),.09,steel);
    if(!mobile) for (let i=0;i<3;i++)
      plate.bar(polar(a+i*PI/12,3.87,-.82),polar(a+i*PI/12,2.73,-1.214),.028,carbon);
  });
  return h;
}

export function canopy(mobile) {
  const h=model('Canopy',mobile), p=h.node('Panel',up,'fabric');
  const sectors=24, widths=mobile ? 4:10, strips=mobile ? 8:21;
  around(8,(a,i)=>h.node('Rim'+two(i),polar(a,1,0)));
  around(sectors,(a,i)=>{
    const points=[], indices=[];
    for(let j=0;j<=strips;j++) for(let k=0;k<=widths;k++){
      const angle=a+2*PI*k/(widths*sectors), u=j/strips;
      const theta=.12+(PI/2-.12)*u;
      const arch=Math.sin(k/widths*PI), billow=1+.036*arch*Math.sin(theta);
      points.push(...polar(angle,Math.sin(theta)*billow,Math.cos(theta)*billow+.027*arch*u));
      const m=j*(widths+1)+k, n=m+widths+1;
      if(k<widths && j<strips) indices.push(m,m+1,n,m+1,n+1,n);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(points,3)); geo.setIndex(indices); geo.computeVertexNormals();
    p.add(geo, (v,n,k)=>{
      if (k%(widths+1)===0 || k%(widths+1)===widths) return i%3===2 ? red:alloy;
      if (Math.hypot(v.x,v.z)<.19 || v.y<.06) return i%3===2 ? ivory:orange;
      return i%3===2 ? orange:ivory;
    });
  });
  p.targets={folded:[], collapsed:[]};
  for(let i=0;i<p.positions.length;i+=3){
    const [x,y,z]=p.positions.slice(i,i+3), r=Math.hypot(x,z), a=Math.atan2(z,x);
    const bunch=.08+.04*Math.cos(a*12);
    p.targets.folded.push(x*(bunch-1),-.73*y,z*(bunch-1));
    p.targets.collapsed.push(.26*y-.16*x,-.935*y+.055*r*Math.sin(7*a),-.32*z);
  }
  return h;
}

export function carrier(mobile) {
  const h=model('Carrier',mobile);
  h.node('Socket');
  h.tube([0,.49,0],1.51,1.33,.31,steel);
  h.tube([0,.285,0],1.13,.87,.14,gold);
  h.node('Pusher',[0,.11,0]).tube(up,.43,.4,.22,alloy);
  for(const s of sides){
    const jaw=h.node(s<0?'LatchL':'LatchR',[s*.78,.34,0]);
    jaw.tube(up,.24,.24,.43,carbon,along);
    jaw.tube([0,0,.212],.13,.13,.1,ivory,along,6);
    jaw.box([0,-.33,0],[.12,.72,.29],orange);
    jaw.box([-s*.21,-.67,0],[.55,.14,.3],steel);
    if (!mobile) jaw.bar([s*.13,-.08,0],[s*.066,-.63,0],.062,alloy);
  }
  h.bolts([0,.65,0],1.33,.065,20);
  return h;
}

export function probe(mobile) {
  const h=model('Capsule',mobile,'coating');
  h.globe(up,[1.33,1.25,1.33],ivory);
  h.tube([0,.07,0],1.38,1.38,.53,steel,up,mobile?18:36);
  h.tube([0,.94,0],.68,1.21,.57,foil);
  h.ring([0,.62,0],1.17,.081,carbon);
  h.tube([0,1.17,0],.74,.74,.14,alloy);
  h.bolts([0,1.24,0],.54,.053,14);
  // The fixed coupling touches the carrier socket even with the dish stowed.
  h.tube([0,1.52,0],.152,.235,.58,steel);
  h.tube([0,1.802,0],.265,.18,.09,gold);
  h.tube([0,1.87,0],.265,.265,.06,alloy);
  h.node('Attach',[0,1.9,0]); h.node('SensorSocket');
  h.node('CamDown',[0,-1.55,-.22],'alloy',[-PI/2,0,0]);
  const heat=h.node('Shield',[0,-.51,0],'insulation');
  heat.tube([0,-.31,0],1.53,1.25,.62,carbon);
  heat.tube([0,-.75,0],1.26,.45,.27,steel);
  heat.ring(up,1.491,.09,gold);
  heat.bolts(up,1.39,.056,16);
  h.tube([.56,1.3,0],.113,.113,.256,carbon,cross);
  const mast=h.node('Antenna',[.56,1.3,0]);
  mast.tube([0,.211,0],.062,.096,.422,steel);
  mast.tube([0,.438,0],.263,.1,.134,ivory);
  mast.bar([0,.5,0],[0,.59,0],.031,gold);
  around(8,(a,i)=>{
    h.node('Line'+two(i),polar(a,.93,.96));
    h.ring(polar(a,.93,.904),.106,.037,alloy,[0,-a,0],mobile?8:22);
    h.bar(polar(a,.98,.87),polar(a,1.32,.37),.047,carbon);
    if (!mobile) h.box(polar(a,1.349,-.27),[.126,.21,.58],gold,radial(a));
  });
  return h;
}

export function sensor(mobile,body) {
  const h=model('Instrument',mobile);
  if(body==='jupiter'){
    h.tube(up,1.51,1.51,.47,carbon);
    for (const s of sides) h.ring([0,.237*s,0],1.492,.041,foil);
    around(12,(a,i)=>{
      h.box(polar(a,1.51,0),[.21,.356,.48],i%3===0?orange:ivory,radial(a));
      h.bar(polar(a,1.6,0),polar(a,1.704,0),.128,steel);
      h.bar(polar(a,1.699,0),polar(a,1.723,0),.083,glass);
    });
  } else if(body==='saturn'){
    h.tube(up,1.44,1.44,.33,gold);
    const dish=h.node('Receiver',[1.415,.04,0]);
    dish.bar(up,[.632,0,0],.096,alloy);
    dish.tube([.69,0,0],.137,.62,.24,ivory,cross);
    dish.bar([.8,0,0],[1.12,0,0],.044,steel);
    dish.ring([.81,0,0],.612,.046,carbon,[0,PI/2,0]);
    dish.globe([1.12,0,0],[.071,.081,.081],teal);
    around(4,a=>dish.bar([.81,.57*Math.cos(a),.57*Math.sin(a)],[1.1,0,0],.02,gold));
    h.box([-1.49,.03,0],[.32,.57,.78],carbon);
    for(let i=-3;i<=3;i++) h.box([-1.64,.03,i*.107],[.1,.49,.055],alloy);
  } else if(body==='uranus'){
    h.tube(up,1.54,1.54,.49,glass);
    around(16,(a,i)=>{
      h.box(polar(a,1.52,0),[.1,.67,.52],i%2?ivory:carbon,radial(a));
      for (const s of sides) h.box(polar(a,1.58,s*.23),[.046,.08,.463],teal,radial(a));
    });
  } else {
    h.tube(up,1.46,1.49,.42,steel);
    for(const s of sides){
      const inlet=h.node(s<0?'IntakeL':'IntakeR',[s*1.49,0,0]);
      inlet.tube(up,.31,.36,1.02,glass);
      inlet.tube([0,-.55,0],.348,.473,.26,alloy);
      inlet.ring([0,-.69,0],.44,.043,teal);
      inlet.tube([0,-.68,0],.386,.411,.025,carbon);
      for(let i=-2;i<=2;i++) inlet.box([i*.13,-.696,0],[.029,.04,.69],alloy);
      inlet.globe([0,.52,0],[.31,.22,.31],ivory);
    }
  }
  return h;
}

export function crane(mobile){
  const h=model('CraneRoot',mobile);
  h.tube([0,.01,0],.718,.83,.451,carbon,up,12);
  h.tube([0,.3,0],.69,.77,.15,gold,up,12);
  h.box([0,.45,0],[.96,.19,1.18],ivory);
  h.tube([0,.535,0],.325,.327,.12,steel);
  h.bolts([0,.596,0],.25,.03,12);
  around(3,(a,i)=>{
    h.node('Bridle'+(i+1),polar(a,.52,-.24));
    h.box(polar(a,.52,-.211),[.2,.061,.14],alloy,radial(a));
  });
  h.node('Electrical',[0,-.225,.09]).box(up,[.113,.089,.15],orange);
  h.node('Cutter',[0,-.24,.34]).box(up,[.24,.025,.095],gold);
  for (const x of sides) {
    const engine=h.node(x<0?'EngineL':'EngineR',[x*.9,.04,0]);
    h.globe([x*.743,.13,0],[.265,.232,.53],foil);
    h.box([x*.896,.11,0],[.064,.074,1.6],steel);
    for (const z of sides) {
      h.bar([x*.35,.16,z*.45],[x*.93,.12,z*.89],.09,alloy);
      h.bar([x*.47,.42,z*.42],[x*.92,.13,z*.89],.047,steel);
      engine.box([0,.033,z*.9],[.49,.301,.396],gold);
      engine.box([0,.196,z*.9],[.43,.059,.349],ivory);
      for (const i of sides) {
        const p=[i*.12,-.247,z*.9];
        engine.tube([i*.12,-.098,z*.9],.085,.058,.099,steel);
        engine.tube(p,.058,.115,.19,carbon);
        engine.tube([p[0],-.32,p[2]],.12,.12,.026,alloy);
        if (!mobile) engine.ring([p[0],-.164,p[2]],.068,.01,foil);
      }
    }
  }
  return h;
}
