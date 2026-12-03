import { describe, expect, it } from 'vitest';
import type { Vec3 } from './types';
import {
  JUPITER_IO_LONGITUDES, JUPITER_MAP_ID, JUPITER_MODEL_VERSION, JUPITER_PROBE, JUPITER_SCENARIO,
  JUPITER_SOURCE_IDS, JUPITER_SPOT_CORE_RADIUS, JUPITER_SPOT_PICK_RADIUS,
  classifyJupiterPick, isJupiterMagneticMeasurement, jupiterCandidates, jupiterField,
  jupiterFieldLine, jupiterFootprint, jupiterLonLatToVector, jupiterMoment, jupiterOval, jupiterOvalVectors,
  jupiterProbe, jupiterRecordId, makeJupiterMeasurement, measureJupiterFootprint,
  projectJupiterNorth, unprojectJupiterNorth, type JupiterPhase, type JupiterUV,
} from './jupiterMagnetic';

const closeVector = (p:readonly number[],q:readonly number[],digits=5) => {
  expect(p.length).toBe(q.length);
  p.forEach((v,i)=>expect(v).toBeCloseTo(q[i],digits));
};
const dot = (p:Vec3,q:Vec3)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];

function checkTangents(line:Vec3[],phaseDeg:number) {
  for(let i=1;i<line.length-1;i++){
    const previous=line[i-1],next=line[i+1],tangent:Vec3=[next[0]-previous[0],next[1]-previous[1],next[2]-previous[2]];
    const field=jupiterField(line[i],phaseDeg);
    expect(field).not.toBeNull();
    expect(Math.abs(dot(tangent,field!.direction)/Math.hypot(...tangent))).toBeGreaterThanOrEqual(.995);
  }
}

describe('Jupiter fixed-probe classroom',()=>{
  it('rotates the tilted moment in the specified right-handed frame',()=>{
    closeVector(jupiterMoment(0),[.17364818,.98480775,0]);
    closeVector(jupiterMoment(90),[0,.98480775,-.17364818]);
    closeVector(jupiterMoment(180),[-.17364818,.98480775,0]);
    expect(jupiterMoment(360)).toEqual(jupiterMoment(0));
    expect(jupiterMoment(-180)).toEqual(jupiterMoment(180));
    expect(Math.acos(jupiterMoment(65)[1])*180/Math.PI).toBeCloseTo(10,8);
  });

  it('matches both stable sample vectors and the equal relative strength, with one fixed point',()=>{
    const a=jupiterProbe(0),b=jupiterProbe(180);
    expect(a.position).toEqual([2,0,0]);
    expect(b.position).toEqual(a.position);
    closeVector(a.vector,[.043412,-.123101,0]);
    closeVector(b.vector,[-.043412,-.123101,0]);
    closeVector(a.direction,[.332579,-.943075,0]);
    closeVector(b.direction,[-.332579,-.943075,0]);
    expect(a.magnitude).toBeCloseTo(.130531,5);
    expect(b.magnitude).toBeCloseTo(a.magnitude,12);
    expect(b.angleFromStartDeg).toBeCloseTo(38.851,2);
    expect(jupiterProbe(90).magnitude).toBeCloseTo(.125,12);
    closeVector(jupiterProbe(90).vector,[0,-.123101,.021706]);
    expect(jupiterProbe(360)).toEqual(a);
  });

  it('rejects on-surface, interior and non-finite field requests',()=>{
    for(const position of [[0,0,0],[1,0,0],[0,.9,0],[NaN,0,3],[0,Infinity,0]] as Vec3[]){
      expect(jupiterField(position,0)).toBeNull();
    }
    expect(jupiterField(JUPITER_PROBE,NaN)).toBeNull();
    expect(jupiterFieldLine(JUPITER_PROBE,Infinity)).toEqual([]);
  });

  it('generates near-field paths on the same dipole with exact endpoints and probe samples',()=>{
    for(const angle of [0,90,180,250,360]){
      const line=jupiterFieldLine(JUPITER_PROBE,angle);
      expect(line).toHaveLength(129);
      expect(Math.hypot(...line[0])).toBeCloseTo(1,10);
      expect(Math.hypot(...line.at(-1)!)).toBeCloseTo(1,10);
      expect(line.some(p=>p===JUPITER_PROBE)).toBe(true);
      checkTangents(line,angle);
    }
  });
});

