import { readFile,mkdir,writeFile } from 'node:fs/promises';
import { example } from '../app/js/io/examples.js';
import { runQuadDominant } from '../app/js/algorithms/quad-dominant.js';
import { runDualContouring } from '../app/js/algorithms/dual-contouring.js';
import { inspectMesh,Mesh } from '../app/js/core/mesh.js';
import { analyze,fidelity } from '../app/js/metrics/quality.js';
import { crossError } from '../app/js/core/direction-field.js';
import { sub } from '../app/js/core/math.js';
const rows=[];
for(const algorithm of ['quad-dominant','dual-contouring']){
  const config=JSON.parse(await readFile(`app/demos/${algorithm}.json`,'utf8')),parameters=Object.fromEntries(config.parameters.map(p=>[p.id,p.default])),sources=Object.fromEntries(await Promise.all(config.editable.map(async f=>[f.id,await readFile('app/'+f.path.slice(2),'utf8')])));
  for(const id of algorithm==='quad-dominant'?['patch','cylinder','sphere','box']:['box','sphere','cylinder','torus']){
    const original=example(id),start=performance.now();let stats,states=0;
    const output=(algorithm==='quad-dominant'?runQuadDominant:runDualContouring)({original,parameters,sources},event=>{if(event.type==='snapshot'){states++;const r=inspectMesh(event.snapshot.mesh);if(!r.valid)throw new Error(r.errors[0]);}if(event.type==='complete')stats=event.stats;});
    const elapsed=(performance.now()-start)/1000,q=analyze(output),f=fidelity(original,output),report=inspectMesh(output);
    const mesh=new Mesh(output),errors=output.field?[...mesh.edges.values()].map(e=>crossError(sub(output.positions[e.b],output.positions[e.a]),output.field[e.a])):[];
    const row={algorithm,model:id,seconds:Number(elapsed.toFixed(3)),faces:q.faces,quads:q.counts.quads,quadPercent:Number((q.counts.quads/q.faces*100).toFixed(1)),states,boundaryEdges:report.boundaryEdges,meanFieldError:errors.length?errors.reduce((a,b)=>a+b,0)/errors.length:null,sampledRelativeDistance:f.max/f.extent,stats};rows.push(row);console.log(JSON.stringify(row));
  }
}
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/benchmark-phases-5-6.json',JSON.stringify(rows,null,2));
