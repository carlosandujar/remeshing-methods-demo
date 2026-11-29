import {test,expect} from '@playwright/test';
import {parseOBJ} from '../app/js/io/obj.js';
import {inspectMesh} from '../app/js/core/mesh.js';
const ready=async page=>{await page.goto('/');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');await page.locator('#algorithm').selectOption('restricted-delaunay');};

test('restricted Delaunay rejects open input, explains dual refinement, replays and exports triangles',async({page})=>{
  const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4174')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
  await ready(page);await expect(page.locator('#run')).toBeDisabled();await expect(page.locator('#status')).toContainText('Restricted Delaunay requires a closed surface');
  await page.locator('#model').selectOption('torus');await page.locator('#maxInsertions').fill('6');await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed 6 insertions',{timeout:65000});await expect(page.locator('#status')).toContainText('Insertion budget reached');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');
  await page.locator('#color').selectOption('quality');await expect(page.locator('#result-histogram')).toBeVisible();await page.screenshot({path:'artifacts/delaunay-quality.png',fullPage:true});
  const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise,stream=await download.createReadStream(),parts=[];for await(const part of stream)parts.push(part);const mesh=parseOBJ(Buffer.concat(parts).toString());expect(mesh.faces.every(f=>f.length===3)).toBe(true);expect(inspectMesh(mesh).boundaryEdges).toBe(0);
  await page.locator('#color').selectOption('solid');await page.locator('#timeline').fill('2');await expect(page.locator('#state-label')).toHaveText('Choose facet');await page.locator('#overlay-delaunayBall').check();await page.locator('#overlay-newFacets').check();await page.locator('#inspect-facet').click();await expect(page.locator('#dialog-body')).toContainText('Surface ball center');await expect(page.locator('#dialog-body')).toContainText('Not inserted in this state');await page.screenshot({path:'artifacts/delaunay-inspector.png',fullPage:true});await page.locator('#close-dialog').click();
  await page.locator('#next').click();await expect(page.locator('#state-label')).toHaveText('Insert surface sample');await page.screenshot({path:'artifacts/delaunay-insertion.png',fullPage:true});
  await page.locator('#help').click();await expect(page.locator('#dialog-body')).toContainText('dual Voronoi');expect(await page.locator('#dialog-body').innerText()).not.toMatch(/Worker|sandbox|implementation|cache/);await page.locator('#close-dialog').click();expect(errors).toEqual([]);expect(external).toEqual([]);
});
test('fourth demo validates editable priorities, retains output and cancels custom loops',async({page})=>{
  await ready(page);await page.locator('#model').selectOption('sphere');await page.locator('#maxInsertions').fill('1');await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed');const before=await page.locator('#result-counts').innerText();
  await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function facetPriority(){return NaN;}'));await page.locator('#apply').click();await expect(page.locator('#status')).toContainText('facetPriority must return');await expect(page.locator('#result-counts')).toHaveText(before);
  await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function facetPriority(){while(true){}}'));await page.locator('#apply').click();await expect(page.locator('#cancel')).toBeVisible();await page.locator('#cancel').click();await expect(page.locator('#status')).toContainText('canceled');await expect(page.locator('#result-counts')).toHaveText(before);
});
test('default surface refinement completes and the fourth demo fits a narrow viewport',async({page})=>{
  await ready(page);await page.locator('#model').selectOption('sphere');await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed',{timeout:65000});await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');await page.screenshot({path:'artifacts/delaunay-default.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await expect(page.locator('.design-credit')).toBeVisible();await page.screenshot({path:'artifacts/delaunay-mobile.png',fullPage:true});
});
