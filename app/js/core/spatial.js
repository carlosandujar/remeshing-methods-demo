import { bounds, closestTriangle, distance, norm, sub, dot, unit, normal, cross, add, mul } from './math.js';
import { triangulateMesh } from '../io/obj.js';
const boxDistance=(p,node)=>p.reduce((s,v,i)=>s+Math.max(node.min[i]-v,0,v-node.max[i])**2,0);
/** Median-split triangle AABB tree; shared by projection and sampled fidelity. */
export class SurfaceIndex {
  constructor(data) {
    const {triangles,faceIds}=triangulateMesh(data);
    const records=triangles.map((t,i)=>{const points=t.map(id=>data.positions[id]);return {points,vertices:t,face:faceIds[i],normal:unit(normal(...points)),center:[0,1,2].map(axis=>points.reduce((s,p)=>s+p[axis],0)/3)};});
    const build=items=>{
      const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
      for(const item of items)for(const p of item.points)for(let i=0;i<3;i++){min[i]=Math.min(min[i],p[i]);max[i]=Math.max(max[i],p[i]);}
      const node={min,max};if(items.length<=8){node.items=items;return node;}
      const lengths=max.map((v,i)=>v-min[i]),axis=lengths.indexOf(Math.max(...lengths));items.sort((a,b)=>a.center[axis]-b.center[axis]);
      const half=Math.floor(items.length/2);node.left=build(items.slice(0,half));node.right=build(items.slice(half));return node;
    };
    this.root=build(records);
  }
  closest(p) {
    let best={distance:Infinity,point:null,face:null,normal:null};
    const visit=node=>{
      if(boxDistance(p,node)>best.distance**2)return;
      if(node.items){for(const item of node.items){const point=closestTriangle(p,...item.points),d=distance(p,point);if(d<best.distance)best={point,distance:d,face:item.face,normal:item.normal,vertices:item.vertices};}}
      else {const children=[node.left,node.right].sort((a,b)=>boxDistance(p,a)-boxDistance(p,b));for(const child of children)visit(child);}
    };visit(this.root);return best;
  }
  rayIntersections(origin,direction,maxDistance=Infinity) {
    const hits=[];
    const intersectsBox=node=>{
      let near=0,far=maxDistance;
      for(let i=0;i<3;i++){if(Math.abs(direction[i])<1e-15){if(origin[i]<node.min[i]||origin[i]>node.max[i])return false;continue;}const a=(node.min[i]-origin[i])/direction[i],b=(node.max[i]-origin[i])/direction[i];near=Math.max(near,Math.min(a,b));far=Math.min(far,Math.max(a,b));if(near>far)return false;}
      return true;
    };
    const visit=node=>{
      if(!intersectsBox(node))return;
      if(!node.items){visit(node.left);visit(node.right);return;}
      for(const item of node.items){const [a,b,c]=item.points,ab=sub(b,a),ac=sub(c,a),p=cross(direction,ac),det=dot(ab,p);if(Math.abs(det)<1e-13*norm(ab)*norm(ac))continue;
        const inv=1/det,t=sub(origin,a),u=dot(t,p)*inv;if(u< -1e-10||u>1+1e-10)continue;
        const q=cross(t,ab),v=dot(direction,q)*inv;if(v< -1e-10||u+v>1+1e-10)continue;
        const d=dot(ac,q)*inv;if(d>=-1e-12&&d<=maxDistance+1e-12)hits.push({distance:Math.max(0,d),point:add(origin,mul(direction,Math.max(0,d))),normal:item.normal,face:item.face});
      }
    };visit(this.root);hits.sort((a,b)=>a.distance-b.distance);
    const epsilon=Math.max(...this.root.max.map((v,i)=>v-this.root.min[i]))*1e-9,unique=[];
    for(const hit of hits)if(!unique.length||hit.distance-unique.at(-1).distance>epsilon)unique.push(hit);
    return unique;
  }
}
