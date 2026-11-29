import {test,expect} from '@playwright/test';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseOBJ} from '../app/js/io/obj.js';
test('static distribution runs all algorithms below a URL prefix and exports real quads',async({page})=>{
  test.setTimeout(120000);await promisify(execFile)(process.execPath,['scripts/package-static.js']);
  const manifest=JSON.parse(await readFile('dist/manifest.json','utf8'));
  for(const item of manifest.files){const bytes=await readFile('dist/'+item.path);expect(createHash('sha256').update(bytes).digest('hex')).toBe(item.sha256);}
  expect(manifest.files.some(f=>f.path.includes('node_modules'))).toBe(false);for(const path of ['LICENSE.txt','THIRD_PARTY_NOTICES.md','vendor/three/LICENSE','vendor/codemirror/LICENSE','vendor/delaunay/LICENSE.txt','examples/MAKEHUMAN-CC0.txt'])expect(manifest.files.some(f=>f.path===path)).toBe(true);
  const server=spawn(process.execPath,['scripts/serve.js'],{env:{...process.env,PORT:'0',STATIC_ROOT:'dist',BASE_PATH:'/teaching/remeshing'},stdio:['ignore','pipe','pipe']});
  try{
    const origin=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Static preview did not start.')),15000);server.once('error',e=>{clearTimeout(timer);reject(e);});server.stdout.on('data',chunk=>{const m=chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0]);}});});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));const failures=[];page.on('response',r=>{if(r.status()>=400)failures.push(r.url());});
    await page.goto(origin+'/teaching/remeshing/');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');await page.locator('#model').selectOption('box');
    for(const id of ['isotropic','quad-dominant','dual-contouring']){
      await page.locator('#algorithm').selectOption(id);if(id==='dual-contouring')await page.locator('#depth').fill('3');else{await page.locator('#targetRatio').fill('0.2');await page.locator('#iterations').fill('1');}
      await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed',{timeout:65000});await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');
    }
    const downloadPromise=page.waitForEvent('download');await page.locator('#export').click();const download=await downloadPromise,stream=await download.createReadStream(),parts=[];for await(const part of stream)parts.push(part);const mesh=parseOBJ(Buffer.concat(parts).toString('utf8'));expect(mesh.faces.length).toBeGreaterThan(20);expect(mesh.faces.every(f=>f.length===4)).toBe(true);
    await page.locator('#model').selectOption('sphere');await page.locator('#algorithm').selectOption('restricted-delaunay');await page.locator('#maxInsertions').fill('1');await page.locator('#run').click();await expect(page.locator('#status')).toContainText('Completed 1 insertion');await expect(page.locator('#analysis-state')).toHaveAttribute('data-state','ready');
    expect(errors).toEqual([]);expect(failures).toEqual([]);await page.screenshot({path:'artifacts/delaunay-distribution.png',fullPage:true});
  }finally{server.kill();}
});
