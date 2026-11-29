import { bounds, edgeKey, polygonNormal, norm, dot, unit, distance } from './math.js';
import { triangulateMesh } from '../io/obj.js';
import { triangulatePolygon } from './triangulate.js';

/** Mutable half-edge connectivity. Null slots preserve surviving element IDs. */
export class Mesh {
  constructor(data) {
    this.name=data.name||'Mesh';this.positions=data.positions.map(p=>p&&p.slice());
    this.faces=[];this.vertices=this.positions.map(()=>({faces:new Set(),edges:new Set()}));
    this.edges=new Map();this.halfedges=new Map();this.faceKeys=new Map();
    this.constraints=new Map(data.constraints||[]);this.corners=new Set(data.corners||[]);
    this.epsilon=bounds(this.positions).extent**2*1e-12;
    data.faces.forEach((f,id)=>{if(f)this.addFace(f,id);else this.faces[id]=null;});
  }
  addFace(face,id=this.faces.length) {
    this.faces[id]=face.slice();
    const signature=face.slice().sort((a,b)=>a-b).join(':');
    if(!this.faceKeys.has(signature))this.faceKeys.set(signature,new Set());
    this.faceKeys.get(signature).add(id);
    for(let i=0;i<face.length;i++) {
      const a=face[i],b=face[(i+1)%face.length],key=edgeKey(a,b),hid=`${id}/${i}`;
      if(!this.vertices[a]||!this.vertices[b])throw new Error(`Face ${id} has an invalid index.`);
      if(!this.edges.has(key))this.edges.set(key,{key,a:Math.min(a,b),b:Math.max(a,b),halfedges:new Set()});
      const edge=this.edges.get(key);
      const half={id:hid,face:id,from:a,to:b,next:`${id}/${(i+1)%face.length}`,prev:`${id}/${(i+face.length-1)%face.length}`,twin:null,edge:key};
      this.halfedges.set(hid,half);edge.halfedges.add(hid);
      this.vertices[a].faces.add(id);this.vertices[a].edges.add(key);this.vertices[b].edges.add(key);
      this.updateTwins(edge);
    }
    return id;
  }
  updateTwins(edge) {
    const hs=[...edge.halfedges].map(id=>this.halfedges.get(id));
    for(const h of hs)h.twin=hs.length===2?hs.find(other=>other!==h).id:null;
  }
  removeFace(id) {
    const face=this.faces[id];if(!face)return;
    const signature=face.slice().sort((a,b)=>a-b).join(':');
    this.faceKeys.get(signature)?.delete(id);if(!this.faceKeys.get(signature)?.size)this.faceKeys.delete(signature);
    for(let i=0;i<face.length;i++) {
      const a=face[i],b=face[(i+1)%face.length],key=edgeKey(a,b),edge=this.edges.get(key);
      edge.halfedges.delete(`${id}/${i}`);this.halfedges.delete(`${id}/${i}`);this.vertices[a].faces.delete(id);
      if(!edge.halfedges.size){this.edges.delete(key);this.vertices[a].edges.delete(key);this.vertices[b].edges.delete(key);}
      else this.updateTwins(edge);
    }
    this.faces[id]=null;
  }
  neighbors(id) {return [...this.vertices[id].edges].map(k=>{const e=this.edges.get(k);return e.a===id?e.b:e.a;});}
  edgeFaces(edge) {return [...edge.halfedges].map(id=>this.halfedges.get(id).face);}
  isBoundary(id) {return [...this.vertices[id].edges].some(k=>this.edges.get(k).halfedges.size===1);}
  vertexCurves(id) {return new Set([...this.vertices[id].edges].filter(k=>this.constraints.has(k)).map(k=>this.constraints.get(k)));}
  snapshot() {return {name:this.name,positions:this.positions.map(p=>p&&p.slice()),faces:this.faces.map(f=>f&&f.slice()),constraints:[...this.constraints],corners:[...this.corners]};}
  /** Preflight all geometry and incidence before committing a local patch. */
  patch(remove,newFaces,moves=new Map(),referenceNormals=[]) {
    const removed=new Set(remove),seen=new Set(),incidence=new Map();
    const getPosition=id=>moves.get(id)||this.positions[id];
    for(const [id,p] of moves)if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite)||id<0)return false;
    for(let j=0;j<newFaces.length;j++) {
      const f=newFaces[j];if(f.length<3||new Set(f).size!==f.length||f.some(id=>!getPosition(id)))return false;
      const n=polygonNormal(f,new Proxy(this.positions,{get:(target,key)=>moves.get(Number(key))||target[key]}));
      if(norm(n)<=this.epsilon)return false;
      if(f.length>3){try{triangulatePolygon(f,new Proxy(this.positions,{get:(target,key)=>moves.get(Number(key))||target[key]}));}catch{return false;}}
      if(referenceNormals[j]&&dot(unit(n),unit(referenceNormals[j]))<=0.05)return false;
      const signature=f.slice().sort((a,b)=>a-b).join(':');
      if(seen.has(signature)||[...(this.faceKeys.get(signature)||[])].some(id=>!removed.has(id)))return false;
      seen.add(signature);
      for(let i=0;i<f.length;i++) {
        const a=f[i],b=f[(i+1)%f.length],k=edgeKey(a,b);
        if(!incidence.has(k))incidence.set(k,[...(this.edges.get(k)?.halfedges||[])].map(id=>this.halfedges.get(id)).filter(h=>!removed.has(h.face)).map(h=>[h.from,h.to]));
        incidence.get(k).push([a,b]);
      }
    }
    for(const entries of incidence.values())if(entries.length>2||entries.length===2&&entries[0][0]===entries[1][0])return false;
    for(const id of remove)this.removeFace(id);
    for(const [id,p] of moves){this.positions[id]=p.slice();if(!this.vertices[id])this.vertices[id]={faces:new Set(),edges:new Set()};}
    newFaces.forEach((f,i)=>this.addFace(f,i<remove.length?remove[i]:this.faces.length));
    return true;
  }
  split(key,position=null) {
    const e=this.edges.get(key);if(!e||e.halfedges.size>2)return false;
    const ids=this.edgeFaces(e);if(ids.some(id=>this.faces[id].length!==3))return false;
    const id=this.positions.length,p=position||this.positions[e.a].map((v,i)=>(v+this.positions[e.b][i])/2),fs=[],ns=[];
    for(const fid of ids) {
      const f=this.faces[fid],index=f.findIndex((a,i)=>edgeKey(a,f[(i+1)%3])===key),a=f[index],b=f[(index+1)%3],c=f[(index+2)%3];
      fs.push([a,id,c],[id,b,c]);const n=polygonNormal(f,this.positions);ns.push(n,n);
    }
    const curve=this.constraints.get(key);
    if(!this.patch(ids,fs,new Map([[id,p]]),ns))return false;
    if(curve!==undefined){this.constraints.delete(key);this.constraints.set(edgeKey(e.a,id),curve);this.constraints.set(edgeKey(id,e.b),curve);}
    return true;
  }
  collapse(key,position=null,maxLength=Infinity) {
    const e=this.edges.get(key);if(!e||e.halfedges.size>2)return false;
    let a=e.a,b=e.b;const ca=this.vertexCurves(a),cb=this.vertexCurves(b),curve=this.constraints.get(key);
    if(this.corners.has(b)||!ca.size&&cb.size)[a,b]=[b,a];
    if(this.corners.has(a)&&this.corners.has(b))return false;
    if(ca.size&&cb.size&&(curve===undefined||ca.size!==1||cb.size!==1||[...ca][0]!==[...cb][0]))return false;
    if(this.isBoundary(a)&&this.isBoundary(b)&&e.halfedges.size!==1)return false;
    const neighborsA=new Set(this.neighbors(a)),neighborsB=this.neighbors(b);
    const shared=neighborsB.filter(v=>neighborsA.has(v));
    const opposite=this.edgeFaces(e).map(id=>this.faces[id].find(v=>v!==a&&v!==b));
    if(shared.length!==opposite.length||shared.some(v=>!opposite.includes(v)))return false;
    const ids=[...new Set([...this.vertices[a].faces,...this.vertices[b].faces])];
    if(ids.some(id=>this.faces[id].length!==3))return false;
    const p=this.corners.has(a)||this.vertexCurves(a).size&&!this.vertexCurves(b).size?this.positions[a]:position||this.positions[a].map((v,i)=>(v+this.positions[b][i])/2);
    if([...new Set([...this.neighbors(a),...this.neighbors(b)])].some(v=>v!==a&&v!==b&&distance(p,this.positions[v])>maxLength))return false;
    const fs=[],ns=[];
    for(const id of ids){const f=this.faces[id];if(f.includes(a)&&f.includes(b))continue;fs.push(f.map(v=>v===b?a:v));ns.push(polygonNormal(f,this.positions));}
    if(!fs.length||!this.patch(ids,fs,new Map([[a,p]]),ns))return false;
    for(const [k,value] of [...this.constraints]) {
      const [x,y]=k.split(':').map(Number);
      if(x===b||y===b){this.constraints.delete(k);const nx=x===b?a:x,ny=y===b?a:y;if(nx!==ny)this.constraints.set(edgeKey(nx,ny),value);}
    }
    this.constraints.delete(key);this.positions[b]=null;this.corners.delete(b);
    return true;
  }
  flipData(key) {
    const e=this.edges.get(key);if(!e||e.halfedges.size!==2||this.constraints.has(key))return null;
    const hs=[...e.halfedges].map(id=>this.halfedges.get(id));const a=hs[0].from,b=hs[0].to;
    const ids=hs.map(h=>h.face);if(ids.some(id=>this.faces[id].length!==3))return null;
    const c=this.faces[ids[0]].find(v=>v!==a&&v!==b),d=this.faces[ids[1]].find(v=>v!==a&&v!==b);
    if(c===d||this.edges.has(edgeKey(c,d)))return null;
    return {a,b,c,d,ids,faces:[[c,d,b],[d,c,a]]};
  }
  flip(key) {
    const data=this.flipData(key);if(!data)return false;
    const n=data.ids.map(id=>polygonNormal(this.faces[id],this.positions));
    const average=n[0].map((v,i)=>v+n[1][i]);
    return this.patch(data.ids,data.faces,new Map(),[average,average]);
  }
  moveVertex(id,p) {
    const ids=[...this.vertices[id].faces],fs=ids.map(fid=>this.faces[fid]),ns=fs.map(f=>polygonNormal(f,this.positions));
    return this.patch(ids,fs,new Map([[id,p]]),ns);
  }
}

