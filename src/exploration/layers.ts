import {
  AmbientLight, AnimationMixer, ArrowHelper, Box3, BufferAttribute, Color, DirectionalLight, Group, LoopOnce, Matrix4, Mesh, MeshBasicMaterial,
  Object3D, OrthographicCamera, Quaternion, RingGeometry, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace,
  Texture, TextureLoader, Vector3, Vector4, WebGLRenderTarget, DoubleSide, type AnimationClip, type Material, type WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Body, Feature, InstrumentId, Settings, WorldSample } from './types';
import { dipoleField, dropTime } from './instruments';
import { BODIES, INSTRUMENTS } from './catalog';
import { createEarthMagneticVisuals } from './earthMagneticVisuals';

const MODEL_DIR = '/exploration/models/';
const U = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const Z = new Vector3(0, 0, 1);
const TERRAIN_MODELS = new Set(['lunar_crater', 'venus_radar_terrain', 'io_hotspot_terrain', 'europa_ice_cutaway', 'enceladus_south_pole']);
const LANDMARKS: Record<string, string> = {
  crater: 'Target_CraterFloor', rim_a: 'Target_RimA', rim_b: 'Target_RimB',
  hotspot: 'Target_VolcanicHotspot', fissure: 'Target_IceSurface', hypothesis: 'Target_HypothesisFissure',
  plume: 'Target_TigerStripe_2', radar: 'RadarSample_16',
};

type LoadedModel = {
  root: Group;
  animations: AnimationClip[];
  mixer?: AnimationMixer;
  materials: Set<Material>;
  anchors: Map<string, Vector3>;
};

type Slot = { id: string; loaded?: LoadedModel };

function collectMaterials(root: Object3D): Set<Material> {
  const result = new Set<Material>();
  root.traverse(object => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) result.add(material);
  });
  return result;
}

function disposeModel(root: Object3D, materials = collectMaterials(root)) {
  const textures = new Set<Texture>();
  const geometries = new Set<Mesh['geometry']>();
  root.traverse(object => {
    if (object instanceof Mesh) geometries.add(object.geometry);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  root.removeFromParent();
}

// Optical close-ups blend the model patch back into the parent globe at the
// edges. Radar retains its deliberate cutaway silhouette and sample geometry.
function opticalTerrainMaterial(node: Mesh, model: LoadedModel) {
  if (node.userData.opticalTerrainMaterial) return node.userData.opticalTerrainMaterial as Material | Material[];
  const geometry = node.geometry;
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox!;
  const positions = geometry.getAttribute('position');
  const fade = new Float32Array(positions.count);
  const width = Math.max(.00001, bounds.max.x - bounds.min.x);
  const depth = Math.max(.00001, bounds.max.z - bounds.min.z);
  const falloff = (n: number) => {
    const t = Math.max(0, Math.min(1, (n - .65) / .35));
    return 1 - t * t * (3 - 2 * t);
  };
  for (let i = 0; i < positions.count; i++) {
    fade[i] = falloff(Math.abs((positions.getX(i) - bounds.min.x) / width * 2 - 1))
      * falloff(Math.abs((positions.getZ(i) - bounds.min.z) / depth * 2 - 1));
  }
  geometry.setAttribute('aTerrainFade', new BufferAttribute(fade, 1));
  const clone = (source: Material) => {
    const material = source.clone();
    material.transparent = true;
    material.depthWrite = false;
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <common>',
        '#include <common>\nattribute float aTerrainFade; varying float vTerrainFade;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTerrainFade=aTerrainFade;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>',
        '#include <common>\nvarying float vTerrainFade;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a*=vTerrainFade;');
    };
    material.customProgramCacheKey = () => 'optical-terrain-edge-v1';
    model.materials.add(material);
    return material;
  };
  node.userData.opticalTerrainMaterial = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material);
  return node.userData.opticalTerrainMaterial as Material | Material[];
}

function prepareModel(root: Group, animations: AnimationClip[]): LoadedModel {
  const materials = collectMaterials(root);
  for (const material of materials) {
    if (material.transparent) {
      material.depthWrite = false;
      material.forceSinglePass = true;
    }
  }
  root.updateMatrixWorld(true);
  const anchors = new Map<string, Vector3>();
  root.traverse(node => {
    if (/^(Target_|RadarSample_)/.test(node.name)) anchors.set(node.name, node.getWorldPosition(new Vector3()));
    if (node.name.endsWith('_Surface_reference')) node.visible = false;
  });
  return { root, animations, materials, anchors };
}

