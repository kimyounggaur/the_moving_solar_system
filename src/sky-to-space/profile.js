// Educational trajectory and display calculations. No state from the flight integrator.
export const RADIUS_M = 6371000;
export const TIME_S = Object.freeze([0,6,12,19,30,40,48,55,65,74,83,90]);
export const HEIGHT_KM = Object.freeze([0,.15,1,3,9,17,24,40,80,140,260,400]);
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const smooth=(a,b,x)=>{const u=clamp((x-a)/(b-a));return u*u*(3-2*u);};
export const rad=deg=>deg*Math.PI/180;
export const deg=angle=>angle*180/Math.PI;
const widths=TIME_S.slice(1).map((v,i)=>v-TIME_S[i]);
const slopes=widths.map((v,i)=>(HEIGHT_KM[i+1]-HEIGHT_KM[i])/v);
const tangents=TIME_S.map((_,i)=>{
  if(i===0)return 0;
  if(i===TIME_S.length-1)return ( (2*widths[i-1]+widths[i-2])*slopes[i-1]-widths[i-1]*slopes[i-2])/(widths[i-1]+widths[i-2]);
  const a=slopes[i-1],b=slopes[i], w1=2*widths[i]+widths[i-1],w2=widths[i]+2*widths[i-1];
  return a*b<=0?0:(w1+w2)/(w1/a+w2/b);
});
export function sampleAscent(tau) {
  if(!Number.isFinite(tau))throw new TypeError('Invalid lesson time');
  const t=clamp(tau,0,90);
  if(t===90)return 400000;
  const i=TIME_S.findIndex(v=>v>t)-1, d=widths[i], u=(t-TIME_S[i])/d;
  return 1000*((2*u**3-3*u*u+1)*HEIGHT_KM[i]+(u**3-2*u*u+u)*d*tangents[i]+
    (-2*u**3+3*u*u)*HEIGHT_KM[i+1]+(u**3-u*u)*d*tangents[i+1]);
}
export function timeAtHeight(hM){
  let a=0,b=90;
  const h=clamp(hM,0,400000);
  if(h===0)return 0;if(h===400000)return 90;
  for(let n=0;n<40;n++){const c=(a+b)/2;if(sampleAscent(c)<h)a=c;else b=c;}
  return (a+b)/2;
}
export function horizonDip(hM,radiusM=RADIUS_M){
  if(!Number.isFinite(hM)||!Number.isFinite(radiusM)||radiusM<=0)throw new TypeError('Invalid altitude');
  return Math.acos(clamp(radiusM/(radiusM+Math.max(0,hM))));
}
export function sunDiskFraction({hM,radiusM=RADIUS_M,sunElevationRad,angularRadiusRad=rad(.265)}){
  const x=clamp((sunElevationRad+horizonDip(hM,radiusM))/angularRadiusRad,-1,1);
  return (Math.acos(-x)+x*Math.sqrt(Math.max(0,1-x*x)))/Math.PI;
}
export function phaseHG(mu,g=.55){g=clamp(g,0,.8);return (1-g*g)/(4*Math.PI*Math.pow(Math.max(1+g*g-2*g*clamp(mu,-1,1),.001),1.5));}
export function curvatureDropM(dM,radiusM=RADIUS_M){
  if(!Number.isFinite(dM)||Math.abs(dM)>radiusM)throw new RangeError('Outside tangent patch');
  return -dM*dM/(radiusM+Math.sqrt(radiusM*radiusM-dM*dM));
}
export function airTransmittance(opticalDepth){return Math.exp(-Math.max(0,opticalDepth));}
export function nightWeight(ndotl){return 1-smooth(-.12,0,ndotl);}
export function plumeSpread(hM){return 1-Math.exp(-Math.max(0,hM)/16000);}
const knots=[[0,0],[3,.1],[9,.25],[20,.1],[50,.32],[100,.5],[400,.6]];
export function targetExposure(hM,screenSun=0){
  const h=clamp(hM/1000,0,400), j=knots.findIndex(v=>v[0]>h);
  let target=knots.at(-1)[1];
  if(j>0){const [a,v]=knots[j-1],[b,w]=knots[j];target=v+(w-v)*smooth(a,b,h);}
  return clamp(target-.2*clamp(screenSun),-.35,.75);
}
export function adaptExposure(ev,target,dt){
  return ev+(target-ev)*(1-Math.exp(-Math.LN10*Math.max(0,dt)/(target>ev?1.8:1)));
}
export function lessonElevation(hM,fixed=false){return fixed?-4.5:1.2-5.7*smooth(.15,2,hM/1000);}
export function sampleSky(input){
  const {hM, radiusM=RADIUS_M, source='lesson', visualTimeS=0}=input;
  if(!Number.isFinite(hM)||hM<0||(!source.startsWith('earth')&&hM>400000))throw new TypeError('Invalid sky height');
  const elevation=input.sunElevationDeg??lessonElevation(hM,source==='heightLab');
  if(!Number.isFinite(elevation))throw new TypeError('Invalid sun direction');
  const e=rad(elevation), az=rad(input.sunAzimuthDeg??-28);
  const sunDirLocal=input.sunDirLocal??[Math.sin(az)*Math.cos(e),Math.sin(e),-Math.cos(az)*Math.cos(e)];
  const dipRad=horizonDip(hM,radiusM);
  const geometricDisk01=sunDiskFraction({hM,radiusM,sunElevationRad:e});
  const transmittanceToSun01=input.cloudCover?0:1;
  const air01=Math.exp(-hM/8000);
  const skyZenithLinear=[.012,.035,.105].map((v,i)=>v*air01+[.0009,.0015,.0037][i]);
  const skyHorizonLinear=[.95,.31,.12].map(v=>v*Math.sqrt(air01));
  return {source,hM,heightKm:hM/1000,radiusM,sunDirLocal,sunElevationDeg:elevation,sunElevationRad:e,dipRad,
    geometricDisk01,transmittanceToSun01,visualTimeS,cloudPhase:visualTimeS*.015,air01,skyZenithLinear,skyHorizonLinear,
    targetEV:targetExposure(hM,.5*geometricDisk01),plumeSpread01:plumeSpread(hM)};
}
