import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {LANDING_CARDS,cardForSite} from '../src/landing/landing-cards.js';
import {createDescent, advance, recommended, STEP, canDeploy, deployParachute} from '../src/landing/landing-core.js';
import {createLandingSession} from '../src/landing/motion/session.js';
import {surfaceArrival,sameMap} from '../src/landing/remaster/arrival.js';
import {prepareRemaster} from '../src/landing/remaster/runtime.js';
import {sitesFor} from '../scripts/landing-remaster/model-catalog.mjs';

const cards=Object.values(LANDING_CARDS).filter(c=>c.vehicle==='ship')
  .map(c=>c.id==='mars'?cardForSite(c,'jezero-real'):c);
function replay(card,auto) {
  const s=createDescent({auto,card});
  let burn=false;
  for(let step=0;!s.result&&step<30000;step++){
    // Manual exercises use the same burn and approach actions as the HUD.
    if(!auto&&canDeploy(s))deployParachute(s);
    const delta=s.speed-recommended(s.height,card);
    if(Math.abs(delta)>.12)burn=delta>0;
    const input=card.mode==='dock'?{burn:delta>.002,approach:delta<-.002}:{burn};
    advance(s,STEP,auto?false:input);
  }
  assert.ok(['soft','rough'].includes(s.result),card.id);
  assert.equal(s.usedAuto,auto);
  return s;
}

test('the 14 shared surface routes use the selected catalogue site and a valid deployment map',async t=>{
  const previous=globalThis.document;
  globalThis.document={baseURI:'https://test.invalid/'};
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document;});
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(new URL('../public'+new URL(url,document.baseURI).pathname,import.meta.url))));
  assert.equal(cards.length,14);
  for(const card of cards){
    assert.deepEqual(sitesFor(card.id),[card.siteId]);
    const reference=[];
    for(const mobile of [true,false]){
      const lease=await prepareRemaster(card,mobile,new AbortController().signal,20000);
      assert.ok(lease,card.id);
      assert.equal(lease.tier,mobile?'mobile':'high');
      const {ground}=lease;
      assert.equal(ground.snapshot.mapVersion,2);
      if(card.id==='mars'){
        assert.equal(ground.snapshot.mapId,'jezero-real');
        assert.equal(LANDING_CARDS.mars.siteId,'jezero-classroom');
        assert.equal(ground.snapshot.evidence,'mixed');
      }
      for(const auto of [false,true]){
        await t.test([card.id,lease.tier,auto?'auto':'manual'].join(' '),()=>{
          const state=replay(card,auto);
          const origin=auto?'flight':'observation';
          const session=createLandingSession(card,origin,null);
          session.retry(2);
          const args={card,state,sessionId:session.id,origin,attempt:2,kind:'surface'};
          const arrival=surfaceArrival({...args,ground,view:{yaw:10,pitch:2}});
          assert.ok(arrival);
          const copy=JSON.parse(JSON.stringify(arrival));
          assert.ok(sameMap(copy.ground,ground.snapshot));
          assert.equal(sameMap({...copy.ground,seed:-1},ground.snapshot),false);
          if(!mobile) {
            const prev=reference[Number(auto)];
            assert.equal(copy.speedMps,prev.speedMps);
            assert.ok(sameMap(copy.ground,prev.ground));
            assert.deepEqual(copy.exitPose,prev.exitPose);
          }else reference.push(copy);
          assert.ok(!session.accept({...args,attempt:1,arrival:{...arrival,attempt:1}}));
          assert.ok(!session.accept({...args,arrival:{...arrival,speedMps:NaN}}));
          assert.ok(!session.accept({...args,arrival:{...arrival,ground:{...arrival.ground,siteId:'wrong'}}}));
          if(card.mode==='dock')assert.ok(!session.accept({...args,state:{...state,locked:false},arrival:{...arrival,locked:false}}));
          assert.ok(session.accept({...args,arrival:copy}));
          assert.ok(!session.accept({...args,arrival:copy}));
          session.cancel();
        });
      }
      lease.dispose();
    }
  }
});
