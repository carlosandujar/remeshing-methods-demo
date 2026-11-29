export const add = (a,b) => a.map((v,i)=>v+b[i]);
export const sub = (a,b) => a.map((v,i)=>v-b[i]);
export const mul = (a,s) => a.map(v=>v*s);
export const dot = (a,b) => a.reduce((s,v,i)=>s+v*b[i],0);
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const norm = a => Math.hypot(...a);
export const unit = a => mul(a,1/(norm(a)||1));
export const distance = (a,b) => norm(sub(a,b));
export const midpoint = (a,b) => mul(add(a,b),0.5);
export const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
export const angle = (a,b) => Math.acos(clamp(dot(unit(a),unit(b)),-1,1));
export const normal = (a,b,c) => cross(sub(b,a),sub(c,a));
export const edgeKey = (a,b) => a<b ? `${a}:${b}` : `${b}:${a}`;
/** Mixed Voronoi areas: circumcentric on acute triangles, half/quarter on obtuse. */
export function mixedTriangleAreas(points) {
  const area=norm(normal(...points))/2;if(!(area>0))return [0,0,0];
  const ds=points.map((p,i)=>dot(sub(points[(i+1)%3],p),sub(points[(i+2)%3],p)));
  const obtuse=ds.findIndex(d=>d<=0);
  if(obtuse>=0)return points.map((_,i)=>area*(i===obtuse?0.5:0.25));
  const cots=ds.map(d=>d/(2*area));
  return points.map((p,i)=>(distance(p,points[(i+1)%3])**2*cots[(i+2)%3]+distance(p,points[(i+2)%3])**2*cots[(i+1)%3])/8);
}
export function bounds(positions) {
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const p of positions) if(p) for(let i=0;i<3;i++){ min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]); }
  const center=min.map((v,i)=>v/2+max[i]/2),extent=Math.max(...max.map((v,i)=>v-min[i]));
  if(!Number.isFinite(extent)||extent<=0) throw new Error('Mesh must have finite, nonzero extent.');
  return {min,max,center,extent,scale:2/extent};
}
export function polygonNormal(face,positions) {
  let n=[0,0,0]; const origin=positions[face[0]];
  for(let i=1;i<face.length-1;i++) n=add(n,normal(origin,positions[face[i]],positions[face[i+1]]));
  return n;
}
export function closestSegment(p,a,b) {
  const ab=sub(b,a);return add(a,mul(ab,clamp(dot(sub(p,a),ab)/(dot(ab,ab)||1),0,1)));
}
// Closest point in triangle Voronoi regions (including edges and vertices).
export function closestTriangle(p,a,b,c) {
  const ab=sub(b,a),ac=sub(c,a),ap=sub(p,a),d1=dot(ab,ap),d2=dot(ac,ap);
  if(d1<=0&&d2<=0)return a.slice();
  const bp=sub(p,b),d3=dot(ab,bp),d4=dot(ac,bp);
  if(d3>=0&&d4<=d3)return b.slice();
  const vc=d1*d4-d3*d2;
  if(vc<=0&&d1>=0&&d3<=0)return add(a,mul(ab,d1/(d1-d3)));
  const cp=sub(p,c),d5=dot(ab,cp),d6=dot(ac,cp);
  if(d6>=0&&d5<=d6)return c.slice();
  const vb=d5*d2-d1*d6;
  if(vb<=0&&d2>=0&&d6<=0)return add(a,mul(ac,d2/(d2-d6)));
  const va=d3*d6-d5*d4;
  if(va<=0&&(d4-d3)>=0&&(d5-d6)>=0)return add(b,mul(sub(c,b),(d4-d3)/((d4-d3)+(d5-d6))));
  const inv=1/(va+vb+vc);
  if(!Number.isFinite(inv)) return [a,b,c].map(q=>closestSegment(p,q,q===a?b:q===b?c:a)).sort((u,v)=>distance(p,u)-distance(p,v))[0];
  return add(a,add(mul(ab,vb*inv),mul(ac,vc*inv)));
}
