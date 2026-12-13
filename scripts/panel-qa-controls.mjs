// Exercise disclosures as a user would before selecting their contents.
export async function selectExplorationCamera(page, mode) {
  const choice = page.getByTestId('camera-' + mode);
  if (!await choice.isVisible()) await page.getByTestId('exploration-camera-toggle').click();
  await choice.click();
}

export async function selectExplorationTool(page, id) {
  const layer = page.locator('.instrument-layer');
  if (!await layer.isVisible()) await page.getByTestId('open-instruments').click();
  const tool = page.getByTestId('instrument-tool-' + id);
  const menu = layer.locator('.inst-mobile-tool-toggle');
  if (!await tool.isVisible() && await menu.isVisible() && await menu.getAttribute('aria-expanded') !== 'true') {
    await menu.click();
  }
  if (!await tool.isVisible()) await layer.locator('.inst-other-tools > summary').click();
  await tool.click();
}

export async function openNativeBodies(page, intent) {
  const list = page.locator('#selector');
  if (!await list.isVisible() || await page.locator('#navBodies').getAttribute('aria-expanded') === 'false') {
    await page.locator('#navBodies').click();
  }
  const expand = list.locator('.native-sheet-sizes button[aria-expanded="false"]');
  if (await expand.isVisible()) await expand.click();
  if (intent !== undefined) {
    if (!['observe', 'navigate'].includes(intent)) throw new Error('Unknown body intent: ' + intent);
    const group = list.locator('#body-choice-intent');
    if (await group.isVisible()) await group.locator('input[name="body-intent"][value="' + intent + '"]').check();
  }
  return list;
}

export async function chooseNativeBody(page, body, intent) {
  const list = await openNativeBodies(page, intent);
  const choice = list.locator('#planet-list button[data-id="' + body + '"]');
  if (!await choice.isVisible()) {
    const parentId = await choice.evaluate(el => el.closest('[id^="moons-"]')?.id);
    if (parentId) await list.locator('[aria-controls="' + parentId + '"]').click();
  }
  await choice.click();
}
