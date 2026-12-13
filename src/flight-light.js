import { Vector3 } from 'three';
import { uToAu } from './scale-map.js';
import { createLightExperiment, flightRingPoint } from './real-orbits/light-panel.js';
import { createDistanceCard } from './real-orbits/distance-card.js';
import { createModelClock, flightSeparation } from './real-orbits/light-pulse.js';

export function createFlightLight({host, bodies, ship, camera, reduced, overview}) {
  const root = document.getElementById('ui');
  const card = createDistanceCard(host,true);
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'flight-light-open';
  button.hidden = true;
  button.textContent = '햇빛 보내기';
  host.querySelector('#native-card-actions').append(button);
  const clock = createModelClock();
  const temp = new Vector3();
  const projected = {};
  const project = p => {
    temp.copy(p).project(camera());
    projected.x = (1+temp.x)*innerWidth/2;
    projected.y = (1-temp.y)*innerHeight/2;
    projected.visible = temp.z >= -1 && temp.z <= 1;
    return projected;
  };
  const experiment = createLightExperiment({
    root, model:true, reduced, ...clock,
    position:v => project(flightRingPoint(v,temp)),
    planetPosition:id => project(bodies.get(id).center),
    closeDetail:() => experiment.close(),
  });
  button.onclick = () => {
    if (!overview()) return;
    clock.seek(0);
    experiment.open();
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) clock.pause(); });
  document.addEventListener('keydown', e => {
    if (experiment.active && e.key === 'Escape' && !e.defaultPrevented && !root.inert) {
      e.preventDefault();
      experiment.close();
    }
  }, {capture:true});
  let nextReading = 0;
  function refresh(id, now) {
    const body = id && bodies.get(id);
    if (!body) { card.update(null); return; }
    const { cfg, center } = body;
    const shipPosition = ship()?.position;
    // Satellite orbits use host-specific visual scales. Never report a
    // made-up physical distance by interpreting those offsets as solar AU.
    const canMap = !cfg.of && cfg.type !== 'comet' && cfg.id !== 'charon';
    const au = canMap ? flightSeparation(shipPosition,center) : null;
    const solarAU = canMap && Number.isFinite(center.length()) ? uToAu(center.length(),'linear') : null;
    card.update({id, cfg, name:body.name, origin:'우주선 환산', au, solarAU});
    nextReading = now + 250;
  }
  function sync(id) {
    button.hidden = !overview();
    if (button.hidden && experiment.active) experiment.close(false);
    refresh(id, performance.now());
  }
  function update(now, id) {
    if (experiment.active) {
      if (overview()) experiment.update();
      else experiment.close(false);
    }
    if (id && now >= nextReading) refresh(id,now);
  }
  return {sync,update,close:()=>experiment.close(false)};
}
