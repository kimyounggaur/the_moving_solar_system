import {describe,expect,it} from 'vitest';
import {BODY_BY_ID} from './catalog';
import {dipoleField,earthBoundary,earthInclination,earthMagneticSite,earthRelativePosition,magnetopauseRadius,traceEarthField} from './earthMagnetic';
import {availability,measure,particleRegion} from './instruments';
import type {EarthLessonWorld,Vec3,WorldSample} from './types';

const radius=BODY_BY_ID.earth.radius;
const add=(a:Vec3,b:Vec3):Vec3=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a:Vec3,b:Vec3):Vec3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const scale=(p:Vec3,s:number):Vec3=>[p[0]*s,p[1]*s,p[2]*s];
const norm=(p:Vec3)=>Math.hypot(...p);
const unit=(p:Vec3)=>scale(p,1/norm(p));
const dot=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const experiment:EarthLessonWorld={experiment:'inclination',trace:true,pressure:'normal',comparisonId:'lesson-1',noseRE:7,transitioning:false,moving:false};
function sample(site:string|null,p:Vec3,lesson:EarthLessonWorld=experiment,center:Vec3=[4,1,2]):WorldSample {
  const ship=add(center,scale(p,radius));
  return {
    bodyId:'earth',featureId:site,ship,camera:ship,center,sun:add(center,[100,0,0]),
    surfaceDistance:(norm(p)-1)*radius,radius,time:1,aimed:true,visible:true,mode:1,
    region:'day',available:true,earthLesson:lesson,
  };
}

describe('Earth classroom inclination model',()=>{
  const equator=earthMagneticSite('mag_equator')!;
  const north=earthMagneticSite('mag_north')!;
  it('places same-height, same-meridian fixtures and yields the expected signed inclination and relative field',()=>{
    const a=earthInclination(equator)!,b=earthInclination(north)!;
    expect(a.radiusRE).toBeCloseTo(1.4,8);
    expect(b.radiusRE).toBeCloseTo(1.4,8);
    expect(a.magLatitudeDeg).toBeCloseTo(0,8);
    expect(b.magLatitudeDeg).toBeCloseTo(50,8);
    expect(a.magLongitudeDeg).toBeCloseTo(b.magLongitudeDeg!,8);
    expect(a.inclinationDeg).toBeCloseTo(0,8);
    expect(b.inclinationDeg).toBeCloseTo(67.2395,3);
    expect(norm(a.fieldRelative)).toBeCloseTo(.3644,4);
    expect(norm(b.fieldRelative)).toBeCloseTo(.6055,4);
    const south=sub(scale(equator,2*Math.cos(50*Math.PI/180)),north);
    expect(earthInclination(south)?.inclinationDeg).toBeCloseTo(-67.2395,3);
  });
  it('is invariant to camera and Earth translation and captures original unrounded field and metadata',()=>{
    const world=sample('mag_north',north);
    const m=measure('magnetometer',world);
    const remote=sample('mag_north',north,experiment,[-11,0,20]);
    const alternate=measure('magnetometer',{...remote,camera:[500,20,-30],mode:4});
    expect(m.kind).toBe('education_model');
    expect(m.earthMagnetic?.experiment).toBe('inclination');
    expect(m.earthMagnetic?.siteId).toBe('mag_north');
    expect(m.earthMagnetic?.radiusRE).toBeCloseTo(1.4,8);
    expect(m.values.every((v,i)=>Math.abs((v??Infinity)-(alternate.values[i]??0))<1e-12)).toBe(true);
    expect(norm(sub(earthRelativePosition(remote)!,north))).toBeLessThan(1e-12);
    const departed=measure('magnetometer',sample('mag_north',scale(north,1.1)));
    expect(departed.earthMagnetic?.siteId).toBeNull();
  });
  it('stops invalid and out-of-range observations and handles polar vertical components',()=>{
    expect(earthInclination([1,0,0])).toBeNull();
    expect(earthInclination([NaN,0,0])).toBeNull();
    expect(earthInclination([4,0,0])).toBeNull();
    expect(earthRelativePosition({...sample(null,equator),radius:0})).toBeNull();
    const pole=scale(unit([.18,.98,-.07]),1.5);
    expect(earthInclination(pole)?.inclinationDeg).toBeCloseTo(90,8);
    expect(earthInclination(pole)?.magLongitudeDeg).toBeNull();
    const moving=sample('mag_north',north,{...experiment,moving:true});
    expect(availability('magnetometer',moving).ok).toBe(false);
    expect(measure('magnetometer',moving).scenario).toBe('unavailable');
  });
  it.each([{p:equator},{p:north}])('traces both directions to the surface with a center tangent aligned to B',({p})=>{
    const trace=traceEarthField(p)!;
    expect(trace.backwardEnd).toBe('surface');
    expect(trace.forwardEnd).toBe('surface');
    expect(trace.points[trace.seedIndex]).toEqual(p);
    expect(trace.points.filter(v=>norm(sub(v,p))<1e-12)).toHaveLength(1);
    expect(norm(trace.points[0])).toBeCloseTo(1,8);
    expect(norm(trace.points.at(-1)!)).toBeCloseTo(1,8);
    const tangent=unit(sub(trace.points[trace.seedIndex+1],trace.points[trace.seedIndex-1]));
    expect(dot(tangent,dipoleField('earth',p,1)!.direction)).toBeGreaterThan(Math.cos(2*Math.PI/180));
    expect(trace.points.length).toBeLessThanOrEqual(1025);
    expect(trace.points.every(v=>norm(v)>=1-1e-12&&norm(v)<=4+1e-12)).toBe(true);
    // Away from endpoints, the dipole's analytic L-shell is constant.
    const shell=(v:Vec3)=>{const local=earthInclination(v)!;return local.radiusRE/Math.cos(local.magLatitudeDeg*Math.PI/180)**2;};
    const l=shell(p);
    expect(trace.points.slice(1,-1).every(v=>Math.abs(shell(v)-l)<.002)).toBe(true);
  });
  it('clips a line at the outer classroom range without closing it falsely',()=>{
    const polar=scale(unit([.18,.98,-.07]),2);
    const trace=traceEarthField(polar)!;
    expect(trace.backwardEnd).toBe('limit');
    expect(trace.forwardEnd).toBe('surface');
    expect(norm(trace.points[0])).toBeCloseTo(4,8);
    expect(norm(trace.points.at(-1)!)).toBeCloseTo(1,8);
    expect(traceEarthField([4,0,0])).toBeNull();
  });
});