/** Build a field basis with +X anti-solar and +Y projected toward world north.
 * This keeps the diagram tied to celestial positions, independent of the camera.
 */
function windOrientation(target: Quaternion, direction: Vector3, north: Vector3, third: Vector3, basis: Matrix4) {
  north.copy(U).addScaledVector(direction, -direction.dot(U));
  if (north.lengthSq() < 1e-8) north.copy(Z).addScaledVector(direction, -direction.dot(Z));
  north.normalize();
  third.crossVectors(direction, north).normalize();
  return target.setFromRotationMatrix(basis.makeBasis(direction, north, third));
}

export function createLayers(scene: Scene, onChanged?: () => void, onHypothesis?: (playing: boolean) => void, reduced = false) {
  const group = new Group();
  group.name = 'exploration_observation_layers';
  scene.add(group);
  const loader = new GLTFLoader();
  const slots = new Map<string, Slot>();
  const wanted = new Set<string>();
  let disposed = false;
  let earthMagnetic: ReturnType<typeof createEarthMagneticVisuals> | undefined;

  function request(slotName: string, id: string): LoadedModel | undefined {
    wanted.add(slotName);
    let slot = slots.get(slotName);
    if (slot?.id === id) return slot.loaded;
    if (slot) release(slotName);
    slot = { id };
    slots.set(slotName, slot);
    const pending = slot;
    void loader.loadAsync(MODEL_DIR + id + '.glb').then(gltf => {
      if (disposed || slots.get(slotName) !== pending) {
        disposeModel(gltf.scene);
        return;
      }
      const loaded = prepareModel(gltf.scene, gltf.animations);
      loaded.root.visible = false;
      loaded.root.name = 'observation_' + id;
      group.add(loaded.root);
      pending.loaded = loaded;
      onChanged?.();
    }).catch(() => {
      // The appropriate procedural overlay remains available when a model fails.
      // Do not retry during every animation frame.
    });
    return undefined;
  }

  function release(slotName: string) {
    const slot = slots.get(slotName);
    slots.delete(slotName);
    if (slot?.loaded) {
      slot.loaded.mixer?.stopAllAction();
      slot.loaded.mixer?.uncacheRoot(slot.loaded.root);
      disposeModel(slot.loaded.root, slot.loaded.materials);
    }
  }

  const center = new Vector3();
  const ship = new Vector3();
  const sun = new Vector3();
  const outward = new Vector3();
  const normal = new Vector3();
  const hotNormal = new Vector3();
  const north = new Vector3();
  const third = new Vector3();
  const point = new Vector3();
  const offset = new Vector3();
  const ray = new Vector3();
  const tangent = new Vector3();
  const bodyRotation = new Quaternion();
  const orientation = new Quaternion();
  const fieldRotation = new Quaternion();
  const basis = new Matrix4();

  let previousTime: number | undefined;
  let replayQueued = false;
  let replayElapsed: number | null = null;
  let replayKey: string | null = null;
  let replayNotified = false;
  let gravityContext: { key: string; duration: number; height: number } | null = null;
  let gravityRun: { key: string; started: number; duration: number } | null = null;
  function notifyReplay(playing: boolean) {
    if (replayNotified === playing) return;
    replayNotified = playing;
    onHypothesis?.(playing);
  }

  const heatUniforms = {
    uCenter: { value: new Vector3() }, uSun: { value: new Vector3(1, 0, 0) },
    uHot: { value: new Vector3(1, 0, 0) }, uHot2: { value: new Vector3(1, 0, 0) },
    uLocalized: { value: 0 }, uCold: { value: .1 }, uWarm: { value: .9 },
    uLut: { value: null as Texture | null }, uHasLut: { value: 0 },
  };
  let thermalLut: Texture | null = null;
  let lutRequested = false;
  const heat = new ShaderMaterial({
    uniforms: heatUniforms,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vWorld;
      void main() {
        vec4 p = modelMatrix * vec4(position,1.0);
        vWorld=p.xyz;
        gl_Position=projectionMatrix * viewMatrix * p;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uCenter,uSun,uHot,uHot2;
      uniform float uLocalized,uCold,uWarm,uHasLut;
      uniform sampler2D uLut;
      varying vec3 vWorld;
      vec3 fallback(float t) {
        vec3 c0=vec3(.017,.028,.17),c1=vec3(.15,.035,.42),c2=vec3(.78,.07,.22),c3=vec3(1.,.45,.06),c4=vec3(1.,.94,.68);
        if(t<.25) return mix(c0,c1,t*4.);
        if(t<.5) return mix(c1,c2,(t-.25)*4.);
        if(t<.75) return mix(c2,c3,(t-.5)*4.);
        return mix(c3,c4,(t-.75)*4.);
      }
      void main(){
        vec3 n=normalize(vWorld-uCenter);
        float heating=smoothstep(-.07,.9,dot(n,uSun));
        float localized=exp((min(max(dot(n,uHot),dot(n,uHot2)),1.)-1.)/.009);
        float value=mix(uCold,uWarm,mix(heating,localized,uLocalized));
        vec3 palette=uHasLut>.5?texture2D(uLut,vec2(clamp(value,0.,1.),.5)).rgb:fallback(value);

        #include <logdepthbuf_fragment>
        gl_FragColor=vec4(palette,1.);
        #include <colorspace_fragment>
      }
    `,
    side: DoubleSide,
    toneMapped: false,
  });
  const thermalShell = new Mesh(new SphereGeometry(1, 64, 40), heat);
  thermalShell.name = 'thermal_relative_signal_model';
  thermalShell.visible = false;
  group.add(thermalShell);

  const pulse = new Mesh(new RingGeometry(.78, 1, 64), new MeshBasicMaterial({
    color: 0xffbc58, side: DoubleSide, transparent: true, opacity: .8, depthWrite: false, toneMapped: false,
  }));
  pulse.name = 'radar_procedural_echo';
  pulse.visible = false;
  group.add(pulse);

  const aperture = new Mesh(new RingGeometry(.87, 1, 48), new MeshBasicMaterial({
    color: 0xb5eded, side: DoubleSide, transparent: true, opacity: .84, depthWrite: false, toneMapped: false,
  }));
  aperture.name = 'spectrometer_sample_aperture';
  aperture.visible = false;
  group.add(aperture);

  const localVector = new ArrowHelper(U, new Vector3(), 1, 0x75deff);
  localVector.name = 'magnetometer_local_direction';
  localVector.visible = false;
  group.add(localVector);
  const fieldSample = new Mesh(new SphereGeometry(1, 12, 8), new MeshBasicMaterial({color:0xffdf92, toneMapped:false, depthTest:false}));
  fieldSample.name='magnetometer_ship_sample';
  fieldSample.visible=false;
  fieldSample.renderOrder=100;
  group.add(fieldSample);

  function getNormal(feature: Feature | undefined, fallback = outward) {
    return feature ? normal.set(...feature.direction).applyQuaternion(bodyRotation).normalize() : normal.copy(fallback);
  }

  function pose(model: LoadedModel, position: Vector3, rotation: Quaternion, scale: number) {
    model.root.position.copy(position);
    model.root.quaternion.copy(rotation);
    model.root.scale.setScalar(scale);
    model.root.visible = true;
  }

  function resetReplay() {
    replayElapsed = null;
    replayQueued = false;
    notifyReplay(false);
    const loaded = slots.get('hypothesis')?.loaded;
    if (loaded) {
      loaded.mixer?.stopAllAction();
      loaded.root.visible = false;
    }
  }

  function updateHeat(body: Body, radius: number) {
    if (!lutRequested) {
      lutRequested = true;
      thermalLut = new TextureLoader().load('/exploration/textures/thermal_relative_lut.png', texture => {
        if (disposed) {
          texture.dispose();
          return;
        }
        heatUniforms.uLut.value = texture;
        heatUniforms.uHasLut.value = 1;
        onChanged?.();
      }, undefined, () => {});
      thermalLut.colorSpace = SRGBColorSpace;
    }
    heatUniforms.uCenter.value.copy(center);
    heatUniforms.uSun.value.copy(outward).negate();
    const localized = body.id === 'io' || body.id === 'enceladus';
    const base = body.id === 'venus' ? .95 : body.id === 'io' ? .22 : body.id === 'enceladus' ? .16 : body.id === 'moon' ? .18 : .10;
    const peak = body.id === 'venus' ? .95 : body.id === 'io' ? .78 : body.id === 'enceladus' ? .62 : body.id === 'moon' ? .72 : .92;
    const hotFeature = body.features.find(feature => feature.id === 'hotspot' || feature.id === 'fissure');
    const second = body.features.find(feature => feature.id === 'plume') ?? hotFeature;
    heatUniforms.uLocalized.value = localized ? 1 : 0;
    heatUniforms.uCold.value = base;
    heatUniforms.uWarm.value = peak;
    heatUniforms.uHot.value.copy(getNormal(hotFeature));
    heatUniforms.uHot2.value.copy(getNormal(second));
    thermalShell.position.copy(center);
    thermalShell.scale.setScalar(radius * 1.008);
    thermalShell.visible = true;
  }

  function update(body: Body, world: WorldSample, instrument: InstrumentId | null, settings: Settings, bodyMesh?: Object3D, effectTime = world.time, paused = false) {
    if (disposed) return;
    const delta = previousTime === undefined ? 0 : Math.max(0, effectTime - previousTime);
    previousTime = effectTime;
    const radius = Math.max(world.radius, .0001);

    wanted.clear();
    thermalShell.visible = pulse.visible = aperture.visible = localVector.visible = fieldSample.visible = false;
    for (const slot of slots.values()) if (slot.loaded) slot.loaded.root.visible = false;
    center.set(...world.center); ship.set(...world.ship); sun.set(...world.sun);
    outward.subVectors(center, sun);
    if (outward.lengthSq() < 1e-12) outward.subVectors(ship, sun);
    if (outward.lengthSq() < 1e-12) outward.set(1, 0, 0);
    outward.normalize();
    if (bodyMesh) bodyMesh.getWorldQuaternion(bodyRotation);
    else bodyRotation.identity();
    const feature = body.features.find(item => item.id === world.featureId);
    const supported = instrument !== null && body.instruments.includes(instrument);
    const close = world.surfaceDistance / radius <= 3.3;

    if (supported && instrument === 'thermal' && body.id !== 'sun' && close) updateHeat(body, radius);

    // Physical surface geometry is retained under the educational thermal or
    // local terrain visualization. The model is tied to a body-fixed target.
    if (supported && close && feature?.asset && TERRAIN_MODELS.has(feature.asset)
       && (instrument === 'radar' || (instrument === 'optical' && ['lunar_crater', 'io_hotspot_terrain'].includes(feature.asset)))) {
      const optical = instrument === 'optical';
      const terrain = request('terrain', feature.asset);
      if (terrain) {
        getNormal(feature);
        orientation.setFromUnitVectors(U, normal);
        const scale = radius * .12;
        point.copy(center).addScaledVector(normal, radius * 1.09);
        const landmark = body.id === 'io' && feature.id === 'control' ? 'Target_ControlSample'
          : body.id === 'enceladus' ? feature.id === 'control' ? 'Target_ColdControl' : 'Target_TigerStripe_2'
            : body.id === 'europa' && feature.id === 'radar' ? 'Target_IceSurface' : LANDMARKS[feature.id];
        const anchor = landmark && terrain.anchors.get(landmark);
        if (anchor) point.sub(offset.copy(anchor).multiplyScalar(scale).applyQuaternion(orientation));
        pose(terrain, point, orientation, scale);
        terrain.root.traverse(node => {
          if (node.name.startsWith('Conceptual_') || /(?:CutEdge|IceEdge|DeepIceIllustration)$/.test(node.name)) node.visible = !optical;
          if (node.name === 'ConfirmedPlume_IllustrativeParticles') node.visible = !slots.get('enceladus')?.loaded;
          if (node instanceof Mesh && /Surface$|Europa_FracturedIce|Io_SulfurRichSurface/.test(node.name)) {
            if (node.userData.explorationMaterial === undefined) node.userData.explorationMaterial = node.material;
            node.material = optical ? opticalTerrainMaterial(node, terrain) : node.userData.explorationMaterial;
          }
        });
      }
    }

    if (supported && (instrument === 'optical' || instrument === 'thermal') && body.id === 'sun' && close && feature?.tags.includes('solar_channel')) {
      const solar = request('solar_channel', 'solar_channel_comparison');
      if (solar) {
        const euv = feature.id === 'euv';
        const scale = radius * 1.015;
        point.copy(center).addScaledVector(offset.copy(X).applyQuaternion(bodyRotation), euv ? -1.32 * scale : 1.32 * scale);
        pose(solar, point, bodyRotation, scale);
        solar.root.traverse(node => {
          if (node.name.startsWith('sun_visible_model')) node.visible = !euv;
          if (node.name.startsWith('sun_euv_model') || node.name.startsWith('EUV_schematic_arc')) node.visible = euv;
        });
      }
    }

    const lessonActive = supported && instrument === 'magnetometer' && body.id === 'earth' && Boolean(world.earthLesson);
    if (lessonActive) {
      earthMagnetic ??= createEarthMagneticVisuals(group, reduced);
      earthMagnetic.update(world, settings.globalField, effectTime, paused);
    } else if (earthMagnetic) {
      earthMagnetic.dispose();
      earthMagnetic = undefined;
    }

    if (!lessonActive && supported && (instrument === 'magnetometer' || instrument === 'particle')
      && settings.globalField && (body.id === 'earth' || body.id === 'jupiter')) {
      const modelId = body.id === 'earth' ? 'earth_magnetosphere' : 'jupiter_magnetic_environment';
      const field = request('field', modelId);
      if (field) {
        windOrientation(fieldRotation, outward, north, third, basis);
        pose(field, center, fieldRotation, radius);
      }
    }
    if (!lessonActive && supported && instrument === 'magnetometer' && world.available) {
      ray.subVectors(ship, center);
      const field = dipoleField(body.id, [ray.x, ray.y, ray.z], radius);
      // The arrow's unit direction comes from the exact same calculation as
      // the numeric panel. Display length is deliberately independent of B.
      if (field) {
        tangent.set(...field.direction);
        localVector.position.copy(ship).addScaledVector(U, Math.max(.006, radius * .06));
        localVector.setDirection(tangent.normalize());
        // The global diagram shares the same live sampling point and direction.
        // The bright marker remains legible against the schematic field curves.
        if(settings.globalField) {
          fieldSample.position.copy(ship);
          fieldSample.scale.setScalar(radius*.15);
          fieldSample.visible=true;
        }
        const length = Math.max(.024, radius * (settings.globalField ? .75 : .32));
        localVector.setLength(length, length * .24, length * .14);
        localVector.visible = true;
      }
    }
    if (supported && instrument === 'particle' && world.available) {
      // Wind scene coordinates are attached to the sampling location. Moving
      // only the camera cannot change this data or the field direction.
      const stream = request('particles', 'solar_wind_flow');
      if (stream) {
        ray.subVectors(ship, sun);
        if (ray.lengthSq() < 1e-12) ray.copy(outward);
        ray.normalize();
        windOrientation(fieldRotation, ray, north, third, basis);
        const scale = Math.max(radius * .16, .018);
        point.copy(ship).addScaledVector(ray, scale * (1.25 + .35 * Math.sin(world.time * 1.7)));
        pose(stream, point, fieldRotation, scale);
        stream.root.traverse(node => {
          if (node.name.startsWith('Magnetic_field_spiral')) node.visible = settings.globalField;
          if (node.name.startsWith('Solar_wind_')) {
            node.position.x = .24 * Math.sin(world.time * (node.name.includes('faint') ? 1.2 : 2.0));
          }
        });
      }
    }

    if (supported && instrument === 'radar' && !body.gaseous && world.aimed && world.visible && world.available) {
      getNormal(feature);
      point.copy(center).addScaledVector(normal, radius * (feature?.asset && TERRAIN_MODELS.has(feature.asset) ? 1.09 : 1.012));
      ray.subVectors(ship, point);
      const distance = ray.length();
      if (distance > .0001) {
        ray.divideScalar(distance);
        const phase = (world.time % 1.2) / 1.2;
        const returning = phase >= .5;
        const along = returning ? (phase - .5) * 2 : 1 - phase * 2;
        const diagram = request('radar_echo', 'radar_echo_visual');
        if (diagram) {
          orientation.setFromUnitVectors(U, ray);
          pose(diagram, point, orientation, radius * .14);
          diagram.root.scale.y = distance / 2.32;
          const activeIndex = Math.min(2, Math.floor(phase * 6) % 3);
          diagram.root.traverse(node => {
            if (node === diagram.root) return;
            if (node.name.startsWith('TransmitPulse.')) node.visible = !returning && node.name.endsWith('0' + activeIndex);
            else if (node.name.startsWith('ReturnPulse.')) node.visible = returning && node.name.endsWith('0' + (2 - activeIndex));
            else if (node.name.startsWith('Surface.hit_point')) node.visible = true;
            else if (node instanceof Mesh) node.visible = false;
          });
        } else {
          pulse.visible = true;
          pulse.position.copy(point).addScaledVector(ray, along * distance);
          pulse.quaternion.setFromUnitVectors(Z, ray);
          pulse.scale.setScalar(radius * (.09 + .05 * (1 - along)));
          pulse.material.color.set(returning ? 0x4adff7 : 0xffbc58);
        }
      }
    }

    if (supported && instrument === 'spectrometer' && world.aimed && world.visible && close) {
      getNormal(feature);
      aperture.position.copy(center).addScaledVector(normal, radius * 1.012);
      aperture.quaternion.setFromUnitVectors(Z, normal);
      aperture.scale.setScalar(radius * .065);
      aperture.visible = true;
    }

    if (supported && instrument === 'optical' && feature?.id === 'ring_particle' && close) {
      normal.set(feature.direction[0], 0, feature.direction[2]).normalize();
      if (normal.lengthSq() < .0001) normal.copy(X);
      normal.applyQuaternion(bodyRotation);
      hotNormal.copy(U).applyQuaternion(bodyRotation);
      tangent.crossVectors(hotNormal, normal).normalize();
      const modelIds = ['water_ice_chunk', 'rocky_fragment', 'fine_dust_cluster'];
      for (let i = 0; i < modelIds.length; i++) {
        const ice = request('ring_sample_' + i, modelIds[i]);
        if (!ice) continue;
        const scale = radius * [ .044, .028, .07 ][i];
        point.copy(center).addScaledVector(normal, radius * (1.65 + (i - 1) * .055))
          .addScaledVector(hotNormal, radius * (.08 + i * .012))
          .addScaledVector(tangent, radius * (i - 1) * .11);
        orientation.setFromAxisAngle(hotNormal, world.time * .12 + i * 1.5).multiply(bodyRotation);
        pose(ice, point, orientation, scale);
      }
    }

    if (supported && instrument === 'gravity' && close && feature?.id === 'gravity' && body.gm && body.physicalRadius) {
      const key = body.id + ':' + settings.height;
      const duration = dropTime(body.gm, body.physicalRadius, settings.height);
      if (duration !== null) {
        if (gravityContext?.key !== key) gravityRun = null;
        gravityContext = { key, duration, height: settings.height };
      }
      const rig = request('gravity', 'gravity_drop_rig');
      if (rig) {
        getNormal(feature);
        orientation.setFromUnitVectors(U, normal);
        point.copy(center).addScaledVector(normal, radius * 1.027);
        pose(rig, point, orientation, radius * .082);
        const mass = rig.root.getObjectByName('TestMass.animate_position');
        if (mass) {
          const run = gravityRun?.key === key ? gravityRun : null;
          const timeFraction = run ? Math.min(1, Math.max(0, (effectTime - run.started) / run.duration)) : 0;
          // A constant-g short drop from rest: h(t)/h0=1-(t/T)^2.
          // Physical time T is the exact same SI calculation as the result.
          mass.position.y = .74 + 1.07 * Math.min(1, Math.max(0, settings.height / 5)) * (1 - timeFraction * timeFraction);
        }
      }
    } else {
      gravityContext = null;
      gravityRun = null;
    }

    if (supported && body.id === 'enceladus' && close && (instrument === 'optical' || instrument === 'thermal')) {
      const plume = request('enceladus', 'enceladus_plume');
      if (plume) {
        getNormal(body.features.find(item => item.id === 'plume'));
        orientation.setFromUnitVectors(U, normal);
        point.copy(center).addScaledVector(normal, radius * 1.005);
        pose(plume, point, orientation, radius * .115);
        plume.root.scale.y *= 1 + .035 * Math.sin(world.time * 2.1);
      }
    }

    const replayAllowed = supported && body.id === 'europa' && instrument === 'optical' && settings.hypothesis && close;
    if (replayAllowed) {
      const key = world.featureId ?? '';
      if (replayKey !== null && replayKey !== key) resetReplay();
      replayKey = key;
      const plume = request('hypothesis', 'europa_hypothesis_plume');
      if (plume && (replayQueued || replayElapsed !== null)) {
        const starting = replayQueued;
        if (starting) {
          replayQueued = false;
          replayElapsed = 0;
          notifyReplay(true);
          if (plume.animations[0]) {
            plume.mixer ??= new AnimationMixer(plume.root);
            plume.mixer.stopAllAction();
            plume.mixer.clipAction(plume.animations[0]).reset().setLoop(LoopOnce, 1).play();
          }
        }
        const step = starting ? 0 : delta;
        replayElapsed = Math.min(6, (replayElapsed ?? 0) + step);
        if (replayElapsed >= 6) resetReplay();
        else {
          getNormal(body.features.find(item => item.id === 'hypothesis'));
          orientation.setFromUnitVectors(U, normal);
          point.copy(center).addScaledVector(normal, radius * 1.007);
          pose(plume, point, orientation, radius * .19);
          plume.root.scale.y *= 1.7;
          plume.mixer?.update(step);
        }
      }
    } else {
      replayKey = null;
      resetReplay();
    }

    for (const key of slots.keys()) if (!wanted.has(key)) release(key);
  }

  function replayHypothesis() {
    // The current tool/target/setting is checked again on every update;
    // queued requests are discarded when the hypothesis context changes.
    if (!disposed) {
      replayQueued = true;
      onChanged?.();
    }
  }

  function startGravityExperiment(durationSeconds?: number) {
    if (disposed || !gravityContext) return;
    const duration = durationSeconds && Number.isFinite(durationSeconds) && durationSeconds > 0
      ? durationSeconds : gravityContext.duration;
    gravityRun = { key: gravityContext.key, started: previousTime ?? 0, duration };
    onChanged?.();
  }

  function cancelGravityExperiment() {
    gravityRun = null;
    onChanged?.();
  }

  function isAnimating() {
    return replayQueued || replayElapsed !== null ||
      Boolean(gravityRun && (previousTime ?? 0) - gravityRun.started < gravityRun.duration);
  }

  // Optional equipment viewer. The main renderer renders the selected GLB
  // into an offscreen RGBA texture only when the disclosure or angle changes.
  // A 2D canvas presents it in the panel, with the authored PNG as fallback.
  const previewScene = new Scene();
  const previewPivot = new Group();
  previewScene.add(previewPivot, new AmbientLight(0xb4cce5, 1.5));
  const previewKey = new DirectionalLight(0xffffff, 3.4);
  previewKey.position.set(-3, 5, 5);
  const previewRim = new DirectionalLight(0xffbd83, 2.0);
  previewRim.position.set(4, 2, -4);
  previewScene.add(previewKey, previewRim);
  const previewCamera = new OrthographicCamera(-1.14, 1.14, 1.14, -1.14, .02, 20);
  previewCamera.position.set(3, 2.1, 5);
  previewCamera.lookAt(0, 0, 0);
  previewCamera.updateProjectionMatrix();
  const equipmentIds = new Set([
    ...INSTRUMENTS.map(item => item.asset),
    ...BODIES.flatMap(body => body.features.flatMap(feature => feature.asset ? [feature.asset] : [])),
    'gravity_test_mass', 'observation_reticle',
  ]);
  const previewSize = 192;
  let previewSlot: Slot | undefined;
  let previewTarget: WebGLRenderTarget | undefined;
  let previewCanvas: HTMLCanvasElement | undefined;
  let previewHost: HTMLElement | null = null;
  let previewAngle = NaN;
  const previewPixels = new Uint8Array(previewSize * previewSize * 4);
  const flippedPixels = new Uint8ClampedArray(previewPixels.length);
  const viewport = new Vector4();
  const scissor = new Vector4();
  const clearColor = new Color();

  function previewChanged(event: Event) {
    if (event.target instanceof HTMLElement && event.target.closest('.inst-equipment')) onChanged?.();
  }

  function releaseInstrumentPreview() {
    const model = previewSlot?.loaded;
    previewSlot = undefined;
    if (model) disposeModel(model.root, model.materials);
    if (previewCanvas) previewCanvas.dataset.ready = 'false';
    previewCanvas = undefined;
    previewAngle = NaN;
    previewTarget?.dispose();
    previewTarget = undefined;
  }

  function requestInstrumentPreview(id: string) {
    if (previewSlot?.id === id) return;
    const last = previewSlot?.loaded;
    if (last) disposeModel(last.root, last.materials);
    if (previewCanvas) previewCanvas.dataset.ready = 'false';
    previewAngle = NaN;
    const pending: Slot = { id };
    previewSlot = pending;
    void loader.loadAsync(MODEL_DIR + id + '.glb').then(gltf => {
      if (disposed || previewSlot !== pending) {
        disposeModel(gltf.scene);
        return;
      }
      const model = prepareModel(gltf.scene, gltf.animations);
      model.root.traverse(node => { if (node.name.endsWith('_Surface_reference')) node.visible = true; });
      const bounds = new Box3().setFromObject(model.root);
      const extent = bounds.getSize(new Vector3());
      const origin = bounds.getCenter(new Vector3());
      model.root.position.copy(origin).negate();
      previewPivot.scale.setScalar(1.86 / Math.max(.001, extent.length()));
      previewPivot.add(model.root);
      pending.loaded = model;
      onChanged?.();
    }).catch(() => {});
  }

  function renderInstrumentPreview(renderer: WebGLRenderer) {
    if (disposed) return;
    if (!previewHost) {
      previewHost = renderer.domElement.closest<HTMLElement>('.exploration-screen');
      previewHost?.addEventListener('toggle', previewChanged, true);
      previewHost?.addEventListener('input', previewChanged, true);
      previewHost?.addEventListener('change', previewChanged, true);
    }
    const canvas = previewHost?.querySelector<HTMLCanvasElement>('details[open] canvas[data-instrument-preview]');
    const id = canvas?.dataset.instrumentPreview;
    if (!canvas || !id || !equipmentIds.has(id)) {
      if (previewSlot || previewCanvas) releaseInstrumentPreview();
      return;
    }
    if (previewCanvas !== canvas) {
      if (previewCanvas) previewCanvas.dataset.ready = 'false';
      previewCanvas = canvas;
      previewAngle = NaN;
    }
    requestInstrumentPreview(id);
    if (!previewSlot?.loaded) return;
    const angle = (Number(canvas.dataset.angle) || 0) * Math.PI / 180;
    if (previewAngle === angle && canvas.dataset.ready === 'true') return;
    if (!previewTarget) {
      previewTarget = new WebGLRenderTarget(previewSize, previewSize, { depthBuffer: true });
      previewTarget.texture.colorSpace = SRGBColorSpace;
    }
    const context = canvas.getContext('2d');
    if (!context) return;
    const oldTarget = renderer.getRenderTarget();
    renderer.getViewport(viewport); renderer.getScissor(scissor); renderer.getClearColor(clearColor);
    const oldScissor = renderer.getScissorTest();
    const oldAlpha = renderer.getClearAlpha(), exposure = renderer.toneMappingExposure;
    try {
      previewPivot.rotation.y = angle;
      renderer.setRenderTarget(previewTarget);
      renderer.setViewport(0, 0, previewSize, previewSize);
      renderer.setScissorTest(false);
      renderer.setClearColor(0x000000, 0);
      renderer.toneMappingExposure = 1.1;
      renderer.clear(true, true, true);
      renderer.render(previewScene, previewCamera);
      renderer.readRenderTargetPixels(previewTarget, 0, 0, previewSize, previewSize, previewPixels);
      for (let row = 0; row < previewSize; row++) {
        const start = row * previewSize * 4, end = start + previewSize * 4;
        flippedPixels.set(previewPixels.subarray(start, end), (previewSize - row - 1) * previewSize * 4);
      }
      context.putImageData(new ImageData(flippedPixels, previewSize, previewSize), 0, 0);
      canvas.dataset.ready = 'true';
      previewAngle = angle;
    } catch {
      canvas.dataset.ready = 'false';
    } finally {
      renderer.setRenderTarget(oldTarget);
      renderer.setViewport(viewport);
      renderer.setScissor(scissor);
      renderer.setScissorTest(oldScissor);
      renderer.setClearColor(clearColor, oldAlpha);
      renderer.toneMappingExposure = exposure;
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    resetReplay();
    for (const key of slots.keys()) release(key);
    thermalLut?.dispose();
    thermalShell.geometry.dispose();
    heat.dispose();
    pulse.geometry.dispose(); pulse.material.dispose();
    aperture.geometry.dispose(); aperture.material.dispose();
    localVector.dispose();
    fieldSample.geometry.dispose();fieldSample.material.dispose();
    earthMagnetic?.dispose();
    earthMagnetic = undefined;
    releaseInstrumentPreview();
    if (previewHost) {
      previewHost.removeEventListener('toggle', previewChanged, true);
      previewHost.removeEventListener('input', previewChanged, true);
      previewHost.removeEventListener('change', previewChanged, true);
    }
    group.removeFromParent();
  }

  return { update, replayHypothesis, cancelHypothesis: resetReplay, isHypothesisPlaying: () => replayQueued || replayElapsed !== null, renderInstrumentPreview, startGravityExperiment, cancelGravityExperiment, isAnimating, dispose };
}
