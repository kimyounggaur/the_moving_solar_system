export const screenVertex=`
varying vec2 screenUv;
void main(){screenUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`
export const worldCommon=`
const float R=6371.;
const float PI=3.14159265359;
const float FAR=1e8;
uniform float heightKm, geometricHeightKm, visualTime, exposure, dpr, cloudCover;
uniform vec3 solarDir;
uniform vec2 viewportSize;
uniform mat4 inverseProjection, viewToWorld;
uniform sampler2D atmosphereLut, patternMap;
uniform float scatterOn, phaseOn, perspectiveOn, cloudsOn, qualityLevel;
vec3 rayFor(vec2 uv){
  vec4 eye=inverseProjection*vec4(uv*2.-1.,1.,1.);
  return normalize((viewToWorld*vec4(normalize(eye.xyz/max(eye.w,1e-7)),0.)).xyz);
}
// Relative observer height avoids subtracting large, nearly equal squared radii.
vec2 roots(float h,float mu,float a){
  float b=(R+h)*mu,c=(h-a)*(2.*R+h+a),d=b*b-c;
  if(d<0.)return vec2(FAR,-FAR);
  float q=-b-(b<0.?-1.:1.)*sqrt(max(0.,d));
  float t=abs(q)<1e-8?-b:c/q;
  return vec2(min(q,t),max(q,t));
}
float seaDistance(vec3 ray){
  vec2 v=roots(heightKm,ray.y,0.);
  return v.x>=0.&&v.x<FAR&&v.y>=v.x?v.x:FAR;
}
float altitudeAt(vec3 ray,float t){
  float c=heightKm*(2.*R+heightKm)+t*(2.*(R+heightKm)*ray.y+t);
  return max(0.,c/(sqrt(max(0.,R*R+c))+R));
}
vec3 positionAt(vec3 ray,float t){return vec3(ray.x*t,heightKm+ray.y*t,ray.z*t);}
vec3 normalAt(vec3 p){return normalize(vec3(p.x,R+p.y,p.z));}
float dipAt(float h){return acos(clamp(R/(R+h),0.,1.));}
float opticalDepth(vec3 ray,float maxDistance){
  vec2 o=roots(heightKm,ray.y,100.);
  float start=max(0.,o.x),end=min(o.y,maxDistance);
  if(end<=start) return 0.;
  if(qualityLevel<1.5&&maxDistance>=seaDistance(ray)-.0001){
    float a=asin(clamp(ray.y,-1.,1.))+dipAt(heightKm);
    vec2 uv=vec2(.5+.5*sign(a)*sqrt(clamp(abs(a)/(PI*.5),0.,1.)),log(1.+heightKm)/log(401.));
    float encoded=texture2D(atmosphereLut,(clamp(uv,0.,1.)*vec2(63.,31.)+.5)/vec2(64.,32.)).r;
    return exp(encoded*log(151.))-1.;
  }
  float dt=(end-start)/8.,sum=0.;
  for(int i=0;i<8;i++)sum+=exp(-altitudeAt(ray,start+(float(i)+.5)*dt)/8.);
  return sum*dt/8.;
}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
vec3 skyTint(vec3 ray) {
  float horizon=1.-smoothstep(.02,.48,abs(ray.y+sin(dipAt(heightKm))));
  float direction=pow(clamp(dot(normalize(vec3(ray.x,.04,ray.z)),normalize(vec3(solarDir.x,.04,solarDir.z))),0.,1.),2.);
  vec3 warm=mix(lin(vec3(.92,.506,.608)),lin(vec3(1.,.6157,.3765)),direction);
  vec3 cool=lin(vec3(.412,.337,.557)),zenith=lin(vec3(.106,.157,.3255));
  vec3 low=mix(cool,warm,horizon*(.31+.69*direction));
  vec3 c=mix(zenith,low,horizon);
  c=mix(c,lin(vec3(.28,.47,.79)),smoothstep(27.,100.,heightKm)*(.8*horizon+.12));
  return c;
}
vec3 atmosphere(vec3 ray,float optical){
  vec3 space=lin(vec3(.012,.02,.047)),c=skyTint(ray);
  float bright=1.-exp(-.84*max(0.,optical));
  float evening=mix(.68,1.,smoothstep(-.15,.04,solarDir.y));
  return mix(space,c*evening,bright);
}
vec3 skyColor(vec3 ray){
  if(scatterOn<.5)return mix(lin(vec3(.15,.24,.41)),lin(vec3(.29,.36,.49)),pow(1.-abs(ray.y),3.));
  return atmosphere(ray,opticalDepth(ray,seaDistance(ray)));
}
float directAt(vec3 p,float z){
  vec3 n=normalAt(p);
  float delta=asin(clamp(dot(n,solarDir),-1.,1.))+dipAt(z);
  return smoothstep(-.004625,.004625,delta);
}
float phaseLight(vec3 ray){
  float g=phaseOn>.5?.55:0.;
  float mu=clamp(dot(ray,solarDir),-1.,1.);
  return min(4.,(1.-g*g)/pow(max(1.+g*g-2.*g*mu,.001),1.5));
}
vec2 cloudUV(vec3 p,float offset){
  return p.xz/128.+vec2(.00035,-.00019)*visualTime+vec2(.37,.21)*offset;
}
float cloudBroad(vec3 p){
  float b=texture2D(patternMap,cloudUV(p,0.)).r;
  float n=texture2D(patternMap,cloudUV(p*1.9,1.)).r;
  float macro=texture2D(patternMap,cloudUV(p*.23,2.)).r;
  float value=smoothstep(.50,.70,b*.56+n*.24+macro*.20);
  // Keep a gap in the cloud field along the sun's azimuth for the ordinary lesson.
  float l=length(p.xz);
  vec3 from=vec3(p.x,p.y-heightKm,p.z);
  float t=dot(from,solarDir);
  float miss=length(from-solarDir*t);
  float localOpening=(1.-smoothstep(22.,55.,l))*(1.-smoothstep(1.,3.,heightKm));
  float solarOpening=(1.-smoothstep(1.6,5.5,miss))*smoothstep(0.,12.,t)*(1.-smoothstep(28.,40.,heightKm));
  value*=1.-max(localOpening,solarOpening*.998);
  return mix(value,.95,cloudCover);
}
vec4 cloudIntervals(vec3 ray){
  vec2 a=roots(heightKm,ray.y,9.),b=roots(heightKm,ray.y,3.);
  a.x=max(a.x,0.);a.y=min(a.y,seaDistance(ray));
  if(a.y<=a.x)return vec4(0.);
  if(b.y<=a.x||b.x>=a.y||b.y<=b.x)return vec4(a,0.,0.);
  return vec4(a.x,clamp(b.x,a.x,a.y),clamp(b.y,a.x,a.y),a.y);
}
vec3 cloudLight(vec3 p,float altitude,vec3 ray,float shadow){
  float sun=directAt(p,altitude);
  vec3 dayAmbient=mix(lin(vec3(.36,.32,.45)),lin(vec3(.61,.65,.72)),smoothstep(8.,30.,heightKm));
  vec3 ambient=mix(lin(vec3(.105,.14,.22)),dayAmbient,.12+.88*sun);
  return ambient+vec3(1.,.71,.52)*(.23*phaseLight(ray)*shadow*sun);
}
vec4 simpleClouds(vec3 ray){
  if(cloudsOn<.5)return vec4(0.);
  vec4 spans=cloudIntervals(ray);
  vec3 col=vec3(0.);float tr=1.;
  for(int i=0;i<2;i++){
    vec2 range=i==0?spans.xy:spans.zw;
    float span=range.y-range.x;if(span<=0.)continue;
    for(int j=0;j<2;j++){
      float t=range.x+span*(float(j)+.5)*.5;
      vec3 p=positionAt(ray,t);float z=altitudeAt(ray,t);
      float window=smoothstep(3.,3.8,z)*(1.-smoothstep(8.2,9.,z));
      float d=cloudBroad(p)*window;
      float a=1.-exp(-mix(.72,1.9,cloudCover)*d*min(span*.5,mix(7.,28.,cloudCover)));
      vec3 light=cloudLight(p,z,ray,1.-.72*d);
      col+=tr*a*light;tr*=1.-a;
    }
  }
  return vec4(col,1.-tr);
}
`
export const volumeFragment=`
varying vec2 screenUv;
`+worldCommon+`
uniform highp sampler3D noise3d;
uniform int viewSteps, lightSteps;
float densityAt(vec3 p,float z){
  float w=smoothstep(3.,3.8,z)*(1.-smoothstep(8.2,9.,z));
  float d=cloudBroad(p);
  float n=texture(noise3d,vec3((p.xz+vec2(visualTime*.018,0.))*.043,z*.13)).r;
  return w*max(0.,d-.22*(1.-n))*(.62+.38*n);
}
float zForPoint(vec3 p){
  float c=p.x*p.x+p.z*p.z+p.y*(2.*R+p.y);
  return max(0.,c/(sqrt(max(0.,R*R+c))+R));
}
float lightAt(vec3 p){
  float depth=0.;
  for(int i=0;i<3;i++){
    if(i>=lightSteps)break;
    vec3 q=p+solarDir*(.8+2.1*float(i));depth+=densityAt(q,zForPoint(q))*2.1;
  }
  return exp(-depth*.9);
}
void main(){
  vec3 ray=rayFor(screenUv);
  vec4 spans=cloudIntervals(ray);
  vec3 c=vec3(0.);float tr=1.;
  for(int j=0;j<2;j++){
    vec2 range=j==0?spans.xy:spans.zw;
    if(range.y<=range.x)continue;
    float cursor=range.x;
    for(int i=0;i<16;i++){
      if(i>=viewSteps||cursor>=range.y||tr<.03)break;
      float floorStep=(range.y-cursor)/float(max(1,viewSteps-i));
      float ds=min(range.y-cursor,max(.38,floorStep));
      float t=cursor+ds*.5;
      vec3 p=positionAt(ray,t);float z=altitudeAt(ray,t);
      float rho=densityAt(p,z);
      if(rho<.018){
        float wide=min(range.y-cursor,max(ds,1.15));
        float farT=cursor+wide*.5;
        vec3 trial=positionAt(ray,farT);float trialZ=altitudeAt(ray,farT);
        if(densityAt(trial,trialZ)<.018){ds=wide;rho=0.;}
      }
      float a=1.-exp(-max(0.,rho)*ds*1.30);
      if(a>.0001)c+=tr*a*cloudLight(p,z,ray,lightAt(p));
      tr*=1.-a;cursor+=ds;
    }
  }
  gl_FragColor=vec4(c,1.-tr);
}
`
export const compositeCommon=`
uniform sampler2D cloudMap;
uniform float volumeMix;
uniform vec2 cloudTexel;
vec4 cloudAt(vec2 uv,vec3 ray){
  if(cloudsOn<.5)return vec4(0.);
  if(volumeMix<=0.)return simpleClouds(ray);
  // Compare the depth classification at neighbouring low-res samples to avoid
  // bleeding opaque cloud across the planet boundary.
  vec2 p=uv/cloudTexel-.5,base=floor(p),f=fract(p);
  float ground=seaDistance(ray)<FAR?1.:0.;
  vec4 sum=vec4(0.);float total=0.;
  for(int iy=0;iy<2;iy++)for(int ix=0;ix<2;ix++){
    vec2 o=vec2(float(ix),float(iy)),q=(base+o+.5)*cloudTexel;
    q=clamp(q,cloudTexel*.5,1.-cloudTexel*.5);
    float g=seaDistance(rayFor(q))<FAR?1.:0.;
    float w=mix(1.-f.x,f.x,o.x)*mix(1.-f.y,f.y,o.y)*(1.-abs(ground-g));
    sum+=texture2D(cloudMap,q)*w;total+=w;
  }
  vec4 volume=total>.001?sum/total:simpleClouds(ray);
  return volumeMix>=1.?volume:mix(simpleClouds(ray),volume,volumeMix);
}
`
export const worldFragment=`
varying vec2 screenUv;
`+worldCommon+compositeCommon+`
uniform sampler2D localMap, farMap;
uniform float glitterOn, nightOn, curvatureOn;
vec3 groundMap(vec2 p){
  vec3 a=texture2D(localMap,clamp(p/640.+.5,0.,1.)).rgb;
  vec3 b=texture2D(farMap,clamp(p/6400.+.5,0.,1.)).rgb;
  float k=smoothstep(220.,310.,max(abs(p.x),abs(p.y)));
  return mix(a,b,k);
}
float terrainLight(vec3 n){return .075+.925*sqrt(max(0.,dot(n,solarDir)));}
vec3 earthColor(vec3 ray,float t,vec3 sky){
  vec3 p=positionAt(ray,t),n=normalAt(p),map=groundMap(p.xz);
  vec2 s=p.xz*1000.;
  float land=map.r;
  float variation=map.g;
  vec3 rock=mix(lin(vec3(.22,.34,.25)),lin(vec3(.51,.53,.34)),variation);
  vec3 ocean=mix(lin(vec3(.07,.16,.29)),lin(vec3(.17,.32,.43)),clamp(variation*.73+.17,0.,1.));
  float sunDot=dot(n,solarDir);
  float fresnel=pow(1.-abs(dot(n,-ray)),4.);
  ocean=mix(ocean,skyTint(reflect(ray,n))*.52,fresnel*.72);
  float nearFactor=1.-smoothstep(2.,8.,heightKm);
  float phaseA=dot(s,vec2(.91,.41))*2.*PI/7.+visualTime*1.2;
  float phaseB=dot(s,vec2(-.28,.96))*2.*PI/1.4-visualTime*1.8;
  float af=1.-smoothstep(.9,3.15,fwidth(phaseA));
  float bf=(1.-smoothstep(.9,3.15,fwidth(phaseB)))*step(1.5,qualityLevel);
  float wA=cos(phaseA)*af,wB=cos(phaseB)*bf;
  vec3 waterN=normalize(n+nearFactor*vec3(wA*.055+wB*.025,0.,wA*.026-wB*.02));
  ocean*=1.+nearFactor*.105*(wA+wB*.35);
  vec3 c=mix(ocean,rock,land)*terrainLight(n);
  if(sunDot>0.&&land<.999){
    vec3 halfRaw=solarDir-ray;
    if(dot(halfRaw,halfRaw)>.000001){
      vec3 H=normalize(halfRaw);
      float power=mix(160.,64.,smoothstep(.08,10.,t));
      float sharpness=pow(max(0.,dot(glitterOn>.5?waterN:n,H)),glitterOn>.5?power:230.);
      float weather=1.-cloudsOn*cloudBroad(p+solarDir*16.)*.55;
      float highlight=sharpness*(glitterOn>.5?2.6:1.35)*weather*(1.-land)*smoothstep(0.,.03,sunDot);
      c+=vec3(1.,.55,.19)*highlight;
    }
  }
  if(nightOn>.5)c+=vec3(1.,.68,.30)*map.b*smoothstep(.94,1.,land)*(1.-smoothstep(-.12,0.,sunDot))*5.4;
  if(perspectiveOn>.5){
    float tau=opticalDepth(ray,t);
    float T=exp(-tau*.44);
    c=mix(atmosphere(ray,tau),c,T);
  }
  return c;
}
void main(){
  vec3 ray=rayFor(screenUv),sky=skyColor(ray);
  float t=seaDistance(ray);
  vec3 c=t<FAR?earthColor(ray,t,sky):sky;
  // Geometric clipping of the actual disk by the horizon.
  float angle=acos(clamp(dot(ray,solarDir),-1.,1.));
  float delta=asin(clamp(ray.y,-1.,1.))+dipAt(geometricHeightKm);
  float aa=max(.00015,fwidth(angle));
  float disk=(1.-smoothstep(.004625-aa,.004625+aa,angle))*smoothstep(-aa,aa,delta);
  float skyValid=step(0.,delta);
  float haze=exp(-angle*angle/.003)*skyValid*(scatterOn>.5?1.:.35);
  c+=vec3(1.,.46,.13)*haze*.16*mix(.2,1.,smoothstep(-.09,.01,solarDir.y));
  c=mix(c,vec3(6.3,3.6,1.65),disk);
  vec4 cl=cloudAt(screenUv,ray);
  c=cl.rgb+(1.-cl.a)*c;
  gl_FragColor=vec4(max(vec3(0.),c)*exp2(exposure),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float d=(mod(floor(gl_FragCoord.x)*3.+floor(gl_FragCoord.y)*5.,8.)/7.-.5)/255.;
  gl_FragColor.rgb=clamp(gl_FragColor.rgb+vec3(d),0.,1.);
}
`
export const starVertex=`
varying vec4 starTint;
varying vec3 starRay;
attribute float radius;
attribute vec4 tint;
uniform float dpr;
void main(){
  starRay=normalize(position);
  gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*starRay,1.);
  gl_Position.z=gl_Position.w*.999999;
  gl_PointSize=clamp(radius*.58,.7,2.1)*dpr;
  starTint=tint;
}
`
export const starFragment=`
varying vec4 starTint;
varying vec3 starRay;
`+worldCommon+compositeCommon+`
uniform float reduced;
void main(){
  vec3 ray=normalize(starRay);
  if(seaDistance(ray)<FAR)discard;
  float y=dot(skyColor(ray),vec3(.2126,.7152,.0722));
  float shade=1.-smoothstep(.012,.085,y);
  float dx=distance(gl_PointCoord,vec2(.5));
  float stamp=1.-smoothstep(.16,.5,dx);
  float sun=smoothstep(.008,.09,acos(clamp(dot(ray,solarDir),-1.,1.)));
  float twinkle=1.+(1.-reduced)*(1.-smoothstep(75.,100.,heightKm))*.02*sin(visualTime*1.05+ray.x*234.);
  float tr=1.-cloudAt(gl_FragCoord.xy/viewportSize,ray).a;
  float a=smoothstep(32.,68.,heightKm)*shade*stamp*sun*twinkle*tr*starTint.a;
  if(a<.002)discard;
  gl_FragColor=vec4(starTint.rgb*exp2(exposure),a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`
