import * as T from 'three';
import { model } from './model-kit.mjs';

// Artist-authored, metre-normalised inserts. No elevation or albedo observation
// is implied. The runtime samples the underlying height field independently.
const palettes = {
  // substrate, exposed face, vein, fracture sharpness, relative thickness
  moon:       [0x514f52,0x969491,0x413e3c,.8,.96],
  mars:       [0x924a31,0xd89a66,0x632f24,.78,.84],
  mercury:    [0x5d5c60,0xbdb5a8,0x383839,.95,.97],
  earth:      [0x565248,0xb5a796,0x443d30,.74,.77],
  venus:      [0x714828,0xce9d5a,0x4b271c,.95,.56],
  titan:      [0x78614e,0xd7b786,0x4d3a30,.08,.79],
  phobos:     [0x454042,0x88766a,0x251d1b,.91,.94],
  deimos:     [0x796759,0xb8a594,0x524339,.5,.52],
  europa:     [0x7d9fb1,0xe3f3fa,0x985b40,.97,.58],
  io:         [0x433133,0xc59442,0x1d1419,.88,.59],
  ganymede:   [0x474346,0xa4a0a1,0x302c33,.7,1.02],
  callisto:   [0x44393a,0xc7c8c5,0x302323,.77,.94],
  enceladus:  [0x73a7c7,0xf2f8ff,0x487394,.96,.89],
  pluto:      [0xb08b72,0xfff2d0,0x994c32,.84,.49],
  charon:     [0x635b68,0xc6bdc8,0x382f37,.93,1.14],
};
const unit = v => Math.min(1,Math.max(0,v));
const {sin,cos,abs,hypot,exp,pow} = Math;
const ice = body => ['europa','enceladus','charon','pluto','titan'].includes(body);
const paint = (body,rock=false) => {
  const [base,face,fault]=palettes[body].map(c=>new T.Color(c));
  return ({x,y,z})=>{
    const mineral = sin(17*x+9*z+sin(y*14))+cos(21*z+12*y);
    const fine = sin(317*x+184*z+51*y)*cos(91*x+111*y);
    const stratum = sin(y*74+x*2+sin(z*16)+.45*mineral);
    let t=.36+.125*mineral+.12*stratum;
    if (body==='mars' || body==='charon') t+=stratum*.21;
    if (body==='io') t=rock ? .039+.035*mineral : .45+.14*mineral+.32*stratum;
    if (body==='titan') t=.46+.05*mineral;
    if (body==='callisto') t=pow(unit(t),2.3);
    if (ice(body)) t+=.21;
    const pigment=base.clone().lerp(face,unit(t));
    if (body==='europa' && abs(z-.06*sin(7*x))<.048) pigment.lerp(fault,.73);
    if (body==='pluto' && mineral<-.8) pigment.lerp(fault,.44);
    if (stratum<-.86 && !ice(body) && body!=='titan') pigment.lerp(fault,.43);
    return pigment.multiplyScalar(1+.08*fine);
  };
};

