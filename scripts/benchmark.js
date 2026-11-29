import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { example } from '../app/js/io/examples.js';
import { parseOBJ } from '../app/js/io/obj.js';
import { inspectMesh } from '../app/js/core/mesh.js';
import { runIsotropic } from '../app/js/algorithms/isotropic.js';
import { analyze,fidelity } from '../app/js/metrics/quality.js';
const config=JSON.parse(await readFile('app/demos/isotropic.json','utf8'));
const parameters=Object.fromEntries(config.parameters.map(p=>[p.id,p.default]));
const sources=Object.fromEntries(await Promise.all(config.editable.map(async f=>[f.id,await readFile('app/'+f.path.slice(2),'utf8')])));
const results=[];
for(const id of ['patch','sphere','torus','cylinder','box','head']) {
  const original=id==='head'?parseOBJ(await readFile('app/examples/human-head.obj','utf8'),'Human head'):example(id);
  const before=analyze(original),start=performance.now();let states=0,stats;
  const result=runIsotropic({original,parameters,sources,revision:1},event=>{
    if(event.type==='snapshot'){states++;const report=inspectMesh(event.snapshot.mesh);if(!report.valid)throw new Error(`${id}, ${event.snapshot.stage}: ${report.errors[0]}`);}
    if(event.type==='complete')stats=event.stats;
  });
  const seconds=(performance.now()-start)/1000,after=analyze(result),error=fidelity(original,result);
  const row={model:id,inputFaces:before.faces,resultFaces:after.faces,seconds:Number(seconds.toFixed(3)),states,meanTriangleQualityBefore:before.triangles.quality.mean,meanTriangleQualityAfter:after.triangles.quality.mean,sampledRelativeDistanceMax:error.max/error.extent,stats};
  results.push(row);console.log(JSON.stringify(row));
}
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/benchmark.json',JSON.stringify(results,null,2)+'\n');
