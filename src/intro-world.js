// Intro B world layout and camera path: pure math, independent of the render loop.
// Units are Earth radii. THREE is injected so the same file runs in the page and in Node checks.
export function createCore(THREE) {
  const V3 = THREE.Vector3, Quaternion = THREE.Quaternion, Matrix4 = THREE.Matrix4;
  const DEG = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  const R_MOON = 0.2727;            // Moon radius / Earth radius
  const FOV0 = 50;                  // today's intro and the cockpit, degrees (vertical)
  const FOV_STACK = 62;             // phones: a wider lens so the sky above the title holds more

  // The layout below is authored against a 16:9 frame at 50 degrees. Screen points are
  // fractions of width and height from the top-left corner.
  const DESIGN = {
    sun: [0.63, 0.27], sunDistance: 60, sunRadius: 2.6,
    planePitch: 17, planeRoll: -5,
    earth: [0.52, 0.545],
    moon: [0.865, 0.845], moonR: 0.30,
    // Orbit sizes are squeezed, as in the game. Mars sits outside the camera's own distance from the Sun so it never sweeps through the foreground.
    orbits: { mercury: 0.31, venus: 0.51, earth: 1, mars: 1.6, jupiter: 2.45, saturn: 3.45, uranus: 4.35, neptune: 5.1 },
    radii: { mercury: 0.5, venus: 0.95, earth: 1, mars: 0.6, jupiter: 6, saturn: 5, uranus: 2.5, neptune: 2.4 },   // the game's size table
    periods: { mercury: 25, venus: 37.5, earth: 50, mars: 62.5, jupiter: 150, saturn: 200, uranus: 240, neptune: 275 }, // seconds per orbit at game speed
    targets: { mercury: [0.676, 0.300], venus: [0.572, 0.326], mars: [0.975, 0.168], jupiter: [0.80, 0.150], saturn: [0.47, 0.180], uranus: [0.56, 0.140], neptune: [0.385, 0.200] },
  };
  const OUTER = ['jupiter', 'saturn', 'uranus', 'neptune', 'mars'];   // the order in which the phone layout seats them

  const rayCam = (sx, sy, fov, aspect) => { const t = Math.tan(fov * DEG / 2); return new V3((2 * sx - 1) * t * aspect, (1 - 2 * sy) * t, -1).normalize(); };
  const screenOf = (dirCam, fov, aspect) => { const t = Math.tan(fov * DEG / 2); return [0.5 + (dirCam.x / -dirCam.z) / (2 * t * aspect), 0.5 - (dirCam.y / -dirCam.z) / (2 * t)]; };
  // Distance at which a sphere of radius R shows a silhouette of `frac` screen heights.
  const distanceFor = (R, frac, fov) => R / Math.sin(Math.atan(frac * 2 * Math.tan(fov * DEG / 2)));
  // Screen height (fraction from the top) <-> elevation above the lens axis, for points on the screen's vertical centre line.
  const elevOf = (y, fov) => Math.atan((0.5 - y) * 2 * Math.tan(fov * DEG / 2));
  const heightOf = (elev, fov) => 0.5 - Math.tan(elev) / (2 * Math.tan(fov * DEG / 2));

  /* ---------- monotone cubic through key values, flat at both ends ---------- */
  function track(keys) {
    const xs = keys.map(k => k[0]), ys = keys.map(k => k[1]), n = xs.length, h = [], d = [], m = new Array(n).fill(0);
    for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
    for (let i = 1; i < n - 1; i++) {
      if (d[i - 1] * d[i] <= 0) continue;
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
    return x => {
      if (x <= xs[0]) return ys[0];
      if (x >= xs[n - 1]) return ys[n - 1];
      let i = 0; while (x > xs[i + 1]) i++;
      const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
    };
  }

  /* ---------- the world ---------- */
  function buildWorld(design = DESIGN) {
    const aspect = 16 / 9, fov = FOV0;
    const ray = s => rayCam(s[0], s[1], fov, aspect);
    const S = ray(design.sun).multiplyScalar(design.sunDistance);
    const p = design.planePitch * DEG, r = design.planeRoll * DEG;
    const n = new V3(Math.sin(r) * Math.cos(p), Math.cos(r) * Math.cos(p), Math.sin(p)).normalize();
    const u = new V3(1, 0, 0).addScaledVector(n, -n.x).normalize();
    const v = new V3().crossVectors(n, u);
    const hit = s => { const d = ray(s); return d.multiplyScalar(S.dot(n) / d.dot(n)); };
    const at = (a, phi) => S.clone().addScaledVector(u, a * Math.cos(phi)).addScaledVector(v, a * Math.sin(phi));
    const E = hit(design.earth), relE = E.clone().sub(S), aE = relE.length();
    const M = ray(design.moon).multiplyScalar(distanceFor(R_MOON, design.moonR, fov));
    const planets = {};
    for (const key of Object.keys(design.orbits)) {
      const a = design.orbits[key] * aE;
      let phi;
      if (key === 'earth') phi = Math.atan2(relE.dot(v), relE.dot(u));
      else {                                      // the phase that lands nearest the authored screen point
        const target = design.targets[key];
        let best = Infinity;
        for (let i = 0; i < 2880; i++) {
          const f = i / 2880 * TAU, pos = at(a, f);
          if (pos.z > -0.5) continue;             // behind the reference camera
          const s = screenOf(pos.clone().normalize(), fov, aspect), dist = Math.hypot((s[0] - target[0]) * aspect, s[1] - target[1]);
          if (dist < best) { best = dist; phi = f; }
        }
      }
      planets[key] = { key, a, phi0: phi, R: design.radii[key], period: design.periods[key] };
    }
    const rollTheta = readOrient(new Quaternion(), S.clone().normalize(), n, fov, aspect).theta;   // screen angle of ecliptic north at the Sun
    return { S, n, u, v, E, M, aE, at, planets, sunRadius: design.sunRadius, design, rollTheta };
  }

  /* ---------- camera that frames the Sun and the Moon as asked, for any viewport ---------- */
  // `top` is where the title stack begins, in pixels from the top; only the phone layout needs it.
  function vistaParams(W, H, top) {
    const aspect = W / H, stack = W <= 700 && W < H;
    if (!stack) {
      const fov = clamp(2 * Math.atan(Math.tan(30 * DEG) / aspect) / DEG, FOV0, 62);
      return { stack, aspect, fov, sun: [0.63, 0.27], moon: [0.865, 0.845], moonR: 0.30 * Math.min(1, 0.62 * aspect), roll: -5 };
    }
    // Phone: the Moon is the ground. Its limb arcs just above the title stack, the Sun stands over it
    // and the Earth hangs beside the Sun, so everything that shines sits in the strip of sky the title leaves free.
    const fov = FOV_STACK;
    const hT = clamp((top ?? H - 436) / H, 0.24, 0.56);
    const alpha = clamp(Math.atan(1.02 * aspect), 24 * DEG, 34 * DEG);     // Moon's angular radius: a horizon about one screen-width across
    const horizon = hT - 0.045;                                            // top of the limb; it peaks over the left, where the title's words begin, so every line of text lies on the Moon
    const lift = clamp(9 + 50 * (hT - 0.34), 8.5, 18) * DEG;               // Sun above the top of the limb; taller screens give it more air
    const sunY = heightOf(elevOf(horizon, fov) + lift, fov);
    return { stack, aspect, fov, hT, horizon, alpha, sunY, sun: [0.66, sunY], moon: [0.40, heightOf(elevOf(horizon, fov) - alpha, fov)], rho: 1 / Math.sin(alpha), earthFloor: hT - 0.07 };
  }
  // Rotation taking camera-space e1 to world w1 while the part of wRef across w1 lands on screen angle theta.
  function orient(e1, theta, w1, wRef) {
    const t = new V3(Math.cos(theta), Math.sin(theta), 0);
    const e2 = t.addScaledVector(e1, -t.dot(e1)).normalize(), e3 = new V3().crossVectors(e1, e2);
    const w2 = wRef.clone().addScaledVector(w1, -wRef.dot(w1)).normalize(), w3 = new V3().crossVectors(w1, w2);
    const E = new Matrix4().makeBasis(e1, e2, e3).transpose();
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(w1, w2, w3).multiply(E));
  }
  // The inverse reading: where w1 sits on screen and at what screen angle wRef leaves it.
  function readOrient(quaternion, w1, wRef, fov, aspect) {
    const inv = quaternion.clone().invert();
    const e1 = w1.clone().applyQuaternion(inv);
    const e2 = wRef.clone().addScaledVector(w1, -wRef.dot(w1)).normalize().applyQuaternion(inv);
    const t = e2.addScaledVector(e1, -e2.z / e1.z);
    return { screen: screenOf(e1, fov, aspect), theta: Math.atan2(t.y, t.x) };
  }
  const thetaOf = (world, params) => params.theta ?? world.rollTheta - (params.roll - world.design.planeRoll) * DEG;
  // Keep the Sun on its authored screen spot from any nearby camera position.
  function aim(world, params, position) {
    return orient(rayCam(params.sun[0], params.sun[1], params.fov, params.aspect), thetaOf(world, params), world.S.clone().sub(position).normalize(), world.n);
  }
  function solveVista(world, params) {
    const { S, M, E, n } = world, { fov, aspect } = params;
    const eMoon = rayCam(params.moon[0], params.moon[1], fov, aspect);
    const dM = params.rho ? params.rho * R_MOON : distanceFor(R_MOON, params.moonR, fov);
    const settle = theta => {
      const eSun = rayCam(params.sun[0], params.sun[1], fov, aspect), C = new V3();
      let q = new Quaternion();
      for (let i = 0; i < 12; i++) {
        q = orient(eSun, theta, S.clone().sub(C).normalize(), n);
        C.copy(M).addScaledVector(eMoon.clone().applyQuaternion(q), -dM);
      }
      return { position: C, quaternion: q };
    };
    if (params.stack) {
      // Seat the Earth to the left of the Sun, as low as the title allows, by turning the view about the Sun.
      const sep = Math.acos(clamp(S.clone().sub(M).normalize().dot(E.clone().sub(M).normalize()), -1, 1));
      const earthR = Math.asin(1 / E.distanceTo(M)) / (2 * Math.tan(fov * DEG / 2));                  // in screen heights, near enough
      const drop = clamp(elevOf(params.sunY, fov) - elevOf(params.earthFloor - earthR, fov), 4 * DEG, 14 * DEG);
      const across = Math.sqrt(Math.max(sep * sep - drop * drop, 0));
      params.sun = [clamp(0.19 + Math.tan(across) / (2 * Math.tan(fov * DEG / 2) * aspect), 0.62, 0.76), params.sunY];
      const miss = theta => {
        const pose = settle(theta), s = screenOf(E.clone().sub(pose.position).normalize().applyQuaternion(pose.quaternion.clone().invert()), fov, aspect);
        return Math.abs(elevOf(params.sunY, fov) - elevOf(s[1], fov) - drop) + (s[0] < params.sun[0] ? 0 : 10);
      };
      let best = 0, least = Infinity;
      for (let i = 0; i < 360; i++) { const m = miss(i * DEG); if (m < least) { least = m; best = i * DEG; } }
      for (const step of [0.1, 0.01, 0.001]) for (let i = -10; i <= 10; i++) { const m = miss(best + i * step * DEG); if (m < least) { least = m; best += i * step * DEG; i = -11; } }
      params.theta = best; params.drop = drop;
    }
    const pose = settle(thetaOf(world, params));
    return { position: pose.position, quaternion: pose.quaternion, fov, aspect, params };
  }

  /* ---------- today's first frame, in the Moon's own frame (unit sphere, camera unrotated) ---------- */
  const LIT_RIM = new V3(-0.21, 0.24, 0.947).normalize();
  const LIGHT_M = new V3(-0.82, 0.48, -0.12).normalize();
  function startPose(W, H, panelRect = null) {
    const portrait = W < H, focal = H / (2 * Math.tan(FOV0 * DEG / 2));
    let ax = 0.67 * W, ay = (portrait ? 0.33 : 0.60) * H;
    // Preserve the original app's first-frame crater anchor, including large text.
    if (panelRect && ax > panelRect.left - 24 && ax < panelRect.right + 24 &&
        ay > panelRect.top - 24 && ay < panelRect.bottom + 24) {
      if (portrait) ay = Math.max(H * 0.10, panelRect.top - H * 0.08);
      else ax = Math.min(W * 0.91, panelRect.right + W * 0.05);
    }
    const radius = Math.min(W, 2.25 * H) * 0.88;
    const depth = Math.hypot(1, focal / radius);
    return new V3(LIT_RIM.x - (ax - W / 2) * (depth - LIT_RIM.z) / focal, LIT_RIM.y + (ay - H / 2) * (depth - LIT_RIM.z) / focal, depth);
  }

  /* ---------- key tables: time in seconds ---------- */
  const KEYS = {
    side: {                                       // title at the left, scene at the right: pull back from the crater until the system shows
      T: 8.0, sunrise: 3.25, dawn: 2.25,       // dawn: the Sun is safely behind the Moon from here, so its glow may show
      psi: [[0, null], [0.9, 93], [1.6, 68], [2.2, 39], [2.8, 31.5], [3.4, 31.5], [8, null]], // Sun to Moon-centre angle, degrees
      zeta: [[0, 0], [3.1, 0], [4.7, 0.56], [8, 1]],                                          // share of the swing about the Sun line
      rho: [[0, null], [1.4, 1.33], [2.3, 1.47], [2.9, 1.76], [3.3, 1.98], [4.7, 2.9], [8, null]], // Moon radii from its centre
      px: [[0, null], [2.3, 0.56], [3.3, 0.725], [5, 0.82], [8, null]],
      py: [[0, null], [2.3, 0.63], [3.3, 0.79], [5, 0.83], [8, null]],
      theta: [[0, null], [2.4, 128], [3.3, 121], [8, null]],                                  // screen angle from the Moon's centre to the Sun
      fov: [[0, FOV0], [3.0, FOV0], [8, null]],
    },
    // Phone: dive over the night side, lift the eyes to the horizon, then rise until the Sun clears it.
    // psiV is the Sun-to-Moon-centre angle of the finished view; the rise is timed against it.
    stack: (psiV, hT, rhoV) => {
      const far = a => 1 / Math.sin(a * DEG);                          // distance at which the limb stands `a` degrees from the Moon's centre
      return {
        T: 8.0, sunrise: 3.3, dawn: 2.4,
        psi: [[0, null], [1.1, 70], [1.7, psiV + 2], [2.3, psiV], [8, null]],
        zeta: [[0, 0], [2.2, 0.55], [3.4, 0.68], [4.5, 0.94], [8, 1]],
        rho: [[0, null], [1.1, 1.62], [1.8, far(psiV + 7.5)], [2.4, far(psiV + 6)], [3.3, far(psiV + 1.2)], [3.9, far(psiV - 3.6)], [5.2, mix(far(psiV - 3.6), rhoV, 0.74)], [8, null]],
        px: [[0, null], [2.1, 0.40], [8, null]],
        horizon: [[1.1, -0.30], [1.7, -0.08], [2.3, hT - 0.085], [3.3, hT - 0.07], [4.6, hT - 0.055]],   // top of the limb, fraction of the height
        theta: [[0, null], [2.1, 86], [3.3, 81], [8, null]],
        fov: [[0, FOV0], [0.9, FOV0], [2.1, FOV_STACK], [8, null]],
      };
    },
  };

  /* ---------- phone: seat the outer planets in the free strip of sky ---------- */
  // Their far arcs cross the screen as one thin band. The view turns with Jupiter, so Jupiter keeps its seat beside
  // the Sun for good; Mars overtakes along the band while Saturn, Uranus and Neptune slowly fall back along it.
  // Whoever finds no room waits just off-screen at the end it will drift in from.
  function seatPlanets(world, vista, W, H, top) {
    const { S, E } = world, aspect = W / H, inv = vista.quaternion.clone().invert(), focal = H / (2 * Math.tan(vista.fov * DEG / 2));
    const see = P => { const c = P.clone().sub(vista.position), d = c.length(); c.applyQuaternion(inv); const s = screenOf(c.clone().normalize(), vista.fov, aspect); return { x: s[0] * W, y: s[1] * H, front: c.z < 0, d }; };
    const sun = see(S), earth = see(E), sunPx = focal * world.sunRadius / sun.d, earthPx = focal / earth.d;
    const free = (x, y, r) => x > r + 6 && x < W - r - 6 && y > r + 22 && y < top - r - 12 && !(y - r < 62 && (x - r < 104 || x + r > W - 128));   // clear of the edges, the title and the two top buttons
    const placed = [{ x: sun.x, y: sun.y, r: 2.0 * sunPx }, { x: earth.x, y: earth.y, r: earthPx + 6 }], phases = {};   // r: room each one needs, name included
    OUTER.forEach((key, index) => {
      const p = world.planets[key], seats = [];
      let enter = null, leave = null;
      for (let i = 0; i < 1440; i++) {
        const phi = i / 1440 * TAU, s = see(world.at(p.a, phi));
        if (!s.front || s.d < sun.d) continue;                               // the far arc only
        const r = Math.max(3, focal * p.R / s.d) * (key === 'saturn' ? 2.3 : 1);
        if (s.x > -r && s.x < W + r && s.y > -r && s.y < H) { enter ??= phi; leave = phi; }   // phases grow in the direction of travel
        if (!free(s.x, s.y, r)) continue;
        const gap = Math.min(...placed.map(o => Math.hypot(s.x - o.x, s.y - o.y) - o.r - Math.max(r, 24)));
        if (gap < 14) continue;
        const sunDist = Math.hypot(s.x - sun.x, s.y - sun.y);
        seats.push({ phi, x: s.x, y: s.y, r, score: key === 'jupiter' ? -Math.abs(sunDist - 0.20 * focal) - (s.x < sun.x ? 0.08 * focal : 0)   // beside the Sun, on the side the band enters from
          : key === 'mars' ? -i : key === 'saturn' ? i                                            // Mars runs ahead, Saturn falls back: start each at the end that keeps it longest
          : Math.min(gap, 0.3 * focal) });                                                        // the small ones: wherever there is most room
      }
      if (seats.length) { const seat = seats.reduce((a, b) => (b.score > a.score ? b : a)); phases[key] = seat.phi; placed.push({ x: seat.x, y: seat.y, r: Math.max(seat.r, 24) }); }
      else phases[key] = key === 'mars' || key === 'jupiter' ? (enter ?? p.phi0) - 5 * DEG : (leave ?? p.phi0) + (1 + 3 * index) * DEG;
    });
    return phases;
  }

  /* ---------- the first-visit camera path for one viewport ---------- */
  function buildPath(world, W, H, top, panelRect = null) {
    const params = vistaParams(W, H, top), aspect = params.aspect, vista = solveVista(world, params);
    const { S, M, E } = world;
    const L = S.clone().sub(M).normalize();                          // Sun as seen from the Moon
    const dE = E.clone().sub(M).normalize();
    const g = dE.clone().addScaledVector(L, -dE.dot(L)).normalize(), hh = new V3().crossVectors(L, g);
    const dirOf = (psi, zeta) => L.clone().multiplyScalar(Math.cos(psi)).addScaledVector(g, Math.sin(psi) * Math.cos(zeta)).addScaledVector(hh, Math.sin(psi) * Math.sin(zeta));

    // Start: today's first frame. Its camera direction sits on the meridian through the Earth.
    const camM = startPose(W, H, panelRect), cHat = camM.clone().normalize();
    const alpha0 = Math.acos(clamp(cHat.dot(LIGHT_M), -1, 1)), psi0 = Math.PI - alpha0, rho0 = camM.length();
    const c0 = dirOf(psi0, 0).negate();                               // from the Moon toward the camera
    const Em = new Matrix4().makeBasis(LIGHT_M, cHat.clone().addScaledVector(LIGHT_M, -cHat.dot(LIGHT_M)).normalize(), new V3().crossVectors(LIGHT_M, cHat.clone().addScaledVector(LIGHT_M, -cHat.dot(LIGHT_M)).normalize())).transpose();
    const w2 = c0.clone().addScaledVector(L, -c0.dot(L)).normalize();
    const Q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(L, w2, new V3().crossVectors(L, w2)).multiply(Em)); // Moon frame to world
    const startPosition = M.clone().addScaledVector(camM.clone().applyQuaternion(Q), R_MOON);
    const a0 = M.clone().sub(startPosition).normalize();
    const start = readOrient(Q, a0, S.clone().sub(startPosition).normalize(), FOV0, aspect);

    // End: the vista.
    const aV = M.clone().sub(vista.position).normalize(), rhoV = M.distanceTo(vista.position) / R_MOON;
    const psiV = Math.acos(clamp(aV.dot(L), -1, 1)), zetaV = Math.atan2(aV.dot(hh), aV.dot(g));
    const end = readOrient(vista.quaternion, aV, S.clone().sub(vista.position).normalize(), vista.fov, aspect);
    // The start direction is exact only when measured from the camera, so read psi there too.
    const psiStart = Math.acos(clamp(a0.dot(L), -1, 1));

    const keys = params.stack ? KEYS.stack(psiV / DEG, params.hT, rhoV) : KEYS.side;
    const fill = (list, first, last, scale = 1) => list.map(([t, value], i) => [t, value === null ? (i === 0 ? first : last) : value * scale]);
    const rho = track(fill(keys.rho, rho0, rhoV)), fov = track(fill(keys.fov, FOV0, vista.fov));
    // On phones the limb's height on screen is what is authored; the Moon's centre follows from it.
    const py = keys.py ?? [[0, null], ...keys.horizon.map(([t, y]) => [t, heightOf(elevOf(y, fov(t)) - Math.asin(1 / rho(t)), fov(t))]), [keys.T, null]];
    const tr = {
      psi: track(fill(keys.psi, psiStart, psiV, DEG)),
      zeta: track(keys.zeta.map(([t, share]) => [t, share * zetaV])),
      rho, fov,
      px: track(fill(keys.px, start.screen[0], end.screen[0])),
      py: track(fill(py, start.screen[1], end.screen[1])),
      theta: track(fill(keys.theta, start.theta, end.theta, DEG)),
    };

    function sample(t) {
      t = clamp(t, 0, keys.T);
      const a = dirOf(tr.psi(t), tr.zeta(t)), r = tr.rho(t), f = tr.fov(t);
      const position = M.clone().addScaledVector(a, -r * R_MOON);
      const quaternion = orient(rayCam(tr.px(t), tr.py(t), f, aspect), tr.theta(t), a, S.clone().sub(position).normalize());
      return { position, quaternion, fov: f };
    }
    const phases = {};
    for (const key of Object.keys(world.planets)) phases[key] = world.planets[key].phi0;
    if (params.stack) Object.assign(phases, seatPlanets(world, vista, W, H, top ?? H - 436));
    return { sample, T: keys.T, sunriseAt: keys.sunrise, dawnAt: keys.dawn, vista, params, phases, moonQuaternion: Q, start: { position: startPosition, quaternion: Q } };
  }

  // Invert the native game's horizontal tangent projection. `diameter` is
  // measured in CSS pixels, not a center/radius approximation.
  function distanceForProjectedDisc(center, diameter, fov, W, H) {
    const focal = H / (2 * Math.tan(fov * DEG / 2));
    const xSlope = (center.x - W / 2) / focal, ySlope = (H / 2 - center.y) / focal;
    const g = (2 * focal / diameter) ** 2, a = (1 + xSlope ** 2) * g / 2;
    const depth = Math.sqrt(1 + a + Math.sqrt(a * a + g * xSlope * xSlope));
    return depth * Math.hypot(1, xSlope, ySlope);
  }
  function idlePose(world, path, idleSeconds, pointerX = 0, pointerY = 0) {
    const amp = smooth(idleSeconds / 3) * (path.params.stack ? 0.3 : 1), q0 = path.vista.quaternion;
    const dx = (0.055 * Math.sin(idleSeconds * TAU / 37) + 0.05 * pointerX) * amp;
    const dy = (0.03 * Math.sin(idleSeconds * TAU / 53 + 1) - 0.035 * pointerY) * amp;
    const position = path.vista.position.clone().addScaledVector(new V3(1, 0, 0).applyQuaternion(q0), dx)
      .addScaledVector(new V3(0, 1, 0).applyQuaternion(q0), dy);
    return { position, quaternion: aim(world, path.params, position), fov: path.vista.fov };
  }
  function branchPose(world, from, route, branchMs, landing, W, H) {
    const rho = world.M.distanceTo(from.position) / R_MOON;
    const direction = world.M.clone().sub(from.position).normalize(), aspect = W / H;
    const read = readOrient(from.quaternion, direction, world.S.clone().sub(from.position).normalize(), from.fov, aspect);
    const pilot = route === 'pilot';
    const e = pilot ? smooth(branchMs / 700) : smooth((branchMs - 150) / 450);
    const target = pilot && landing?.diameter > 0
      ? { screen: [landing.center.x / W, landing.center.y / H], diameter: landing.diameter, fov: landing.fov ?? FOV0 }
      : { screen: [0.52, 0.48], diameter: 2 * 0.34 * Math.min(W, 2.25 * H), fov: from.fov };
    const rhoTo = distanceForProjectedDisc({x: target.screen[0] * W, y: target.screen[1] * H}, target.diameter, target.fov, W, H);
    if (e <= 0) return { pose: from, rho, rhoTo };
    const r = Math.exp(mix(Math.log(rho), Math.log(rhoTo), e) - (pilot && rho > rhoTo ? 0.12 * Math.sin(Math.PI * e) : 0));
    const fov = mix(from.fov, target.fov, e);
    const position = world.M.clone().addScaledVector(direction, -r * R_MOON);
    const quaternion = orient(rayCam(mix(read.screen[0], target.screen[0], e), mix(read.screen[1], target.screen[1], e), fov, aspect), read.theta, direction, world.S.clone().sub(position).normalize());
    return { pose: { position, quaternion, fov }, rho, rhoTo };
  }

  /* ---------- what the camera sees: used for the flare, the title light and the checks ---------- */
  function observe(world, pose, aspect) {
    const { S, M, E } = world, inv = pose.quaternion.clone().invert();
    const see = (P, R) => {
      const rel = P.clone().sub(pose.position), dist = rel.length(), dir = rel.multiplyScalar(1 / dist);
      const cam = dir.clone().applyQuaternion(inv);
      return { dir, dist, angular: Math.asin(Math.min(1, R / dist)), screen: screenOf(cam, pose.fov, aspect), front: cam.z < 0 };
    };
    const sun = see(S, world.sunRadius), moon = see(M, R_MOON), earth = see(E, 1);
    const hidden = (a, b) => {                                         // 0 clear … 1 fully behind b
      const sep = Math.acos(clamp(a.dir.dot(b.dir), -1, 1));
      return a.dist > b.dist ? 1 - smooth((sep - (b.angular - a.angular)) / (2 * a.angular)) : 0;
    };
    const onScreen = o => o.front && o.screen[0] > 0 && o.screen[0] < 1 && o.screen[1] > 0 && o.screen[1] < 1;
    const sunHidden = Math.max(hidden(sun, moon), hidden(sun, earth));
    // The top of the Moon's limb as the camera sees it: the horizon on phones.
    const up = new V3(0, 1, 0).applyQuaternion(pose.quaternion), w = up.addScaledVector(moon.dir, -up.dot(moon.dir)).normalize();
    const beta = Math.acos(Math.min(1, R_MOON / moon.dist));
    const limbTop = M.clone().addScaledVector(moon.dir, -R_MOON * Math.cos(beta)).addScaledVector(w, R_MOON * Math.sin(beta));
    return { sun, moon, earth, sunHidden, sunOnScreen: onScreen(sun), earthHidden: hidden(earth, moon), earthOnScreen: onScreen(earth), limbTop,
      sunFromMoon: Math.acos(clamp(sun.dir.dot(moon.dir), -1, 1)), earthFromMoon: Math.acos(clamp(earth.dir.dot(moon.dir), -1, 1)) };
  }

  return { DESIGN, R_MOON, FOV0, FOV_STACK, DEG, TAU, clamp, smooth, mix, rayCam, screenOf, distanceFor, elevOf, heightOf, track, buildWorld, vistaParams, solveVista, aim, orient, readOrient, startPose, buildPath, seatPlanets, observe, idlePose, branchPose, distanceForProjectedDisc, LIT_RIM, LIGHT_M, KEYS };
}
