import { describe, it, expect, vi, beforeEach } from 'vitest';
const state = vi.hoisted(() => ({ rows: [] as any[], saved: [] as any[] }));
vi.mock('./journal', () => ({
  listObservations: async () => state.rows,
  saveObservation: async (row:unknown) => { state.saved.push(row); return {persistent:true}; },
  isSessionObservation: () => false,
  attachLandingPhoto: async () => ({persistent:true}),
}));
import { completedVisitIds, readLandingVisits, recordDescent, recordLanding } from '../landing/landing-journal';
import { LANDING_CARDS } from '../landing/landing-cards.js';
const card = LANDING_CARDS.jupiter;
describe('landing completion records', () => {
  beforeEach(() => { state.rows=[]; state.saved=[]; });
  it('does not record gas release or incomplete descent as a visit', async () => {
    expect((await recordDescent(card,{pressureBar:19,elapsed:12})).id).toBe('');
    expect(state.saved).toHaveLength(0);
    state.rows=[{bodyId:'jupiter',measurement:{scenario:'surface-v2',surface:{bodyId:'jupiter',vehicle:'probe',format:'experiment',result:{kind:'descent',condition:19}}}}];
    expect(await readLandingVisits()).toHaveLength(0);
  });
  it('records the 20 bar milestone and retains the release context', async () => {
    expect((await recordDescent(card,{pressureBar:20,elapsed:42,release:{elapsed:8,speed:3,usedAuto:true,rescues:1}})).saved).toBe(true);
    expect(state.saved[0].measurement.landingDescent.pressureBar).toBe(20);
    expect(state.saved[0].measurement.details.at(-1).value).toContain('8.0초');
    state.rows=state.saved;
    expect(await readLandingVisits()).toHaveLength(1);
  });
  it('rejects direct ship touchdown on all five probe-only worlds', async () => {
    for (const id of ['venus','jupiter','saturn','uranus','neptune']) expect((await recordLanding({speed:0.1,elapsed:5,result:'soft',usedAuto:false,rescues:0},LANDING_CARDS[id])).id).toBe('');
  });
  it('retains old moon and Venus surface records as visits', async () => {
    state.rows=[{bodyId:'moon',measurement:{scenario:'lunar-landing-v1',landing:{speed:1,elapsed:2,result:'soft',usedAuto:false,rescues:0}}},
      {bodyId:'venus',measurement:{venusProbe:{stage:'surface'}}}];
    expect((await readLandingVisits()).map(row=>row.bodyId)).toEqual(['moon','venus']);
  });
});

describe('landing card coverage', () => {
  it('records destinations missing from the exploration catalog', async () => {
    for (const id of ['phobos','deimos','ganymede','callisto','pluto','charon']) {
      const result = await recordLanding({speed:0.1,elapsed:5,result:'soft',usedAuto:false,rescues:0}, LANDING_CARDS[id]);
      expect(result.saved,id).toBe(true);
    }
  });
});

describe('attempt identity and notebook counts', () => {
  it('uses the same record ID for repeated completion of an attempt and a new ID on retry',async()=>{
    const key={sessionId:'a-session',attempt:1};
    const touchdown={speed:0.1,elapsed:5,result:'soft' as const,usedAuto:true,rescues:0};
    const a=await recordLanding(touchdown,LANDING_CARDS.mars,key);
    const b=await recordLanding(touchdown,LANDING_CARDS.mars,key);
    const c=await recordLanding(touchdown,LANDING_CARDS.mars,{...key,attempt:2});
    expect(a.id).toBe(b.id);expect(a.id).not.toBe(c.id);
    const g=await recordDescent(card,{pressureBar:20,elapsed:40,...key});
    expect(g.id).toBe((await recordDescent(card,{pressureBar:20,elapsed:40,...key})).id);
    expect(g.id).not.toBe(a.id);
  });
  it('counts legacy solid-surface plans but not gas release or unknown targets',()=>{
    const result=completedVisitIds([{bodyId:'moon'},{bodyId:'venus'},{bodyId:'moon'},{bodyId:'constructor'}],
      [{bodyId:'mars',method:'aero'},{bodyId:'jupiter',method:'probe'},{bodyId:'moon',method:'retro'}, {bodyId:'saturn',method:'aero'}]);
    expect([...result].sort()).toEqual(['mars','moon','venus']);
  });
  it('rejects invalid direct landing and nonfinite pressure visits',async()=>{
    state.rows=[{bodyId:'mars',measurement:{scenario:'surface-landing-v2',landing:{speed:Infinity,result:'soft'}}},
      {bodyId:'jupiter',measurement:{scenario:'atmosphere-descent-v1',landingDescent:{pressureBar:Infinity}}}];
    expect(await readLandingVisits()).toHaveLength(0);
  });
});
