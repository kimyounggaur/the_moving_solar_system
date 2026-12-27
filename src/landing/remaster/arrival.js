// Transport only the parameters needed to reproduce the map, never its mesh.
export function surfaceArrival({ground,card,state,sessionId,origin,attempt,view}) {
  const g=ground.snapshot;
  const stationary=['io','europa','enceladus'].includes(card.id);
  const exitPose=stationary ? {...g.anchor,headingRad:g.headingRad} : ground.exitPose;
  if(!exitPose)return null;
  return structuredClone({
    kind:'surface',origin,sessionId,attempt,ground:g,result:state.result,
    speedMps:state.speed,locked:!!state.locked,exitPose,
    touchdownId:'landing-touchdown-'+card.id+'-'+encodeURIComponent(sessionId)+'-'+attempt,
    view:{landmarkId:g.landmarks[0]?.id??'',cameraYawRad:view.yaw*Math.PI/180,cameraPitchRad:view.pitch*Math.PI/180},
  });
}

export function sameMap(a,b) {
  return !!a && !!b && ['bodyId','siteId','mapId','mapVersion','terrainVersion','seed','headingRad','evidence']
    .every(k=>a[k]!==undefined && a[k]===b[k]) && a.anchor?.x===b.anchor?.x && a.anchor?.z===b.anchor?.z
    && JSON.stringify(a.landmarks)===JSON.stringify(b.landmarks)
    && JSON.stringify(a.sourceIds)===JSON.stringify(b.sourceIds);
}

export function validArrival(a,card) {
  const g=a?.ground;
  const p=a?.exitPose;
  return a?.kind==='surface' && ['observation','flight'].includes(a.origin) &&
    typeof a.sessionId==='string' && !!a.sessionId && Number.isSafeInteger(a.attempt) && a.attempt>=1 &&
    g?.bodyId===card.id && g.siteId===card.siteId && !!g.mapId && !!g.terrainVersion &&
    Number.isInteger(g.mapVersion) && Number.isInteger(g.seed) && Array.isArray(g.landmarks) &&
    [a.speedMps,p?.x,p?.z,p?.headingRad,g.anchor?.x,g.anchor?.z,g.headingRad,a.view?.cameraYawRad,a.view?.cameraPitchRad].every(Number.isFinite) &&
    a.speedMps>=0 && a.speedMps<=card.rough && a.result===(a.speedMps<=card.soft?'soft':'rough') &&
    (card.mode!=='dock'||a.locked===true);
}
