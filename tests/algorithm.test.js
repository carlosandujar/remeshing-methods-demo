import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { example } from '../app/js/io/examples.js';
import { Mesh, inspectMesh } from '../app/js/core/mesh.js';
import { classifyConstraints } from '../app/js/core/constraints.js';
import { bounds, distance } from '../app/js/core/math.js';
import { runIsotropic } from '../app/js/algorithms/isotropic.js';
import { analyze, featureAlignment } from '../app/js/metrics/quality.js';
import { SnapshotHistory } from '../app/js/execution/history.js';
import { validateConfig, validateParameters } from '../app/js/execution/config.js';
const config=validateConfig(JSON.parse(await readFile(new URL('../app/demos/isotropic.json',import.meta.url),'utf8')));
const parameters=Object.fromEntries(config.parameters.map(p=>[p.id,p.default]));
const sources=Object.fromEntries(await Promise.all(config.editable.map(async f=>[f.id,await readFile(new URL('../app/'+f.path.slice(2),import.meta.url),'utf8')])));
test('remeshing improves irregular patch, emits every phase and leaves input immutable',()=>{
  const original=example('patch'),before=structuredClone(original),events=[];
  const result=runIsotropic({original,parameters,sources,revision:3},event=>events.push(event));
  assert.deepEqual(original,before);assert.equal(inspectMesh(result).valid,true);
  assert.ok(analyze(result).triangles.quality.mean>analyze(original).triangles.quality.mean);
  const stages=new Set(events.filter(e=>e.type==='snapshot').map(e=>e.snapshot.stage));for(const s of ['triangulate','split','collapse','flip','smooth','equalize'])assert.ok(stages.has(s));
  const stats=events.at(-1).stats;for(const stage of ['split','collapse','flip','smooth','equalize'])assert.ok(stats[stage]>0,stage);
  const initial=new Mesh(original);classifyConstraints(initial,45,true);for(const id of initial.corners)assert.deepEqual(result.positions[id],original.positions[id]);
});
test('closed sharp box remains on original planes with original corners',()=>{
  const original=example('box'),result=runIsotropic({original,parameters:{...parameters,iterations:1,targetRatio:0.25},sources});
  assert.equal(inspectMesh(result).valid,true);assert.equal(inspectMesh(result).boundaryEdges,0);
  for(let i=0;i<8;i++)assert.deepEqual(result.positions[i],original.positions[i]);
  for(const p of result.positions)if(p)assert.ok(Math.min(Math.abs(Math.abs(p[0])-0.8),Math.abs(Math.abs(p[1])-0.65),Math.abs(Math.abs(p[2])-0.8))<1e-10);
});
test('invalid custom functions fail with useful diagnostics',()=>{
  assert.throws(()=>runIsotropic({original:example('patch'),parameters,sources:{...sources,targetLength:'function targetLength(){ return NaN; }'}}),/targetLength/);
  assert.throws(()=>runIsotropic({original:example('patch'),parameters,sources:{...sources,smoothVertex:'function smoothVertex(){ return [Infinity,0,0]; }'}}),/smoothVertex/);
});
test('every recorded boundary state stays on its original curves',()=>{
  const original=example('patch'),reference=new Mesh(original);classifyConstraints(reference,45,true);
  runIsotropic({original,parameters:{...parameters,iterations:2,detailSteps:true},sources},event=>{
    if(event.type==='snapshot'){const alignment=featureAlignment(reference.snapshot(),event.snapshot.mesh);assert.ok(alignment.drift.max<1e-10);assert.equal(inspectMesh(event.snapshot.mesh).valid,true);}
  });
});
test('ordinary and area-equalizing variants produce distinct valid results',()=>{
  const original=example('sphere'),plain=runIsotropic({original,parameters:{...parameters,iterations:1,areaWeighted:false},sources}),weighted=runIsotropic({original,parameters:{...parameters,iterations:1,areaWeighted:true},sources});
  assert.equal(inspectMesh(plain).valid,true);assert.equal(inspectMesh(weighted).valid,true);assert.notDeepEqual(plain.positions,weighted.positions);
});
test('history budget retains exact first and last snapshots and records eviction',()=>{
  const h=new SnapshotHistory(500,3);for(let i=0;i<12;i++)h.add({sequence:i,mesh:{positions:[[i,0,0]],faces:[]}});
  assert.equal(h.items[0].sequence,0);assert.equal(h.items.at(-1).sequence,11);assert.ok(h.evicted>0);assert.ok(h.items.length<=3);
});
test('config rejects unknown parameters and values outside declared limits',()=>{
  assert.throws(()=>validateParameters(config,{...parameters,extra:1}),/Unknown/);
  assert.throws(()=>validateParameters(config,{...parameters,iterations:0}),/Iterations/);
});
