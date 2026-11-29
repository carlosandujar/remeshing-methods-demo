import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
const chrome='C:/Program Files (x86)/Google/Chrome/Application/chrome.exe';
const executablePath=process.env.BROWSER_EXECUTABLE||(existsSync(chrome)?chrome:undefined);
export default defineConfig({
  testDir:'tests',testMatch:'*.spec.js',workers:1,timeout:90000,expect:{timeout:15000},
  use:{baseURL:'http://127.0.0.1:4174',viewport:{width:1440,height:1000},headless:true,launchOptions:{executablePath,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']},screenshot:'only-on-failure',trace:'retain-on-failure'},
  webServer:{command:'node scripts/serve.js',url:'http://127.0.0.1:4174',reuseExistingServer:true,timeout:20000}
});
