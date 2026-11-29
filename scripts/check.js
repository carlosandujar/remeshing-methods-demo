import { readdir,readFile } from 'node:fs/promises';
import { resolve,join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { validateConfig, demoIds } from '../app/js/execution/config.js';
const files=[];
async function walk(dir){for(const item of await readdir(dir,{withFileTypes:true})){const path=join(dir,item.name);if(item.isDirectory())await walk(path);else if(item.name.endsWith('.js'))files.push(path);}}
await walk('app/js');await walk('app/editable');await walk('scripts');
for(const file of files){const check=spawnSync(process.execPath,['--check',resolve(file)],{encoding:'utf8'});if(check.status!==0){process.stderr.write(check.stderr);process.exit(1);}}
for(const id of demoIds)validateConfig(JSON.parse(await readFile(`app/demos/${id}.json`,'utf8')));
console.log(`${files.length} JavaScript files parsed; ${demoIds.length} demo configurations validated.`);
