import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Cache immutable downloads; each flight owns its separately parsed GPU assets.
const assetBytes = new Map();
const assetRoot = (import.meta.env?.BASE_URL ?? './') + 'assets/ship/lunar-surveyor/';
const decorationEnabled = import.meta.env?.VITE_LUNAR_SURVEYOR_ENABLED !== '0';
const MODE_ASSET = { 1: 'cockpit', 2: 'exterior-near', 3: 'exterior-far' };

function loadBytes(name) {
  let request = assetBytes.get(name);
  if (!request) {
    request = fetch(assetRoot + name + '.glb').then(response => {
      if (!response.ok) throw new Error('우주선 모델 요청 실패: ' + name);
      return response.arrayBuffer();
    });
    assetBytes.set(name, request);
    request.catch(() => {
      if (assetBytes.get(name) === request) assetBytes.delete(name);
    });
  }
  return request;
}

async function loadAsset(name) {
  return new GLTFLoader().parseAsync(await loadBytes(name), assetRoot);
}

// A small studio reflection map belongs only to vessel materials. It does not
// change the astronomical scene's light, exposure or terrain materials.
function vesselEnvironment() {
  const width = 128, height = 64;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const latitude = (0.5 - y / (height - 1)) * Math.PI;
    for (let x = 0; x < width; x++) {
      const longitude = x / width * 2 * Math.PI - Math.PI;
      const ceiling = Math.max(0, Math.sin(latitude)) ** 0.8;
      const key = Math.max(0, Math.cos(longitude - 0.5) * Math.cos(latitude - 0.75)) ** 12;
      const fill = Math.max(0, -Math.cos(longitude) * Math.cos(latitude)) ** 8;
      const offset = (y * width + x) * 4;
      data[offset] = Math.round(255 * Math.min(1, .12 + .28 * ceiling + .60 * key + .13 * fill));
      data[offset + 1] = Math.round(255 * Math.min(1, .15 + .29 * ceiling + .49 * key + .16 * fill));
      data[offset + 2] = Math.round(255 * Math.min(1, .18 + .32 * ceiling + .39 * key + .22 * fill));
      data[offset + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.name = 'Lunar Surveyor local reflections';
  texture.needsUpdate = true;
  return texture;
}

function configureMaterials(root, environment) {
  root.traverse(node => {
    if (!node.isMesh) return;
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!material?.isMeshStandardMaterial) continue;
      material.envMap = environment;
      material.envMapIntensity = 1.25;
      material.needsUpdate = true;
    }
  });
}

// Keep the authored albedo, depth and animation with a smaller diffuse shader.
// Releasing the displaced GPU resources prevents a hidden PBR copy accumulating.
function useEconomyMaterials(root, environment) {
  const replacements = new Map(), obsoleteTextures = new Set(), keptTextures = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    const convert = material => {
      if (!material?.isMeshStandardMaterial) {
        for (const value of Object.values(material ?? {})) {
          if (value?.isTexture) keptTextures.add(value);
        }
        return material;
      }
      if (!replacements.has(material)) {
        const lighter = new THREE.MeshLambertMaterial({
          name: material.name,
          color: material.color,
          map: material.map,
          alphaMap: material.alphaMap,
          emissive: material.color.clone().multiplyScalar(.22),
          emissiveMap: material.map,
          transparent: material.transparent,
          opacity: material.opacity,
          depthWrite: material.depthWrite,
          depthTest: material.depthTest,
          alphaTest: material.alphaTest,
          side: material.side,
          vertexColors: material.vertexColors,
          flatShading: material.flatShading,
          toneMapped: material.toneMapped,
          fog: material.fog,
        });
        replacements.set(material, lighter);
        for (const value of Object.values(material)) {
          if (value?.isTexture && value !== environment) obsoleteTextures.add(value);
        }
        for (const value of Object.values(lighter)) {
          if (value?.isTexture) keptTextures.add(value);
        }
      }
      return replacements.get(material);
    };
    node.material = Array.isArray(node.material) ? node.material.map(convert) : convert(node.material);
  });
  for (const material of replacements.keys()) material.dispose();
  const keptImages = new Set([...keptTextures].map(texture => texture.source?.data));
  const obsoleteImages = new Set();
  for (const texture of obsoleteTextures) {
    if (keptTextures.has(texture)) continue;
    const image = texture.source?.data;
    if (!keptImages.has(image) && typeof image?.close === 'function') obsoleteImages.add(image);
    texture.dispose();
  }
  for (const image of obsoleteImages) image.close();
}

