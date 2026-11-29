import {test,expect} from '@playwright/test';
const ready=async page=>{await page.goto('/');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');};
const diagnostics=page=>page.evaluate(async()=> (await import('/js/app.js')).applicationDiagnostics());
test('student-facing header, tooltips and method guides omit implementation notices',async({page})=>{
  await ready(page);await expect(page.locator('.design-credit')).toHaveText('Designed by C. Andujar');await expect(page.locator('.brand svg')).toHaveCount(0);await expect(page.locator('.view-number')).toHaveCount(0);
  expect(await page.locator('body').innerText()).not.toMatch(/Cameras linked|Independent selection|Shared coordinates|cached|Browser-local/);
  await page.locator('#targetRatio').focus();await expect(page.getByRole('tooltip')).toContainText('Desired edge length');await page.keyboard.press('Escape');await expect(page.getByRole('tooltip')).toBeHidden();
  for(const algorithm of ['isotropic','quad-dominant','dual-contouring','restricted-delaunay']){
    await page.locator('#algorithm').selectOption(algorithm);await page.locator('#help').click();const guide=await page.locator('#dialog-body').innerText();expect(guide).not.toMatch(/Worker|sandbox|implementation|docs\/|MB|evict|cache/);await page.locator('#close-dialog').click();
  }
});
test('cell points behind opaque and translucent surfaces are occluded',async({page})=>{
  await ready(page);
  const result=await page.evaluate(async()=>{
    const [{MeshViewer},{example},{bounds}]=await Promise.all([import('/js/viewer/viewer.js'),import('/js/io/examples.js'),import('/js/core/math.js')]);
    const host=document.createElement('div');Object.assign(host.style,{position:'fixed',left:'0',top:'0',width:'256px',height:'256px',zIndex:'10'});document.body.append(host);
    const viewer=new MeshViewer(host,()=>{},()=>{}),mesh=example('box');viewer.setMesh(mesh,bounds(mesh.positions));viewer.setDisplay({edges:false,vertices:false,features:false});viewer.camera.position.set(0,-4,0);viewer.controls.target.set(0,0,0);viewer.controls.update();
    const grid={min:[-1,-1,-1],step:1,resolution:2,transform:{center:[0,0,0],c:1,s:0},cells:[],signPoints:[]};
    const pixel=(referenceOnly,point)=>{viewer.setDiagnostics({kind:'dual',referenceOnly,grid,dualPoints:point?[point]:[],samples:[]},{dualPoints:true});viewer.render(true);const gl=viewer.renderer.getContext(),buffer=new Uint8Array(4);gl.readPixels(Math.floor(viewer.renderer.domElement.width/2),Math.floor(viewer.renderer.domElement.height/2),1,1,gl.RGBA,gl.UNSIGNED_BYTE,buffer);return [...buffer];};
    const values=[false,true].map(translucent=>({base:pixel(translucent,null),behind:pixel(translucent,[0,1.1,0]),front:pixel(translucent,[0,-1.1,0])}));viewer.dispose();host.remove();return values;
  });
  for(const mode of result){expect(mode.behind).toEqual(mode.base);expect(mode.front).not.toEqual(mode.base);expect(mode.base[3]).toBe(255);}
});
test('idle views stop drawing; repeated model replacements release geometry and workers',async({page})=>{
  await ready(page);await page.locator('#model').selectOption('box');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');
  await page.waitForTimeout(150);const first=await diagnostics(page);await page.waitForTimeout(250);const idle=await diagnostics(page);expect(idle.renderers.map(v=>v.frames)).toEqual(first.renderers.map(v=>v.frames));
  let before;
  for(let round=0;round<3;round++){
    for(const id of ['sphere','patch','box']){await page.locator('#model').selectOption(id);await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');}
    const now=await diagnostics(page);expect(now.workers).toEqual({calculation:false,analysis:false,frames:0});
    if(before)expect(now.renderers.map(v=>v.geometries)).toEqual(before.renderers.map(v=>v.geometries));before=now;
  }
  const frameCount=before.renderers[0].frames;const canvas=page.locator('#source-view canvas'),rect=await canvas.boundingBox();await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.wheel(0,-150);await expect.poll(async()=>(await diagnostics(page)).renderers[0].frames).toBeGreaterThan(frameCount);
});
test('unequal viewports synchronize camera pose and narrow layout retains the author credit',async({page})=>{
  await ready(page);const splitter=page.locator('#vertical-splitter');await splitter.focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
  const canvas=page.locator('#source-view canvas'),rect=await canvas.boundingBox();await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();await page.mouse.move(rect.x+rect.width/2+70,rect.y+rect.height/2+30,{steps:8});await page.mouse.up();
  const poses=await page.evaluate(async()=> (await import('/js/app.js')).applicationDiagnostics().cameras);for(const key of ['position','target'])poses[0][key].forEach((v,i)=>expect(v).toBeCloseTo(poses[1][key][i],12));expect(poses[0].aspect).not.toBe(poses[1].aspect);
  await page.setViewportSize({width:390,height:844});await expect(page.locator('.design-credit')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:'artifacts/phase7-mobile.png',fullPage:true});
});
test('failed quality analysis releases its worker and can recover on another model',async({page})=>{
  await ready(page);await page.route('**/execution/analysis-worker.js',route=>route.abort());await page.locator('#model').selectOption('box');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','error');
  expect((await diagnostics(page)).workers.analysis).toBe(false);await page.unroute('**/execution/analysis-worker.js');await page.locator('#model').selectOption('sphere');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');expect((await diagnostics(page)).workers.analysis).toBe(false);
});
