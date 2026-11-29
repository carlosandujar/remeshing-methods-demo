import { Mesh, inspectMesh } from '../core/mesh.js';
import { classifyConstraints, projectRestricted, projectCurve } from '../core/constraints.js';
import { DirectionField, crossError } from '../core/direction-field.js';
import { bounds, add, sub, mul, dot, norm, unit, midpoint, distance, polygonNormal, angle, cross } from '../core/math.js';
import { quadQuality } from '../metrics/quality.js';
import { runIsotropic, compileFunctions } from './isotropic.js';

export function runQuadDominant(input,emit=()=>{}) {
  const start=performance.now(),{original,parameters:p,sources,revision}=input,report=inspectMesh(original);
  if(!report.valid)throw new Error(`Quad remeshing requires an oriented nondegenerate manifold. ${report.errors[0]}`);
  const callbacks=compileFunctions(sources,['targetLength','alignVertex','quadScore']),extent=bounds(original.positions).extent;
  if(!Number.isInteger(p.iterations)||p.iterations<1||p.iterations>40)throw new Error('Invalid alignment iteration count.');
  const ref=new Mesh(original),reference=classifyConstraints(ref,p.featureAngle,p.protectFeatures),field=new DirectionField(ref.snapshot(),p.fieldSmoothing),surface=field.surface;
  let mesh=new Mesh(ref.snapshot()),sequence=0;const sourceField=field.frames,stats={split:0,collapse:0,flip:0,align:0,quads:0,postMerge:0,postSmooth:0,rejected:0,chains:0};
  const candidateInfo=()=>[...mesh.edges.values()].filter(e=>{const d=mesh.flipData(e.key);if(!d)return false;return crossError(sub(mesh.positions[e.b],mesh.positions[e.a]),field.sample(midpoint(mesh.positions[e.a],mesh.positions[e.b])))>25;}).slice(0,4000).map(e=>e.key);
  const record=(stage,iteration)=>emit({type:'snapshot',snapshot:{mesh:{...mesh.snapshot(),field:field.onMesh(mesh)},sourceField,stage,iteration,sequence:sequence++,stats:{...stats},revision,elapsed:performance.now()-start,diagnostics:{kind:'quad',candidates:stage==='extract'||stage==='postprocess'?[]:candidateInfo()}}});
  emit({type:'progress',stage:'direction field',iteration:0});record('field',0);
  const prepared=runIsotropic({...input,parameters:{...p,iterations:1,smoothing:0.35,areaWeighted:false,splitRatio:4/3,collapseRatio:0.8,detailSteps:false},sources:{targetLength:sources.targetLength,flipScore:'function flipScore(c){return c.before.reduce((s,d,i)=>s+(d-c.ideal[i])**2,0)-c.after.reduce((s,d,i)=>s+(d-c.ideal[i])**2,0);}',smoothVertex:'function smoothVertex(c){const d=c.centroid.map((v,i)=>v-c.center[i]);const n=d.reduce((s,v,i)=>s+v*c.normal[i],0);return c.center.map((v,i)=>v+c.strength*(d[i]-n*c.normal[i]));}'}},event=>{if(event.type==='complete')Object.assign(stats,{split:event.stats.split,collapse:event.stats.collapse,flip:event.stats.flip});});
  mesh=new Mesh(prepared);record('prepare',0);
  const target=e=>{const value=callbacks.targetLength({baseLength:p.targetRatio*extent,midpoint:midpoint(mesh.positions[e.a],mesh.positions[e.b]),edgeLength:distance(mesh.positions[e.a],mesh.positions[e.b])});if(typeof value!=='number'||!Number.isFinite(value)||value<extent*0.0001||value>extent*10)throw new Error('targetLength must return a finite positive length within the geometry budget.');return value;};
  for(let iteration=1;iteration<=p.iterations;iteration++) {
    emit({type:'progress',stage:'alignment',iteration});const frames=field.onMesh(mesh),moves=new Map();
    const progress=p.iterations===1?1:(iteration-1)/(p.iterations-1),alpha=0.3*Math.max(0,1-2*progress),beta=0.2*Math.max(0,2*progress-1);
    for(let id=0;id<mesh.positions.length;id++) {
      const center=mesh.positions[id];if(!center||mesh.corners.has(id)||!mesh.vertices[id].faces.size)continue;
      const f=frames[id],candidates=[null,null,null,null],scores=[-1,-1,-1,-1];
      for(const neighbor of mesh.neighbors(id)) {
        const delta=sub(mesh.positions[neighbor],center),t=unit(sub(delta,mul(f.n,dot(delta,f.n)))),axes=[f.x,f.y,mul(f.x,-1),mul(f.y,-1)],dots=axes.map(a=>dot(t,a)),axis=dots.indexOf(Math.max(...dots));
        if(dots[axis]<0.5||dots[axis]<=scores[axis])continue;
        const midFrame=field.sample(midpoint(center,mesh.positions[neighbor]));
        const choices=[midFrame.x,mul(midFrame.x,-1),midFrame.y,mul(midFrame.y,-1)],x=choices.reduce((a,b)=>dot(a,f.x)>dot(b,f.x)?a:b),y=unit(cross(midFrame.n,x));
        candidates[axis]=[dot(delta,x),dot(delta,y)];scores[axis]=dots[axis];
      }
      const update=callbacks.alignVertex({candidates,alpha,beta,damping:p.alignmentStrength,vertexId:id});
      if(!Array.isArray(update)||update.length!==2||!update.every(Number.isFinite))throw new Error('alignVertex must return two finite local displacement coordinates.');
      if(Math.hypot(...update)>extent)throw new Error('alignVertex displacement exceeds the geometry budget.');
      moves.set(id,add(mul(f.x,update[0]),mul(f.y,update[1])));
    }
    // Connected, well-aligned edges share transverse motion along each cross axis.
    for(let axis=0;axis<2;axis++) {
      const adj=new Map();
      for(const e of mesh.edges.values()) {
        const a=frames[e.a],b=frames[e.b],d=sub(mesh.positions[e.b],mesh.positions[e.a]);
        if(crossError(d,a)>p.aggregationAngle||crossError(d,b)>p.aggregationAngle)continue;
        const main=axis===0?a.x:a.y,other=axis===0?a.y:a.x;if(Math.abs(dot(unit(d),main))<Math.abs(dot(unit(d),other)))continue;
        for(const [u,v] of [[e.a,e.b],[e.b,e.a]]){if(!adj.has(u))adj.set(u,[]);adj.get(u).push(v);}
      }
      const seen=new Set();let chains=0;
      for(const root of adj.keys()){
        if(seen.has(root))continue;const stack=[root],chain=[];
        while(stack.length){const v=stack.pop();if(seen.has(v))continue;seen.add(v);chain.push(v);for(const n of adj.get(v)||[])if(!seen.has(n))stack.push(n);}
        if(chain.length<3)continue;chains++;
        const transverse=axis===0?frames[root].y:frames[root].x,anchored=chain.some(id=>mesh.corners.has(id)),average=anchored?0:chain.reduce((s,id)=>s+dot(moves.get(id)||[0,0,0],transverse),0)/chain.length;
        for(const id of chain)if(moves.has(id)){const d=moves.get(id);moves.set(id,add(d,mul(transverse,average-dot(d,transverse))));}
      }stats.chains+=chains;
    }
    for(const [id,delta] of moves){const point=projectRestricted(mesh,id,add(mesh.positions[id],delta),reference,surface);if(mesh.moveVertex(id,point))stats.align++;else stats.rejected++;}
    record('align',iteration);
    for(const key of [...mesh.edges.keys()]) {
      const e=mesh.edges.get(key);if(!e)continue;const length=distance(mesh.positions[e.a],mesh.positions[e.b]),h=target(e),curve=mesh.constraints.get(key),mid=midpoint(mesh.positions[e.a],mesh.positions[e.b]),point=curve===undefined?surface.closest(mid).point:projectCurve(mid,curve,reference);
      if(length<0.55*h){if(mesh.collapse(key,point,1.8*h))stats.collapse++;else stats.rejected++;}
      else if(length>1.8*h){if(mesh.split(key,point))stats.split++;else stats.rejected++;}
      if(mesh.positions.length>35000||mesh.faces.length>150000)throw new Error('Quad remeshing geometry budget reached. Use a coarser target.');
    }
    for(const key of [...mesh.edges.keys()]){
      const d=mesh.flipData(key);if(!d)continue;
      const maxAngle=fs=>Math.max(...fs.flatMap(f=>f.map((v,i)=>angle(sub(mesh.positions[f[(i+1)%3]],mesh.positions[v]),sub(mesh.positions[f[(i+2)%3]],mesh.positions[v]))*180/Math.PI)));
      const before=maxAngle(d.ids.map(id=>mesh.faces[id])),after=maxAngle(d.faces);
      if(before>165&&after<before-1&&mesh.flip(key))stats.flip++;
    }record('connectivity',iteration);
  }
  const merge=post=>{
    const candidates=[];
    for(const e of mesh.edges.values()) {
      const d=mesh.flipData(e.key);if(!d)continue;const face=[d.c,d.a,d.d,d.b],quality=quadQuality(face.map(id=>mesh.positions[id]));
      if(quality.concave||quality.degenerate||quality.warpage>0.2)continue;
      const diagonalError=crossError(sub(mesh.positions[e.b],mesh.positions[e.a]),field.sample(midpoint(mesh.positions[e.a],mesh.positions[e.b])));
      const sideError=face.reduce((s,v,i)=>s+crossError(sub(mesh.positions[face[(i+1)%4]],mesh.positions[v]),field.sample(midpoint(mesh.positions[v],mesh.positions[face[(i+1)%4]]))),0)/4;
      if(!post&&(diagonalError<15||diagonalError<sideError+1))continue;
      const score=callbacks.quadScore({quality:quality.quality,diagonalError,sideError,minQuality:p.minQuadQuality,angleError:quality.angularError,postprocess:post});
      if(typeof score!=='number'||!Number.isFinite(score))throw new Error('quadScore must return a finite number.');
      if(score>0)candidates.push({key:e.key,score});
    }
    candidates.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
    for(const candidate of candidates){const d=mesh.flipData(candidate.key);if(!d)continue;const face=[d.c,d.a,d.d,d.b],n=d.ids.map(id=>polygonNormal(mesh.faces[id],mesh.positions)).reduce(add,[0,0,0]);if(mesh.patch(d.ids,[face],new Map(),[n])){stats.quads++;if(post)stats.postMerge++;}}
  };
  emit({type:'progress',stage:'quad extraction',iteration:0});merge(false);record('extract',p.iterations);merge(true);
  // Section 3.4 regular-quad relaxation, retaining all irregular/constrained vertices.
  for(let pass=0;pass<p.postIterations;pass++) {
    const proposals=[];
    mesh.positions.forEach((point,id)=>{if(!point||mesh.corners.has(id)||mesh.vertexCurves(id).size||mesh.vertices[id].edges.size!==4||[...mesh.vertices[id].faces].some(fid=>mesh.faces[fid].length!==4))return;
      const centroid=mesh.neighbors(id).map(v=>mesh.positions[v]).reduce(add,[0,0,0]).map(v=>v/4);proposals.push([id,surface.closest(add(mul(point,0.75),mul(centroid,0.25))).point]);});
    for(const [id,point] of proposals){const ids=[...mesh.vertices[id].faces],proxy=mesh.positions.slice();proxy[id]=point;if(ids.some(fid=>{const q=quadQuality(mesh.faces[fid].map(v=>proxy[v]));return q.concave||q.degenerate||q.quality<p.minQuadQuality;}))continue;if(mesh.moveVertex(id,point))stats.postSmooth++;}
  }
  const final=mesh.snapshot(),valid=inspectMesh(final);if(!valid.valid)throw new Error(`Quad output failed validation: ${valid.errors[0]}`);
  record('postprocess',p.iterations);emit({type:'complete',revision,stats:{...stats},elapsed:performance.now()-start});return {...final,field:field.onMesh(mesh)};
}
