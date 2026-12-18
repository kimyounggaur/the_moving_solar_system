// Run against an existing local build. Exercises only UI controls, with no
// injected game state, and uses the normal lightweight terrain option.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(60000);
  await page.goto(process.env.QA_URL || 'http://127.0.0.1:4197',{waitUntil:'domcontentloaded'});
  await page.locator('#intro-exploration').click();
  await page.locator('[data-testid="exploration-screen"][data-ready="true"]').waitFor();
  await page.getByTestId('surface-list-open').click();
  await page.getByTestId('surface-list').waitFor();
  await page.getByTestId('surface-place-moon').click();
  await page.getByTestId('surface-lightweight').click();
  await page.locator('[data-testid="expedition"][data-phase="active"]').waitFor();
  console.log('PASS | surface list, Moon brief, lightweight cockpit');

  const tools=page.getByTestId('surface-tools');
  await tools.focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('surface-tool-photo').click();
  const marker=page.getByRole('button',{name:'관찰 지점 표시'});
  await marker.waitFor();
  await marker.focus();
  await marker.press('Enter');
  await page.getByRole('status').filter({hasText:'가로 50%, 세로 50%'}).waitFor();
  await marker.press('ArrowRight');
  await marker.press('Shift+ArrowDown');
  await page.getByRole('status').filter({hasText:'가로 55%, 세로 51%'}).waitFor();
  await marker.press('ArrowLeft');
  await marker.press('Shift+ArrowUp');
  await page.getByRole('status').filter({hasText:'가로 50%, 세로 50%'}).waitFor();
  assert.equal(await page.getByTestId('surface-save-photo').isEnabled(),true);
  await page.keyboard.press('Escape');
  await page.locator('.sx-sheet').waitFor({state:'detached'});
  await page.waitForFunction(()=>document.activeElement?.dataset?.testid==='surface-tools');

  await page.getByTestId('surface-journal').focus();
  await page.keyboard.press('Enter');
  await page.getByTestId('surface-comparison').waitFor();
  await page.keyboard.press('Escape');
  await page.getByTestId('surface-comparison').waitFor({state:'detached'});
  await page.waitForFunction(()=>document.activeElement?.dataset?.testid==='surface-journal');
  assert.deepEqual(errors,[]);
  console.log('PASS | photo marker keyboard positioning and coordinates, modal Escape, focus restoration, reduced motion');
} finally {
  await browser.close();
}
