// Landing and exploration use the same indexed mesh, including its diagonals
// and the fan triangles joining levels. No depth offsets or overlapping decks.
const CONTACT_STEP = .25;
function triangle(a,b,c,d,u,v) {
  return u+v<=1 ? a+(b-a)*u+(c-a)*v : d+(c-d)*(1-u)+(b-d)*(1-v);
}

// Lazy quarter-metre lattice covers all candidate footprints. Quantise once to
// the actual vertex precision, not to the DEM spacing advertised in the UI.
export function candidateSurface(source) {
  const width=273, cache=new Float32Array(width*width).fill(NaN);
  function sample(i,j) {
    const key=(j+136)*width+i+136;
    if (Math.abs(i)>136||Math.abs(j)>136) return Math.fround(source(i/4,j/4));
    if (Number.isNaN(cache[key])) cache[key]=source(i/4,j/4);
    return cache[key];
  }
  return (x,z)=>{
    const i=Math.floor(x*4), j=Math.floor(z*4);
    return triangle(sample(i,j),sample(i+1,j),sample(i,j+1),sample(i+1,j+1),x*4-i,z*4-j);
  };
}

function grids(anchor,bodyId) {
  const step=bodyId==='mars'?1:2;
  const lower=x=>Math.floor((x-12)/step)*step;
  const upper=x=>Math.ceil((x+12)/step)*step;
  const tiers=[
    [lower(anchor.x),lower(anchor.z),upper(anchor.x),upper(anchor.z),CONTACT_STEP],
    [-120,-100,120,100,step],
    [-128,-128,128,128,4],
  ];
  const expand=(size,spacing)=>tiers.push([-size,-size,size,size,spacing]);
  if (bodyId==='mars') {
    // Preserve all 48,000 survey vertices. Reduce only the synthetic far field.
    expand(384,32); expand(2112,96);
  } else if (bodyId==='phobos'||bodyId==='deimos') {
    expand(320,16); expand(896,32);
  } else {
    expand(512,16);
    if (bodyId==='moon') {
      expand(3072,64); expand(12288,256); expand(25600,1024);
    } else expand(2112,64);
  }
  return tiers;
}

function barycentric(pos,indices,start,end,x,z) {
  for (let i=start;i<end;i+=3) {
    const a=indices[i]*3, b=indices[i+1]*3, c=indices[i+2]*3;
    const u=pos[b]-pos[a], v=pos[b+2]-pos[a+2], s=pos[c]-pos[a], t=pos[c+2]-pos[a+2];
    const det=u*t-s*v, dx=x-pos[a], dz=z-pos[a+2];
    const p=(t*dx-s*dz)/det, q=(u*dz-v*dx)/det;
    if (p>=-1e-8 && q>=-1e-8 && p+q<=1+1e-8)
      return pos[a+1]*(1-p-q)+pos[b+1]*p+pos[c+1]*q;
  }
  return NaN;
}

// Size the typed arrays up front. A Mars entry needs around 60k vertices.
// Avoid a JS array of 360k boxed indices, a vertex hash map and a second
// temporary index buffer during the mobile transition.
function buffers(tiers) {
  let points=0, faces=0, inner;
  for (const [west,north,east,south,d] of tiers) {
    const w=east-west,h=south-north;
    points+=(w/d+1)*(h/d+1);
    faces+=2*w*h/(d*d);
    if (inner) {
      points-=(inner.w/d+1)*(inner.h/d+1);
      faces-=2*inner.w*inner.h/(d*d);
      faces+=2*(inner.w+inner.h)*(1/inner.d-1/d);
    }
    inner={w,h,d};
  }
  const position=new Float32Array(3*points);
  const index=points<65535?new Uint16Array(3*faces):new Uint32Array(3*faces);
  return {position,index};
}

export function buildField(source, anchor, bodyId) {
  const tiers=grids(anchor,bodyId), layers=[];
  const {position,index}=buffers(tiers);
  let count=0, cursor=0, previous;
  function face(a,b,c) {
    index[cursor++]=a; index[cursor++]=b; index[cursor++]=c;
  }
  for (const [west,north,east,south,d] of tiers) {
    const inner=layers.at(-1);
    const width=(east-west)/d, depth=(south-north)/d;
    const offsets=new Uint32Array(width*depth+1);
    const ids=new Uint32Array((width+1)*(depth+1));
    const shared=(x,z)=>previous[(z-inner.north)/inner.d*(inner.width+1)+(x-inner.west)/inner.d];
    for (let j=0;j<=depth;j++) for (let i=0;i<=width;i++) {
      const x=west+i*d, z=north+j*d, k=j*(width+1)+i;
      if (inner && x>=inner.west && x<=inner.east && z>=inner.north && z<=inner.south) {
        ids[k]=shared(x,z);
        continue;
      }
      const y=source(x,z);
      if (!Number.isFinite(y)) throw Error('지형에 사용할 수 없는 고도 표본이 있어요.');
      ids[k]=count;
      position[3*count]=x; position[3*count+1]=y; position[3*count+2]=z;
      count++;
    }
    // A coarse cell shares at most one side with the finer rectangular grid.
    // Split just that triangle into a fan, retaining the opposite triangle.
    const stitch=(p,q,r,dx,dz)=>{
      let last=p;
      for(let t=inner.d;t<d;t+=inner.d) {
        const next=shared(position[3*p]+dx*t,position[3*p+2]+dz*t);
        face(last,next,r);
        last=next;
      }
      face(last,q,r);
    };
    for (let j=0;j<depth;j++) for (let i=0;i<width;i++) {
      const x=west+i*d, z=north+j*d, k=j*(width+1)+i;
      offsets[j*width+i]=cursor;
      const sideX=inner && x>=inner.west && x<inner.east;
      const sideZ=inner && z>=inner.north && z<inner.south;
      if (sideX && sideZ) continue;
      const a=ids[k], b=ids[k+1], c=ids[k+width+1], e=ids[k+width+2];
      if (sideZ && x===inner.east) stitch(a,c,b,0,1);
      else if (sideX && z===inner.south) stitch(b,a,c,-1,0);
      else face(a,c,b);
      if (sideZ && x+d===inner.west) stitch(e,b,c,0,-1);
      else if (sideX && z+d===inner.north) stitch(c,e,b,1,0);
      else face(b,c,e);
    }
    offsets[width*depth]=cursor;
    layers.push({west,north,east,south,d,width,depth,offsets});
    previous=ids;
  }
  if (cursor!==index.length || 3*count!==position.length) throw Error('지형 격자 연결 오류입니다.');
  function height(x,z) {
    for (const l of layers) {
      if (x<l.west||z<l.north||x>l.east||z>l.south) continue;
      const u=(x-l.west)/l.d, v=(z-l.north)/l.d;
      const i=Math.min(l.width-1,Math.floor(u)), j=Math.min(l.depth-1,Math.floor(v));
      const k=j*l.width+i, start=l.offsets[k], end=l.offsets[k+1];
      if (end-start===6) return triangle(position[index[start]*3+1],position[index[start+2]*3+1],
        position[index[start+1]*3+1],position[index[start+5]*3+1],u-i,v-j);
      return barycentric(position,index,start,end,x,z);
    }
    return source(x,z);
  }
  return {position,index,height};
}
