import type { LandingView } from '../core/landing/final';
import type { VehicleKind } from '../cards/types';

/** Visual offsets of the classroom rig; the underlying landing calculation
 * still reports the height of the landing assembly above the surface. */
export const DECK_HEIGHT = .84;
export const RAMP_LENGTH = 2.75;
export const RAMP_START = 1.4;
export const ROLLOUT_DISTANCE = RAMP_START + RAMP_LENGTH + .85;

/** The brake phase carries the rover against the underside of the stage.
 * The simulation's rope attachment allowance becomes fully realized after
 * payout; visually keep the engine deck clear of the mast throughout. */
export function craneDisplayHeight(landing:LandingView) {
  if(landing.kind!=='crane')return 0;
  const attached=landing.phase==='crane-brake'?1:landing.phase==='crane-lower'?Math.max(0,1-landing.ropeM/6.4):0;
  return landing.craneHeightM+2.12*attached;
}

export function rampPitch(rollout:number) {
  const deploy=Math.min(1,Math.max(0,rollout*18));
  const folded=Math.PI*.47, open=-Math.atan2(DECK_HEIGHT,RAMP_LENGTH);
  return folded+(open-folded)*deploy;
}

export function landingLayout(landing:LandingView, rig:VehicleKind) {
  const onPlatform=landing.kind==='legs' && landing.platform && rig==='wheeled';
  const forward=onPlatform?ROLLOUT_DISTANCE*Math.max(0,Math.min(1,landing.rollout)):0;
  const deck=onPlatform?DECK_HEIGHT*Math.max(0,Math.min(1,1-(forward-RAMP_START)/RAMP_LENGTH)):0;
  const crane=landing.kind==='crane'?Math.max(0,craneDisplayHeight(landing)-landing.heightM)*(1-landing.flyAway):0;
  const chute=landing.kind==='chute'?Math.max(0,Math.min(1,landing.chute)):0;
  const overhead=Math.max(onPlatform?deck+1.7:0,crane+1.6,chute*5+1.8,rig==='rotor'?2:1.8);
  return {onPlatform,forward,deck,overhead};
}
