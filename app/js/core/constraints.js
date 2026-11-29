import { angle, unit, sub, distance, polygonNormal, closestSegment, edgeKey } from './math.js';
/** Segment chains are taken from the reference once, never redetected after smoothing. */
export function classifyConstraints(mesh,featureAngle=45,protect=true) {
  const restricted=new Map(),adj=mesh.positions.map(()=>[]),corners=new Set();
  for(const e of mesh.edges.values()) {
    const faces=mesh.edgeFaces(e);let kind=null;
    if(faces.length===1)kind='boundary';
    else if(protect&&faces.length===2&&angle(...faces.map(id=>polygonNormal(mesh.faces[id],mesh.positions)))*180/Math.PI>=featureAngle)kind='feature';
    if(kind){restricted.set(e.key,{kind,a:e.a,b:e.b});adj[e.a].push(e.key);adj[e.b].push(e.key);}
  }
  for(let id=0;id<adj.length;id++)if(adj[id].length) {
    if(adj[id].length!==2){corners.add(id);continue;}
    const es=adj[id].map(k=>restricted.get(k));
    const ds=es.map(e=>sub(mesh.positions[e.a===id?e.b:e.a],mesh.positions[id]));
    if(es[0].kind!==es[1].kind||180-angle(...ds)*180/Math.PI>=featureAngle)corners.add(id);
  }
  const curves=[],labels=new Map();
  for(const [key,e] of restricted) {
    if(labels.has(key))continue;
    const curve={id:curves.length,kind:e.kind,segments:[]};curves.push(curve);
    const stack=[key];
    while(stack.length) {
      const k=stack.pop();if(labels.has(k))continue;labels.set(k,curve.id);
      const edge=restricted.get(k);curve.segments.push([mesh.positions[edge.a].slice(),mesh.positions[edge.b].slice()]);
      for(const v of [edge.a,edge.b])if(!corners.has(v))for(const other of adj[v])if(!labels.has(other))stack.push(other);
    }
  }
  mesh.constraints=labels;mesh.corners=corners;
  return {curves,corners:[...corners]};
}
export function projectRestricted(mesh,id,p,reference,surface) {
  if(mesh.corners.has(id))return mesh.positions[id].slice();
  const curves=mesh.vertexCurves(id);
  if(curves.size) {
    let best=mesh.positions[id],bestDistance=Infinity;
    for(const curveId of curves)for(const [a,b] of reference.curves[curveId].segments){const q=closestSegment(p,a,b),d=distance(p,q);if(d<bestDistance){best=q;bestDistance=d;}}
    return best.slice();
  }
  return surface.closest(p).point;
}
export function projectCurve(p,curveId,reference) {
  let best=null,d=Infinity;
  for(const [a,b] of reference.curves[curveId].segments){const q=closestSegment(p,a,b),next=distance(p,q);if(next<d){d=next;best=q;}}
  return best;
}
