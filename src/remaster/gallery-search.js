// Presentation-only labels for the body IDs already present in the NASA catalogue.
// Keep the original bodyId in the catalogue and saved observations unchanged.
const bodyNames = {
  earth:'지구', moon:'달', mars:'화성', sun:'태양', mercury:'수성', venus:'금성', jupiter:'목성',
  saturn:'토성', uranus:'천왕성', neptune:'해왕성', pluto:'명왕성', comet:'혜성', vesta:'베스타',
  asteroid:'소행성', space:'우주·항성', europa:'유로파', ganymede:'가니메데', callisto:'칼리스토',
  io:'이오', titan:'타이탄', phobos:'포보스', enceladus:'엔셀라두스', deimos:'데이모스',
  triton:'트리톤', charon:'카론', dione:'디오네', iapetus:'이아페투스', mimas:'미마스',
  rhea:'레아', tethys:'테티스', ariel:'아리엘', titania:'티타니아', umbriel:'움브리엘',
};

const normalize = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();

export function galleryBodyIds(asset) {
  return String(asset.bodyId ?? '').split(',').map(normalize).filter(Boolean);
}

export function galleryBodyName(id) {
  return Object.hasOwn(bodyNames, id) ? bodyNames[id] : id;
}

export function galleryBodyOptions(entries) {
  return [...new Set(entries.flatMap(galleryBodyIds))];
}

export function galleryBodyLabel(asset) {
  return galleryBodyIds(asset).map(galleryBodyName).join(' · ');
}

export function filterGalleryAssets(entries, { query = '', kind = 'all', body = 'all' } = {}) {
  const term = normalize(query);
  return entries.filter(asset => {
    const ids = galleryBodyIds(asset);
    return (kind === 'all' || asset.kind === kind)
      && (body === 'all' || ids.includes(body))
      && (!term || normalize([
        asset.title, asset.id, asset.description, asset.scienceClass,
        ...ids, ...ids.map(galleryBodyName),
        ...(asset.files ?? []).map(file => file.name),
      ].join(' ')).includes(term));
  });
}