function boulder(h,body,i,count,withBank) {
  const [, , , sharp,thickness]=palettes[body];
  const column=i%3, row=Math.floor(i/3);
  const offset=[(column-1)*2.13,0,(row-(count>3?.5:0))*1.96+(withBank?2:0)];
  const rock=h.node('Rock'+(i+1),offset,ice(body)?'ice':'basalt');
  const k=3.41*(i+1)+body.charCodeAt(1);
  const shape=new T.IcosahedronGeometry(1,h.mobile ? 1 : 5).rotateY(k).rotateZ(k*.44);
  const points=shape.attributes.position, v=new T.Vector3();
  let radius=0, lo=Infinity, hi=-Infinity;
  for (let j=0;j<points.count;j++) {
    v.fromBufferAttribute(points,j);
    const {x,y,z}=v;
    const chip=.093*sin(k+x*6+z*2)*sin(k*3+y*7)+.043*cos(17*z+x*4);
    const support=Math.max(abs(y+x*.17*sin(k)),abs(z*.83-x*.58),abs(.87*x+.53*z),.62);
    const r=(1+sharp*chip)/(1-.69*sharp*(1-support));
    v.x=(x+.16*y*sin(k))*r;
    v.y=(y+.14*x*cos(k))*r;
    v.z=(z+.13*y*cos(k))*r*(.69+.136*sin(2*k));
    points.setXYZ(j,v.x,v.y,v.z);
    radius=Math.max(radius,hypot(v.x,v.z)); lo=Math.min(lo,v.y); hi=Math.max(hi,v.y);
  }
  const size=thickness*(1+.147*cos(k));
  shape.translate(0,-lo,0).scale(1/radius,size/(hi-lo),1/radius).translate(0,-.2,0);
  if (body!=='titan') shape.computeVertexNormals();
  rock.add(shape,paint(body,true));
}

const mound = d => exp(-d*d);
const step = d => unit(d)*unit(d)*(3-2*unit(d));
function section(body,x,z) {
  const meander=.044*sin(x*7)+.016*cos(x*11);
  const t=z-meander;
  switch(body){
    case 'moon': return .58*mound((t-.22*x*x)/.18);
    case 'mars': return .27*step((.21-t)*29)+.22*step((.04-t)*43)+.16*step((-.17-t)*35);
    case 'mercury': return .68*step((.15-t-.05*x)*11)+.043*sin(t*48)*step(-t*20);
    case 'titan': return .26*mound((t-.16*x*x)/.25);
    case 'phobos': return .51*mound((t+.18)/.11)+.27*mound((t-.16)/.14);
    case 'deimos': return .24*step((.19-t)*6);
    case 'europa': return .59*mound((t+.181)/.106)+.51*mound((t-.142)/.119);
    case 'io': return .67*mound((hypot(x*.58,z)-.257)/.107);
    case 'ganymede': return (.3+.19*cos(t*41)+.078*cos(t*71))*(1-.71*mound((x-.22)/.112));
    case 'callisto': return .63*mound((t-.5*x*x+.16)/.144)*(1-.69*mound((x+.22)/.114));
    case 'enceladus': return .61*step((abs(t)-.022)*24)*mound((abs(t)-.09)/.196);
    case 'pluto': return .31*step((.074-t+.1*cos(12*x))*13);
    case 'charon': return .75*step((.07-t)*33)+.058*step((.17-t)*41);
    default: throw Error('Unknown outcrop: '+body);
  }
}

function ridge(h,body) {
  const bank=h.node('Ridge',[0,0,0],ice(body)?'ice':'basalt');
  const nx=h.mobile?26:76, nz=h.mobile?18:52;
  const vertices=[], indices=[];
  for(let j=0;j<=nz;j++) for(let i=0;i<=nx;i++){
    const x=i/nx*2-1,z=j/nz-.5;
    const edge=step((1-abs(x))*4)*step((.5-abs(z))*11);
    const noise=.031*sin(31*x+3*z)*cos(67*z)+.038*cos(45*x+29*z)+.025*sin(194*x)*cos(89*z);
    const y=-.2+edge*(.104+section(body,x,z)+noise);
    vertices.push(x,y,z);
    if(i<nx && j<nz){
      const a=j*(nx+1)+i, b=a+nx+1;
      indices.push(a,b,a+1,b,b+1,a+1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geo.setIndex(indices); geo.computeVertexNormals();
  bank.add(geo,paint(body));
  if(body==='io') bank.node('Vent',[0,.55,0]);
  if(body==='enceladus') bank.node('JetOrigin',[0,.55,0]);
}

export function geology(mobile,body,count=0,bank=false) {
  const h=model('Outcrop',mobile);
  if(bank) ridge(h,body);
  for(let i=0;i<count;i++) boulder(h,body,i,count,bank);
  return h;
}
