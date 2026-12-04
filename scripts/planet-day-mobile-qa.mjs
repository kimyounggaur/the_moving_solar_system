// Independent responsive and keyboard acceptance for the common planet day classroom.
import {openQA,assert,get,ready,layout,tabTrap,enterExploration,selectExplorationTool,url} from './mercury-venus-qa-helpers.mjs';
const qa=await openQA('planet-day-mobile');
async function directVenus(p){
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000});
  await p.locator('#intro-exploration').click({timeout:60000});
  await ready(get(p,'exploration-screen'));
  const select=get(p,'exploration-screen').getByRole('combobox',{name:'천체 선택'});
  if(!await select.isVisible())await get(p,'exploration-target-toggle').click();
  await select.selectOption('venus');
  await selectExplorationTool(p,'optical');
  const enter=get(p,'planet-day-enter');
  await ready(enter);await enter.click();
  const panel=get(p,'planet-day-panel');await ready(panel);return panel;
}
try{
  for(const planet of ['mercury','venus']){
    for(const [width,height] of [[390,844],[320,568],[844,390]]){
      await qa.check(planet+'-'+width+'x'+height,async()=>{
        const {p,context}=await qa.page({width,height});
        try{
          const panel=planet==='mercury'?await enterExploration(p,'mercury','planet-day-panel'):await directVenus(p);
          assert.equal(await panel.getAttribute('data-planet'),planet);
          assert.equal(await panel.getAttribute('data-day'),'0');
          const measurements=await layout(p,panel,['planet-day-orbit','planet-day-sky']);
          const views=await Promise.all(['planet-day-orbit','planet-day-sky'].map(async id=>({id,rect:await get(p,id).boundingBox()})));
          assert.ok(views.every(x=>x.rect&&x.rect.width>0));
          if(planet==='mercury'){
            const fold=panel.locator('.planet-day-flag-details');
            if(width===320) assert.equal(await fold.evaluate(e=>e.open),false);
            else assert.equal(await fold.evaluate(e=>e.open),true);
          }
          if(width===320)await qa.shot(p,planet+'-320x568');
          await tabTrap(p,panel);
          if(planet==='mercury'){
            if(width===320&&!(await panel.locator('.planet-day-flag-details').evaluate(e=>e.open)))await panel.locator('.planet-day-flag-details summary').click();
            await get(p,'planet-day-flag-B').click();
            assert.equal(await panel.getAttribute('data-flag'),'B');
            const label=await get(p,'planet-day-step-88').textContent();assert.match(label,/해돋이/);
          }else{
            assert.equal(await get(p,'planet-day-passage').count(),0);
            assert.equal(await get(p,'planet-day-flag-A').count(),0);
          }
          await p.keyboard.press('Escape');
          await panel.waitFor({state:'hidden'});
          return {measurements,views,flagKeyboardAndEscape:true,reducedMotion:true};
        }finally{await context.close();}
      });
    }
  }
}finally{await qa.finish();}
