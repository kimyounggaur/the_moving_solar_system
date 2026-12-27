import * as T from 'three';
import { model, PI, sides, around, polar, alloy, steel, carbon, gold,
  foil, glass, ivory, orange, teal, dark, red } from './model-kit.mjs';

const up=[0,0,0], along=[PI/2,0,0], cross=[0,0,PI/2];
const radial = a=>[0,-a,0];

export function pad(mobile,body) {
  const h=model('Footplate',mobile);
  const radius={moon:.56, pluto:.74, callisto:.51, europa:.5, phobos:.34, deimos:.62}[body];
  const accent={moon:gold, pluto:ivory, callisto:alloy, europa:teal, phobos:orange, deimos:foil}[body];
  const n=mobile?12:36;
  h.tube([0,-.073,0],radius*.86,radius,.071,accent,up,n);
  h.tube([0,-.11,0],radius,radius*.98,.02,carbon,up,n);
  h.tube([0,-.029,0],.16,.244,.083,steel);
  h.bolts([0,-.031,0],radius*.65,.026,12);
  if(body==='phobos'){
    around(8,a=>{
      h.tube(polar(a,.31,-.061),.047,.012,.118,alloy,up,5);
      h.box(polar(a,.295,-.02),[.121,.031,.12],carbon,radial(a));
    });
  } else if (body==='callisto'){
    around(6,a=>{
      h.box(polar(a,.435,-.059),[.36,.12,.319],alloy,radial(a));
      h.box(polar(a,.458,.006),[.258,.02,.26],carbon,radial(a));
      h.tube(polar(a,.428,.018),.046,.046,.026,orange,up,6);
    });
  } else if (body==='europa'){
    around(20,a=>h.box(polar(a,.409,-.035),[.28,.132,.038],steel,[0,-a,.14]));
  } else if (body==='pluto'){
    around(12,a=>h.bar(polar(a,.13,.024),polar(a,.671,-.05),.024,gold));
    h.ring([0,-.04,0],.641,.028,steel);
  } else if (body==='deimos') {
    around(4,a=>h.box(polar(a,.38,-.027),[.323,.054,.226],steel,radial(a)));
    h.ring([0,-.04,0],.503,.04,alloy);
  } else {
    h.ring([0,-.051,0],.472,.037,foil);
    around(8,a=>h.bar(polar(a,.094,.027),polar(a,.462,-.043),.021,alloy));
  }
  return h;
}

export function sleeve(mobile,body) {
  const h=model('Sleeve',mobile);
  if(body==='io'){
    h.tube([0,-.425,0],.224,.194,.651,gold);
    for(let i=0;i<5;i++) h.tube([0,-.162-i*.133,0],.226,.235,.091,i%2 ? carbon : foil);
    around(6,a=>h.bar(polar(a,.23,-.138),polar(a,.207,-.746),.014,orange));
  } else if(body==='ganymede'){
    h.tube([0,-.504,0],.191,.18,.669,steel);
    around(8,a=>h.box(polar(a,.19,-.504),[.043,.536,.09],alloy,radial(a)));
    for(const y of [-.21,-.81]) h.tube([0,y,0],.215,.215,.096,ivory);
  } else if(body==='enceladus') {
    for(let i=0;i<9;i++) {
      h.tube([0,-.211-i*.083,0],.166,.202,.043,ivory);
      h.tube([0,-.254-i*.083,0],.202,.166,.043,alloy);
    }
    h.tube([0,-.965,0],.201,.151,.062,teal);
  } else for(const s of sides) {
    h.bar([0,-.13,s*.12],[0,-.43,s*.313],.055,gold);
    h.bar([0,-.43,s*.313],[0,-.85,s*.132],.04,alloy);
    h.tube([0,-.43,s*.313],.085,.085,.19,steel,cross);
    for(const x of sides) h.tube([x*.102,-.43,s*.313],.056,.056,.024,ivory,cross,6);
  }
  return h;
}

