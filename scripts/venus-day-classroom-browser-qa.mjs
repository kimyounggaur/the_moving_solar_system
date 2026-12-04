// Compatibility entry point for the unified Mercury/Venus day classroom.
// Test the optical entry, mission evidence rejection, save, reload, and record resume.
import {openQA,assert,get,ready,selectExplorationTool,url,record,rows,pickPair,submitPair} from './mercury-venus-qa-helpers.mjs';
const qa=await openQA('venus-day-classroom');
try{
 await qa.check('venus-day-classroom-save-reload',async()=>{
  const {p,context}=await qa.page({width:390,height:844});
  const panel=get(p,'planet-day-panel');
  const step=day=>get(p,'planet-day-step-'+day).click();
  const predicate=day=>r=>r.measurement?.planetDay?.planet==='venus'&&r.measurement?.planetDay?.day===day;
  const save=day=>record(p,get(p,'planet-day-record'),predicate(day));
  try{
    async function intro(){
      await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
      await p.locator('#intro-exploration').click({timeout:60000});
      await ready(get(p,'exploration-screen'));
    }
    await intro();
    const select=get(p,'exploration-screen').getByRole('combobox',{name:'천체 선택'});
    if(!await select.isVisible())await get(p,'exploration-target-toggle').click();
    await select.selectOption('venus');await selectExplorationTool(p,'optical');
    await get(p,'planet-day-enter').click();await ready(panel);
    assert.equal(await panel.getAttribute('data-planet'),'venus');
    await step(0);const r0=await save(0);assert.equal(await get(p,'planet-day-record').isDisabled(),true);
    await step(58);const r58=await save(58);
    await step(117);const r117=await save(117);
    await qa.shot(p,'lesson');
    await get(p,'planet-day-mission').click();const journal=get(p,'journal-dialog');await ready(journal);
    await pickPair(journal,r0,r58);assert.ok(await get(journal,'mission-submit').isDisabled());
    assert.match(await journal.locator('.journal-verdict').innerText(),/해돋이/);
    await pickPair(journal,r0,r117);
    const result=await submitPair(p,journal,'venus-day',0);assert.equal(result.completed,true);
    await get(p,'journal-return-activity').click();await ready(panel);
    await p.reload();const persisted=(await rows(p)).filter(r=>r.measurement?.planetDay?.planet==='venus');
    assert.deepEqual(persisted.map(r=>r.measurement.planetDay.day).sort((a,b)=>a-b),[0,58,117]);
    assert.ok((await rows(p,'conclusions')).some(r=>r.id==='venus-day'&&r.completed));
    await p.locator('#intro-exploration').click({timeout:60000});await ready(get(p,'exploration-screen'));
    await get(p,'exploration-journal-open').click();
    await get(p,'journal-record-'+r0.id).click();
    await get(p,'inner-record-observe').click();await ready(panel);
    await step(0);assert.ok(await get(p,'planet-day-record').isDisabled());
    return {persistedRecords:persisted.length,recordResume:true,mission:result.id,invalidPairRejected:true};
  }finally{await context.close();}
 });
}finally{await qa.finish();}
