import {
  ArrowHelper, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Group, Line,
  LineBasicMaterial, LineDashedMaterial, LineSegments, Points, ShaderMaterial, Vector3, type InterleavedBufferAttribute,
} from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';
import { earthBoundary, earthInclination, earthMagneticSite, earthRelativePosition, magnetopauseRadius, pressureNose, traceEarthField } from './earthMagnetic';
import type { EarthLessonWorld, Vec3, WorldSample } from './types';

const UP = new Vector3(0, 1, 0);
const FALLBACK = new Vector3(0, 0, 1);
const MAX_TRACE_POINTS = 1025;
const CONTOUR_POINTS = 193;
const WIND_LANES = 15;
const WIND_PER_LANE = 8;
const WIND_POINTS = WIND_LANES * WIND_PER_LANE * 2;
const MARKER_COLOR = new Color(0xffffff);
const DIP_COLOR = 0x9cecff;
const ACTIVE_COLOR = 0xc8f6ff;

function dynamicGeometry(capacity: number, alpha = false) {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage));
  if (alpha) geometry.setAttribute('color', new BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage));
  geometry.setDrawRange(0, 0);
  return geometry;
}

function writePoints(geometry: BufferGeometry, points: readonly Vec3[]) {
  const position = geometry.getAttribute('position');
  points.forEach((point, i) => position.setXYZ(i, ...point));
  position.needsUpdate = true;
  geometry.setDrawRange(0, points.length);
}

