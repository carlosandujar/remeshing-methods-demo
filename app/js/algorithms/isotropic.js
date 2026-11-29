import { Mesh, inspectMesh, triangleWorkingCopy } from '../core/mesh.js';
import { SurfaceIndex } from '../core/spatial.js';
import { classifyConstraints, projectRestricted, projectCurve } from '../core/constraints.js';
import { bounds, distance, midpoint, polygonNormal, unit, norm, add, mul, mixedTriangleAreas } from '../core/math.js';

function freeze(value) {if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;}
export function compileFunctions(sources,names=['targetLength','flipScore','smoothVertex']) {
  const functions={};
  for(const name of names) {
    const source=sources[name];if(typeof source!=='string'||source.length>30000)throw new Error(`Invalid source for ${name}.`);
    try {const fn=new Function(`"use strict";\n${source}\nreturn typeof ${name} === 'function' ? ${name} : null;`)();if(!fn)throw new Error(`Define ${name}(context).`);functions[name]=context=>fn(freeze(context));}
    catch(error){throw new Error(`${name}: ${error.message}`);}
  }
  return functions;
}
export function runIsotropic(input,emit=()=>{}) {
  const start=performance.now(),{original,parameters:p,sources,revision}=input;
  const report=inspectMesh(original);if(!report.valid)throw new Error(`Remeshing requires an oriented nondegenerate manifold. ${report.errors[0]}`);
  const extent=bounds(original.positions).extent,baseLength=p.targetRatio*extent;
  if(!Number.isFinite(baseLength)||baseLength<=0||!Number.isInteger(p.iterations)||p.iterations<1||p.iterations>15)throw new Error('Invalid remeshing parameters.');
  const callbacks=compileFunctions(sources),referenceMesh=new Mesh(original),reference=classifyConstraints(referenceMesh,p.featureAngle,p.protectFeatures);
  const mesh=triangleWorkingCopy(original);mesh.constraints=new Map(referenceMesh.constraints);mesh.corners=new Set(referenceMesh.corners);
  const surface=new SurfaceIndex(original);let sequence=0;const totals={split:0,collapse:0,flip:0,smooth:0,equalize:0,rejected:0};
  const record=(stage,iteration,detail=null)=>emit({type:'snapshot',snapshot:{mesh:mesh.snapshot(),stage,iteration,sequence:sequence++,detail,stats:{...totals},revision,elapsed:performance.now()-start}});
  const progress=(stage,iteration)=>emit({type:'progress',stage,iteration,stats:{...totals}});
  const detailed=p.detailSteps&&mesh.faces.filter(Boolean).length<=250;
  if(p.detailSteps&&!detailed)emit({type:'notice',message:'Individual-operation recording is limited to 250 starting faces; recording phases instead.'});
  const sizing=e=>{
    const value=callbacks.targetLength({baseLength,midpoint:midpoint(mesh.positions[e.a],mesh.positions[e.b]),edgeLength:distance(mesh.positions[e.a],mesh.positions[e.b])});
    if(typeof value!=='number'||!Number.isFinite(value)||value<extent*0.0001||value>extent*10)throw new Error('targetLength must return a finite positive length between 0.0001× and 10× the original extent.');
    return value;
  };
  const guard=()=>{if(mesh.positions.length>35000||mesh.faces.length>150000)throw new Error('Geometry budget reached. Increase the target length or reduce iterations.');};
  record('triangulate',0);
  for(let iteration=1;iteration<=p.iterations;iteration++) {
    progress('split',iteration);
    // Revisit newly created edges until the upper threshold is satisfied.
    for(let pass=0;pass<12;pass++) {
      let changed=0;const keys=[...mesh.edges.keys()];
      for(const key of keys){const e=mesh.edges.get(key);if(!e)continue;if(distance(mesh.positions[e.a],mesh.positions[e.b])>p.splitRatio*sizing(e)){
        const center=midpoint(mesh.positions[e.a],mesh.positions[e.b]),curve=mesh.constraints.get(key);
        const position=curve===undefined?surface.closest(center).point:projectCurve(center,curve,reference);
        if(mesh.split(key,position)){changed++;totals.split++;guard();if(detailed)record('split',iteration,key);}else totals.rejected++;
      }}
      if(!changed)break;if(pass===11)throw new Error('Split pass budget reached. Check the custom sizing function.');
    }
    record('split',iteration);progress('collapse',iteration);
    const shortKeys=[...mesh.edges.values()].sort((a,b)=>distance(mesh.positions[a.a],mesh.positions[a.b])-distance(mesh.positions[b.a],mesh.positions[b.b])).map(e=>e.key);
    for(const key of shortKeys) {
      const e=mesh.edges.get(key);if(!e)continue;const target=sizing(e);
      if(distance(mesh.positions[e.a],mesh.positions[e.b])>=p.collapseRatio*target)continue;
      let point=midpoint(mesh.positions[e.a],mesh.positions[e.b]);
      const curve=mesh.constraints.get(key);point=curve===undefined?surface.closest(point).point:projectCurve(point,curve,reference);
      if(mesh.collapse(key,point,p.splitRatio*target)){totals.collapse++;if(detailed)record('collapse',iteration,key);}else totals.rejected++;
    }
    record('collapse',iteration);progress('flip',iteration);
    for(const key of [...mesh.edges.keys()]) {
      const d=mesh.flipData(key);if(!d)continue;
      const ids=[d.a,d.b,d.c,d.d],before=ids.map(id=>mesh.vertices[id].edges.size),after=before.map((n,i)=>n+(i<2?-1:1)),ideal=ids.map(id=>mesh.isBoundary(id)?4:6);
      const score=callbacks.flipScore({before,after,ideal});
      if(typeof score!=='number'||!Number.isFinite(score))throw new Error('flipScore must return a finite number.');
      if(score>0){if(mesh.flip(key)){totals.flip++;if(detailed)record('flip',iteration,key);}else totals.rejected++;}
    }
    record('flip',iteration);
    const smooth=weighted=>{
      const stage=weighted?'equalize':'smooth';progress(stage,iteration);
      const vertexAreas=mesh.positions.map(()=>0),normals=mesh.positions.map(()=>[0,0,0]);
      mesh.faces.forEach(f=>{if(f){const n=polygonNormal(f,mesh.positions),areas=mixedTriangleAreas(f.map(id=>mesh.positions[id]));f.forEach((v,i)=>{vertexAreas[v]+=areas[i];normals[v]=add(normals[v],n);});}});
      const proposals=[];
      mesh.positions.forEach((center,id)=>{
        if(!center||mesh.corners.has(id)||!mesh.vertices[id].faces.size)return;
        const neighbors=mesh.neighbors(id);let centroid=[0,0,0],weightSum=0;
        for(const neighbor of neighbors){const w=weighted?vertexAreas[neighbor]:1;centroid=add(centroid,mul(mesh.positions[neighbor],w));weightSum+=w;}
        centroid=mul(centroid,1/(weightSum||1));
        const result=callbacks.smoothVertex({center:center.slice(),centroid,normal:unit(normals[id]),strength:p.smoothing,areaWeighted:weighted,vertexId:id});
        if(!Array.isArray(result)||result.length!==3||!result.every(Number.isFinite))throw new Error(`smoothVertex at vertex ${id} must return three finite coordinates.`);
        if(distance(center,result)>extent*2)throw new Error(`smoothVertex displacement at vertex ${id} exceeds the geometry budget.`);
        proposals.push([id,projectRestricted(mesh,id,result,reference,surface)]);
      });
      for(const [id,point] of proposals){if(mesh.moveVertex(id,point)){totals[stage]++;if(detailed)record(stage,iteration,`vertex ${id}`);}else totals.rejected++;}
      record(stage,iteration);
    };
    smooth(false);if(p.areaWeighted)smooth(true);
  }
  const finalReport=inspectMesh(mesh.snapshot());if(!finalReport.valid)throw new Error(`Final validation failed: ${finalReport.errors[0]}`);
  emit({type:'complete',revision,stats:totals,elapsed:performance.now()-start,detailed});
  return mesh.snapshot();
}
