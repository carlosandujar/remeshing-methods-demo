import { test,expect } from '@playwright/test';
const ready=async page=>{await page.goto('/');await expect(page.locator('#source-counts')).toContainText('V');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');await expect(page.locator('#status')).not.toContainText('failed');};
test('loads offline assets, renders both canvases, remeshes and replays cached states',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));const external=[];page.on('request',r=>{if(!r.url().startsWith('http://127.0.0.1:4174')&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))external.push(r.url());});
  await ready(page);expect(await page.locator('canvas').count()).toBe(2);
  const original=await page.locator('#source-counts').textContent();
  await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed',{timeout:30000});
  expect(await page.locator('#source-counts').textContent()).toBe(original);expect(await page.locator('#result-counts').textContent()).not.toBe(original);
  await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');
  await page.locator('#color').selectOption('quality');await expect(page.locator('#source-histogram')).toBeVisible();await expect(page.locator('#result-histogram')).toBeVisible();
  await page.locator('#timeline').fill('0');await expect(page.locator('#result-counts')).toHaveText(original);
  await page.locator('#next').click();await expect(page.locator('#state-label')).toHaveText('Triangulation');
  const last=await page.locator('#timeline').getAttribute('max');await page.locator('#timeline').fill(last);await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');
  expect(errors).toEqual([]);expect(external).toEqual([]);
  await page.screenshot({path:'artifacts/phase4-desktop.png',fullPage:true});
});
test('quad import preserves its polygon and independent selection',async({page})=>{
  await ready(page);
  await page.locator('#file').setInputFiles({name:'square.obj',mimeType:'text/plain',buffer:Buffer.from('v -1 -1 0\nv 1 -1 0\nv 1 1 0\nv -1 1 0\nf -4 -3 -2 -1')});
  await expect(page.locator('#source-counts')).toHaveText('4 V  ·  4 E  ·  1 F');
  const canvas=page.locator('#source-view canvas'),box=await canvas.boundingBox();await canvas.click({position:{x:box.width/2,y:box.height/2}});
  await expect(page.locator('#source-selection')).toContainText('Face 0');await expect(page.locator('#result-selection')).toBeHidden();
  await page.locator('#model').selectOption('box');await expect(page.locator('#source-counts')).toHaveText('8 V  ·  12 E  ·  6 F');
  await expect(page.locator('#source-selection')).toBeHidden();
});
test('invalid code preserves last completed result and a loop can be canceled',async({page})=>{
  await ready(page);await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed');
  const result=await page.locator('#result-counts').textContent();
  await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function targetLength() { return NaN; }'));
  await page.locator('#apply').click();await expect(page.locator('#status')).toContainText('targetLength must return');await expect(page.locator('#result-counts')).toHaveText(result);
  await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function targetLength() { while (true) {} }'));
  await page.locator('#apply').click();await expect(page.locator('#cancel')).toBeVisible();await page.waitForTimeout(200);await page.locator('#cancel').click();
  await expect(page.locator('#status')).toContainText('canceled');await expect(page.locator('#result-counts')).toHaveText(result);await expect(page.locator('#run')).toBeEnabled();
});
test('changing model supersedes active work and keeps its own history',async({page})=>{
  await ready(page);await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function targetLength() { while (true) {} }'));await page.locator('#apply').click();
  await page.locator('#model').selectOption('box');await expect(page.locator('#source-counts')).toHaveText('8 V  ·  12 E  ·  6 F');await expect(page.locator('#result-counts')).toHaveText('8 V  ·  12 E  ·  6 F');await expect(page.locator('#run')).toBeEnabled();
});
test('sandbox blocks network from editable code',async({page})=>{
  await ready(page);let escaped=false;page.on('request',r=>{if(r.url().includes('sandbox-probe'))escaped=true;});
  await page.evaluate(()=>document.querySelector('.CodeMirror').CodeMirror.setValue('function targetLength(c) { fetch("http://127.0.0.1:4174/sandbox-probe").catch(() => {}); return c.baseLength; }'));
  await page.locator('#iterations').fill('1');await page.locator('#apply').click();await expect(page.locator('#status')).toContainText('Completed');expect(escaped).toBe(false);
});
test('responsive layout keeps both viewers and controls usable',async({page})=>{
  await page.setViewportSize({width:760,height:1100});await ready(page);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:'artifacts/phase4-narrow.png',fullPage:true});
});
test('camera orbit, pan and zoom stay synchronized',async({page})=>{
  await ready(page);await page.locator('#model').selectOption('sphere');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');
  await page.addStyleTag({content:'.viewport>:not(canvas){visibility:hidden!important} #viewers{grid-template-columns:minmax(0,1fr) 4px minmax(0,1fr)!important}'});
  const source=page.locator('#source-view canvas'),result=page.locator('#result-view canvas');
  const box=await source.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+100,y+40,{steps:12});await page.mouse.up();
  await page.mouse.down({button:'right'});await page.mouse.move(x+130,y+15,{steps:8});await page.mouse.up({button:'right'});
  await page.mouse.wheel(0,-250);await page.waitForTimeout(250);
  const left=await source.screenshot(),right=await result.screenshot();expect(left.equals(right)).toBe(true);
});
test('loading a deferred OBJ cannot launch a run on the previous model',async({page})=>{
  await ready(page);
  await page.route('**/examples/human-head.obj',async route=>{await new Promise(resolve=>setTimeout(resolve,1200));await route.continue();});
  await page.locator('#model').selectOption('head');await expect(page.locator('#run')).toBeDisabled();await expect(page.locator('#apply')).toBeDisabled();
  await expect(page.locator('#source-counts')).toContainText('2,198 F');await expect(page.locator('#result-counts')).toContainText('2,198 F');await expect(page.locator('#run')).toBeEnabled();
});
