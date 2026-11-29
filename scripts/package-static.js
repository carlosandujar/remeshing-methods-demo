import {cp,lstat,readFile,readdir,realpath,rm,mkdir,writeFile} from 'node:fs/promises';
import {join,dirname,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
const workspace=await realpath(process.cwd()),output=join(workspace,'dist');
// Only replace this project's generated distribution, never a linked directory.
if(dirname(output)!==workspace)throw new Error('Invalid distribution path.');
try{const info=await lstat(output);if(info.isSymbolicLink()||!info.isDirectory())throw new Error('dist must be a normal generated directory.');}catch(error){if(error.code!=='ENOENT')throw error;}
await rm(output,{recursive:true,force:true});await mkdir(output);await cp(join(workspace,'app'),output,{recursive:true});
await cp(join(workspace,'LICENSE'),join(output,'LICENSE.txt'));await cp(join(workspace,'THIRD_PARTY_NOTICES.md'),join(output,'THIRD_PARTY_NOTICES.md'));await writeFile(join(output,'.nojekyll'),'');
const files=[];async function walk(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const path=join(dir,entry.name);if(entry.isDirectory())await walk(path);else{const bytes=await readFile(path);files.push({path:relative(output,path).split(sep).join('/'),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}}}await walk(output);files.sort((a,b)=>a.path.localeCompare(b.path));
await writeFile(join(output,'manifest.json'),JSON.stringify({version:JSON.parse(await readFile(join(workspace,'package.json'),'utf8')).version,files},null,2)+'\n');console.log(`Prepared ${files.length} static files in ${output}`);