export function guard(mobile) {
  const h=model('Sunshade',mobile,'insulation');
  for(const s of sides) {
    h.bar([s*.77,.78,-.81],[s*1.39,2.02,-.4],.084,steel);
    h.bar([s*.77,.78,1.8],[s*1.39,2.02,.95],.084,steel);
  }
  for(let i=-3;i<=3;i++) {
    const x=i*.74, y=2.26-.043*i*i;
    h.box([x,y,.19],[.73,.116,3.75],i%2===0?ivory:foil,[0,0,-i*.11]);
    for(const z of sides) h.box([x,y,z*1.885+.19],[.737,.131,.08],carbon,[0,0,-i*.11]);
    if (!mobile) for(let j=-5;j<=5;j++) h.box([x,y+.063,j*.324+.19],[.677,.018,.297],gold,[0,0,-i*.11]);
  }
  return h;
}

export function riser(mobile,body) {
  const h=model('Riser',mobile);
  h.tube([0,.058,0],.933,1.24,.224,steel);
  h.tube([0,.168,0],.765,.87,.162,body==='mars'?gold:ivory);
  around(8,(a,i)=>{
    const p=polar(a,.774,.364);
    h.node('Tie0'+(i+1),p);
    h.ring(polar(a,.774,.277),.116,.039,alloy,[0,-a,0]);
    h.box(polar(a,.777,.211),[.287,.103,.147],orange,radial(a));
  });
  if(body==='titan') {
    h.box([0,.482,0],[1.24,.53,1.22],carbon);
    for(const s of sides){
      const lid=h.node(s<0?'LidL':'LidR',[s*.69,.73,0]);
      lid.box([-s*.332,0,0],[.68,.1,1.29],foil);
      lid.box([-s*.22,.062,0],[.21,.044,1.21],orange);
      lid.tube(up,.071,.071,1.32,alloy,along);
    }
  } else if(body==='mars') {
    h.tube([0,.289,0],.492,.636,.137,carbon);
    h.tube([0,.367,0],.447,.461,.035,ivory);
    h.bolts([0,.393,0],.348,.037,8);
  } else {
    for(const s of sides) h.bar([s*.51,.24,-.45],[s*.51,.24,.45],.114,glass);
    h.box([0,.241,0],[.638,.198,.71],steel);
    h.box([0,.346,0],[.159,.032,.673],ivory);
  }
  return h;
}

export function windsock(mobile) {
  const h=model('WindSock',mobile), mast=h.node('Mast');
  mast.tube([0,1.5,0],.019,.037,3,alloy);
  mast.tube([0,.16,0],.064,.28,.32,steel);
  mast.bolts([0,.053,0],.241,.041,8);
  const windsock=h.node('Sleeve',[0,2.8,0],'fabric');
  windsock.ring([.19,0,0],.2,.014,steel,[0,PI/2,0]);
  for(const s of sides) windsock.bar([0,s*.128,0],[.19,s*.21,0],.011,carbon);
  for(let i=0;i<5;i++){
    const r=.2-i*.023;
    windsock.add(new T.CylinderGeometry(r,r-.023,.261,mobile?10:24,1,true),i%2 ? ivory:orange,
      [.32+i*.259,-.013-i*.025,0],[0,0,PI/2+.097]);
  }
  return h;
}

export function entry(mobile) {
  const h=model('VenusEntry',mobile,'insulation');
  h.tube([-.299,0,0],.241,.7,.594,gold,cross);
  h.tube([-.651,0,0],.169,.238,.132,ivory,cross);
  h.ring([-.08,0,0],.626,.033,steel,[0,PI/2,0]);
  h.ring([-.54,0,0],.286,.021,steel,[0,PI/2,0]);
  around(10,a=>h.bar([-.08,.627*Math.cos(a),.627*Math.sin(a)],[-.56,.274*Math.cos(a),.274*Math.sin(a)],.012,alloy));
  const shield=h.node('shield',[.21,0,0],'insulation',[0,0,-PI/2]);
  shield.tube([0,-.116,0],.616,.752,.188,carbon);
  shield.tube([0,.053,0],.39,.619,.161,steel);
  shield.tube([0,.17,0],.148,.39,.074,carbon);
  shield.ring([0,-.183,0],.739,.017,foil);
  if (!mobile) around(24,a=>shield.bar(polar(a,.617,-.019),polar(a,.39,.134),.005,carbon));
  return h;
}