describe('Jupiter Io phases and fixed polar map',()=>{
  it.each([
    ['A',6.02184,24.0483,25.9306,57.3155,.58788,.28585],
    ['B',5.93195,24.2415,91.5976,68.0828,-.01222,.43817],
  ] as const)('matches phase %s design geometry',(phase,shell,colat,lon,lat,u,v)=>{
    const f=jupiterFootprint(phase);
    expect(f.shellL).toBeCloseTo(shell,5);
    expect(f.magneticColatitudeDeg).toBeCloseTo(colat,4);
    closeVector(f.lonLatDeg,[lon,lat],4);
    closeVector(f.uv,[u,v]);
    expect(f.ioLongitudeDeg).toBe(JUPITER_IO_LONGITUDES[phase]);
    expect(Math.hypot(...f.ioPosition)).toBeCloseTo(5.9,10);
    expect(Math.hypot(...f.footprint)).toBeCloseTo(1,10);
    expect(f.connection).toHaveLength(65);
    expect(f.connection[0]).toEqual(f.ioPosition);
    expect(f.connection[64]).toEqual(f.footprint);
    checkTangents(f.connection,0);
  });

  it('has stable A and B reprojections, original signs and an unchanged primary oval',()=>{
    const a=jupiterFootprint('A'),b=jupiterFootprint('B'),oval=jupiterOval();
    expect(jupiterFootprint('A')).toEqual(a);
    expect(a.uv[0]).toBeGreaterThan(0);
    expect(b.uv[0]).toBeLessThan(0);
    expect(Math.hypot(a.uv[0]-b.uv[0],a.uv[1]-b.uv[1])).toBeCloseTo(.619,3);
    expect(jupiterOval()).toEqual(oval);
    oval.forEach(uv=>expect(classifyJupiterPick('A',uv)).toBe('oval'));
    oval.forEach(uv=>expect(classifyJupiterPick('B',uv)).toBe('oval'));
  });

  it('round-trips the normalized projection, boundaries, north pole and longitude signs',()=>{
    expect(unprojectJupiterNorth([0,0])).toEqual([0,90]);
    closeVector(projectJupiterNorth([0,1,0])!,[0,0],10);
    const samples:JupiterUV[]=[[0,1],[1,0],[-1,0],[0,-1],[.24,.48],[-.34,-.10],[.45,-.11]];
    for(const uv of samples){
      const lonLat=unprojectJupiterNorth(uv)!;
      expect(lonLat[0]).toBeGreaterThanOrEqual(0);
      expect(lonLat[0]).toBeLessThan(360);
      closeVector(projectJupiterNorth(jupiterLonLatToVector(lonLat))!,uv,10);
    }
    expect(unprojectJupiterNorth([0,-1])).toEqual([270,40]);
    expect(unprojectJupiterNorth([.8,.8])).toBeNull();
    expect(unprojectJupiterNorth([NaN,0])).toBeNull();
    expect(projectJupiterNorth([0,-1,0])).toBeNull();
    expect(projectJupiterNorth([0,0,0])).toBeNull();
  });

  it('picks the correct spot, rejects stale pins and dark/outside clicks and prioritizes the actual oval',()=>{
    for(const phase of ['A','B'] as const){
      const f=jupiterFootprint(phase),other=jupiterFootprint(phase==='A'?'B':'A');
      expect(classifyJupiterPick(phase,f.uv)).toBe('spot');
      expect(classifyJupiterPick(phase,other.uv)).toBe('dark');
      expect(classifyJupiterPick(phase,[1.01,0])).toBe('outside');
      expect(classifyJupiterPick(phase,[0,-.8])).toBe('dark');
      const ovalUVs=jupiterOvalVectors(16.5).map(p=>projectJupiterNorth(p)!);
      const overlapping=ovalUVs.find(p=>{
        const distance=Math.hypot(p[0]-f.uv[0],p[1]-f.uv[1]);
        return distance>JUPITER_SPOT_CORE_RADIUS && distance<=JUPITER_SPOT_PICK_RADIUS;
      });
      expect(overlapping).toBeDefined();
      expect(classifyJupiterPick(phase,overlapping!)).toBe('oval');
    }
  });

  it('uses the same map picks for accessible candidates and leaves the answer name out',()=>{
    for(const phase of ['A','B'] as const){
      const candidates=jupiterCandidates(phase);
      expect(candidates).toHaveLength(3);
      expect(new Set(candidates.map(({id})=>id)).size).toBe(3);
      expect(candidates.map(({uv})=>classifyJupiterPick(phase,uv)).sort()).toEqual(['dark','oval','spot']);
      candidates.forEach(c=>expect(c.label).not.toMatch(/이오|발자국|정답/));
      expect(candidates.map(c=>c.uv[1])).toEqual(candidates.map(c=>c.uv[1]).sort((a,b)=>b-a));
    }
  });
});

