// Regenerate from a clean checkout. Nothing depends on Blender, an external
// image server, a GPU, or the platform clock. Publish the index last.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { catalog, directory, sources, sitesFor } from './model-catalog.mjs';
import { flatten } from './model-kit.mjs';
import { exportGlb, preview } from './asset-format.mjs';

const write = (url, data) => writeFileSync(new URL(url,directory),data);
const json = (url, data) => write(url, JSON.stringify(data,null,2)+'\n');

function build(bodyId,{id,make,role,source}) {
  const folder=bodyId+'/'+id+'/';
  mkdirSync(new URL(folder,directory), {recursive:true});
  const part={ id,role,sourceIds:[source],nodes:[],sockets:{},fallback:role==='obstacle'?'procedural':'existing' };
  const surfaces={};
  for (const tier of ['high','mobile']) {
    const nodes=flatten(make(tier==='mobile',bodyId));
    const {data,materials,triangles}=exportGlb(nodes);
    const url=folder+tier+'.glb';
    write(url,data);
    part[tier]={
      url,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),triangles,
      materials:materials.length,textures:[],codecs:['meshopt'],
    };
    surfaces[tier]=materials;
    if (tier==='high') {
      part.nodes=nodes.map(node=>node.name);
      part.sockets=Object.fromEntries(nodes.map(node=>[node.name,node.world.elements.slice(12,15)]));
      write(folder+'preview.png',preview(nodes));
    }
  }
  json(folder+'asset.json',{
    version:1,bodyId,...part,sources:[sources[source]],preview:folder+'preview.png',
    rig:{metresPerUnit:1,up:'+Y',forward:'-Z',pivotSpace:'model',pose:'neutral'},
    materials:{color:'linear RGBA8 vertex',surfaces},
  });
  return part;
}

function buildAll() {
  const index={version:1,common:'common/manifest.json',bodies:{}};
  let count=0;
  for (const [bodyId,specs] of Object.entries(catalog)) {
    const parts=specs.map(spec=>build(bodyId,spec));
    const url=bodyId+'/manifest.json';
    const refs=Object.fromEntries([...new Set(specs.map(p=>p.source))].map(id=>[id,sources[id]]));
    const sites=sitesFor(bodyId);
    json(url,{version:1,bodyId,sites,sources:refs,parts});
    if (bodyId!=='common') index.bodies[bodyId]={enabled:true,url,sites};
    count+=parts.length;
  }
  json('index.json',index);
  console.log('Built '+count+' landing models in high/mobile tiers for '+Object.keys(index.bodies).length+' bodies.');
}

buildAll();
if (process.argv.includes('--verify')) await import('./validate-assets.mjs');