function disposeModel(root, environment) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const images = new Set();
  root.removeFromParent();
  root.traverse(node => {
    if (!node.isMesh) return;
    if (node.geometry) geometries.add(node.geometry);
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      if (!material) continue;
      materials.add(material);
      for (const value of Object.values(material)) {
        if (value?.isTexture && value !== environment) textures.add(value);
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) {
    const image = texture.source?.data;
    if (typeof image?.close === 'function') images.add(image);
    texture.dispose();
  }
  for (const image of images) image.close();
}

function makeOpticalPod(gltf) {
  const hinge = gltf.scene.getObjectByName('CoverHinge');
  const blades = gltf.scene.getObjectByName('Shutter');
  const open = gltf.animations.find(clip => clip.name === 'OpticalOpen');
  const close = gltf.animations.find(clip => clip.name === 'OpticalClose');
  const shutter = gltf.animations.find(clip => clip.name === 'OpticalShutter');
  if (!hinge || !blades?.morphTargetInfluences || !open?.tracks[0] || !close?.tracks[0] || !shutter?.tracks[0]) {
    throw new Error('광학 포드의 덮개 또는 셔터 데이터를 찾지 못했어요.');
  }
  const openTrack = open.tracks[0];
  return {
    hinge, blades,
    closedPose: new THREE.Quaternion().fromArray(openTrack.values),
    openPose: new THREE.Quaternion().fromArray(openTrack.values, openTrack.values.length - 4),
    openTrack: openTrack.createInterpolant(),
    closeTrack: close.tracks[0].createInterpolant(),
    shutterTrack: shutter.tracks[0].createInterpolant(),
    openMs: open.duration * 1000,
    closeMs: close.duration * 1000,
    shutterMs: shutter.duration * 1000,
  };
}

/** Vessel-local decoration for either flight renderer. World camera and physics remain external. */
export function createLunarSurveyor({
  attitude, legacyModel, thrusters, reduceMotion = false, deferAssets = false,
  onChange = () => {}, assetLoader = loadAsset,
}) {
  const resources = new Map();
  const requests = new Map();
  const legacyVisibility = legacyModel.map(node => node.visible);
  const foreground = new THREE.Scene();
  // Match the authored normalized horizontal window at every viewport ratio.
  // On narrow and short screens push trim toward the top and bottom edges;
  // keep the central observing rectangle clear while retaining the side posts.
  const cockpitCamera = new THREE.PerspectiveCamera(50, 16 / 9, .03, 2);
  const viewport = new THREE.Vector4(0, 0, 1280, 720);
  const keyLight = new THREE.DirectionalLight(0xffeed3, 2);
  keyLight.position.set(-2, 4, 2);
  const fillLight = new THREE.DirectionalLight(0xb0caed, .75);
  fillLight.position.set(3, 1, 1);
  foreground.add(new THREE.AmbientLight(0xbec9dd, .65), keyLight, fillLight);

  let environment = null;
  let currentMode = 4, disposed = false, started = !deferAssets;
  let attached = null, renderFailed = false;
  let opticalActive = false, pod = null, hingeMotion = null, shutterStart = null;
  let materialQuality = 'full';
  let lastFrame = null, warmFrames = 0;
  const recentGaps = [];
  function resetFrameSample() {
    lastFrame = null;
    warmFrames = 0;
    recentGaps.length = 0;
  }
  const notify = () => { if (!disposed) onChange(); };
  const currentKey = () => MODE_ASSET[currentMode];

  function selectModel() {
    if (disposed) return;
    const wanted = currentMode === 2 || currentMode === 3
      ? resources.get(currentKey()) ?? null : null;
    if (attached !== wanted) {
      resetFrameSample();
      attached?.removeFromParent();
      attached = wanted ?? null;
      if (attached) attitude.add(attached);
    }
    legacyModel.forEach((node, i) => { node.visible = !attached && legacyVisibility[i]; });
    thrusters.setPortsVisible?.(!attached);
  }

  function applyHinge(now) {
    if (!pod || !hingeMotion) return;
    const t = THREE.MathUtils.clamp((now - hingeMotion.start) / hingeMotion.duration, 0, 1);
    if (hingeMotion.track) {
      pod.hinge.quaternion.fromArray(hingeMotion.track.evaluate(t * hingeMotion.duration / 1000));
    } else {
      const smooth = t * t * (3 - 2 * t);
      pod.hinge.quaternion.slerpQuaternions(hingeMotion.from, hingeMotion.to, smooth);
    }
    if (t === 1) {
      pod.hinge.quaternion.copy(hingeMotion.to);
      hingeMotion = null;
    }
  }

  function sampleQuality(now) {
    if (materialQuality === 'economy' || currentMode !== 2 || !attached ||
        typeof document !== 'undefined' && document.hidden) {
      resetFrameSample();
      return;
    }
    if (lastFrame === null) {
      lastFrame = now;
      return;
    }
    const gap = now - lastFrame;
    if (gap < 5) return; // Ignore incidental same-frame state updates.
    if (gap > 300) { // Ignore tab suspensions, pauses and single long I/O stalls.
      resetFrameSample();
      lastFrame = now;
      return;
    }
    lastFrame = now;
    if (warmFrames < 8) {
      warmFrames++;
      return;
    }
    recentGaps.push(gap);
    if (recentGaps.length > 12) recentGaps.shift();
    if (recentGaps.length === 12 && recentGaps.filter(value => value > 50).length >= 10) {
      // Once per vessel session. Do not oscillate between shader programs.
      useEconomyMaterials(attached, environment);
      materialQuality = 'economy';
      resetFrameSample();
      notify();
    }
  }

  function update(now) {
    if (disposed || !Number.isFinite(now)) return;
    sampleQuality(now);
    updateAnimations(now);
  }

  function updateAnimations(now) {
    if (!pod) return;
    applyHinge(now);
    if (shutterStart !== null) {
      const elapsed = THREE.MathUtils.clamp(now - shutterStart, 0, pod.shutterMs);
      if (elapsed >= pod.shutterMs) {
        pod.blades.morphTargetInfluences[0] = 0;
        shutterStart = null;
      } else pod.blades.morphTargetInfluences[0] = pod.shutterTrack.evaluate(elapsed / 1000)[0];
    }
  }

  async function buildAsset(name) {
    if (name !== 'exterior-near') return (await assetLoader(name)).scene;
    const results = await Promise.allSettled([
      assetLoader(name), assetLoader('optical-pod'),
    ]);
    const rejected = results.find(result => result.status === 'rejected');
    if (rejected) {
      for (const result of results) {
        if (result.status === 'fulfilled') disposeModel(result.value.scene, environment);
      }
      throw rejected.reason;
    }
    const [exterior, optics] = results.map(result => result.value);
    try {
      const socket = exterior.scene.getObjectByName('OpticalSocket');
      if (!socket) throw new Error('광학 포드의 장착점을 찾지 못했어요.');
      const opticalPod = makeOpticalPod(optics);
      socket.add(optics.scene);
      if (!disposed) {
        pod = opticalPod;
        pod.hinge.quaternion.copy(opticalActive ? pod.openPose : pod.closedPose);
      }
      return exterior.scene;
    } catch (error) {
      disposeModel(exterior.scene, environment);
      // Optics isn't attached until validation; dispose it separately if needed.
      if (!optics.scene.parent) disposeModel(optics.scene, environment);
      throw error;
    }
  }

  function requestMode(name = currentKey()) {
    if (!decorationEnabled || disposed || !started || typeof window === 'undefined' && assetLoader === loadAsset) return;
    if (!name || resources.has(name) || requests.has(name)) return;
    const request = buildAsset(name).then(root => {
      if (disposed) {
        disposeModel(root, environment);
        return;
      }
      environment ??= vesselEnvironment();
      configureMaterials(root, environment);
      resources.set(name, root);
      if (name === 'cockpit') {
        renderFailed = false;
        foreground.add(root);
      }
      selectModel();
      notify();
    }).catch(() => {
      // Keep the procedural hull and CSS frame usable even when a GLB fails.
      if (name === 'exterior-near') pod = null;
      if (!disposed) {
        selectModel();
        notify();
      }
    }).finally(() => requests.delete(name));
    requests.set(name, request);
  }

  function setMode(next) {
    if (disposed || ![1, 2, 3, 4].includes(next)) return;
    if (next === 1 && next !== currentMode) renderFailed = false;
    currentMode = next;
    selectModel();
    requestMode();
  }
  function startAssets() {
    if (disposed || started) return;
    started = true;
    requestMode();
  }
  function setOptical(active) {
    if (disposed || opticalActive === Boolean(active)) return;
    opticalActive = Boolean(active);
    if (pod) {
      const now = performance.now();
      updateAnimations(now);
      if (!opticalActive) {
        shutterStart = null;
        pod.blades.morphTargetInfluences[0] = 0;
      }
      const to = opticalActive ? pod.openPose : pod.closedPose;
      const from = pod.hinge.quaternion.clone();
      const duration = opticalActive ? pod.openMs : pod.closeMs;
      const track = from.angleTo(opticalActive ? pod.closedPose : pod.openPose) < .001
        ? (opticalActive ? pod.openTrack : pod.closeTrack) : null;
      if (reduceMotion || from.angleTo(to) < .001) {
        pod.hinge.quaternion.copy(to);
        hingeMotion = null;
      } else hingeMotion = { start: now, from, to, duration, track };
    }
    notify();
  }
  function shutter(now = performance.now()) {
    if (disposed || !opticalActive || !pod || reduceMotion || !Number.isFinite(now)) return;
    // A successful capture event restarts one short action; loading the model
    // or revisiting an observation never generates an action.
    shutterStart = now;
    notify();
  }

  function renderCockpit(renderer, shake = 0) {
    if (disposed || currentMode !== 1 || !resources.has('cockpit') || renderFailed) return false;
    if (renderer.getContext().isContextLost()) return false;
    const autoClear = renderer.autoClear;
    const autoReset = renderer.info.autoReset;
    const exposure = renderer.toneMappingExposure;
    try {
      renderer.autoClear = false;
      renderer.info.autoReset = false;
      renderer.toneMappingExposure = 1.12;
      renderer.getViewport?.(viewport);
      const ratio = viewport.z / Math.max(1, viewport.w);
      const portraitCrop = 1 + .30 * (1 - THREE.MathUtils.clamp((ratio - .40) / .70, 0, 1));
      const decorationCrop = Math.max(portraitCrop, viewport.w < 540 ? 1.18 : 1);
      if (cockpitCamera.zoom !== decorationCrop) {
        cockpitCamera.zoom = decorationCrop;
        cockpitCamera.aspect = 16 / 9 * decorationCrop;
        cockpitCamera.updateProjectionMatrix();
      }
      renderer.clearDepth();
      cockpitCamera.rotation.x = shake;
      renderer.render(foreground, cockpitCamera);
      return !renderer.getContext().isContextLost();
    } catch {
      renderFailed = !renderer.getContext().isContextLost();
      return false;
    } finally {
      cockpitCamera.rotation.x = 0;
      renderer.autoClear = autoClear;
      renderer.info.autoReset = autoReset;
      renderer.toneMappingExposure = exposure;
    }
  }

  return {
    setMode, startAssets, update, setOptical, shutter, renderCockpit,
    setSunLight(visibility, localDirection) {
      keyLight.intensity = 2 * THREE.MathUtils.clamp(visibility, 0, 1);
      if (localDirection?.lengthSq() > 0) keyLight.position.copy(localDirection).normalize().multiplyScalar(4);
      else keyLight.position.set(-2, 4, 2);
    },
    async requestExterior() {
      // Borrow the flight model without switching the pilot's view.
      requestMode('exterior-near');
      await requests.get('exterior-near');
      return resources.get('exterior-near');
    },
    get materialQuality() { return materialQuality; },
    get cockpitReady() { return !disposed && currentMode === 1 && resources.has('cockpit') && !renderFailed; },
    get decorationAnimating() { return currentMode === 2 && !!(hingeMotion || shutterStart !== null); },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const root of resources.values()) disposeModel(root, environment);
      resources.clear();
      environment?.dispose();
      pod = attached = hingeMotion = null;
      shutterStart = null;
      legacyModel.forEach((node, i) => { node.visible = legacyVisibility[i]; });
      thrusters.setPortsVisible?.(true);
    },
  };
}
