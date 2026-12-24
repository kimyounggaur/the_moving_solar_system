import { describe, it, expect, vi, beforeEach } from 'vitest';
const state = vi.hoisted(() => ({ rows: [] as any[], saved: [] as any[] }));
vi.mock('./journal', () => ({
  listObservations: async () => state.rows,
  saveObservation: async (row:unknown) => { state.saved.push(row); return {persistent:true}; },
  isSessionObservation: () => false,
  attachLandingPhoto: async () => ({persistent:true}),
}));
import { readLandingVisits, recordDescent, recordLanding } from '../landing/landing-journal';
const card = {id:'jupiter',name:'목성',site:'구름층',latitude:0,longitude:0,gm:1.266865e17,radius:69911000,sunElevation:10,soft:2,rough:3};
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
  it('retains old moon and Venus surface records as visits', async () => {
    state.rows=[{bodyId:'moon',measurement:{scenario:'lunar-landing-v1',landing:{speed:1,elapsed:2,result:'soft',usedAuto:false,rescues:0}}},
      {bodyId:'venus',measurement:{venusProbe:{stage:'surface'}}}];
    expect((await readLandingVisits()).map(row=>row.bodyId)).toEqual(['moon','venus']);
  });
});

describe('landing card coverage', () => {
  it('records destinations missing from the exploration catalog', async () => {
    const { LANDING_CARDS } = await import('../landing/landing-cards.js');
    for (const id of ['phobos','deimos','ganymede','callisto','pluto','charon']) {
      const result = await recordLanding({speed:0.1,elapsed:5,result:'soft',usedAuto:false,rescues:0}, LANDING_CARDS[id]);
      expect(result.saved,id).toBe(true);
    }
  });
});
