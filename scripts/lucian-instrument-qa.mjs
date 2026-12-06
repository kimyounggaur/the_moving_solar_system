import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {selectExplorationTool} from './panel-qa-controls.mjs';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']});
try {
  for(const width of [1280,390]){
    const page=await browser.newPage({viewport:{width,height:850},hasTouch:width<500,reducedMotion:'reduce'});
    page.setDefaultTimeout(20000);
    await page.goto(process.env.QA_URL||'http://127.0.0.1:4186',{waitUntil:'domcontentloaded'});
    await page.locator('#introGo.show').click({timeout:60000});
    await page.locator('#exploration-open').click();
    await page.getByTestId('exploration-screen').waitFor();
    await page.getByRole('combobox',{name:'천체 선택'}).selectOption('io');
    await selectExplorationTool(page,'optical');
    await page.locator('.lc-dial-panel summary').click();
    const dial=page.getByRole('slider',{name:'탐사 장비 다이얼'});
    await dial.press('Home'); await dial.press('ArrowRight');
    assert.equal(await dial.getAttribute('aria-valuenow'),'2');
    assert.equal(await page.getByTestId('instrument-tool-thermal').getAttribute('aria-pressed'),'true');
    await dial.press('Home');
    assert.equal(await page.getByTestId('instrument-tool-optical').getAttribute('aria-pressed'),'true');
    await page.getByTestId('optical-settings').locator('summary').click();
    const ev=page.getByRole('slider',{name:'광학 카메라 노출'});
    await ev.press('End');assert.equal(await ev.getAttribute('aria-valuetext'),'+1 EV');
    await ev.press('ArrowLeft');assert.equal(await ev.getAttribute('aria-valuetext'),'+0.67 EV');
    await page.getByRole('button',{name:'0 EV',exact:true}).click();
    assert.equal(await ev.inputValue(),'0');
    await selectExplorationTool(page,'optical');
    await page.getByTestId('io-volcano-enter').click();
    const optical=page.getByTestId('io-volcano-optical'),thermal=page.getByTestId('io-volcano-thermal');
    await optical.click();await optical.press('ArrowRight');
    assert.equal(await thermal.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.lc-mode').getAttribute('data-channel'),'thermal');
    await thermal.press('Home');assert.equal(await optical.getAttribute('aria-pressed'),'true');
    console.log(width+': dial changes actual instrument; EV presets + fractional steps; observation mode keyboard switching passed');
    await page.close();
  }
} finally{await browser.close();}
