import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runRestrictedDelaunay,restrictedComplex,tetraCircumcenter} from '../app/js/algorithms/restricted-delaunay.js';
import {example} from '../app/js/io/examples.js';
import {SurfaceIndex} from '../app/js/core/spatial.js';
import {Mesh,inspectMesh} from '../app/js/core/mesh.js';
import {distance,bounds,dot,cross} from '../app/js/core/math.js';
import {validateConfig,validateParameters,demoIds} from '../app/js/execution/config.js';
import {exportOBJ,parseOBJ} from '../app/js/io/obj.js';
const config=validateConfig(JSON.parse(readFileSync('app/demos/restricted-delaunay.json'))),parameters=Object.fromEntries(config.parameters.map(p=>[p.id,p.default])),sources={facetPriority:readFileSync('app/editable/facet-priority.js','utf8')};
const run=(original,p={},emit=()=>{},code=sources)=>runRestrictedDelaunay({original,parameters:{...parameters,...p},sources:code},emit);
const euler=data=>{const m=new Mesh(data);return m.vertices.filter(v=>v.faces.size).length-m.edges.size+data.faces.length;};

test('fourth descriptor validates its parameters and editable contract',()=>{
  assert.ok(demoIds.includes(config.id));validateParameters(config,parameters);
  assert.throws(()=>validateParameters(config,{...parameters,initialSamples:25.5}),/Initial samples/);
  assert.throws(()=>validateParameters(config,{...parameters,minAngle:31}),/Minimum angle/);
});
test('tetrahedron circumcenters are equidistant and singular inputs are explicit',()=>{
  const p=[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],center=tetraCircumcenter(...p);assert.deepEqual(center,[.5,.5,.5]);
  for(const point of p)assert.ok(Math.abs(distance(point,center)-Math.sqrt(.75))<1e-12);
  assert.equal(tetraCircumcenter([0,0,0],[1,0,0],[0,1,0],[1,1,0]),null);
});
for(const id of ['sphere','torus'])test(`restricted ${id} preserves closure, orientation, Euler characteristic and original geometry`,()=>{
  const original=example(id),before=structuredClone(original),states=[];let complete;
  const result=run(original,{maxInsertions:8},e=>{if(e.type==='snapshot')states.push(e.snapshot);if(e.type==='complete')complete=e;});
  assert.deepEqual(original,before);const report=inspectMesh(result);assert.equal(report.valid,true,report.errors[0]);assert.equal(report.boundaryEdges,0);assert.equal(report.components,1);assert.equal(euler(result),euler(original));assert.ok(result.faces.every(f=>f.length===3));
  assert.equal(complete.stats.stopReason,'Insertion budget reached');assert.equal(complete.stats.insertions,8);assert.equal(complete.stats.criteriaMet,false);
  const surface=new SurfaceIndex(original),scale=bounds(original.positions).extent;
  for(const point of result.positions)assert.ok(surface.closest(point).distance<scale*1e-8);
  for(const s of states){assert.equal(inspectMesh(s.mesh).valid,true);assert.ok(s.mesh!==original);}
  const chosen=states.find(s=>s.stage==='choose'),inserted=states.find(s=>s.stage==='refine');assert.ok(chosen);assert.deepEqual(chosen.diagnostics.selected.center,inserted.diagnostics.inserted);
  const ball=chosen.diagnostics.selected;for(const point of ball.points)assert.ok(Math.abs(distance(point,ball.center)-ball.radius)<scale*1e-8);
  for(const point of chosen.diagnostics.points)assert.ok(distance(point,ball.center)>=ball.radius-scale*1e-8);
  const parsed=parseOBJ(exportOBJ(result));assert.equal(inspectMesh(parsed).boundaryEdges,0);assert.equal(parsed.faces.length,result.faces.length);
});
test('restricted complex includes both finite dual segments and hull rays and empty surface balls',()=>{
  let sample;run(example('torus'),{maxInsertions:0},e=>{if(e.type==='snapshot')sample=e.snapshot.diagnostics.points;});
  const surface=new SurfaceIndex(example('torus')),complex=restrictedComplex(sample,surface);
  assert.ok(complex.facets.some(f=>f.dualKind==='segment'));assert.ok(complex.facets.some(f=>f.dualKind==='ray'));
  for(const f of complex.facets){assert.ok(surface.closest(f.center).distance<1e-8);for(const p of sample)assert.ok(distance(p,f.center)>=f.radius-1e-8);}
});
test('cospherical box samples retain hull facets without perturbing the sites',()=>{
  const box=example('box'),before=structuredClone(box.positions),complex=restrictedComplex(box.positions,new SurfaceIndex(box));
  const output={positions:box.positions,faces:complex.facets.map(f=>f.ids)};assert.equal(inspectMesh(output).valid,true);assert.equal(inspectMesh(output).boundaryEdges,0);assert.equal(euler(output),2);assert.deepEqual(box.positions,before);
  for(const f of complex.facets){assert.equal(f.dualKind,'ray');for(const p of box.positions)assert.ok(distance(p,f.center)>=f.radius-1e-8);}
});
test('initial sampling covers disconnected closed components',()=>{
  const sphere=example('sphere'),offset=sphere.positions.length,original={positions:[...sphere.positions,...sphere.positions.map(p=>[p[0]+4,p[1],p[2]])],faces:[...sphere.faces,...sphere.faces.map(f=>f.map(i=>i+offset))]};
  const result=run(original,{initialSamples:96,maxInsertions:0});assert.equal(inspectMesh(result).components,2);assert.equal(inspectMesh(result).boundaryEdges,0);assert.equal(euler(result),4);
});
test('uniform criteria can be satisfied without insertions and priority cannot suppress failing facets',()=>{
  let done;run(example('sphere'),{targetRatio:.5,approximation:.2,minAngle:0,maxInsertions:0},e=>{if(e.type==='complete')done=e;});assert.equal(done.stats.criteriaMet,true);assert.equal(done.stats.stopReason,'Criteria satisfied');
  run(example('sphere'),{maxInsertions:1},()=>{},{facetPriority:'function facetPriority(){return 0;}'});
  assert.throws(()=>run(example('sphere'),{maxInsertions:1},()=>{},{facetPriority:'function facetPriority(){return NaN;}'}),/facetPriority/);
});
test('seeded replay is deterministic and normalization preserves translated/scaled results',()=>{
  const original=example('sphere'),p={maxInsertions:0},a=run(original,p),b=run(original,p);assert.deepEqual(a,b);
  const modified={...original,positions:original.positions.map(p=>p.map((x,i)=>x*3+[20,-11,7][i]))},scaled=run(modified,p);
  assert.deepEqual(a.faces,scaled.faces);a.positions.forEach((p,id)=>p.forEach((x,i)=>assert.ok(Math.abs(scaled.positions[id][i]-(x*3+[20,-11,7][i]))<1e-8)));
  assert.notDeepEqual(a.positions,run(original,{...p,seed:43}).positions);
});
test('open, invalid, protected and underseeded inputs are rejected',()=>{
  assert.throws(()=>run(example('patch')),/closed/);
  assert.throws(()=>run({...example('sphere'),constraints:[['0:1',0]]}),/protected/);
  assert.throws(()=>run({...example('sphere'),corners:[0]}),/protected/);
  assert.throws(()=>run(example('sphere'),{maxInsertions:-1}),/parameters/);
  const sphere=example('sphere'),positions=[],faces=[];for(let k=0;k<3;k++){const offset=positions.length;positions.push(...sphere.positions.map(p=>[p[0]+k*3,p[1],p[2]]));faces.push(...sphere.faces.map(f=>f.map(i=>i+offset)));}
  assert.throws(()=>run({positions,faces},{initialSamples:24,maxInsertions:0}),/at least 36/);
});
