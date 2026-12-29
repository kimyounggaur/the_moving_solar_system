import { createCinematicPressure } from './quality-governor.js';
import * as THREE from 'three';
import { SHIP_LENGTH } from './flight.js';
import { sampleWarp, warpAU, warpGates, WARP_TIMES } from './warp-timeline.js';
import { createWarpVisuals } from './warp-visuals.js';
import { graphicsEnabled } from './graphics/config.js';
import { createSpeedBlur, warpBlurAmount } from './graphics/speed.js';

const smooth = t => THREE.MathUtils.smoothstep(t, 0, 1);

// A downgrade affects only the density of rays in the current shot. Camera
// tracks, arrival time and screen orientation stay fixed until the next start.
export function createWarpQuality() {
  let floor = 0, previous = null, simple = false, lowered = false;
  let pressure;
  return {
    begin(requestSimple) {
      simple = requestSimple || floor >= 1;
      previous = null;
      lowered = false;
      pressure = createCinematicPressure();
      return { simple, immediate: floor >= 2 };
    },
    frame(now) {
      if (previous !== null && now > previous && !lowered) {
        if (pressure(now - previous)) {
          lowered = true;
          floor = simple ? 2 : 1;
        }
      }
      previous = now;
      return lowered;
    },
    get floor() { return floor; },
  };
}

