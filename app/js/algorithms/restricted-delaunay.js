import {triangulate3D} from '../../vendor/delaunay/triangulate.js';
import {Mesh,inspectMesh} from '../core/mesh.js';
import {SurfaceIndex} from '../core/spatial.js';
import {triangulateMesh} from '../io/obj.js';
import {bounds,sub,add,mul,dot,cross,norm,unit,distance,normal,clamp} from '../core/math.js';
import {compileFunctions} from './isotropic.js';

// All predicates and intersections operate in a common normalized frame.
export function tetraCircumcenter(a,b,c,d){
  const u=sub(b,a),v=sub(c,a),w=sub(d,a),det=dot(u,cross(v,w));
  if(Math.abs(det)<1e-14)return null;
  return add(a,mul(add(add(mul(cross(v,w),dot(u,u)),mul(cross(w,u),dot(v,v))),mul(cross(u,v),dot(w,w))),1/(2*det)));
}
function triangleCenter(a,b,c){const u=sub(b,a),v=sub(c,a),n=cross(u,v);return add(a,mul(add(mul(cross(v,n),dot(u,u)),mul(cross(n,u),dot(v,v))),1/(2*dot(n,n))));}
function clipDual(origin,direction,limit,root){
  let near=0,far=limit;
  for(let i=0;i<3;i++){
    if(Math.abs(direction[i])<1e-15){if(origin[i]<root.min[i]-1e-8||origin[i]>root.max[i]+1e-8)return null;continue;}
    const a=(root.min[i]-1e-8-origin[i])/direction[i],b=(root.max[i]+1e-8-origin[i])/direction[i];near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));
  }
  return far>=near?[add(origin,mul(direction,near)),add(origin,mul(direction,far))]:null;
}
export function restrictedComplex(positions,surface){
  // Finite lifted caps in the kernel can expose upper-hull cells near coplanarity.
  // Keep only cells whose spheres are empty; never use those cap cells as Voronoi duals.
  const tetrahedra=[],centers=[],adjacency=new Map();let rejectedCells=0;
  for(const t of triangulate3D(positions)){
    const center=tetraCircumcenter(...t.map(i=>positions[i]));if(!center){rejectedCells++;continue;}
    const a=positions[t[0]],radius=distance(a,center),tolerance=1e-10*Math.max(1,radius);
    if(positions.some(p=>distance(p,center)<radius-tolerance)){rejectedCells++;continue;}
    tetrahedra.push(t);centers.push(center);
  }
  tetrahedra.forEach((tet,id)=>{for(let k=0;k<4;k++){const ids=tet.filter((_,i)=>i!==k),key=ids.slice().sort((a,b)=>a-b).join(':');if(!adjacency.has(key))adjacency.set(key,[]);adjacency.get(key).push({ids,tet:id,opposite:tet[k]});}});
  const facets=[];let singular=0;
  for(const [key,around] of adjacency){
    const first=around[0],ids=first.ids.slice(),points=ids.map(i=>positions[i]),n=normal(...points);if(norm(n)<1e-12){singular++;continue;}
    const origin=centers[first.tet];if(!origin){singular++;continue;}
    let direction,limit=Infinity;
    if(around.length===2){const end=centers[around[1].tet];if(!end){singular++;continue;}direction=sub(end,origin);limit=norm(direction);if(limit<1e-12)continue;direction=mul(direction,1/limit);}
    else {direction=unit(n);if(dot(direction,sub(positions[first.opposite],points[0]))>0)direction=mul(direction,-1);}
    const clipped=clipDual(origin,direction,limit,surface.root);if(!clipped)continue;
    const length=distance(...clipped);if(length<1e-12)continue;
    const hits=surface.rayIntersections(clipped[0],direction,length);if(!hits.length)continue;
    // If one dual edge has several crossings, refine at its farthest empty-ball center.
    hits.sort((a,b)=>distance(b.point,points[0])-distance(a.point,points[0]));
    const hit=hits.find(h=>{const r=distance(h.point,points[0]);return positions.every(p=>distance(p,h.point)>=r-1e-9);});if(!hit){singular++;continue;}
    if(dot(n,hit.normal)<0)ids.reverse();
    const lengths=points.map((p,i)=>distance(p,points[(i+1)%3])),area2=norm(n),angles=lengths.map((l,i)=>Math.acos(clamp((l*l+lengths[(i+2)%3]**2-lengths[(i+1)%3]**2)/(2*l*lengths[(i+2)%3]),-1,1))*180/Math.PI);
    const center=triangleCenter(...points),radius=distance(hit.point,points[0]);
    facets.push({key,ids,center:hit.point.slice(),circumcenter:center,radius,error:distance(center,hit.point),minAngle:Math.min(...angles),quality:2*Math.sqrt(3)*area2/lengths.reduce((s,l)=>s+l*l,0),crossings:hits.length,dual:clipped,dualKind:around.length===2?'segment':'ray'});
  }
  return {positions,facets,tetrahedra:tetrahedra.length,singular,rejectedCells};
}
function meshEuler(data){const mesh=new Mesh(data);return mesh.vertices.filter(v=>v.faces.size).length-mesh.edges.size+data.faces.filter(Boolean).length;}
function topology(complex,name){
  const mesh={name,positions:complex.positions,faces:complex.facets.map(f=>f.ids),constraints:[],corners:[]},report=inspectMesh(mesh),bad=new Set();
  const edges=new Map();complex.facets.forEach(f=>{for(let i=0;i<3;i++){const a=f.ids[i],b=f.ids[(i+1)%3],key=[a,b].sort((a,b)=>a-b).join(':');if(!edges.has(key))edges.set(key,[]);edges.get(key).push({facet:f,from:a});}});
  for(const entries of edges.values())if(entries.length!==2||entries[0].from===entries[1].from)for(const e of entries)bad.add(e.facet.key);
  for(const message of report.errors){const match=message.match(/Nonmanifold vertex (\d+)/);if(match)for(const f of complex.facets)if(f.ids.includes(Number(match[1])))bad.add(f.key);}
  return {mesh,report,bad,closed:mesh.faces.length>0&&report.valid&&report.boundaryEdges===0};
}
function seedPoints(data,count,seed){
  const triangles=triangulateMesh(data).triangles,mesh=new Mesh(data),visited=new Set(),components=[];
  for(let id=0;id<mesh.vertices.length;id++){if(visited.has(id)||!mesh.vertices[id].faces.size)continue;const stack=[id],vertices=new Set();while(stack.length){const v=stack.pop();if(visited.has(v))continue;visited.add(v);vertices.add(v);for(const next of mesh.neighbors(v))if(!visited.has(next))stack.push(next);}components.push(triangles.filter(t=>vertices.has(t[0])));}
  if(count<components.length*12)throw new Error(`Use at least ${components.length*12} initial samples to cover all components.`);
  let state=seed>>>0;const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return (state+0.5)/4294967296;},positions=[];
  const areas=components.map(ts=>ts.reduce((s,t)=>s+norm(normal(...t.map(i=>data.positions[i]))),0)),total=areas.reduce((a,b)=>a+b,0);
  const allocations=areas.map(a=>12+Math.floor((count-components.length*12)*a/total));for(let n=allocations.reduce((a,b)=>a+b,0);n<count;n++)allocations[n%allocations.length]++;
  components.forEach((ts,ci)=>{
    let sum=0;const cumulative=ts.map(t=>sum+=norm(normal(...t.map(i=>data.positions[i]))));
    const candidates=[];for(let i=0;i<allocations[ci]*8;i++){const x=random()*sum;let lo=0,hi=ts.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(cumulative[mid]<x)lo=mid+1;else hi=mid;}
      const [a,b,c]=ts[lo].map(id=>data.positions[id]),u=Math.sqrt(random()),v=random();candidates.push(add(mul(a,1-u),add(mul(b,u*(1-v)),mul(c,u*v))));}
    const nearest=candidates.map(()=>Infinity);let next=0;for(let i=0;i<allocations[ci];i++){const point=candidates[next];positions.push(point);let farthest=-1;for(let j=0;j<candidates.length;j++){nearest[j]=Math.min(nearest[j],dot(sub(candidates[j],point),sub(candidates[j],point)));if(nearest[j]>farthest){farthest=nearest[j];next=j;}}}
  });return positions;
}
export function runRestrictedDelaunay(input,emit=()=>{}){
  const started=performance.now(),{original,parameters:p,sources,revision}=input,report=inspectMesh(original),expectedEuler=report.valid?meshEuler(original):null;
  if(!report.valid||report.boundaryEdges)throw new Error('Restricted Delaunay requires a closed, oriented, nondegenerate manifold.');
  if(original.constraints?.length||original.corners?.length)throw new Error('Restricted Delaunay does not support protected feature curves or corners.');
  if(!Number.isFinite(p.targetRatio)||p.targetRatio<0.03||p.targetRatio>0.5||!Number.isFinite(p.minAngle)||p.minAngle<0||p.minAngle>30||!Number.isFinite(p.approximation)||p.approximation<0.0001||p.approximation>0.2||!Number.isInteger(p.initialSamples)||p.initialSamples<24||p.initialSamples>256||!Number.isInteger(p.maxInsertions)||p.maxInsertions<0||p.maxInsertions>600||!Number.isInteger(p.seed)||p.seed<0||p.seed>65535)throw new Error('Invalid restricted Delaunay parameters.');
  const b=bounds(original.positions),toLocal=point=>mul(sub(point,b.center),1/b.extent),toWorld=point=>add(b.center,mul(point,b.extent));
  const local={...original,positions:original.positions.map(p=>p&&toLocal(p))},surface=new SurfaceIndex(local),positions=seedPoints(local,p.initialSamples,p.seed),callbacks=compileFunctions(sources,['facetPriority']);
  const maxRadius=p.targetRatio/Math.sqrt(3),stats={insertions:0,samples:positions.length,tetrahedra:0,restrictedFaces:0,badFacets:0,ambiguousFacets:0,topologyFacets:0,criteriaMet:false,stopReason:'',maxRadius:0,maxError:0,minAngle:0};
  let sequence=0,complex=restrictedComplex(positions,surface),previousFaces=new Set(),output;
  const evaluate=()=>{
    const top=topology(complex,original.name);top.matches=top.closed&&top.report.components===report.components&&meshEuler(top.mesh)===expectedEuler;
    if(top.closed&&!top.matches)for(const f of complex.facets)top.bad.add(f.key);stats.tetrahedra=complex.tetrahedra;stats.samples=positions.length;stats.restrictedFaces=complex.facets.length;stats.topologyFacets=top.bad.size;stats.ambiguousFacets=complex.facets.filter(f=>f.crossings>1).length;
    stats.maxRadius=Math.max(0,...complex.facets.map(f=>f.radius))*b.extent;stats.maxError=Math.max(0,...complex.facets.map(f=>f.error))*b.extent;stats.minAngle=complex.facets.length?Math.min(...complex.facets.map(f=>f.minAngle)):0;
    const bad=complex.facets.filter(f=>top.bad.has(f.key)||f.crossings>1||f.radius>maxRadius*(1+1e-8)||f.error>p.approximation*(1+1e-8)||f.minAngle+1e-8<p.minAngle);
    stats.badFacets=bad.length;stats.criteriaMet=top.matches&&!bad.length;
    const ranked=bad.map(f=>{const value=callbacks.facetPriority({radius:f.radius*b.extent,maxRadius:maxRadius*b.extent,minAngle:f.minAngle,targetAngle:p.minAngle,error:f.error*b.extent,maxError:p.approximation*b.extent,quality:f.quality,crossings:f.crossings,topologyIssue:top.bad.has(f.key)});if(typeof value!=='number'||!Number.isFinite(value)||value<0)throw new Error('facetPriority must return a finite nonnegative number.');return {facet:f,priority:value};}).sort((a,b)=>Number(top.bad.has(b.facet.key)||b.facet.crossings>1)-Number(top.bad.has(a.facet.key)||a.facet.crossings>1)||b.priority-a.priority||a.facet.key.localeCompare(b.facet.key));
    return {top,ranked};
  };
  const record=(stage,top,chosen=null,inserted=null)=>{
    const world=positions.map(toWorld),safe=top.matches;
    output=safe?{...top.mesh,positions:world.map(p=>p.slice())}:original;
    const faces=complex.facets.map(f=>f.ids.slice()),added=complex.facets.filter(f=>!previousFaces.has(f.key)).map(f=>f.ids.slice());
    emit({type:'snapshot',snapshot:{mesh:structuredClone(output),stage,iteration:0,sequence:sequence++,revision,detail:stage==='refine'?`Insertion ${stats.insertions}`:null,stats:{...stats},elapsed:performance.now()-started,diagnostics:{kind:'delaunay',referenceOnly:!safe,points:world,restrictedFaces:faces,addedFaces:stage==='refine'?added:[],selected:chosen?{points:chosen.ids.map(i=>toWorld(positions[i])),center:toWorld(chosen.center),circumcenter:toWorld(chosen.circumcenter),radius:chosen.radius*b.extent,error:chosen.error*b.extent,minAngle:chosen.minAngle,quality:chosen.quality,dual:chosen.dual.map(toWorld),dualKind:chosen.dualKind,crossings:chosen.crossings}:null,inserted:inserted&&toWorld(inserted)}}});
    previousFaces=new Set(complex.facets.map(f=>f.key));
  };
  let current=evaluate();record('sample',current.top);
  while(!stats.criteriaMet&&stats.insertions<p.maxInsertions){
    if(!current.ranked.length)break;
    const chosen=current.ranked.find(({facet})=>positions.every(p=>distance(p,facet.center)>1e-7))?.facet;
    if(!chosen){stats.stopReason='No separated insertion point';break;}
    record('choose',current.top,chosen);const inserted=chosen.center.slice();positions.push(inserted);stats.insertions++;
    emit({type:'progress',stage:`Delaunay refinement · ${stats.insertions} / ${p.maxInsertions} insertions`,iteration:0});
    complex=restrictedComplex(positions,surface);current=evaluate();record('refine',current.top,chosen,inserted);
  }
  stats.stopReason=stats.criteriaMet?'Criteria satisfied':stats.stopReason||'Insertion budget reached';
  if(!current.top.matches)throw new Error('The restricted complex is not yet a closed surface with the input component count and Euler characteristic. Increase initial samples or the insertion budget.');
  record('delaunay-result',current.top,current.ranked[0]?.facet||null);
  emit({type:'complete',revision,stats:{...stats},elapsed:performance.now()-started});return output;
}
