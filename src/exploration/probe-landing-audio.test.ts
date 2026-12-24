import {describe, expect, it, vi} from 'vitest';
// @ts-expect-error This Vitest asset check uses Node; the app's tsconfig deliberately contains browser types only.
import {existsSync, statSync} from 'node:fs';
import {createLandingAudio, finalLandingCue, highLandingCue, LANDING_CUES} from '../surface/ui/landing-audio';
import {getSurfaceCard} from '../surface/cards';
import {createFinal} from '../surface/core/landing/final';
import {recommendedTools,rehearse} from '../surface/core/landing/plan';

const planFor=(id:string)=>{const card=getSurfaceCard(id)!;return {card,plan:rehearse(card,recommendedTools(card))};};
function environment() {
  const settings = {enabled:true,volume:30};
  const flags={hidden:false,capture:false};
  const events={document:new EventTarget(),window:new EventTarget()};
  type Source={buffer:unknown; onended: (()=>void)|null;connect:ReturnType<typeof vi.fn>;disconnect:ReturnType<typeof vi.fn>;start:ReturnType<typeof vi.fn>;stop:ReturnType<typeof vi.fn>};
  const sources:Source[]=[];
  const gain={gain:{value:0,setTargetAtTime:vi.fn()},connect:vi.fn(),disconnect:vi.fn()};
  const context={state:'running',currentTime:0,destination:{},
    close:vi.fn(async()=>{}),resume:vi.fn(async()=>{}),
    createGain:vi.fn(()=>gain),decodeAudioData:vi.fn(async()=>({duration:7.45})),
    createBufferSource:vi.fn(()=>{
      const node:Source={buffer:null,onended:null,connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn()};
      sources.push(node);return node;
    }),
  };
  const load=vi.fn(async (_signal:AbortSignal)=>new ArrayBuffer(4));
  const env={settings:()=>settings,hidden:()=>flags.hidden,capture:()=>flags.capture,
    createContext:vi.fn(()=>context as unknown as AudioContext),load,...events};
  return {env,flags,settings,sources,gain,context,load,events};
}
const flush=async()=>{for(let i=0;i<8;i++)await Promise.resolve();};