describe('Jupiter measurement creation and versioned persistence',()=>{
  const a=jupiterFootprint('A');
  const b=jupiterFootprint('B');

  it('stores selected coordinates distinctly from the common model center and exact data contract',()=>{
    const selected:JupiterUV=[a.uv[0]+.08,a.uv[1]];
    const measurement=makeJupiterMeasurement('pair-1','A',selected,'pointer','webgl')!;
    expect(measurement).not.toBeNull();
    expect(measurement.scenario).toBe(JUPITER_SCENARIO);
    expect(measurement.kind).toBe('education_model');
    expect(measurement.quality).toBe('valid');
    expect(measurement.unit).toBe('°');
    expect(measurement.values).toEqual(unprojectJupiterNorth(selected));
    expect(measurement.sourceIds).toEqual(JUPITER_SOURCE_IDS);
    expect(measurement.jupiterMagnetic).toEqual({
      modelVersion:JUPITER_MODEL_VERSION,mapId:JUPITER_MAP_ID,channel:'uv-reconstruction',comparisonId:'pair-1',
      phaseId:'A',ioLongitudeDeg:35,targetLonLatDeg:a.lonLatDeg,selectedLonLatDeg:unprojectJupiterNorth(selected)!,
      inputMethod:'pointer',renderMode:'webgl',
    });
    expect(measurement.jupiterMagnetic.targetLonLatDeg).not.toEqual(measurement.jupiterMagnetic.selectedLonLatDeg);
    expect(measureJupiterFootprint(structuredClone(measurement.jupiterMagnetic))).toEqual(measurement);
    expect(jupiterRecordId('pair-1','A')).toBe('jupiter:pair-1:A');
  });

  it.each(['webgl','2d','text'] as const)('accepts identical candidate coordinates in %s',renderMode=>{
    const result=makeJupiterMeasurement('same','B',b.uv,'candidate',renderMode);
    expect(result?.values).toEqual(b.lonLatDeg);
    expect(result?.jupiterMagnetic.renderMode).toBe(renderMode);
    expect(isJupiterMagneticMeasurement(result?.jupiterMagnetic)).toBe(true);
  });

  it('rejects stale phase hits, noncandidate choices, invalid pairs and unsupported types',()=>{
    expect(makeJupiterMeasurement('pair','A',b.uv,'pointer','2d')).toBeNull();
    expect(makeJupiterMeasurement('pair','A',[a.uv[0]+.05,a.uv[1]],'candidate','2d')).toBeNull();
    expect(makeJupiterMeasurement('invalid:id','A',a.uv,'pointer','2d')).toBeNull();
    const valid=makeJupiterMeasurement('pair','A',a.uv,'pointer','2d')!.jupiterMagnetic;
    const invalid = [
      null, {}, { ...valid,modelVersion:'old' }, { ...valid,mapId:'old' },
      { ...valid,channel:'visible' }, { ...valid,phaseId:'B' },
      { ...valid,comparisonId:'' }, { ...valid,comparisonId:'bad:key' },
      { ...valid,ioLongitudeDeg:115 }, { ...valid,targetLonLatDeg:b.lonLatDeg },
      { ...valid,selectedLonLatDeg:[NaN,60] }, { ...valid,selectedLonLatDeg:[361,60] },
      { ...valid,selectedLonLatDeg:[0,20] }, { ...valid,selectedLonLatDeg:b.lonLatDeg },
      { ...valid,selectedLonLatDeg:[0,90,0] }, { ...valid,inputMethod:'automatic' }, { ...valid,renderMode:'unknown' },
    ];
    for(const data of invalid)expect(isJupiterMagneticMeasurement(data)).toBe(false);
    expect(isJupiterMagneticMeasurement(valid)).toBe(true);
    expect(isJupiterMagneticMeasurement({ ...valid,inputMethod:'candidate',selectedLonLatDeg:[26,57.3155] })).toBe(false);
  });
});
