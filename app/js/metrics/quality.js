import { Mesh } from '../core/mesh.js';
import { triangulateMesh } from '../io/obj.js';
import { SurfaceIndex } from '../core/spatial.js';
import { norm, normal, distance, sub, angle, polygonNormal, dot, unit, bounds, clamp, closestSegment } from '../core/math.js';
export const summarize=values=>{
  const finite=values.filter(Number.isFinite);if(!finite.length)return {min:null,max:null,mean:null,cv:null,count:0};
  const min=finite.reduce((a,b)=>Math.min(a,b),Infinity),max=finite.reduce((a,b)=>Math.max(a,b),-Infinity),mean=finite.reduce((s,v)=>s+v,0)/finite.length;
  const variance=finite.reduce((s,v)=>s+(v-mean)**2,0)/finite.length;
  return {min,max,mean,cv:mean?Math.sqrt(variance)/Math.abs(mean):0,count:finite.length};
};
export function triangleQuality(points) {
  const area=norm(normal(...points))/2,lengths=points.map((p,i)=>distance(p,points[(i+1)%3]));
  const angles=points.map((p,i)=>angle(sub(points[(i+1)%3],p),sub(points[(i+2)%3],p))*180/Math.PI);
  return {area,quality:4*Math.sqrt(3)*area/lengths.reduce((s,l)=>s+l*l,0),minAngle:Math.min(...angles)};
}
export function quadQuality(points) {
  const ids=[0,1,2,3],n=unit(polygonNormal(ids,points)),lengths=points.map((p,i)=>distance(p,points[(i+1)%4]));
  const angles=points.map((p,i)=>angle(sub(points[(i+3)%4],p),sub(points[(i+1)%4],p))*180/Math.PI);
  const turns=points.map((p,i)=>dot(normal(p,points[(i+1)%4],points[(i+2)%4]),n));
  const extent=Math.max(...lengths),center=points.reduce((s,p)=>s.map((v,i)=>v+p[i]/4),[0,0,0]);
  const angularError=Math.max(...angles.map(a=>Math.abs(a-90))),aspect=Math.max(...lengths)/(Math.min(...lengths)||1e-30);
  const warpage=Math.max(...points.map(p=>Math.abs(dot(sub(p,center),n))))/(extent||1);
  const concave=turns.some(t=>t< -(extent**2)*1e-12),degenerate=turns.some(t=>Math.abs(t)<=extent**2*1e-12)||norm(n)<0.5;
  return {angularError,aspect,warpage,concave,degenerate,quality:concave||degenerate?0:Math.max(0,1-angularError/90)/aspect/(1+warpage*4)};
}
export function analyze(data,targetLength=null) {
  const mesh=new Mesh(data),{triangles,faceIds}=triangulateMesh(data),areas=data.faces.map(()=>null),faceQuality=data.faces.map(()=>null),minAngles=[],triQuality=[],quads=[];
  const vertexAreas=data.positions.map(p=>p?0:null);let degenerate=0;
  const areaEpsilon=bounds(data.positions).extent**2*1e-14;
  triangles.forEach((t,i)=>{const q=triangleQuality(t.map(id=>data.positions[id]));areas[faceIds[i]]=(areas[faceIds[i]]||0)+q.area;});
  const counts={triangles:0,quads:0,other:0};
  data.faces.forEach((f,id)=>{if(!f)return;const points=f.map(v=>data.positions[v]);if(f.length===3){counts.triangles++;const q=triangleQuality(points);triQuality.push(q.quality);minAngles.push(q.minAngle);faceQuality[id]=q.quality;}
    else if(f.length===4){counts.quads++;const q=quadQuality(points);quads.push({...q,face:id});faceQuality[id]=q.quality;}
    else counts.other++;
    if(areas[id]<=areaEpsilon)degenerate++;
    for(const v of f)vertexAreas[v]+=areas[id]/f.length;
  });
  const edgeLengths=[...mesh.edges.values()].map(e=>distance(data.positions[e.a],data.positions[e.b]));
  const degrees=data.positions.map((p,id)=>p?mesh.vertices[id].edges.size:null),interiorDegrees=[],boundaryDegrees=[],featureDegrees=[];
  degrees.forEach((d,id)=>{if(d===null||!mesh.vertices[id].faces.size)return;if(mesh.isBoundary(id))boundaryDegrees.push(d);else if(mesh.corners.has(id)||mesh.vertexCurves(id).size)featureDegrees.push(d);else interiorDegrees.push(d);});
  const regularTarget=counts.quads===0&&counts.other===0?6:counts.triangles===0&&counts.other===0?4:null;
  return {vertices:data.positions.filter(Boolean).length,edges:mesh.edges.size,faces:data.faces.filter(Boolean).length,counts,areas,faceQuality,vertexAreas,degrees,
    edgeLengths,lengths:summarize(edgeLengths),faceAreas:summarize(areas),vertexAreaStats:summarize(vertexAreas),triangles:{quality:summarize(triQuality),minAngle:summarize(minAngles)},
    quads:{angularError:summarize(quads.map(q=>q.angularError)),aspect:summarize(quads.map(q=>q.aspect)),warpage:summarize(quads.map(q=>q.warpage)),concave:quads.filter(q=>q.concave).length,degenerate:quads.filter(q=>q.degenerate).length,details:quads},
    valence:{interior:interiorDegrees,boundary:boundaryDegrees,feature:featureDegrees,target:regularTarget,irregular:regularTarget?interiorDegrees.filter(d=>d!==regularTarget).length:null},
    relativeLengthError:targetLength?summarize(edgeLengths.map(l=>Math.abs(l/targetLength-1))):null,degenerate};
}
/** Deterministic, bounded samples of vertices + triangle centroids, in both directions. */
export function fidelity(source,result,maxSamples=800) {
  const indices=[new SurfaceIndex(source),new SurfaceIndex(result)];
  const sample=(data,index)=>{
    const {triangles,faceIds}=triangulateMesh(data),candidates=[];
    for(const t of triangles){const ps=t.map(id=>data.positions[id]);candidates.push({point:[0,1,2].map(a=>ps.reduce((s,p)=>s+p[a],0)/3),normal:unit(normal(...ps))});}
    for(const p of data.positions)if(p)candidates.push({point:p,normal:null});
    const step=Math.max(1,Math.ceil(candidates.length/maxSamples)),distances=[],normalErrors=[],faceDistances=data.faces.map(()=>null);
    for(let i=0;i<candidates.length;i+=step){const s=candidates[i],q=index.closest(s.point);distances.push(q.distance);if(s.normal)normalErrors.push(Math.acos(clamp(dot(s.normal,q.normal),-1,1))*180/Math.PI);}
    // Every face centroid gets a display value; summary samples remain bounded.
    data.faces.forEach((f,id)=>{if(!f)return;const center=[0,1,2].map(a=>f.reduce((s,v)=>s+data.positions[v][a],0)/f.length);faceDistances[id]=index.closest(center).distance;});
    return {distance:summarize(distances),normal:summarize(normalErrors),faceDistances};
  };
  const forward=sample(source,indices[1]),backward=sample(result,indices[0]),extent=bounds(source.positions).extent;
  return {forward,backward,max:Math.max(forward.distance.max,backward.distance.max),extent,samples:forward.distance.count+backward.distance.count};
}

/** Alignment against reference feature polylines, not a curvature direction field. */
export function featureAlignment(reference,data) {
  const curves=new Map();
  for(const [key,id] of reference.constraints||[]){const [a,b]=key.split(':').map(Number);if(!curves.has(id))curves.set(id,[]);curves.get(id).push([reference.positions[a],reference.positions[b]]);}
  const angles=[],drifts=[];
  for(const [key,id] of data.constraints||[]) {
    const [a,b]=key.split(':').map(Number),pa=data.positions[a],pb=data.positions[b];if(!pa||!pb||!curves.has(id))continue;
    const mid=pa.map((v,i)=>(v+pb[i])/2);let best=null,min=Infinity;
    for(const segment of curves.get(id)){const d=distance(mid,closestSegment(mid,...segment));if(d<min){min=d;best=segment;}}
    if(best){angles.push(Math.acos(clamp(Math.abs(dot(unit(sub(pb,pa)),unit(sub(best[1],best[0])))),0,1))*180/Math.PI);}
    for(const p of [pa,pb]){let d=Infinity;for(const s of curves.get(id))d=Math.min(d,distance(p,closestSegment(p,...s)));drifts.push(d);}
  }
  return {angle:summarize(angles),drift:summarize(drifts)};
}
