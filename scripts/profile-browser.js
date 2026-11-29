import {chromium} from '@playwright/test';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
const chrome='C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const server=spawn(process.execPath,['scripts/serve.js'],{env:{...process.env,PORT:'0',BASE_PATH:'',STATIC_ROOT:'app'},stdio:['ignore','pipe','pipe']});
let browser,page;
try{
  const origin=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Preview did not start.')),15000);server.once('error',e=>{clearTimeout(timer);reject(e);});server.stdout.on('data',chunk=>{const match=chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/);if(match){clearTimeout(timer);resolve(match[0]);}});});
  browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||(existsSync(chrome)?chrome:undefined),args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});page=await browser.newPage({viewport:{width:1440,height:1000},locale:'en-US'});await page.goto(origin);await page.waitForFunction(()=>document.querySelector('#analysis-state').dataset.state==='ready');
  await page.locator('#file').setInputFiles('app/examples/human-head.obj');await page.waitForFunction(()=>document.querySelector('#source-counts').textContent.replace(/[^0-9]/g,'').endsWith('2198'));await page.waitForFunction(()=>document.querySelector('#analysis-state').dataset.state==='ready');
  const cases=[];
  for(const [algorithm,model,dense] of [['isotropic','sphere',true],['quad-dominant','cylinder',false],['dual-contouring','box',false]]){
    await page.locator('#algorithm').selectOption(algorithm);await page.locator('#model').selectOption(model);await page.locator('#dense').setChecked(dense);await page.waitForFunction(()=>document.querySelector('#analysis-state').dataset.state==='ready');
    await page.locator('#run').click();await page.waitForFunction(()=>!document.querySelector('#cancel').hidden?false:document.querySelector('#status').textContent.includes('Completed'),{},{timeout:75000});await page.waitForFunction(()=>document.querySelector('#analysis-state').dataset.state==='ready',{},{timeout:30000});await page.waitForFunction(()=>document.querySelectorAll('iframe').length===0);
    const result=await page.evaluate(async()=>{const app=await import(new URL('js/app.js',location.href).href);return {rendering:app.measureRendering(3),...app.applicationDiagnostics(),heap:performance.memory?.usedJSHeapSize||null};});cases.push({algorithm,model,dense,...result});console.log(`${algorithm}: ${result.timings.runs.at(-1).wallMs.toFixed(0)} ms calculation wall time; ${(result.history.bytes/1048576).toFixed(2)} MiB history`);
  }
  await mkdir('artifacts',{recursive:true});await writeFile('artifacts/phase7-browser-profile.json',JSON.stringify({browser:browser.version(),rendering:'SwiftShader software WebGL, 1440x1000, DPR 1',node:process.version,cases},null,2)+'\n');await page.screenshot({path:'artifacts/phase7-desktop.png',fullPage:true});
}catch(error){if(page){console.error(await page.locator('#status').textContent());await mkdir('artifacts',{recursive:true});await page.screenshot({path:'artifacts/phase7-profile-error.png',fullPage:true});}throw error;}finally{await browser?.close();server.kill();}
