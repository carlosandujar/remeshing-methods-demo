import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { example } from '../app/js/io/examples.js';
import { Mesh, inspectMesh } from '../app/js/core/mesh.js';
import { classifyConstraints } from '../app/js/core/constraints.js';
import { DirectionField, crossError } from '../app/js/core/direction-field.js';
import { SurfaceIndex } from '../app/js/core/spatial.js';
import { solveQEF } from '../app/js/core/qef.js';
import { solveSymmetric } from '../app/js/core/linear.js';
import { runQuadDominant } from '../app/js/algorithms/quad-dominant.js';
import { runDualContouring } from '../app/js/algorithms/dual-contouring.js';
import { analyze, featureAlignment } from '../app/js/metrics/quality.js';
import { distance } from '../app/js/core/math.js';
import { dot, cross } from '../app/js/core/math.js';
import { triangulateMesh } from '../app/js/io/obj.js';
import { validateConfig,validateParameters } from '../app/js/execution/config.js';
async function demo(id){const config=JSON.parse(await readFile(`app/demos/${id}.json`,'utf8')),parameters=Object.fromEntries(config.parameters.map(p=>[p.id,p.default])),sources=Object.fromEntries(await Promise.all(config.editable.map(async f=>[f.id,await readFile('app/'+f.path.slice(2),'utf8')])));return {parameters,sources};}
const quad=await demo('quad-dominant'),dual=await demo('dual-contouring');
test('symmetric eigensolver handles coupling and rank deficiency',()=>{
  const a=[[2,1,0],[1,3,0],[0,0,0]],x=solveSymmetric(a,[4,7,0]);assert.ok(distance(x,[1,2,0])<1e-10);
});
test('QEF recovers a corner, planar rank and an in-box constrained solution',()=>{
  const samples=[{point:[0.2,0.5,0.5],normal:[1,0,0]},{point:[0.5,0.3,0.5],normal:[0,1,0]},{point:[0.5,0.5,0.4],normal:[0,0,1]}];
  const q=solveQEF(samples,[0,0,0],[1,1,1],0);assert.ok(distance(q.point,[0.2,0.3,0.4])<1e-10);assert.equal(q.rank,3);
  const plane=solveQEF(samples.slice(0,1),[0,0,0],[1,1,1],0);assert.equal(plane.rank,1);assert.ok(plane.point.every(Number.isFinite));
  const outside=solveQEF([{point:[2,0.5,0.5],normal:[1,0,0]}],[0,0,0],[1,1,1],0);assert.equal(outside.point[0],1);
});
test('AABB ray intersections deduplicate shared triangles and preserve geometric normals',()=>{
  const s=new SurfaceIndex(example('box')),hits=s.rayIntersections([-2,0,0],[1,0,0],4);assert.equal(hits.length,2);assert.ok(Math.abs(hits[0].point[0]+0.8)<1e-10);assert.ok(Math.abs(hits[1].point[0]-0.8)<1e-10);
});
test('fourfold frame ambiguity is irrelevant and planar uncertainty stays explicit',()=>{
  const f={x:[1,0,0],y:[0,1,0],n:[0,0,1]};assert.equal(crossError([-1,0,0],f),0);assert.equal(crossError([0,1,0],f),0);
  const data={positions:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[[0,1,2],[0,2,3]]},field=new DirectionField(data,4);assert.ok(field.frames.every(f=>f.confidence<1e-8));assert.ok(field.sample([0.2,0.3,0]).x.every(Number.isFinite));
});
test('cylinder principal cross contains its axial tangent away from the rims',()=>{
  const field=new DirectionField(example('cylinder'),4),frame=field.sample([0.65,0,0]);assert.ok(Math.max(Math.abs(frame.x[2]),Math.abs(frame.y[2]))>0.95);assert.ok(frame.confidence>0.5);
});
test('incremental quad remeshing emits alignment and genuine manifold quads',()=>{
  const original=example('cylinder'),before=structuredClone(original),stages=[],result=runQuadDominant({original,...quad,parameters:{...quad.parameters,iterations:4}},event=>{if(event.type==='snapshot'){stages.push(event.snapshot.stage);assert.equal(inspectMesh(event.snapshot.mesh).valid,true);}});
  assert.deepEqual(original,before);assert.equal(inspectMesh(result).valid,true);assert.ok(result.faces.filter(f=>f?.length===4).length>20);
  for(const stage of ['field','prepare','align','connectivity','extract','postprocess'])assert.ok(stages.includes(stage));
  const reference=new Mesh(original);classifyConstraints(reference,45,true);assert.ok(featureAlignment(reference.snapshot(),result).drift.max<1e-9);
});
test('quad callbacks reject invalid displacement and acceptance scores',()=>{
  assert.throws(()=>runQuadDominant({original:example('patch'),...quad,sources:{...quad.sources,alignVertex:'function alignVertex(){return [NaN,0];}'}}),/alignVertex/);
});
for(const id of ['box','sphere','cylinder','torus'])test(`dual contouring produces a closed oriented quad ${id}`,()=>{
  const original=example(id),before=structuredClone(original),stages=[],result=runDualContouring({original,...dual,parameters:{...dual.parameters,depth:3}},event=>{if(event.type==='snapshot')stages.push(event.snapshot.stage);});
  assert.deepEqual(original,before);const report=inspectMesh(result);assert.equal(report.valid,true,report.errors[0]);assert.equal(report.boundaryEdges,0);assert.ok(result.faces.length>0);assert.ok(result.faces.every(f=>f.length===4));
  const volume=triangulateMesh(result).triangles.reduce((sum,t)=>sum+dot(result.positions[t[0]],cross(result.positions[t[1]],result.positions[t[2]]))/6,0);assert.ok(volume>0);
  for(const stage of ['classify','hermite','vertices','extract'])assert.ok(stages.includes(stage));
});
test('QEF preserves sharp box planes better than centroid placement',()=>{
  const original=example('box'),qef=runDualContouring({original,...dual,parameters:{...dual.parameters,depth:3}}),centroid=runDualContouring({original,...dual,parameters:{...dual.parameters,depth:3,placement:'centroid'}}),surface=new SurfaceIndex(original);
  const max=data=>Math.max(...data.positions.map(p=>surface.closest(p).distance));assert.ok(max(qef)<max(centroid)*0.01);assert.notDeepEqual(qef.positions,centroid.positions);
});
test('dual rejects open input, nonfinite and out-of-cell custom placements',()=>{
  assert.throws(()=>runDualContouring({original:example('patch'),...dual}),/closed/);
  for(const code of ['return [NaN,0,0];','return [1e9,0,0];'])assert.throws(()=>runDualContouring({original:example('box'),...dual,sources:{placeVertex:`function placeVertex(){${code}}`}}),/placeVertex/);
});
test('dual snapshots expose exact stage data, resolution and rotated-grid bounds',()=>{
  const stages=[];runDualContouring({original:example('box'),...dual,parameters:{...dual.parameters,depth:3,gridRotation:25}},e=>{if(e.type==='snapshot')stages.push(e.snapshot);});
  assert.equal(stages[0].diagnostics.samples.length,0);assert.equal(stages[0].diagnostics.grid.resolution,8);assert.equal(stages[0].diagnostics.grid.cells[0].vertex,null);
  assert.ok(stages[1].diagnostics.samples.length>0);assert.equal(stages[1].diagnostics.grid.cells[0].vertex,null);assert.ok(stages[2].diagnostics.dualPoints.length>0);assert.equal(stages[3].diagnostics.referenceOnly,false);
  const {grid,dualPoints}=stages[3].diagnostics,{center,c,s}=grid.transform;
  for(const cell of grid.cells){const d=dualPoints[cell.vertex].map((v,i)=>v-center[i]),p=[c*d[0]+s*d[1],-s*d[0]+c*d[1],d[2]];assert.ok(p.every((v,i)=>v>=cell.min[i]-1e-10&&v<=cell.min[i]+grid.step+1e-10));}
});
test('all demo descriptors validate and reject parameters from other algorithms',async()=>{
  for(const id of ['isotropic','quad-dominant','dual-contouring']){const c=validateConfig(JSON.parse(await readFile(`app/demos/${id}.json`,'utf8')));validateParameters(c,Object.fromEntries(c.parameters.map(p=>[p.id,p.default])));assert.throws(()=>validateParameters(c,{badParameter:1}),/Unknown/);}
});
