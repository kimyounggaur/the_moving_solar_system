// Verify a complete class using only the production controls and a fresh browser.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { preview } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const server = process.env.QA_URL ? null : await preview({preview:{host:'127.0.0.1'}});
const url = process.env.QA_URL ?? server.resolvedUrls.local[0];
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page = await browser.newPage({viewport:{width:390,height:844}, reducedMotion:'reduce',hasTouch:true});
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(60000);
const test=id=>page.getByTestId(id);
const list=test('surface-list');
const journal=test('surface-comparison');
const mission='surface-dust-compare';
async function launch() {
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.locator('#introGo').click();
  await page.locator('#native-menu summary').click();
  await page.locator('#native-surface-list').click();
  await list.waitFor();
}
async function experiment(body) {
  await test('surface-place-'+body).click();
  await test('surface-lightweight').click();
  await test('surface-dust').click();
  await test('expedition').getByRole('status').filter({hasText:/기록 완료.*평균/}).waitFor();
}
async function selectMission(){
  await test('surface-journal').click();
  await journal.getByRole('combobox').selectOption(mission);
}
try {
  await page.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
  });
  await launch();
  await experiment('moon');
  await test('surface-return').click();
  await experiment('earth');
  await selectMission();
  const choices=journal.getByRole('checkbox');
  await choices.nth(1).waitFor();
  assert.equal(await choices.count(),2);
  const evidence=await journal.locator('.sx-reading').allTextContents();
  assert.ok(evidence.some(row=>row.includes('LROC 실제 고도')));
  assert.ok(evidence.some(row=>row.includes('지구')&&row.includes('교육용 지형')));
  for(const input of await choices.all()) await input.check();
  await journal.getByRole('radio').nth(1).check();
  await journal.getByLabel('내가 본 것').fill('달과 지구에서 같은 속도로 흙을 던졌다.');
  await journal.getByLabel('내 해석').fill('중력과 공기 저항이 거리에 영향을 준다.');
  await journal.getByText('결론 저장',{exact:true}).click();
  await journal.getByText('두 기록과 결론을 저장했어요.').waitFor();
  await page.keyboard.press('Escape');
  await test('surface-return').click();
  await list.waitFor();
  await test('surface-return').click();
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#native-menu summary'));
  // Force an integrity failure on the next visit. The lesson must remain usable.
  await page.route('**/surface/terrain/moon/*.bin',route=>route.fulfill({status:200,body:'invalid'}));
  await launch();
  await test('surface-place-moon').click();
  await test('expedition').getByText(/고도 자료를 불러오지 못해 교육용 지형/).waitFor();
  await test('surface-resume').click();
  await selectMission();
  await journal.getByText(/이전 결론 · 저장됨/).waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS | Moon + Earth dust, sources, conclusion, cockpit return, DEM fallback and resume');
} finally {
  await browser.close();
  if(server) await server.close();
}
