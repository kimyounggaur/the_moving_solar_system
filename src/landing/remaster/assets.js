import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// Only compressed bytes are shared across attempts. Each lease decodes its
// own object tree. A released renderer can never donate stale GPU handles.
const downloads = new Map(), cached = new Map();
let retained = 0;
const budget = 6_000_000;
const validId = /^[a-z][a-z0-9-]{0,62}$/;
const gas = new Set(['jupiter','saturn','uranus','neptune']);
const relative = path => new URL('remaster/landing/v1/' + path, document.baseURI).href;
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function acquire(key, fetchBytes, signal) {
  signal.throwIfAborted();
  const hit = cached.get(key);
  if (hit) {
    cached.delete(key);
    cached.set(key, hit);
    return Promise.resolve(hit);
  }
  let task = downloads.get(key);
  if (!task) {
    const controller = new AbortController();
    task = { controller, count: 0, promise: fetchBytes(controller.signal).then(bytes => {
      if (!controller.signal.aborted && bytes.byteLength <= budget) {
        cached.set(key, bytes);
        retained += bytes.byteLength;
        while (retained > budget) {
          const [k, old] = cached.entries().next().value;
          cached.delete(k);
          retained -= old.byteLength;
        }
      }
      return bytes;
    }).finally(() => { if (downloads.get(key) === task) downloads.delete(key); }) };
    downloads.set(key, task);
  }
  task.count++;
  return new Promise((resolve,reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, {once:true});
    task.promise.then(resolve,reject).finally(() => signal.removeEventListener('abort',abort));
  }).finally(() => {
    if (--task.count === 0 && downloads.get(key) === task) {
      downloads.delete(key);
      task.controller.abort();
    }
  });
}

export async function verifyBinary(bytes, variant) {
  if (bytes.byteLength !== variant.bytes || bytes.byteLength < 24) throw Error('size');
  const hash = await crypto.subtle.digest('SHA-256',bytes);
  if (Array.from(new Uint8Array(hash), b=>b.toString(16).padStart(2,'0')).join('') !== variant.sha256) throw Error('checksum');
  const header = new DataView(bytes);
  if (header.getUint32(0,true)!==0x46546c67 || header.getUint32(4,true)!==2 ||
    header.getUint32(8,true)!==bytes.byteLength || header.getUint32(16,true)!==0x4e4f534a) throw Error('header');
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,header.getUint32(12,true))));
  // V1 uses embedded meshes and vertex colours. Neither sidecar resources
  // nor an unregistered image decoder may be fetched by GLTFLoader.
  if (json.buffers?.some(b=>'uri' in b) || json.images?.length || json.skins?.length) throw Error('external-resource');
  return bytes;
}
async function manifest(path, signal) {
  const res = await fetch(relative(path), {signal,cache:'no-cache'});
  if (!res.ok) throw Error('manifest');
  const data = await res.json();
  if (data.version!==1) throw Error('schema');
  return data;
}
const resources = root => {
  const set = new Set();
  root.traverse(n=>{
    if(n.geometry)set.add(n.geometry);
    if(n.material)for(const m of [n.material].flat())set.add(m);
  });
  return set;
};
async function decode(part, origin, tier, signal) {
  const v = part[tier];
  if (!validId.test(part.id) || v?.url !== origin+'/'+part.id+'/'+tier+'.glb' ||
      !Number.isSafeInteger(v.bytes) || v.bytes<1 || v.bytes>8_000_000) throw Error('variant');
  const url=relative(v.url);
  const bytes=await acquire(url+'#'+v.sha256, async abort => {
    const res=await fetch(url,{signal:abort});
    if(!res.ok) throw Error('http-'+res.status);
    return verifyBinary(await res.arrayBuffer(),v);
  },signal);
  signal.throwIfAborted();
  if(bytes.byteLength!==v.bytes)throw Error('size');
  const {scene}=await loader.parseAsync(bytes.slice(0),'');
  const refs=resources(scene);
  try {
    signal.throwIfAborted();
    for (const name of part.nodes) if(!scene.getObjectByName(name))throw Error('missing-node');
    scene.traverse(n=>{
      if(![...n.position,...n.scale,...n.quaternion].every(Number.isFinite)) throw Error('invalid-node');
    });
    return {scene,refs};
  } catch (error) {
    refs.forEach(r=>r.dispose());
    throw error;
  }
}
export function wantedParts(id, mode) {
  if(mode==='venus')return [];
  if(mode==='crane')return [];
  if(gas.has(id))return mode==='surface'?['probe-core']:['probe-carrier','probe-core','canopy'];
  const common=['surveyor-hull','gear-strut'];
  if(id!=='titan') common.push('retro-nozzle');
  if(['phobos','deimos'].includes(id))common.push('dock-clamp','dock-anchor');
  if(['earth','titan','mars'].includes(id)&&mode!=='surface')common.push('entry-shield','canopy');
  return common;
}
export const mobileTier = () => matchMedia('(pointer: coarse), (max-width: 768px)').matches || (navigator.deviceMemory??8)<=4;

