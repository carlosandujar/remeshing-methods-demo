import { Mesh } from './mesh.js';
import { SurfaceIndex } from './spatial.js';
import { solveSymmetric } from './linear.js';
import { add, sub, mul, dot, cross, norm, unit, polygonNormal, clamp } from './math.js';

export function tangentFrame(n) {
  const axis=Math.abs(n[0])<0.8?[1,0,0]:[0,1,0],x=unit(sub(axis,mul(n,dot(axis,n))));return {x,y:unit(cross(n,x)),n};
}
export function crossError(direction,frame) {
  const tangent=sub(direction,mul(frame.n,dot(direction,frame.n)));if(norm(tangent)<1e-15)return 45;
  const d=unit(tangent);return Math.acos(clamp(Math.max(Math.abs(dot(d,frame.x)),Math.abs(dot(d,frame.y))),0,1))*180/Math.PI;
}
function consistent(vector,frame) {
  const choices=[frame.x,mul(frame.x,-1),frame.y,mul(frame.y,-1)];return choices.reduce((best,d)=>dot(d,vector)>dot(best,vector)?d:best,choices[0]);
}
/** Fixed reference frames, interpolated with fourfold symmetry at closest points. */
export class DirectionField {
  constructor(data,smoothingSteps=8) {
    this.data=data;this.mesh=new Mesh(data);this.surface=new SurfaceIndex(data);this.cache=new Map();
    const normals=data.positions.map(()=>[0,0,0]);
    data.faces.forEach(f=>{if(f){const n=polygonNormal(f,data.positions);for(const v of f)normals[v]=add(normals[v],n);}});
    this.frames=data.positions.map((p,id)=>p?{...tangentFrame(unit(normals[id])),confidence:0,k1:0,k2:0}:null);
    this.frames.forEach((frame,id)=>{
      if(!frame)return;const a=Array.from({length:3},()=>[0,0,0]),rhs=[0,0,0];
      for(const neighbor of this.mesh.neighbors(id)){
        const delta=sub(data.positions[neighbor],data.positions[id]),dn=sub(unit(normals[neighbor]),frame.n),u=dot(delta,frame.x),v=dot(delta,frame.y),w=1/(dot(delta,delta)||1);
        for(const [row,value] of [[[u,v,0],-dot(dn,frame.x)],[[0,u,v],-dot(dn,frame.y)]])for(let i=0;i<3;i++){rhs[i]+=w*row[i]*value;for(let j=0;j<3;j++)a[i][j]+=w*row[i]*row[j];}
      }
      const [xx,xy,yy]=solveSymmetric(a,rhs),theta=0.5*Math.atan2(2*xy,xx-yy),radius=Math.hypot((xx-yy)/2,xy),mean=(xx+yy)/2;
      const direction=add(mul(frame.x,Math.cos(theta)),mul(frame.y,Math.sin(theta)));
      frame.x=unit(direction);frame.y=unit(cross(frame.n,frame.x));frame.k1=mean-radius;frame.k2=mean+radius;
      frame.confidence=clamp(2*radius/(Math.abs(frame.k1)+Math.abs(frame.k2)+1e-10),0,1);
      // Boundary and sharp-curve tangents provide stable frames in planar regions.
      const restricted=[...this.mesh.vertices[id].edges].filter(k=>this.mesh.constraints.has(k));
      if(restricted.length){const e=this.mesh.edges.get(restricted[0]),d=sub(data.positions[e.a===id?e.b:e.a],data.positions[id]),projected=sub(d,mul(frame.n,dot(d,frame.n)));if(norm(projected)>1e-12){frame.x=unit(projected);frame.y=unit(cross(frame.n,frame.x));frame.anchor=true;}}
    });
    for(let step=0;step<smoothingSteps;step++) {
      const updates=this.frames.map((frame,id)=>{
        if(!frame||frame.anchor)return frame;
        let sum=mul(frame.x,0.15+2*frame.confidence);
        for(const neighbor of this.mesh.neighbors(id)){const f=this.frames[neighbor];if(dot(frame.n,f.n)<0.5)continue;const p=sub(consistent(frame.x,f),mul(frame.n,dot(consistent(frame.x,f),frame.n)));if(norm(p)>1e-12)sum=add(sum,mul(unit(p),0.25+2*f.confidence));}
        return {...frame,x:unit(sum),y:unit(cross(frame.n,sum))};
      });this.frames=updates;
    }
  }
  sample(point) {
    const key=point.join(',');if(this.cache.has(key))return this.cache.get(key);
    const frame=this.evaluate(point);if(this.cache.size>=50000)this.cache.clear();this.cache.set(key,frame);return frame;
  }
  evaluate(point) {
    const q=this.surface.closest(point),ids=q.vertices;if(!ids)return {...tangentFrame([0,0,1]),confidence:0};
    const [a,b,c]=ids.map(id=>this.data.positions[id]),v0=sub(b,a),v1=sub(c,a),v2=sub(q.point,a),d00=dot(v0,v0),d01=dot(v0,v1),d11=dot(v1,v1),d20=dot(v2,v0),d21=dot(v2,v1),den=d00*d11-d01*d01;
    const v=den?(d11*d20-d01*d21)/den:0,w=den?(d00*d21-d01*d20)/den:0,weights=[1-v-w,v,w],frames=ids.map(id=>this.frames[id]);
    let n=[0,0,0],x=[0,0,0],confidence=0;
    frames.forEach((f,i)=>{n=add(n,mul(f.n,weights[i]));x=add(x,mul(consistent(frames[0].x,f),weights[i]));confidence+=weights[i]*f.confidence;});
    n=unit(n);x=unit(sub(x,mul(n,dot(x,n))));if(norm(x)<0.5)return {...tangentFrame(n),confidence};
    return {n,x,y:unit(cross(n,x)),confidence:clamp(confidence,0,1)};
  }
  onMesh(mesh) {return mesh.positions.map(p=>p?this.sample(p):null);}
}
