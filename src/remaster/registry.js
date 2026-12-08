export function selectAssets(catalog, bodyId = null) {
  return [...catalog].sort((a,b) => Number(b.bodyId === bodyId) - Number(a.bodyId === bodyId) || Number(a.kind==='reference')-Number(b.kind==='reference'));
}
export function validateAsset(asset) {
  if(!(typeof asset.id==='string' && /^[-a-z0-9]+$/.test(asset.id) && typeof asset.source==='string' &&
    (asset.source.startsWith('https://science.nasa.gov/3d-resources/') || (/^https:\/\/(trek\.nasa\.gov|eyes\.nasa\.gov|science\.nasa\.gov|www\.nasa\.gov|assets\.science\.nasa\.gov)\//.test(asset.source)))))return false;
  if(asset.kind==='reference')return Array.isArray(asset.files);
  if(asset.mobileModel!==undefined && (asset.kind!=='mission' || asset.mobileModel!=='/remaster/'+asset.id+'/mobile.glb' || !/^[a-f0-9]{64}$/.test(asset.mobileModelSha) || !Number.isInteger(asset.mobileBytes) || asset.mobileBytes<=0))return false;
  return (asset.kind === 'image' ? asset.image === '/remaster/' + asset.id + '/image.webp' : asset.model === '/remaster/' + asset.id + '/web.glb') &&
    /^[a-f0-9]{64}$/.test(asset.kind === 'image' ? asset.imageSha : asset.modelSha) && ['mission','local-terrain','image'].includes(asset.kind);
}
export function createTicketGate() {
  let generation = 0;
  return { next: () => ++generation, valid: t => t === generation, cancel: () => ++generation };
}

export function modelForQuality(asset, quality, constrainedDevice) {
  if (!asset.mobileModel) return asset;
  const mobile = quality==='mobile' || (quality==='auto' && constrainedDevice);
  return mobile ? {...asset, model:asset.mobileModel, modelSha:asset.mobileModelSha, bytes:asset.mobileBytes} : asset;
}