export function inspectMesh(data) {
  const errors=[],warnings=[...(data.warnings||[])];let mesh;
  try {
    if(data.positions.some(p=>p&&(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))))throw new Error('Nonfinite or invalid vertex coordinates.');
    for(const [id,f] of data.faces.entries())if(f&&(f.length<3||new Set(f).size!==f.length||f.some(v=>!Number.isInteger(v)||!data.positions[v])))throw new Error(`Face ${id} has invalid or repeated indices.`);
    mesh=new Mesh(data);
    for(const [key,ids] of mesh.faceKeys)if(ids.size>1)errors.push(`Duplicate face: ${[...ids].join(', ')}.`);
    for(const [id,f] of mesh.faces.entries())if(f&&norm(polygonNormal(f,mesh.positions))<=mesh.epsilon)errors.push(`Degenerate face ${id}.`);
    for(const e of mesh.edges.values()) {
      if(e.halfedges.size>2)errors.push(`Nonmanifold edge ${e.key}.`);
      if(e.halfedges.size===2){const hs=[...e.halfedges].map(h=>mesh.halfedges.get(h));if(hs[0].from===hs[1].from)errors.push(`Inconsistent winding at edge ${e.key}.`);}
    }
    for(let id=0;id<mesh.vertices.length;id++) {
      const v=mesh.vertices[id];if(!mesh.positions[id])continue;
      if(!v.faces.size){warnings.push(`Unused vertex ${id}.`);continue;}
      const visited=new Set(),stack=[v.faces.values().next().value];
      while(stack.length){const fid=stack.pop();if(visited.has(fid))continue;visited.add(fid);for(const k of v.edges){const e=mesh.edges.get(k),fs=mesh.edgeFaces(e);if(fs.includes(fid))for(const f of fs)if(!visited.has(f))stack.push(f);}}
      const boundary=[...v.edges].filter(k=>mesh.edges.get(k).halfedges.size===1).length;
      if(visited.size!==v.faces.size||boundary!==0&&boundary!==2)errors.push(`Nonmanifold vertex ${id}.`);
    }
    const visited=new Set();let components=0;
    mesh.vertices.forEach((v,id)=>{if(!v.faces.size||visited.has(id))return;components++;const stack=[id];while(stack.length){const current=stack.pop();if(visited.has(current))continue;visited.add(current);for(const n of mesh.neighbors(current))if(!visited.has(n))stack.push(n);}});
    if(components>1)warnings.push(`${components} disconnected surface components.`);
    return {errors,warnings,valid:!errors.length,components,boundaryEdges:[...mesh.edges.values()].filter(e=>e.halfedges.size===1).length};
  }catch(error){errors.push(error.message);return {errors,warnings,valid:false,components:0,boundaryEdges:0};}
}
export function triangleWorkingCopy(data) {
  const {triangles}=triangulateMesh(data);
  return new Mesh({...data,faces:triangles});
}