// A single point sprite marks the true sampling origin without scaling up the
// spacecraft or adding a world-space offset. Size stays legible in global and
// mobile views, and the diamond's silhouette survives monochrome display.
function sampleMarker(reduced: boolean) {
  const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
  const material = new ShaderMaterial({
    uniforms: { uSize: { value: 10 * (reduced ? 1 : Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 1.5)) }, uColor: { value: MARKER_COLOR } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uSize;
      void main(){
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
        gl_PointSize=uSize;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uColor;
      void main(){
        vec2 p=abs(gl_PointCoord-.5);
        float d=p.x+p.y;
        float alpha=1.-smoothstep(.38,.49,d);
        if(alpha<.02) discard;
        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(uColor,alpha);
        #include <colorspace_fragment>
      }
    `,
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
  });
  const marker = new Points(geometry, material);
  marker.renderOrder = 120;
  marker.frustumCulled = false;
  marker.name = 'earth_lesson_ship_sample';
  return marker;
}

// Native lines can be less than one CSS pixel on a high-DPI display. Reuse
// a fixed-capacity segment buffer to give the selected line and the front of
// the active boundary a screen-space emphasis without changing their points.
function wideEmphasis(name: string, capacity: number, color: number, linewidth: number) {
  const geometry = new LineSegmentsGeometry().setPositions(new Float32Array(capacity*6));
  const segmentStart = geometry.attributes.instanceStart as InterleavedBufferAttribute;
  const segmentEnd = geometry.attributes.instanceEnd as InterleavedBufferAttribute;
  segmentStart.data.setUsage(DynamicDrawUsage);
  geometry.instanceCount=0;
  const material = new LineMaterial({color, linewidth, depthWrite:false, toneMapped:false, alphaToCoverage:true});
  const line = new LineSegments2(geometry, material);
  line.name=name;
  line.frustumCulled=false;
  line.visible=false;
  let version=-1, start=-1, count=-1;
  function update(source: Line, frontOnly = false) {
    line.visible=source.visible;
    if(!line.visible) return;
    const sourcePosition=source.geometry.getAttribute('position');
    const nextVersion='version' in sourcePosition ? sourcePosition.version : sourcePosition.data.version;
    const range=source.geometry.drawRange;
    if(nextVersion===version && start===range.start && count===range.count) return;
    version=nextVersion; start=range.start; count=range.count;
    let used=0;
    for(let i=start; i<start+count-1; i++) {
      if(frontOnly && (sourcePosition.getX(i)<-5 || sourcePosition.getX(i+1)<-5)) continue;
      segmentStart.setXYZ(used, sourcePosition.getX(i),sourcePosition.getY(i),sourcePosition.getZ(i));
      segmentEnd.setXYZ(used++, sourcePosition.getX(i+1),sourcePosition.getY(i+1),sourcePosition.getZ(i+1));
    }
    geometry.instanceCount=used;
    segmentStart.data.needsUpdate=true;
    line.visible=used>0;
  }
  return {line,update,dispose(){geometry.dispose();material.dispose();}};
}

function boundaryOutline(dashed = false) {
  const geometry = dynamicGeometry(CONTOUR_POINTS, true);
  // Dash distances are model radii, independent of frame rate and camera.
  const material = dashed ? new LineDashedMaterial({
    color: 0xb9c9d9, transparent: true, opacity: .52, vertexColors: true,
    dashSize: .25, gapSize: .18, depthWrite: false, toneMapped: false,
  }) : new LineBasicMaterial({
    color: ACTIVE_COLOR, transparent: true, opacity: .92, vertexColors: true, depthWrite: false, toneMapped: false,
  });
  if (dashed) geometry.setAttribute('lineDistance', new BufferAttribute(new Float32Array(CONTOUR_POINTS), 1).setUsage(DynamicDrawUsage));
  const line = new Line(geometry, material);
  line.frustumCulled = false;
  line.name = dashed ? 'earth_lesson_previous_boundary' : 'earth_lesson_current_boundary';
  return line;
}

/** The boundary is one central meridional contour from the same radial model
 * as the numeric inside/outside test. Both ends fade before the finite
 * display limit; the educational tail has no closed end cap. */
function writeBoundary(line: Line<BufferGeometry, LineBasicMaterial | LineDashedMaterial>, nose: number) {
  const geometry = line.geometry;
  const position = geometry.getAttribute('position');
  const color = geometry.getAttribute('color');
  const distances = geometry.getAttribute('lineDistance');
  let lastX = 0, lastY = 0, distance = 0;
  for (let i = 0; i < CONTOUR_POINTS; i++) {
    const angle = 2.39 * (2 * i / (CONTOUR_POINTS - 1) - 1);
    const cosine = Math.cos(angle);
    const radius = magnetopauseRadius('earth', cosine, nose);
    const x = radius * cosine, y = radius * Math.sin(angle);
    const fade = Math.max(0, Math.min(1, (x + 16) / 4));
    position.setXYZ(i, x, y, 0);
    color.setXYZW(i, 1, 1, 1, fade);
    if (i) distance += Math.hypot(x - lastX, y - lastY);
    if (distances) distances.setX(i, distance);
    lastX = x; lastY = y;
  }
  position.needsUpdate = color.needsUpdate = true;
  if (distances) distances.needsUpdate = true;
  geometry.setDrawRange(0, CONTOUR_POINTS);
}

function fieldGuideLines(group: Group, compact: boolean) {
  // The faint background is also a dipole trace, in the same world-fixed
  // magnetic frame as the detector. All guide seeds stay inside the 4 RE
  // educational near-field range.
  const eq = earthMagneticSite('mag_equator');
  if (!eq) return null;
  const equator = new Vector3(...eq).normalize();
  const northSite = earthMagneticSite('mag_north');
  if (!northSite) return null;
  const north = new Vector3(...northSite).normalize().addScaledVector(equator, -Math.cos(50 * Math.PI / 180)).normalize();
  const third = new Vector3().crossVectors(north, equator).normalize();
  const points: Vec3[] = [];
  const count = compact ? 4 : 8;
  for (let i = 0; i < count; i++) {
    const angle = 2 * Math.PI * i / count;
    const seed = equator.clone().multiplyScalar(Math.cos(angle)).addScaledVector(third, Math.sin(angle)).multiplyScalar(i % 2 === 0 ? 2.2 : 3.4);
    const trace = traceEarthField(seed.toArray() as Vec3);
    if (!trace) continue;
    for (let j=1; j<trace.points.length; j++) points.push(trace.points[j-1],trace.points[j]);
  }
  const geometry = dynamicGeometry(points.length);
  writePoints(geometry, points);
  const line = new LineSegments(geometry, new LineBasicMaterial({color: 0x529db5, transparent: true, opacity: .29, depthWrite: false, toneMapped:false}));
  line.name = 'earth_lesson_dipole_guide';
  group.add(line);
  return line;
}

export function createEarthMagneticVisuals(parent: Group, reduced = false) {
  const root = new Group();
  root.name = 'earth_magnetic_lesson';
  parent.add(root);
  const compact = reduced || (typeof window !== 'undefined' && window.innerWidth < 800);
  const center = new Vector3();
  const origin = new Vector3();
  const s = new Vector3();
  const y = new Vector3();
  const z = new Vector3();
  const marker = sampleMarker(reduced);
  root.add(marker);
  const local = new ArrowHelper(UP, new Vector3(), .45, DIP_COLOR, .1, .075);
  local.name = 'earth_lesson_local_direction';
  root.add(local);
  const traceGeometry = dynamicGeometry(MAX_TRACE_POINTS);
  const traceLine = new Line(traceGeometry, new LineBasicMaterial({ color: 0xc4f3ff, toneMapped: false }));
  traceLine.name = 'earth_lesson_selected_trace';
  traceLine.frustumCulled = false;
  root.add(traceLine);
  const selectedEmphasis=wideEmphasis('earth_lesson_selected_trace_emphasis',MAX_TRACE_POINTS-1,0xc4f3ff,2.15);
  root.add(selectedEmphasis.line);
  const directions = [new ArrowHelper(UP, new Vector3(), .18, ACTIVE_COLOR, .09, .05),new ArrowHelper(UP,new Vector3(),.18,ACTIVE_COLOR,.09,.05)];
  directions.forEach((arrow, i) => { arrow.name = `earth_lesson_field_direction_${i}`; root.add(arrow); });
  const pressure = new Group();
  pressure.name = 'earth_lesson_pressure_contour';
  root.add(pressure);
  const current = boundaryOutline(), previous = boundaryOutline(true);
  pressure.add(current, previous);
  const boundaryEmphasis=wideEmphasis('earth_lesson_current_boundary_emphasis',CONTOUR_POINTS-1,ACTIVE_COLOR,1.85);
  pressure.add(boundaryEmphasis.line);
  const windGeometry = dynamicGeometry(WIND_POINTS);
  const wind = new LineSegments(windGeometry, new LineBasicMaterial({color:0xfac476, transparent:true, opacity:.63, depthWrite:false, toneMapped:false}));
  wind.name = 'earth_lesson_solar_wind_stripes';
  wind.frustumCulled = false;
  pressure.add(wind);
  const guide = fieldGuideLines(root, compact);
  let trace: ReturnType<typeof traceEarthField> = null;
  let lastSample: Vec3 | null = null;
  let lastSite: string | null = null;
  let lastTraceAt = -Infinity;
  let traceStart = -Infinity;
  let traceVisible = false;
  let currentNose = NaN, previousNose = NaN;
  let windTime = NaN, windNose = NaN;
  let stoppedWind = 0;

  function hideLocal() {
    traceVisible = false;
    trace = null;
    lastSample = null;
    lastTraceAt = -Infinity;
    traceLine.visible = local.visible = selectedEmphasis.line.visible = false;
    directions.forEach(arrow => { arrow.visible = false; });
  }

  function drawTrace(world: WorldSample, lesson: EarthLessonWorld, p: Vec3, time: number, paused: boolean) {
    const valid = lesson.trace && origin.fromArray(p).length() > 1 && origin.length() < 4;
    if (!valid) { hideLocal(); return p; }
    if (!traceVisible) {
      traceStart = time;
      lastTraceAt = -Infinity;
    }
    traceVisible = true;
    const moved = !lastSample || origin.fromArray(p).distanceTo(temporary.fromArray(lastSample)) > .00015;
    if (lastSite !== world.featureId || !trace || (moved && time - lastTraceAt >= .1 - 1e-6)) {
      lastTraceAt = time;
      lastSite = world.featureId;
      lastSample = [...p] as Vec3;
      trace = traceEarthField(lastSample);
      if (trace) writePoints(traceGeometry, trace.points);
    }
    if (!trace || !lastSample) { traceLine.visible = false; return p; }
    const progress = reduced || paused ? 1 : Math.min(1, Math.max(0, (time - traceStart) / .6));
    const before = Math.floor(trace.seedIndex * progress);
    const after = Math.floor((trace.points.length - 1 - trace.seedIndex) * progress);
    traceGeometry.setDrawRange(trace.seedIndex - before, before + after + 1);
    traceLine.visible = before + after > 0;
    selectedEmphasis.update(traceLine);
    const ends = [trace.seedIndex - Math.floor(trace.seedIndex*.45), trace.seedIndex + Math.floor((trace.points.length-1-trace.seedIndex)*.45)];
    directions.forEach((arrow, i) => {
      const index = ends[i];
      arrow.visible = progress >= .58 && index > 0 && index < trace!.points.length - 1;
      if (!arrow.visible) return;
      const point = trace!.points[index];
      const field = earthInclination(point);
      if (!field) { arrow.visible = false; return; }
      arrow.position.fromArray(point);
      arrow.setDirection(origin.fromArray(field.direction));
    });
    return lastSample;
  }

  const temporary = new Vector3();
  const eye = new Vector3();
  const sight = new Vector3();
  function visibleSample(world: WorldSample, p: Vec3) {
    // Leave the marker visible over its own hull. Explicitly suppress it
    // where the Earth itself occludes the sample along the camera ray.
    eye.fromArray(world.camera).sub(center).divideScalar(world.radius);
    sight.fromArray(p).sub(eye);
    if (sight.lengthSq() < 1e-12) return true;
    const fraction = Math.max(0, Math.min(1, -eye.dot(sight)/sight.lengthSq()));
    return eye.addScaledVector(sight, fraction).lengthSq() >= .9999;
  }
  // The line and the marker share a cached sample. Their origin updates
  // together with the local detector arrow, independent of camera orientation.
  function updateLocal(world: WorldSample, lesson: EarthLessonWorld, p: Vec3, globalField: boolean, time: number, paused: boolean) {
    const field = earthInclination(p);
    if (!field || field.radiusRE >= 4) { marker.visible = false; hideLocal(); return; }
    const seed = drawTrace(world, lesson, p, time, paused);
    const measured = earthInclination(seed)!;
    local.visible = true;
    marker.visible = visibleSample(world,seed);
    marker.position.fromArray(seed);
    local.position.copy(marker.position);
    local.setDirection(origin.fromArray(measured.direction));
    const length = globalField ? .55 : .33;
    local.setLength(length, length * .28, length * .19);
  }

  function updateWind(nose: number, time: number, paused: boolean) {
    // Lines carry gold only outside the current boundary. They move from the
    // Sun towards Earth before deflection/entry, rather than along the field.
    if (!paused && !reduced) stoppedWind = time;
    const phase = reduced ? 0 : Math.floor(stoppedWind*20)/20;
    if (windTime === phase && windNose === nose) return;
    windTime = phase; windNose = nose;
    const positions = windGeometry.getAttribute('position');
    let offset = 0;
    const lanes = compact ? 9 : WIND_LANES;
    for (let lane=0; lane<lanes; lane++) {
      const height = (lane-(lanes-1)/2)*1.35;
      for (let slot=0; slot<WIND_PER_LANE; slot++) {
        const shift = ((phase*.85 + slot*1.13 + lane*.37) % 9 + 9) % 9;
        const x = 12.3 - shift, tip = x - .37;
        if (earthBoundary([x,height,0], [1,0,0], nose)?.boundaryRegion !== 'outside' ||
            earthBoundary([tip,height,0], [1,0,0], nose)?.boundaryRegion !== 'outside') continue;
        positions.setXYZ(offset++,x,height,.008);
        positions.setXYZ(offset++,tip,height,.008);
      }
    }
    positions.needsUpdate = true;
    windGeometry.setDrawRange(0, offset);
  }

  function updatePressure(world: WorldSample, lesson: EarthLessonWorld, p: Vec3, time: number, paused: boolean) {
    hideLocal();
    s.fromArray(lesson.sunDirection ?? [0,0,0]);
    if (s.lengthSq() < 1e-10) s.fromArray(world.sun).sub(center);
    if (s.lengthSq() < 1e-10) s.set(1,0,0);
    s.normalize();
    y.copy(UP).addScaledVector(s,-UP.dot(s));
    if (y.lengthSq()<1e-10) y.copy(FALLBACK).addScaledVector(s,-FALLBACK.dot(s));
    y.normalize();
    z.crossVectors(s,y).normalize();
    pressure.matrix.makeBasis(s,y,z);
    pressure.matrixAutoUpdate = false;
    pressure.matrixWorldNeedsUpdate = true;
    const nose = lesson.noseRE;
    if (currentNose !== nose) { currentNose = nose; writeBoundary(current,nose); }
    boundaryEmphasis.update(current,true);
    previous.visible = lesson.previousPressure !== undefined;
    if (lesson.previousPressure) {
      const pastNose = pressureNose(lesson.previousPressure);
      if (previousNose !== pastNose) { previousNose = pastNose; writeBoundary(previous,pastNose); }
    }
    updateWind(nose,time,paused);
    marker.visible = visibleSample(world,p);
    marker.position.fromArray(p);
  }

  function update(world: WorldSample, globalField: boolean, time: number, paused: boolean) {
    const lesson = world.earthLesson;
    const p = earthRelativePosition(world);
    root.visible = Boolean(lesson && p);
    if (!lesson || !p) return;
    center.fromArray(world.center);
    root.position.copy(center);
    root.scale.setScalar(world.radius);
    pressure.visible = lesson.experiment==='pressure';
    if (guide) guide.visible = pressure.visible || globalField;
    if (pressure.visible) updatePressure(world,lesson,p,time,paused);
    else updateLocal(world,lesson,p,globalField,time,paused);
    // The lesson root is translated/scaled with Earth; every geometry is in
    // dimensionless Earth-radius coordinates, including the exact seed point.
  }

  function dispose() {
    marker.geometry.dispose(); marker.material.dispose();
    local.dispose(); directions.forEach(arrow => arrow.dispose());
    traceGeometry.dispose(); traceLine.material.dispose();
    selectedEmphasis.dispose(); boundaryEmphasis.dispose();
    for (const line of [current,previous,wind,...(guide ? [guide] : [])]) { line.geometry.dispose(); line.material.dispose(); }
    root.removeFromParent();
  }
  return { update, dispose };
}