export function balloon(mobile) {
  const h=model('Balloon',mobile), env=h.node('env',up,'membrane');
  const segments=mobile?48:112;
  const geo=new T.SphereGeometry(1.77,segments,segments/2);
  const attr=geo.attributes.position;
  for(let i=0;i<attr.count;i++){
    const s=1-.024*Math.pow(Math.cos(i%(segments+1)*16*PI/segments),4);
    attr.setXYZ(i,attr.getX(i)*s,attr.getY(i),attr.getZ(i)*s);
  }
  geo.computeVertexNormals();
  env.add(geo,(v,n,i)=>i%(segments+1)%(segments/16)===0 ? alloy : Math.abs(v.y)>1.59 ? foil:ivory);
  h.bar([0,-1.74,0],[0,-12.16,0],.014,ivory);
  around(4,a=>h.bar(polar(a,.826,-1.54),[0,-2.77,0],.009,alloy));
  const pod=h.node('Gondola',[0,-12.6,0]);
  pod.tube(up,.113,.113,1,ivory);
  for (const y of [-.421,-.21,.21,.421]) pod.tube([0,y,0],.125,.125,.06,y>0?gold:steel);
  pod.tube([0,-.8,0],.012,.009,.6,carbon);
  pod.box([0,.21,0],[.62,.023,.023],gold);
  for (const s of sides) pod.tube([s*.29,.194,0],.045,.024,.138,alloy);
  pod.node('lamp',[0,-.55,.12],'beacon').globe(up,[.057,.057,.057],orange);
  return h;
}

export function lander(mobile) {
  const h=model('VenusLander',mobile);
  h.ring([0,.11,0],1.25,.11,gold,undefined,mobile?24:56);
  h.ring([0,.179,0],1.24,.072,foil);
  around(8,a=>{
    h.bar(polar(a,1.251,.141),polar(a,.72,1.29),.044,alloy);
    h.bar(polar(a,1.251,.141),polar(a+.71,.74,1.18),.024,steel);
    h.tube(polar(a,1.245,.195),.084,.11,.106,carbon);
  });
  h.globe([0,1.3,0],[.78,.78,.78],ivory,up,mobile?20:56);
  h.node('band',[0,1.3,0]).ring(up,.79,.045,gold);
  for(const s of sides) {
    h.ring([0,1.3+s*.35,0],.681,.032,alloy);
    h.tube([s*.814,1.452,.204],.114,.114,.312,steel,cross);
    h.tube([s*.969,1.452,.204],.088,.089,.044,glass,cross);
    h.tube([s*.699,1.441,-.241],.111,.111,.424,steel);
    h.globe([s*.699,1.66,-.241],[.11,.097,.11],orange);
  }
  h.tube([0,1.974,0],.56,.38,.243,gold);
  const plate=h.node('plate',[0,2.18,0],'insulation');
  plate.tube(up,1.55,1.25,.08,ivory,up,mobile?24:56);
  plate.ring([0,.029,0],1.529,.021,steel);
  plate.tube([0,.053,0],.56,.611,.021,alloy);
  plate.bolts([0,.06,0],.458,.036,16);
  around(12,a=>plate.bar(polar(a,.541,.051),polar(a,1.521,.043),.013,steel));
  h.tube([0,2.592,0],.124,.211,.745,ivory);
  h.tube([0,2.573,0],.17,.19,.208,gold);
  h.globe([0,3,0],[.178,.166,.178],carbon);
  const arm=h.node('armPivot',[0,.9,.72]);
  arm.tube(up,.141,.141,.274,steel,cross);
  arm.box([0,0,.548],[.09,.09,1.1],alloy);
  arm.bar([0,.089,.041],[0,.049,1.062],.028,gold);
  arm.tube([0,.051,1.08],.069,.079,.236,carbon);
  arm.tube([0,-.142,1.08],.068,0,.22,steel);
  arm.tube([0,.098,1.08],.073,.074,.077,orange);
  return h;
}