export async function loadAssets(id,mobile,signal,mode='landing',siteId) {
  if(!validId.test(id))return null;
  const tier=mobile?'mobile':'high';
  const borrowed=new Set(), models=new Map(), used=new Set(), drawn=new Set(), missing=[];
  let closed=false, cockpit;
  const dispose=()=>{
    if(closed)return;
    closed=true;
    borrowed.forEach(r=>r.dispose());
    borrowed.clear();
    models.clear();
    signal.removeEventListener('abort',dispose);
  };
  function part(name) {
    const source=models.get(name);
    if(!source||closed)return null;
    used.add(name);
    const obj=source.clone(true);
    obj.traverse(n=>{
      if(n.isMesh)n.onBeforeRender=()=>{drawn.add(name);};
    });
    return obj;
  }
  async function add(p,origin) {
    const {scene,refs}=await decode(p,origin,tier,signal);
    if(closed){refs.forEach(r=>r.dispose());return;}
    refs.forEach(r=>borrowed.add(r));
    models.set(p.id,scene);
  }
  signal.addEventListener('abort',dispose,{once:true});
  try {
    const index=await manifest('index.json',signal);
    const item=index.bodies?.[id];
    if(siteId && !item?.sites?.includes(siteId))throw Error('wrong-site');
    if (!item?.enabled || item.url!==id+'/manifest.json')throw Error('disabled');
    const [common,local]=await Promise.all([manifest('common/manifest.json',signal),manifest(item.url,signal)]);
    if(siteId && !local.sites?.includes(siteId))throw Error('wrong-site');
    if(local.bodyId!==id||common.bodyId!=='common')throw Error('wrong-body');
    const required=wantedParts(id,mode);
    const plan=required.map(name=>[common.parts.find(p=>p.id===name),'common']);
    for(const p of local.parts){
      if(p.id==='sky-crane' && mode!=='crane')continue;
      if(p.id==='perseverance-deploy' && mode==='landing')continue;
      if(mode==='crane' && !['sky-crane','perseverance-deploy'].includes(p.id))continue;
      plan.push([p,id]);
    }
    if(plan.some(([p])=>!p)||plan.reduce((a,[p])=>a+p[tier].bytes,0)>(mobile?8:25)*1e6)throw Error('budget');
    await Promise.all(plan.map(async ([p,origin])=>{
      try{await add(p,origin);}catch(e){signal.throwIfAborted();missing.push(p.id);}
    }));
    signal.throwIfAborted();
    if(required.some(name=>missing.includes(name))||!models.size)throw Error('hardware');
    return {mobile,tier,part,borrowed,drawn,used,missing,dispose,requestCockpit:async()=>{
      if(closed||mode!=='landing'||gas.has(id))return null;
      cockpit??=add(common.parts.find(p=>p.id==='cockpit-landing'),'common').catch(()=>missing.push('cockpit-landing'));
      await cockpit;
      return part('cockpit-landing');
    }};
  } catch(e) {dispose(); if(signal.aborted) throw e; return null;}
}

// Fallback is final for this attempt, including async imports and late decodes.
export async function limitedLoad(signal, start, ms=4000) {
  const local=new AbortController();
  const abort=()=>local.abort();
  if(signal.aborted)return null;
  signal.addEventListener('abort',abort,{once:true});
  const timer=setTimeout(abort,ms);
  let success=false,pending;
  try {
    pending=Promise.resolve(start(local.signal));
    const result=await Promise.race([
      pending,
      new Promise(resolve=>local.signal.addEventListener('abort',()=>resolve(null),{once:true})),
    ]);
    if(!result || local.signal.aborted)return null;
    success=true;
    const release=result.dispose.bind(result);
    return Object.assign(result,{dispose(){abort();release();signal.removeEventListener('abort',abort);}});
  } catch {return null;}
  finally {
    clearTimeout(timer);
    if(!success){
      abort();
      signal.removeEventListener('abort',abort);
      void pending?.then(late=>late?.dispose(),()=>{});
    }
  }
}
