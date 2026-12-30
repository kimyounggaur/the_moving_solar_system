import * as T from 'three';

// All maps belong to the illustrative coast, never the observational Earth.
export const WORLD_RADIUS_KM = 6371
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
function hash(x,y,z=0,seed=20261230){
  let n=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,1597334677)^seed;
  n=Math.imul(n^(n>>>13),1274126177);
  return ((n^(n>>>16))>>>0)/4294967296
}
function noise2(x,y,seed){
  const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy;
  const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
  const a=hash(ix,iy,0,seed),b=hash(ix+1,iy,0,seed),c=hash(ix,iy+1,0,seed),d=hash(ix+1,iy+1,0,seed);
  return a+(b-a)*u+(c-a+(d-c-b+a)*u)*v;
}
const island=(x,z,cx,cz,rx,rz)=>1-Math.hypot((x-cx)/rx,(z-cz)/rz);
const locations=[
  [-70,-36,63,45], [92,-115,68,83], [-160,-240,140,105],
  [280,-345,240,190], [-460,-620,365,405], [620,-980,420,600],
  [-1250,-950,670,560], [1330,100,800,1100], [-930,980,640,420],
];
export function coastAt(x,z,seed=20261230){
  let shore=-1;
  for(const [cx,cz,rx,rz] of locations) shore=Math.max(shore,island(x,z,cx,cz,rx,rz));
  shore+=(noise2(x*.042,z*.042,seed)-.5)*.22+(noise2(x*.17,z*.17,seed+17)-.5)*.08;
  shore=Math.min(shore,(Math.hypot(x,z)-9)/9);
  return smooth(-.04,.045,shore)
}
const cities=[[-70,-36],[92,-115],[-160,-240],[280,-345],[-460,-620],[620,-980]];
const links=[[0,2],[1,3],[2,4],[3,5]];
function roadDistance(x,z,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz),0,1);
  return Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t)
}
function createCoastMap(n,extent,seed){
  const data=new Uint8Array(n*n*4);
  for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){
    const x=(ix/(n-1)-.5)*extent,z=(iy/(n-1)-.5)*extent;
    const land=coastAt(x,z,seed);
    const terrain=.5*noise2(x*.025,z*.025,seed+1)+.5*noise2(x*.105,z*.105,seed+2);
    let city=0;
    if(land>.95){
      for(const [cx,cz] of cities) city=Math.max(city,Math.exp(-Math.pow(Math.hypot(x-cx,z-cz)/27,1.8)));
      for(const [a,b] of links) city=Math.max(city,.30*Math.exp(-roadDistance(x,z,cities[a],cities[b])/1.8));
      city*=(.10+.90*Math.pow(hash(ix,iy,1,seed),2.6))*smooth(.95,1,land)
    }
    const i=(iy*n+ix)*4;
    data[i]=Math.round(land*255);data[i+1]=Math.round(terrain*255);data[i+2]=Math.round(city*255);data[i+3]=255
  }
  const t=new T.DataTexture(data,n,n,T.RGBAFormat,T.UnsignedByteType);
  t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.generateMipmaps=true;
  t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t
}
export function createCoastMaps(seed=20261230){
  const local=createCoastMap(384,640,seed),far=createCoastMap(512,6400,seed);
  return {local,far,dispose(){local.dispose();far.dispose()}}
}
export function makeCloudPattern(seed=20261230){
  // Periodic multi-octave value noise gives the lightweight sheets and volume
  // path the same horizontal cloud distribution.
  const n=128,data=new Uint8Array(n*n);
  function periodic(x,y,grid,s){
    const ix=Math.floor(x),iy=Math.floor(y),a=x-ix,b=y-iy,u=a*a*(3-2*a),v=b*b*(3-2*b);
    const get=(i,j)=>hash((i%grid+grid)%grid,(j%grid+grid)%grid,0,s);
    return (get(ix,iy)*(1-u)+get(ix+1,iy)*u)*(1-v)+(get(ix,iy+1)*(1-u)+get(ix+1,iy+1)*u)*v
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let v=0,w=.57;
    for(const grid of [4,8,16,32]){v+=w*periodic(x/n*grid,y/n*grid,grid,seed+grid);w*=.48}
    data[y*n+x]=Math.round(clamp(v,0,1)*255)
  }
  const t=new T.DataTexture(data,n,n,T.RedFormat,T.UnsignedByteType);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t
}
export function makeVolumeNoise(size,seed=20261230){
  const data=new Uint8Array(size**3);
  for(let z=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++)data[(z*size+y)*size+x]=Math.round(hash(x,y,z,seed+42)*255);
  const t=new T.Data3DTexture(data,size,size,size);
  t.format=T.RedFormat;t.type=T.UnsignedByteType;t.unpackAlignment=1;
  t.wrapS=t.wrapT=t.wrapR=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t
}

// Stable quadratic relative to the sea surface. Heights are km.
export function sphereInterval(h,mu,z=0,r=6371){
  const b=(r+h)*mu,c=(h-z)*(2*r+h+z),d=b*b-c;
  if(d<0)return null;
  const q=-b-Math.sign(b||1)*Math.sqrt(d);
  const t=q===0?-b:c/q;
  return [Math.min(q,t),Math.max(q,t)]
}
export function groundDistance(h,mu,r=6371){
  if(h===0&&mu<=0)return 0;
  const i=sphereInterval(h,mu,0,r);
  if(!i||i[1]<=0)return Infinity;
  return i[0]>=0?i[0]:i[1]
}
export function airOpticalDepth(h,mu,r=6371){
  const o=sphereInterval(h,mu,100,r);
  if(!o)return 0;
  const from=Math.max(0,o[0]),to=Math.min(o[1],groundDistance(h,mu,r));
  if(to<=from)return 0;
  const step=(to-from)/8;
  let sum=0;
  for(let i=0;i<8;i++){
    const t=from+(i+.5)*step,sq=h*(2*r+h)+t*(2*(r+h)*mu+t);
    const z=sq/(Math.sqrt(Math.max(0,r*r+sq))+r);
    sum+=Math.exp(-Math.max(0,z)/8)*step;
  }
  return sum/8
}
export function makeAirLookup(){
  const w=64,h=32,data=new Uint8Array(w*h);
  for(let j=0;j<h;j++){
    const height=Math.exp(j/(h-1)*Math.log(401))-1,dip=Math.acos(6371/(6371+height));
    for(let i=0;i<w;i++){
      const v=i/(w-1)*2-1,a=Math.sign(v)*v*v*Math.PI/2-dip;
      const mu=Math.sin(clamp(a,-Math.PI/2,Math.PI/2));
      const optical=airOpticalDepth(height,mu);
      // Log packaging avoids throwing away faint high-altitude paths.
      data[j*w+i]=Math.round(clamp(Math.log1p(optical)/Math.log(151),0,1)*255)
    }
  }
  const t=new T.DataTexture(data,w,h,T.RedFormat,T.UnsignedByteType);
  t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t
}
