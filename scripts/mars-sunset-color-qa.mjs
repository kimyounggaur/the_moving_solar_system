// Verify the CPU sample colors against the real WebGL sky shader.
// Node 22+ type stripping loads the pure model without a bundler. An external
// Playwright installation can be reused, as in exploration-browser-qa.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  directionAt, evaluateSky, SKY_SHADER_GLSL, sunAltitudeDeg, SUNSET_SAMPLE_AZIMUTH,
} from '../src/exploration/marsSunset.ts';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.QA_OUTPUT_DIR || 'docs/qa/mars-sunset';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

try {
  const page = await browser.newPage();
  const cases = [];
  for (const planet of ['mars', 'earth']) {
    for (const t of [0, .75, .875, 1]) {
      for (const slot of ['near', 'far']) {
        for (const da of [-.12, 0, .12]) {
          for (const dh of [-.12, 0, .12]) {
            const dir = directionAt(SUNSET_SAMPLE_AZIMUTH[slot] + da, sunAltitudeDeg(t) + dh);
            const rgb = evaluateSky(planet, dir, t).map(channel => Math.round(channel * 255));
            cases.push({ planet, t, dir, rgb });
          }
        }
      }
    }
  }
  const results = await page.evaluate(({ cases, shader }) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const gl = canvas.getContext('webgl2');
    if (!gl) throw new Error('WebGL2 unavailable');
    function compile(src, type) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    }
    const vertex = compile(`#version 300 es
      void main() {
        vec2 v = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
        gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0);
      }`, gl.VERTEX_SHADER);
    const fragment = compile(`#version 300 es
      precision highp float;
      uniform float uMars;
      uniform float uTime;
      uniform vec3 uDir;
      out vec4 fragColor;
      ${shader}
      void main() {
        fragColor = vec4(sunsetLinearToSRGB(evaluateSkyLinear(uMars, uDir, uTime)), 1.0);
      }`, gl.FRAGMENT_SHADER);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.disable(gl.DITHER);

    const uMars = gl.getUniformLocation(program, 'uMars');
    const uTime = gl.getUniformLocation(program, 'uTime');
    const uDir = gl.getUniformLocation(program, 'uDir');
    const maxDelta = [0, 0, 0];
    const failures = [];
    const rgb = new Uint8Array(4);
    for (const c of cases) {
      gl.uniform1f(uMars, c.planet === 'mars' ? 1 : 0);
      gl.uniform1f(uTime, c.t);
      gl.uniform3fv(uDir, c.dir);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgb);
      const delta = c.rgb.map((value, i) => Math.abs(value - rgb[i]));
      delta.forEach((value, i) => { maxDelta[i] = Math.max(maxDelta[i], value); });
      if (delta.some(value => value > 3)) failures.push({ ...c, gpu: [...rgb.slice(0, 3)], delta });
    }
    const extension = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = gl.getParameter(extension ? extension.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.deleteProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return { samples: cases.length, maxDelta, failures, renderer };
  }, { cases, shader: SKY_SHADER_GLSL });
  const report = {
    date: new Date().toISOString(),
    browser: browser.version(),
    test: 'CPU and WebGL shader 3x3 sky-ray samples at four sunset timeline points, both planets',
    tolerance: '3 sRGB8 units per channel',
    limitations: 'Isolated shader output, before terrain, disc, overlay and antialiasing; software GPU.',
    ...results,
  };
  await mkdir(output, { recursive: true });
  await writeFile(`${output}/color-parity.json`, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
  assert.equal(results.samples, 144);
  assert.deepEqual(results.failures, []);
} finally {
  await browser.close();
}