describe('fixed pressure comparison',()=>{
  it('checks compressed and intermediate boundaries from the shared formula in four Sun directions',()=>{
    for(const sun of [[1,0,0],[-1,0,0],[0,1,0],[.4,.3,.8]] as Vec3[]) {
      const p=earthMagneticSite('mag_pressure',sun)!;
      expect(norm(p)).toBeCloseTo(6.5,8);
      expect(earthBoundary(p,sun,7)?.boundaryRegion).toBe('inside');
      expect(earthBoundary(p,sun,6)?.boundaryRegion).toBe('outside');
      expect(earthBoundary(p,sun,6.5)?.boundaryRegion).toBe('edge');
      expect(earthBoundary(p,sun,7)?.deltaRE).toBeCloseTo(.5,8);
      expect(earthBoundary(p,sun,6)?.deltaRE).toBeCloseTo(-.5,8);
    }
    expect(magnetopauseRadius('earth',-1,6)).toBe(25);
    expect(magnetopauseRadius('earth',1)).toBe(7);
    expect(magnetopauseRadius('jupiter',1,6)).toBe(30);
    expect(magnetopauseRadius('jupiter',-1,6)).toBe(80);
  });
  it('captures only settled pressure and never emits out-of-domain dipole data at the fixed point',()=>{
    const pressure={...experiment,experiment:'pressure' as const,trace:false,sunDirection:[1,0,0] as Vec3};
    const p=earthMagneticSite('mag_pressure',pressure.sunDirection)!;
    const normal=sample('mag_pressure',p,pressure);
    const high=sample('mag_pressure',p,{...pressure,pressure:'high',noseRE:6});
    const a=measure('magnetometer',normal),b=measure('magnetometer',high);
    expect(a.earthMagnetic).toMatchObject({experiment:'pressure',pressureLevel:'normal',boundaryRegion:'inside',comparisonId:'lesson-1'});
    expect(b.earthMagnetic).toMatchObject({experiment:'pressure',pressureLevel:'high',boundaryRegion:'outside',comparisonId:'lesson-1'});
    expect(a.scenario).toBe(b.scenario);
    expect(a.values[0]).toBeCloseTo(b.values[0]!,8);
    expect(a.values[1]).toBeCloseTo(7,8);
    expect(b.values[1]).toBeCloseTo(6,8);
    expect(earthInclination(p)).toBeNull();
    expect(particleRegion(normal)).toBe('inside');
    expect(particleRegion(high)).toBe('outside');
    expect(availability('magnetometer',{...high,earthLesson:{...pressure,pressure:'high',noseRE:6.5,transitioning:true}}).ok).toBe(false);
    expect(availability('magnetometer',sample('mag_pressure',[6.6,0,0],pressure)).ok).toBe(false);
  });
});
