import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {example} from '../app/js/io/examples.js';
import {parseOBJ,exportOBJ} from '../app/js/io/obj.js';
import {Mesh,inspectMesh} from '../app/js/core/mesh.js';
import {analyze,fidelity} from '../app/js/metrics/quality.js';
import {SnapshotHistory} from '../app/js/execution/history.js';
import {runIsotropic} from '../app/js/algorithms/isotropic.js';
import {runQuadDominant} from '../app/js/algorithms/quad-dominant.js';
import {runDualContouring} from '../app/js/algorithms/dual-contouring.js';
import {validateConfig} from '../app/js/execution/config.js';
const methods={isotropic:runIsotropic,'quad-dominant':runQuadDominant,'dual-contouring':runDualContouring};
const configs={};for(const id of Object.keys(methods)){const config=validateConfig(JSON.parse(await readFile(`app/demos/${id}.json`,'utf8')));configs[id]={parameters:Object.fromEntries(config.parameters.map(p=>[p.id,p.default])),sources:Object.fromEntries(await Promise.all(config.editable.map(async f=>[f.id,await readFile('app/'+f.path.slice(2),'utf8')])))};}
const hole=example('patch');hole.faces=hole.faces.filter((_,id)=>!([60,61,62,63].includes(id)));
const box=example('box'),twoBoxes={name:'Two components',positions:[...box.positions.map(p=>[p[0]-1.5,p[1],p[2]]),...box.positions.map(p=>[p[0]+1.5,p[1],p[2]])],faces:[...box.faces,...box.faces.map(f=>f.map(id=>id+8))]};
const sliver={name:'Thin triangles',positions:[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0.0001,0.5,0]],faces:[[0,1,4],[1,2,4],[2,3,4],[3,0,4]]};
const thin={...box,name:'Thin closed box',positions:box.positions.map(([x,y,z])=>[x,y,z*0.005])};
const scaled={...box,name:'Translated small box',positions:box.positions.map(p=>p.map((v,i)=>v*0.01+[1000,-500,250][i]))};
const cases=[
  ['isotropic','patch',example('patch'),{iterations:2}],
  ['isotropic','dense sphere',example('sphere',true),{iterations:2,targetRatio:0.12}],
  ['isotropic','head',parseOBJ(await readFile('app/examples/human-head.obj','utf8'),'Human head'),{iterations:2,targetRatio:0.06}],
  ['isotropic','patch with hole',hole,{iterations:2,targetRatio:0.12}],
  ['isotropic','two components',twoBoxes,{iterations:1,targetRatio:0.12}],
  ['isotropic','thin triangles',sliver,{iterations:2,targetRatio:0.15}],
  ['quad-dominant','patch',example('patch'),{iterations:4}],
  ['quad-dominant','dense cylinder',example('cylinder',true),{iterations:6}],
  ['quad-dominant','sphere',example('sphere'),{iterations:6,targetRatio:0.15}],
  ['quad-dominant','thin triangles',sliver,{iterations:4,targetRatio:0.15}],
  ['quad-dominant','box',box,{iterations:4,targetRatio:0.2}],
  ['dual-contouring','sphere depth 3',example('sphere'),{depth:3}],
  ['dual-contouring','sphere depth 5 rotated',example('sphere'),{depth:5,gridRotation:25}],
  ['dual-contouring','torus',example('torus'),{depth:4}],
  ['dual-contouring','two components',twoBoxes,{depth:4}],
  ['dual-contouring','scaled and translated',scaled,{depth:3,gridRotation:25}],
  ['dual-contouring','unresolved thin shell',thin,{depth:3},/No active cells|intersections|manifold|triangulation|polygon/i]
];
const rows=[];
for(const [algorithm,label,source,changes,expectedError] of cases){
  const started=performance.now(),original=parseOBJ(exportOBJ(source),label),importMs=performance.now()-started,parameters={...configs[algorithm].parameters,...changes},before=JSON.stringify(original),history=new SnapshotHistory();
  let validationMs=0,serializationMs=0,serializedBytes=0,states=0,output,error=null;
  const runStart=performance.now();
  try{output=methods[algorithm]({original,parameters,sources:configs[algorithm].sources},event=>{if(event.type!=='snapshot')return;states++;let t=performance.now();const report=inspectMesh(event.snapshot.mesh);validationMs+=performance.now()-t;assert.ok(report.valid,`${label}: ${report.errors[0]}`);t=performance.now();serializedBytes+=JSON.stringify(event.snapshot).length*2;serializationMs+=performance.now()-t;history.add(event.snapshot);});}
  catch(failure){if(!expectedError||!expectedError.test(failure.message))throw failure;error=failure.message;}
  const wallMs=performance.now()-runStart;assert.equal(JSON.stringify(original),before,`${label} changed its input`);
  if(expectedError)assert.ok(error,`${label} should report unresolved geometry`);
  let metricsMs=0,quality=null,relativeDistance=null;
  if(output){const t=performance.now(),report=inspectMesh(output);assert.ok(report.valid);const result=analyze(output),f=fidelity(original,output);metricsMs=performance.now()-t;quality={faces:result.faces,quads:result.counts.quads,triangleQuality:result.triangles.quality.mean,quadAngleError:result.quads.angularError.mean};relativeDistance=f.max/f.extent;
    const m=new Mesh(output);if(algorithm==='dual-contouring')assert.equal(report.boundaryEdges,0);
  }
  const row={algorithm,label,parameters,importMs,wallMs,calculationMs:Math.max(0,wallMs-validationMs-serializationMs),validationMs,serializationMs,serializedBytes,states,retainedStates:history.items.length,retainedBytes:history.bytes,metricsMs,quality,relativeDistance,error,heapUsed:process.memoryUsage().heapUsed};rows.push(row);console.log(`${algorithm} · ${label}: ${error?'expected resolution diagnostic':`${quality.faces} faces`}`);
}
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/phase7-matrix.json',JSON.stringify({node:process.version,cases:rows},null,2)+'\n');console.log(`${rows.length} geometry/parameter cases verified.`);
