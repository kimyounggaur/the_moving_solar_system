// One queue for cockpit prewarming and selected-body promotions. A hidden tab
// automatically suspends the frame callback, and ownership is checked again
// when it wakes. Failed prewarms never invalidate a working smaller texture.
export function createUploadQueue(renderer, nextFrame = requestAnimationFrame) {
  const pending = [];
  let scheduled = false;
  function schedule() {
    if (scheduled || !pending.length) return;
    scheduled = true;
    nextFrame(() => {
      scheduled = false;
      while (pending.length) {
        const { texture, valid, resolve } = pending.shift();
        if (!valid()) { resolve(false); continue; }
        try { renderer.initTexture(texture); resolve(true); }
        catch { resolve(false); }
        break;
      }
      schedule();
    });
  }
  return (texture, valid = () => true, urgent = false) => new Promise(resolve => {
    const item = { texture, valid, resolve };
    if (urgent) pending.unshift(item);
    else pending.push(item);
    schedule();
  });
}

function decorate(shader, slot, { old, weight }) {
  const name = 'preview' + slot[0].toUpperCase() + slot.slice(1);
  shader.uniforms[name] = old;
  shader.uniforms[name+'Weight'] = weight;
  let code = shader.fragmentShader;
  const mix = (a,b) => 'mix(' + a + ',' + b + ',' + name + 'Weight)';
  if (slot === 'map') {
    code = code.replace('#include <map_fragment>',
      'diffuseColor *= ' + mix('texture2D(previewMap, vMapUv)', 'texture2D(map, vMapUv)') + ';')
      .replace('jovBandColor(map, vMapUv)', mix('jovBandColor(previewMap, vMapUv)', 'jovBandColor(map, vMapUv)'));
  } else if (slot === 'night') {
    code = code.replace('texture2D(atlasNight, vMapUv)',
      mix('texture2D(previewNight, vMapUv)', 'texture2D(atlasNight, vMapUv)'));
  } else if (slot === 'alpha') {
    code = code.replace('#include <alphamap_fragment>', 'diffuseColor.a *= ' +
      mix('texture2D(previewAlpha, vAlphaMapUv).g', 'texture2D(alphaMap, vAlphaMapUv).g') + ';');
  }
  shader.fragmentShader = 'uniform sampler2D ' + name + ';\nuniform float ' + name + 'Weight;\n' + code;
}

// Preserve custom material hooks (Earth night lights, Jupiter band advection,
// solar activity). Two overlapping layers can finish at different instants.
export function createTextureBlends(invalidate, nextFrame = requestAnimationFrame, now = () => performance.now()) {
  const active = new Map();
  let scheduled = false;
  function finish(material) {
    const effect = active.get(material);
    if (!effect) return;
    for (const layer of effect.layers.values()) layer.old.value = null;
    material.onBeforeCompile = effect.compile;
    material.customProgramCacheKey = effect.key;
    material.needsUpdate = true;
    active.delete(material);
    invalidate();
  }
  function schedule() {
    if (scheduled || !active.size) return;
    scheduled = true;
    nextFrame(() => {
      scheduled = false;
      const time = now();
      for (const [material, effect] of active) {
        let complete = true;
        for (const layer of effect.layers.values()) {
          layer.weight.value = Math.min(1, (time - layer.start) / 300);
          if (layer.weight.value < 1) complete = false;
        }
        if (complete) finish(material);
      }
      invalidate();
      schedule();
    });
  }
  function begin(material, slot, previous) {
    if (!previous) return;
    let effect = active.get(material);
    if (!effect) {
      effect = { layers: new Map(), compile: material.onBeforeCompile, key: material.customProgramCacheKey };
      const prefix = effect.key.call(material);
      material.onBeforeCompile = function(shader, renderer) {
        effect.compile.call(this,shader,renderer);
        for (const [key, layer] of effect.layers) decorate(shader,key,layer);
      };
      material.customProgramCacheKey = () => prefix + '|preview-' + [...effect.layers.keys()].join('-');
      active.set(material,effect);
    }
    effect.layers.set(slot,{ old: { value: previous }, weight: { value: 0 }, start: now() });
    material.needsUpdate = true;
    schedule();
  }
  return { begin, finish, get active(){ return active.size > 0; } };
}
