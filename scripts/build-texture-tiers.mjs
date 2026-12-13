// Offline, reproducible image derivatives. Run explicitly when sources change.
// The ordinary Vite build consumes the checked-in manifest without encoding.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BODIES, MOONS_MINOR } from '../src/data.js';

const root = fileURLToPath(new URL('../',import.meta.url));
const file = name => resolve(root, name);
const source = id => readFile(file('public/assets/system/tex/' + id + '.webp'));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const manifestFile = file('src/texture-tiers.json');
export const startupKeys = [...new Set([
  ...BODIES.filter(c => !c.system && c.type !== 'comet').flatMap(c =>
    [c.texStd, c.night, c.clouds, c.ring && 'saturn_ring']),
  ...MOONS_MINOR.map(c => c.tex),
].filter(Boolean))].sort();
const sizesFor = id => id.startsWith('earth_') ? [256,512,1024] : [256,512];
const role = id => id === 'earth_clouds' ? 'opacity' : id === 'earth_night' ? 'night'
  : id === 'saturn_ring' ? 'ring' : 'surface';
const colorSpace = id => id === 'earth_clouds' ? 'none' : 'srgb';

async function publish(path, bytes) {
  const temporary = path + '.tmp-' + process.pid;
  await writeFile(temporary,bytes);
  await rename(temporary,path);
}

export async function buildTiers() {
  const images = [];
  await mkdir(file('public/assets/tiers'),{recursive:true});
  for (const id of startupKeys) {
    const raw = await source(id);
    const meta = await sharp(raw).metadata();
    for (const size of sizesFor(id)) {
      if (size >= meta.width) continue;
      const { data, info } = await sharp(raw)
        .resize({width:size,withoutEnlargement:true,kernel:'lanczos3'})
        // Reserve room for the initial poster. Keep near color maps at 80,
        // use 72 only on distant previews and the downsampled cloud mask.
        .webp({quality:(size === 512 || id === 'earth_clouds') ? 72 : 80,
          alphaQuality:100, effort:5, lossless:!!meta.hasAlpha})
        .toBuffer({resolveWithObject:true});
      const hash = digest(data);
      const url = 'assets/tiers/' + id + '.' + size + '.' + hash.slice(0,16) + '.webp';
      await publish(file('public/' + url), data);
      images.push({id, role:role(id), width:info.width, height:info.height, bytes:data.length,
        colorSpace:colorSpace(id), alpha:!!meta.hasAlpha, sourceHash:digest(raw), hash, url});
    }
  }
  const output = {schemaVersion:1, sharp:sharp.versions.sharp, webp:sharp.versions.webp, images};
  await publish(manifestFile, JSON.stringify(output, null, 2) + '\n');
}

export async function checkImage(entry, bytes) {
  const fail = message => { throw new Error(entry.id + ' ' + entry.url + ' ' + message); };
  if (entry.bytes !== bytes.length || entry.hash !== digest(bytes)) fail('invalid bytes or SHA-256');
  if (entry.url !== 'assets/tiers/' + entry.id + '.' + entry.width + '.' + entry.hash.slice(0,16) + '.webp') fail('invalid path');
  const decoded = await sharp(bytes).raw().toBuffer({resolveWithObject:true});
  const { width, height, channels } = decoded.info;
  if (width !== entry.width || height !== entry.height || (channels === 4) !== entry.alpha) fail('invalid dimensions or alpha');
  if (entry.colorSpace !== colorSpace(entry.id) || entry.role !== role(entry.id)) fail('invalid layer');
}

export async function verifyTiers() {
  const manifest = JSON.parse(await readFile(manifestFile,'utf8'));
  if (manifest.schemaVersion !== 1) throw new Error('Invalid texture schema');
  const expected = new Set();
  const result = {256:0,512:0,initial:0};
  for (const id of startupKeys) {
    const raw = await source(id);
    const original = await sharp(raw).metadata();
    for (const size of sizesFor(id)) {
      if (size >= original.width) continue;
      const entry = manifest.images.find(img=>img.id===id && img.width===size);
      if (!entry || entry.sourceHash !== digest(raw) || expected.has(entry.url) ||
          entry.alpha !== !!original.hasAlpha ||
          entry.height !== Math.round(size * original.height / original.width)) {
        throw new Error('Missing, stale or duplicate texture ' + id + ' ' + size);
      }
      expected.add(entry.url);
      await checkImage(entry, await readFile(file('public/' + entry.url)));
      if (size !== 1024) result[size] += entry.bytes;
      if (id !== 'moon' && size === (id.startsWith('earth_') ? 1024 : 512)) result.initial += entry.bytes;
    }
    if (id === 'moon') result.initial += raw.length;
  }
  if (manifest.images.length !== expected.size) throw new Error('Unexpected texture in manifest');
  const posters = await Promise.all(['p','l'].map(x=>readFile(file('public/assets/intro/poster-'+x+'.jpg'))));
  return {...result,withPoster:result.initial+Math.max(...posters.map(x=>x.length))};
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--check')) await buildTiers();
  console.log('Texture tier bytes', await verifyTiers());
}
