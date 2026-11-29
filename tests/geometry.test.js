import test from 'node:test';
import assert from 'node:assert/strict';
import { Mesh, inspectMesh, triangleWorkingCopy } from '../app/js/core/mesh.js';
import { classifyConstraints } from '../app/js/core/constraints.js';
import { parseOBJ, triangulateMesh, exportOBJ } from '../app/js/io/obj.js';
import { example } from '../app/js/io/examples.js';
import { SurfaceIndex } from '../app/js/core/spatial.js';
import { analyze, triangleQuality, quadQuality, fidelity } from '../app/js/metrics/quality.js';
import { distance, mixedTriangleAreas } from '../app/js/core/math.js';

test('OBJ preserves quads, negative indices, slash references and concave polygons',()=>{
  const mesh=parseOBJ('v 0 0 0\nv 1 0 0\nv 1 1 0\nv 0 1 0\nf -4/1/1 -3/2/1 -2/3/1 -1/4/1');
  assert.equal(mesh.faces[0].length,4);assert.equal(triangulateMesh(mesh).triangles.length,2);
  assert.equal(analyze(mesh).edges,4);assert.equal(analyze(mesh).counts.quads,1);
  assert.deepEqual(parseOBJ(exportOBJ(mesh)).faces,mesh.faces);
  const concave=parseOBJ('v 0 0 0\nv 2 0 0\nv 2 2 0\nv 1 1 0\nv 0 2 0\nf 1 2 3 4 5');
  assert.equal(triangulateMesh(concave).triangles.length,3);
  assert.throws(()=>parseOBJ('v 0 0 0\nf 1 2 3'),/line 2/);
});
test('all procedural examples are oriented nondegenerate manifolds',()=>{
  for(const id of ['patch','sphere','torus','cylinder','box']){
    const report=inspectMesh(example(id));assert.equal(report.valid,true,`${id}: ${report.errors.join('; ')}`);
  }
});
test('local split and collapse preserve Euler characteristic and manifold topology',()=>{
  const data={positions:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[[0,1,2],[0,2,3]]};
  const mesh=new Mesh(data);assert.equal(mesh.split('0:2'),true);assert.equal(mesh.positions.length,5);
  assert.equal(mesh.positions.filter(Boolean).length-mesh.edges.size+mesh.faces.filter(Boolean).length,1);
  assert.equal(inspectMesh(mesh.snapshot()).valid,true);
  assert.equal(mesh.collapse('0:4',[0.25,0.25,0]),true);
  assert.equal(inspectMesh(mesh.snapshot()).valid,true);
  for(const half of mesh.halfedges.values()){assert.ok(mesh.halfedges.get(half.next));if(half.twin)assert.equal(mesh.halfedges.get(half.twin).twin,half.id);}
});
test('flip changes diagonal; rejected patch leaves the entire mesh untouched',()=>{
  const mesh=new Mesh({positions:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[[0,1,2],[0,2,3]]});
  assert.equal(mesh.flip('0:2'),true);assert.ok(mesh.edges.has('1:3'));assert.equal(inspectMesh(mesh.snapshot()).valid,true);
  const before=mesh.snapshot();assert.equal(mesh.moveVertex(0,[1,1,0]),false);assert.deepEqual(mesh.snapshot(),before);
});
test('closed tetrahedron collapse is rejected rather than producing duplicate faces',()=>{
  const m=new Mesh({positions:[[1,1,1],[-1,-1,1],[-1,1,-1],[1,-1,-1]],faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]});
  const before=m.snapshot();assert.equal(m.collapse('0:1'),false);assert.deepEqual(m.snapshot(),before);
});
test('constraints propagate on split and protected corners cannot merge',()=>{
  const mesh=triangleWorkingCopy(example('box'));const ref=classifyConstraints(mesh,45,true);
  assert.equal(mesh.corners.size,8);assert.equal(ref.curves.length,12);
  const key=[...mesh.constraints.keys()][0],curve=mesh.constraints.get(key),[a,b]=key.split(':').map(Number),id=mesh.positions.length;
  assert.equal(mesh.collapse(key),false);assert.equal(mesh.split(key),true);
  assert.equal(mesh.constraints.get(`${Math.min(a,id)}:${Math.max(a,id)}`),curve);
  assert.equal(mesh.constraints.get(`${Math.min(b,id)}:${Math.max(b,id)}`),curve);
});
test('diagnostics reject a bow-tie vertex and inconsistent orientation',()=>{
  assert.equal(inspectMesh({positions:[[0,0,0],[1,0,0],[0,1,0],[-1,0,0],[0,-1,0]],faces:[[0,1,2],[0,3,4]]}).valid,false);
  assert.equal(inspectMesh({positions:[[0,0,0],[1,0,0],[0,1,0],[0,-1,0]],faces:[[0,1,2],[0,1,3]]}).valid,false);
});
test('quality metrics match an equilateral triangle and a square',()=>{
  assert.ok(Math.abs(triangleQuality([[0,0,0],[1,0,0],[0.5,Math.sqrt(3)/2,0]]).quality-1)<1e-12);
  const q=quadQuality([[0,0,0],[1,0,0],[1,1,0],[0,1,0]]);assert.equal(q.angularError,0);assert.equal(q.aspect,1);assert.equal(q.warpage,0);assert.equal(q.quality,1);
  assert.equal(quadQuality([[0,0,0],[1,0,0],[0.2,0.2,0],[0,1,0]]).concave,true);
});
test('mixed Voronoi contributions partition acute and obtuse triangle areas',()=>{
  for(const ps of [[[0,0,0],[1,0,0],[0.5,Math.sqrt(3)/2,0]],[[0,0,0],[2,0,0],[0.5,0.2,0]],[[0,0,0],[1,0,0],[0,1,0]]]){
    const areas=mixedTriangleAreas(ps);assert.ok(areas.every(a=>a>0));assert.ok(Math.abs(areas.reduce((a,b)=>a+b,0)-triangleQuality(ps).area)<1e-12);
  }
});
test('AABB queries and sampled fidelity detect a known translated plane',()=>{
  const a={positions:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]],faces:[[0,1,2,3]]},b={...a,positions:a.positions.map(([x,y])=>[x,y,0.2])};
  const index=new SurfaceIndex(a);assert.ok(distance(index.closest([0.2,0.3,1]).point,[0.2,0.3,0])<1e-12);
  const f=fidelity(a,b);assert.ok(Math.abs(f.forward.distance.mean-0.2)<1e-12);assert.ok(Math.abs(f.backward.distance.max-0.2)<1e-12);
  assert.ok(fidelity(a,a).max<1e-12);
});
