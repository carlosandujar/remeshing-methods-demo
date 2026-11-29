import { bounds, closestTriangle, distance, norm, sub, dot, unit, normal } from './math.js';
import { triangulateMesh } from '../io/obj.js';
const boxDistance=(p,node)=>p.reduce((s,v,i)=>s+Math.max(node.min[i]-v,0,v-node.max[i])**2,0);
/** Median-split triangle AABB tree; shared by projection and sampled fidelity. */
export class SurfaceIndex {
  constructor(data) {
    const {triangles,faceIds}=triangulateMesh(data);
    const records=triangles.map((t,i)=>{const points=t.map(id=>data.positions[id]);return {points,face:faceIds[i],normal:unit(normal(...points)),center:[0,1,2].map(axis=>points.reduce((s,p)=>s+p[axis],0)/3)};});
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
      if(node.items){for(const item of node.items){const point=closestTriangle(p,...item.points),d=distance(p,point);if(d<best.distance)best={point,distance:d,face:item.face,normal:item.normal};}}
      else {const children=[node.left,node.right].sort((a,b)=>boxDistance(p,a)-boxDistance(p,b));for(const child of children)visit(child);}
    };visit(this.root);return best;
  }
}
