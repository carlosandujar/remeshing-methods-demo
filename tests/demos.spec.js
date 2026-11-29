import { test,expect } from '@playwright/test';
async function ready(page){await page.goto('/');await expect(page.locator('#source-counts')).toContainText('V');await expect(page.locator('#run')).toBeEnabled();}
test('quad demo runs alignment, emits polygon quads and visualizes its field',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await ready(page);await page.locator('#model').selectOption('cylinder');await page.locator('#algorithm').selectOption('quad-dominant');
  await page.locator('#iterations').fill('4');await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed',{timeout:40000});await expect(page.locator('#status')).toContainText('quads');
  await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');await page.locator('#color').selectOption('alignment');await expect(page.locator('#result-histogram')).toContainText('Cross-field');
  await page.locator('#overlay-candidates').check();await page.locator('#timeline').fill('2');await expect(page.locator('#state-label')).toContainText('preparation');
  await page.screenshot({path:'artifacts/phase5-field.png',fullPage:true});
  const last=await page.locator('#timeline').getAttribute('max');await page.locator('#timeline').fill(last);await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');await page.locator('#color').selectOption('quality');
  await page.screenshot({path:'artifacts/phase5-quads.png',fullPage:true});expect(errors).toEqual([]);
});
test('dual demo rejects open surfaces and exposes uniform grid, QEF and cell inspection',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await ready(page);await page.locator('#algorithm').selectOption('dual-contouring');
  await expect(page.locator('#run')).toBeDisabled();await expect(page.locator('#status')).toContainText('closed surface');
  await page.locator('#model').selectOption('box');await expect(page.locator('#run')).toBeEnabled();await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed',{timeout:30000});await expect(page.locator('#status')).toContainText('active cells');
  await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');await page.locator('#color').selectOption('quality');await page.screenshot({path:'artifacts/phase6-qef.png',fullPage:true});
  await page.locator('#timeline').fill('2');await expect(page.locator('#state-label')).toContainText('Hermite');await expect(page.locator('#export')).toBeDisabled();await expect(page.locator('#analysis-state')).toHaveText('Before extraction');
  await page.locator('#overlay-cells').check();await page.locator('#overlay-samples').check();await page.locator('#overlay-normals').check();await page.screenshot({path:'artifacts/phase6-hermite.png',fullPage:true});
  await page.locator('#inspect-cell').click();await expect(page.locator('#dialog-body')).toContainText('Corner signs');await page.locator('#cell-index').fill('3');await expect(page.locator('#cell-data')).toContainText('Hermite samples');await page.locator('#close-dialog').click();
  expect(errors).toEqual([]);
});
test('algorithm switching retains per-demo drafts and cancels loops from another demo',async({page})=>{
  await ready(page);await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function targetLength(c) { return c.baseLength * 0.9; }'));
  await page.locator('#algorithm').selectOption('dual-contouring');await page.locator('#model').selectOption('box');await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function placeVertex() { while (true) {} }'));
  await page.locator('#apply').click();await expect(page.locator('#cancel')).toBeVisible();await page.locator('#algorithm').selectOption('isotropic');await expect(page.locator('#run')).toBeEnabled();
  expect(await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.getValue())).toContain('* 0.9');await expect(page.locator('#result-stage')).toContainText('Original');
});
test('dual invalid custom placement preserves prior output; centroid and depth are configurable',async({page})=>{
  await ready(page);await page.locator('#model').selectOption('sphere');await page.locator('#algorithm').selectOption('dual-contouring');await page.locator('#depth').fill('3');await page.locator('#placement').selectOption('centroid');
  await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed');const count=await page.locator('#result-counts').textContent();
  await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function placeVertex() { return [NaN,0,0]; }'));await page.locator('#apply').click();await expect(page.locator('#status')).toContainText('placeVertex must return');await expect(page.locator('#result-counts')).toHaveText(count);
});