// One existing animation loop owns both the flight clock and this presentation.
// The only authoritative change of position is the controller's commit.
export function createWarpCinematic({ scene, renderer, shipView, flight, sun, audio, allowBlur=()=>false }) {
  const quality = createWarpQuality();
  const fx = createWarpVisuals();
  const blur=graphicsEnabled('speedBlur')?createSpeedBlur(renderer):null;
  const blurCenter=new THREE.Vector2(.5,.5);
  const blurDirection=new THREE.Vector3();
  fx.root.scale.setScalar(SHIP_LENGTH);
  scene.add(fx.root);
  const rig = shipView.ship;
  const attitude = new THREE.Quaternion(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const projection = new THREE.Vector3(), size = new THREE.Vector2();
  const originalLayers = new Map();
  let options = null, shot = null, current = null;
  let ui = null, display = null, drawnAt = null;
  // Keep one bounded measurement for on-device checks. No telemetry or timers.
  let stats = null;
  const abort = new AbortController();

  function setOptions(simple, replay) {
    const startAU = warpAU(flight.position.distanceTo(sun));
    const view = shipView.mode;
    const tier = quality.begin(simple);
    options = { view, ...tier, startAU, gates: view === 4 ? [] : warpGates(startAU),
      baseFov: shipView.activeCamera.fov, portrait: renderer.domElement.width / renderer.domElement.height < .8,
      lowStreaks: false, replay };
    return options;
  }
  function reset() {
    shot = current = ui = display = drawnAt = null;
    fx.clear();blur?.release();
  }
  function prepare(simple, reducedMotion) {
    reset();
    stats = null;
    const { immediate, view } = setOptions(simple, false);
    return { durationMs: 1000 * (view === 4 ? WARP_TIMES.freeArrival : WARP_TIMES.arrival),
      reducedMotion: immediate || reducedMotion };
  }
  function start(state) {
    if (!options || state.reducedMotion || state.skipped || shot) return;
    const direction = state.candidate.position.clone().sub(flight.position).normalize();
    const yaw = Math.atan2(-direction.x, -direction.z);
    shot = { phase: 'transit', target: state.candidate.position,
      turn: Math.atan2(Math.sin(yaw - flight.heading), Math.cos(yaw - flight.heading)),
      pitch: Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)) };
    audio.startWarp(options);
  }
  function arrive(state, now) {
    audio.stopWarp();
    if (state.reducedMotion || !options) return reset();
    shot = { phase: state.skipped ? 'skip' : 'arrival', start: now, transit: state.durationMs / 1000 };
    ui = { lookback: !state.skipped && options.view !== 4, view: options.view };
  }
  function replay(simple) {
    if (shipView.mode === 4 || quality.floor === 2) return;
    reset();
    setOptions(simple, true);
    shot = { phase: 'replay', start: null, transit: 0 };
  }
  function release() {
    if (shot && (shot.phase === 'arrival' || shot.phase === 'replay') && options.view !== 4) {
      if (!current || drawnAt === null) return reset();
      shot.phase = 'release';
      shot.start = drawnAt;
      ui = { ...ui, lookback: false, caption: false, showAU: false };
    }
  }
  window.addEventListener('pointerdown', release, { signal: abort.signal, capture: true });
  window.addEventListener('keydown', event => {
    if (!event.repeat && /^(Arrow|Digit[1-4]|Space|Shift|Key[WASD])/.test(event.code)) release();
  }, { signal: abort.signal, capture: true });
  function cancel(interrupted) {
    audio.stopWarp({ suspend: true });
    if (interrupted || !current || !shot) return reset();
    if (shot.phase === 'transit') Object.assign(shot, { phase: 'cancel', start: drawnAt });
  }
  function sample(now, state) {
    if (!shot) return null;
    if (shipView.mode !== options.view) { reset(); return null; }
    const { view, replay } = options;
    const phase = shot.phase;
    const transit = phase === 'transit', cancelling = phase === 'cancel';
    const releasing = phase === 'release', exiting = cancelling || releasing;
    const skip = phase === 'skip';
    if (shot.start === null) shot.start = now;
    const elapsed = (now - (shot.start ?? now)) / 1000;
    const t = exiting ? current.t : transit ? state.elapsedMs / 1000 : shot.transit + elapsed;
    if (transit) {
      options.lowStreaks = quality.frame(now);
      if (!stats) {
        stats = { frames: 0, elapsedMs: 0, slowFrames: 0, view, simple: options.simple,
          width: renderer.domElement.width, height: renderer.domElement.height };
      }
      if (drawnAt !== null && now - drawnAt > 50) stats.slowFrames++;
      stats.frames++;
      stats.elapsedMs = state.elapsedMs;
    }
    const s = exiting ? current.s : sampleWarp(t, options);
    const weight = exiting ? 1 - smooth(elapsed / .3) : 1;
    if ((exiting && elapsed >= .3 - 1e-9) || (skip ? elapsed >= .25 : !transit && !exiting && t >= s.end)) {
      reset();
      return null;
    }
    drawnAt = now;
    const aligning = transit || cancelling;
    if (aligning) {
      attitude.setFromEuler(euler.set(THREE.MathUtils.lerp(flight.pitch, shot.pitch, s.alignment),
        flight.heading + shot.turn * s.alignment, 0));
    } else attitude.copy(flight.quaternion);
    display = skip ? shipView.activeCamera : shipView.warpCamera(attitude, s, weight);
    if (cancelling) attitude.slerp(flight.quaternion, 1 - weight);
    let marker = null;
    if (transit && view === 1 && t < WARP_TIMES.align) {
      projection.copy(shot.target).applyMatrix4(display.matrixWorldInverse);
      // A target behind the eye belongs on the edge facing the turn.
      projection.z = Math.min(-.00001, projection.z);
      projection.applyMatrix4(display.projectionMatrix);
      marker = { x: projection.x, y: projection.y };
    }
    const lookback = !aligning && !skip && !releasing && view !== 4;
    ui = { marker, view, transit, lookback, label: s.label, au: s.au, gate: s.gate,
      showAU: !skip && !replay && view !== 4 && t >= WARP_TIMES.launch && t < 4.8,
      caption: lookback && (replay ? t >= 1.2 : t >= 4.8) };
    current = { t, s, weight, skip, veil: skip ? 1 - smooth(elapsed / .25) : s.veil * weight };
    return display;
  }
  function draw(now) {
    const { t, s, weight, skip, veil } = current;
    const view = display;
    if (skip) {
      fx.clear();
      renderer.render(scene, view);
      fx.drawVeil(renderer, veil);
      return;
    }
    renderer.getDrawingBufferSize(size);
    fx.root.position.copy(flight.position);
    fx.root.quaternion.copy(attitude);
    fx.update(t, s, { ...options, opacity: weight, viewportWidth: size.x, viewportHeight: size.y });
    const background = scene.background, auto = renderer.autoClear, mask = view.layers.mask;
    const autoReset = renderer.info.autoReset;
    rig.traverse(object => {
      originalLayers.set(object, object.layers.mask);
      object.layers.set(1);
    });
    try {
      if (autoReset) renderer.info.reset();
      renderer.info.autoReset = false;
      if (veil < 1) {
        let done=false;
        if(blur && !options.simple && !options.lowStreaks && options.view!==4 && allowBlur()){
          const amount=warpBlurAmount(t)*weight;
          blurDirection.set(0,0,-1).applyQuaternion(attitude).add(view.position).project(view);
          blurCenter.set(.5+.5*THREE.MathUtils.clamp(blurDirection.x,-.7,.7),.5+.5*THREE.MathUtils.clamp(blurDirection.y,-.7,.7));
          done=blur.draw(scene,view,amount,blurCenter);
        } else blur?.release();
        if(!done)renderer.render(scene, view);
      }
      fx.drawVeil(renderer, veil);
      renderer.autoClear = false;
      // Three clears a color background even with autoClear disabled.
      scene.background = null;
      renderer.clearDepth();
      view.layers.set(1);
      shipView.drawWarpShip(now, attitude, s, weight, () => renderer.render(scene, view));
    } finally {
      for (const [object, original] of originalLayers) object.layers.mask = original;
      originalLayers.clear();
      view.layers.mask = mask;
      scene.background = background;
      renderer.autoClear = auto;
      renderer.info.autoReset = autoReset;
    }
  }
  function debug() {
    return { ...fx.debug(), active: !!shot, lookback: !!ui?.lookback, simple: !!options?.simple,
      portrait: !!options?.portrait, lowStreaks: !!options?.lowStreaks, floor: quality.floor,
      timing: stats && { ...stats, fps: stats.elapsedMs ? 1000 * (stats.frames - 1) / stats.elapsedMs : null },
      phase: shot?.phase ?? null, time: current?.t ?? null, gate: ui?.gate?.name ?? null,
      au: ui?.au ?? null, fov: display?.fov ?? null };
  }
  return { prepare, start, arrive, cancel, replay, release, reset, sample, draw, debug,
    get active() { return !!shot; },
    get camera() { return display; },
    get hud() { return ui; },
    get immediate() { return quality.floor >= 2; },
    get shake() { return current && !current.skip ? current.s.shake * current.weight * 1.6 : 0; },
    dispose() { abort.abort(); audio.stopWarp(); reset(); fx.dispose(); },
  };
}