describe('B landing sound effects',()=>{
  it('uses one compact, non-overlapping edited asset with all cue intervals',()=>{
    const file=new URL('../../public/assets/landing/phase-cues.mp3',import.meta.url);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(70_000);
    const ranges=Object.values(LANDING_CUES);
    for(let i=1;i<ranges.length;i++)expect(ranges[i][0]).toBeGreaterThan(ranges[i-1][0]+ranges[i-1][1]);
    expect(ranges.at(-1)![0]+ranges.at(-1)![1]).toBeLessThanOrEqual(7.45);
  });
  it('routes high-scene steps without pretending a probe shield jettisons early',()=>{
    const {plan}=planFor('mars'),steps=plan.steps.filter(s=>s.heard);
    expect(highLandingCue(steps,0,plan.method)).toBeNull();
    expect(highLandingCue(steps,.8,plan.method)).toBeNull();
    expect(highLandingCue(steps,2.1,plan.method)?.name).toBe('shield');
    expect(highLandingCue(steps,3.1,plan.method)?.name).toBe('chute');
    expect(highLandingCue(steps,5.5,plan.method)?.name).toBe('thruster');
    const probe=planFor('jupiter').plan;
    expect(highLandingCue(probe.steps,2.1,probe.method)).toBeNull();
  });
  it('routes probe chute and shield jettison, but never a gas-world impact',()=>{
    const {card,plan}=planFor('jupiter'),flight=createFinal(card,plan.final);
    expect(finalLandingCue(plan,flight.at(1))?.name).toBe('chute');
    expect(finalLandingCue(plan,flight.at(3))).toBeNull();
    expect(finalLandingCue(plan,flight.at(8))?.name).toBe('shield');
    expect(finalLandingCue(plan,flight.at(15))).toBeNull();
    expect(finalLandingCue(plan,flight.finish())).toBeNull();
  });
  it('routes release, bounce attenuation, actual solid-world contact and no incorrect rotor sound',()=>{
    const {card,plan}=planFor('phobos'),drop=createFinal(card,plan.final);
    expect(finalLandingCue(plan,drop.view)?.name).toBe('release');
    const view={...drop.view,phase:'bounce' as const,bounceIndex:1};
    expect(finalLandingCue(plan,view)?.gain).toBe(1);
    expect(finalLandingCue(plan,{...view,bounceIndex:2})?.gain).toBe(.55);
    expect(finalLandingCue(plan,{...view,bounceIndex:4})).toBeNull();
    const titan=planFor('titan'),rotor=createFinal(titan.card,titan.plan.final);
    expect(finalLandingCue(titan.plan,rotor.view)).toBeNull();
    expect(finalLandingCue(titan.plan,rotor.finish())?.name).toBe('touchdown');
  });
  it.each(['off','zero','capture','hidden'])('does not create a context or fetch for %s',mode=>{
    const {env,flags,settings}=environment();
    if(mode==='off')settings.enabled=false;
    if(mode==='zero')settings.volume=0;
    if(mode==='capture')flags.capture=true;
    if(mode==='hidden')flags.hidden=true;
    const audio=createLandingAudio(env);
    expect(audio.unlockFromGesture()).toBe(false);
    audio.setCue({key:'x',name:'thruster'});audio.dispose();
    expect(env.createContext).not.toHaveBeenCalled();
    expect(env.load).not.toHaveBeenCalled();
  });
  it('unlocks synchronously on begin and plays only one decoded sample per phase',async()=>{
    const {env,context,sources,gain}=environment(),audio=createLandingAudio(env);
    expect(audio.unlockFromGesture()).toBe(true);
    expect(context.resume).toHaveBeenCalledOnce();
    audio.setCue({key:'high',name:'thruster'});
    await flush();
    expect(sources).toHaveLength(1);
    expect(sources[0].start).toHaveBeenCalledWith(0,0,2.48);
    expect(gain.gain.value).toBeCloseTo(.85*.3);
    audio.setCue({key:'high',name:'thruster'});
    expect(sources).toHaveLength(1);
    audio.setCue({key:'next',name:'chute'});
    expect(sources).toHaveLength(2);
    expect(sources[0].stop).toHaveBeenCalledOnce();
    expect(sources[1].start).toHaveBeenCalledWith(0,3.58,2);
    audio.dispose();
    expect(sources[1].stop).toHaveBeenCalledOnce();
    expect(context.close).toHaveBeenCalledOnce();
  });
  it('does not replay a hidden cue, updates volume, and obeys mute and exit',async()=>{
    const {env,context,sources,gain,flags,settings,events}=environment(),audio=createLandingAudio(env);
    audio.unlockFromGesture();await flush();
    audio.setCue({key:'a',name:'thruster'});
    settings.volume=55;events.window.dispatchEvent(new Event('storage'));
    expect(gain.gain.setTargetAtTime).toHaveBeenCalledWith(.85*.55,0,.02);
    flags.hidden=true;events.document.dispatchEvent(new Event('visibilitychange'));
    expect(sources[0].stop).toHaveBeenCalledOnce();
    flags.hidden=false;events.document.dispatchEvent(new Event('visibilitychange'));
    audio.setCue({key:'a',name:'thruster'});
    expect(sources).toHaveLength(1);
    audio.setCue({key:'b',name:'chute'});
    expect(sources).toHaveLength(2);
    settings.enabled=false;events.window.dispatchEvent(new Event('storage'));
    expect(sources[1].stop).toHaveBeenCalledOnce();
    audio.setCue({key:'c',name:'touchdown'});
    expect(sources).toHaveLength(2);
    events.window.dispatchEvent(new Event('pagehide'));
    expect(context.close).toHaveBeenCalledOnce();
  });
  it('cancels delayed cues when skipped during fetch and releases all resources',async()=>{
    const {env,context,sources,load}=environment(),audio=createLandingAudio(env);
    audio.unlockFromGesture();audio.setCue({key:'incoming',name:'shield'});
    const [signal]=load.mock.calls[0];
    audio.finish(false);await flush();
    expect(signal.aborted).toBe(true);
    expect(sources).toHaveLength(0);
    expect(context.close).toHaveBeenCalledOnce();
  });
  it('normal completion lets only an already-playing impact decay into the record',async()=>{
    const {env,context,sources}=environment(),audio=createLandingAudio(env);
    audio.unlockFromGesture();await flush();
    audio.setCue({key:'contact',name:'touchdown'});audio.finish(true);
    expect(sources[0].stop).not.toHaveBeenCalled();
    sources[0].onended?.();
    expect(context.close).toHaveBeenCalledOnce();
    audio.setCue({key:'late',name:'thruster'});
    expect(sources).toHaveLength(1);
  });
  it('missing asset/decoding never blocks the visual run or creates fallback sound',async()=>{
    const {env,context,sources,load}=environment(),audio=createLandingAudio(env);
    load.mockRejectedValueOnce(new Error('offline'));
    audio.unlockFromGesture();audio.setCue({key:'offline',name:'thruster'});
    await flush();
    expect(sources).toHaveLength(0);
    expect(context.close).toHaveBeenCalledOnce();
  });
});
