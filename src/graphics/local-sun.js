// Visibility of the solar disk above a *local model* height field. The
// bounded logarithmic probes stay local; the depth buffer handles finer
// silhouettes. No sun or terrain physics is advanced by this calculation.
export function aboveTerrainSun(eye,sun,height,angularRadius=.00465,maxRange=120){
  const horizontal=Math.hypot(sun.x,sun.z);
  if(!Number.isFinite(horizontal+sun.y+eye.x+eye.y+eye.z)||typeof height!=='function')return 1;
  if(horizontal<1e-7)return sun.y>0?1:0;
  const dx=sun.x/horizontal,dz=sun.z/horizontal;
  let tangent=0; // local geometric horizon if no higher ridge is sampled
  for(let distance=.7;distance<=maxRange;distance*=1.31){
    const y=height(eye.x+dx*distance,eye.z+dz*distance);
    if(Number.isFinite(y))tangent=Math.max(tangent,(y-eye.y)/distance);
  }
  const angle=Math.atan2(sun.y,horizontal)-Math.atan(tangent);
  const h=Math.max(-1,Math.min(1,angle/Math.max(.00001,angularRadius)));
  // Fraction of a round disk above the straight horizon tangent.
  return (Math.acos(-h)+h*Math.sqrt(Math.max(0,1-h*h)))/Math.PI;
}
