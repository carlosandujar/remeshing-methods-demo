import { Mesh, inspectMesh } from '../core/mesh.js';
import { SurfaceIndex } from '../core/spatial.js';
import { solveQEF } from '../core/qef.js';
import { bounds, sub, mul, dot, unit, clamp } from '../core/math.js';
import { triangulateMesh } from '../io/obj.js';
import { triangulatePolygon } from '../core/triangulate.js';
import { compileFunctions } from './isotropic.js';

const cornerOffsets=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
export function gridToWorld(point,transform) {const {center,c,s}=transform;return [center[0]+c*point[0]-s*point[1],center[1]+s*point[0]+c*point[1],center[2]+point[2]];}
export function runDualContouring(input,emit=()=>{}) {
  const start=performance.now(),{original,parameters:p,sources,revision}=input,report=inspectMesh(original);
  if(!report.valid||report.boundaryEdges)throw new Error('Dual contouring requires a closed, oriented, nondegenerate manifold. Open boundaries cannot define the inside.');
  if(!Number.isInteger(p.depth)||p.depth<2||p.depth>6)throw new Error('Octree depth must be an integer between 2 and 6.');
  const callbacks=compileFunctions(sources,['placeVertex']),n=2**p.depth,lattice=n+1;
  if(n**3>262144||lattice**3>300000)throw new Error('Uniform grid exceeds the cell budget.');
  const sourceBounds=bounds(original.positions),theta=p.gridRotation*Math.PI/180,transform={center:sourceBounds.center,c:Math.cos(theta),s:Math.sin(theta)};
  const local={...original,positions:original.positions.map(point=>{if(!point)return null;const d=sub(point,transform.center);return [transform.c*d[0]+transform.s*d[1],-transform.s*d[0]+transform.c*d[1],d[2]];})};
  const b=bounds(local.positions),size=b.extent*1.25,h=size/n,min=b.center.map((v,i)=>v-size/2+h*[0.017,0.031,0.047][i]),surface=new SurfaceIndex(local);
  const index=(x,y,z)=>x+lattice*(y+lattice*z),signs=new Uint8Array(lattice**3),point=(x,y,z)=>[min[0]+x*h,min[1]+y*h,min[2]+z*h];
  const stats={resolution:n,gridCorners:lattice**3,activeCells:0,hermiteSamples:0,quads:0,ambiguousEdges:0,rankDeficient:0,octreeNodes:1};
  let sequence=0;const cells=[],cellMap=new Map(),samples=[],positions=[],faces=[],cellKey=(x,y,z)=>`${x}:${y}:${z}`;
  const grid={min,step:h,resolution:n,transform,cells,signPoints:[],totalSignPoints:0,octreeLevels:new Array(p.depth+1).fill(0),depth:p.depth};
  const record=(stage,referenceOnly=true)=>emit({type:'snapshot',snapshot:{mesh:referenceOnly?original:{name:original.name,positions,faces,constraints:[],corners:[]},stage,iteration:0,sequence:sequence++,revision,stats:{...stats},elapsed:performance.now()-start,diagnostics:{kind:'dual',referenceOnly,grid:structuredClone(grid),samples:structuredClone(samples),dualPoints:positions.map(point=>point.slice())}}});
  emit({type:'progress',stage:'corner classification',iteration:0});
  // One ray per lattice row, rather than one full triangle query per corner.
  for(let z=0;z<lattice;z++)for(let y=0;y<lattice;y++) {
    const origin=point(0,y,z),hits=surface.rayIntersections(origin,[1,0,0],size);
    if(hits.length%2)throw new Error('Odd scanline crossing count. The mesh may intersect itself or the grid touches a singular configuration; rotate/refine the grid.');
    let crossing=0;for(let x=0;x<lattice;x++){while(crossing<hits.length&&hits[crossing].distance<x*h)crossing++;signs[index(x,y,z)]=crossing%2;}
  }
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++) {
    let mask=0;cornerOffsets.forEach((o,i)=>mask|=signs[index(x+o[0],y+o[1],z+o[2])]<<i);
    if(mask===0||mask===255)continue;const cell={ijk:[x,y,z],min:point(x,y,z),mask,sampleIds:[],vertex:null,rank:null,residual:null};cellMap.set(cellKey(x,y,z),cells.length);cells.push(cell);
  }
  if(!cells.length)throw new Error('No active cells at this resolution. Increase octree depth.');
  if(cells.length>35000)throw new Error('Active-cell budget reached. Reduce octree depth.');stats.activeCells=cells.length;
  // Sparse octree with leaves all at the selected depth. Traverse leaves for QEFs.
  const root={children:new Map()},leaves=[];grid.octreeLevels[0]=1;
  cells.forEach((cell,id)=>{let node=root;for(let level=1;level<=p.depth;level++){const bit=p.depth-level,child=((cell.ijk[0]>>bit)&1)|(((cell.ijk[1]>>bit)&1)<<1)|(((cell.ijk[2]>>bit)&1)<<2);if(!node.children.has(child)){node.children.set(child,{children:new Map()});stats.octreeNodes++;grid.octreeLevels[level]++;}node=node.children.get(child);}node.cell=id;});
  const visit=node=>{if(node.cell!==undefined)leaves.push(node.cell);for(const child of node.children.values())visit(child);};visit(root);
  const signKeys=new Set();for(const cell of cells)for(const o of cornerOffsets){const [x,y,z]=cell.ijk.map((v,i)=>v+o[i]),key=index(x,y,z);if(!signKeys.has(key)){signKeys.add(key);if(grid.signPoints.length<4000)grid.signPoints.push({point:gridToWorld(point(x,y,z),transform),inside:Boolean(signs[key])});}}grid.totalSignPoints=signKeys.size;
  record('classify');emit({type:'progress',stage:'Hermite intersections',iteration:0});
  const edgeRecords=[],centroids=[];
  for(let axis=0;axis<3;axis++)for(let z=0;z<lattice;z++)for(let y=0;y<lattice;y++)for(let x=0;x<lattice;x++) {
    const coords=[x,y,z];if(coords[axis]===n)continue;const end=coords.slice();end[axis]++;
    const inside=signs[index(...coords)];if(inside===signs[index(...end)])continue;
    const origin=point(...coords),direction=[0,0,0];direction[axis]=1;const hits=surface.rayIntersections(origin,direction,h);
    if(hits.length!==1){stats.ambiguousEdges++;throw new Error(`Grid edge has ${hits.length} intersections instead of one. Refine or rotate the grid to resolve thin/ambiguous geometry.`);}
    const hit=hits[0];let normal=hit.normal.slice();if((dot(normal,direction)>0)!==Boolean(inside))normal=mul(normal,-1);
    const sampleId=samples.length;samples.push({point:gridToWorld(hit.point,transform),normal:[transform.c*normal[0]-transform.s*normal[1],transform.s*normal[0]+transform.c*normal[1],normal[2]],localPoint:hit.point,localNormal:normal});
    const axes=[0,1,2].filter(a=>a!==axis),around=[[0,0],[-1,0],[-1,-1],[0,-1]],incident=[];
    for(const offsets of around){const c=coords.slice();c[axes[0]]+=offsets[0];c[axes[1]]+=offsets[1];const id=cellMap.get(cellKey(...c));if(id===undefined)throw new Error('An intersected edge touches an inactive or missing cell. Refine the grid.');incident.push(id);cells[id].sampleIds.push(sampleId);}
    edgeRecords.push({axis,inside,incident});
  }
  stats.hermiteSamples=samples.length;record('hermite');emit({type:'progress',stage:'cell vertex placement',iteration:0});
  for(const id of leaves) {
    const cell=cells[id],localSamples=cell.sampleIds.map(i=>({point:samples[i].localPoint,normal:samples[i].localNormal})),max=cell.min.map(v=>v+h);
    // A tiny inset prevents distinct cell vertices from coinciding on shared walls.
    const inset=h*0.00001,qef=solveQEF(localSamples,cell.min.map(v=>v+inset),max.map(v=>v-inset),p.regularization),proposed=callbacks.placeVertex({samples:structuredClone(localSamples),min:cell.min.slice(),max,centroid:qef.centroid.slice(),qefPoint:qef.point.slice(),rank:qef.rank,regularization:p.regularization,strategy:p.placement});
    if(!Array.isArray(proposed)||proposed.length!==3||!proposed.every(Number.isFinite))throw new Error('placeVertex must return three finite coordinates.');
    if(proposed.some((v,i)=>v<cell.min[i]-h*1e-9||v>max[i]+h*1e-9))throw new Error('placeVertex must return a point inside its cell.');
    const localPoint=proposed.map((v,i)=>clamp(v,cell.min[i],max[i]));cell.vertex=positions.length;cell.rank=qef.rank;cell.residual=localSamples.reduce((sum,s)=>sum+dot(s.normal,sub(localPoint,s.point))**2,0)/localSamples.length;if(qef.rank<3)stats.rankDeficient++;
    centroids.push(gridToWorld(qef.centroid,transform));positions.push(gridToWorld(localPoint,transform));
  }
  record('vertices');emit({type:'progress',stage:'dual connectivity',iteration:0});
  for(const edge of edgeRecords) {
    const face=edge.incident.map(id=>cells[id].vertex);
    // The ring above has +X/-Y/+Z orientation. Flip it to the outward sign.
    const positive=edge.axis!==1;if(positive!==Boolean(edge.inside))face.reverse();faces.push(face);
  }
  stats.quads=faces.length;
  // Dampen only placements implicated in folded coarse-quad projections.
  const corrected=new Set();
  for(let pass=0;pass<10;pass++) {
    const bad=new Set();for(const face of faces){try{triangulatePolygon(face,positions);}catch{for(const id of face)bad.add(id);}}
    if(!bad.size)break;
    for(const id of bad){positions[id]=positions[id].map((v,i)=>(v+centroids[id][i])/2);corrected.add(id);}
  }
  stats.correctedVertices=corrected.size;
  for(const cell of cells)if(corrected.has(cell.vertex)) {
    const d=sub(positions[cell.vertex],transform.center),localPoint=[transform.c*d[0]+transform.s*d[1],-transform.s*d[0]+transform.c*d[1],d[2]];
    cell.residual=cell.sampleIds.reduce((sum,id)=>sum+dot(samples[id].localNormal,sub(localPoint,samples[id].localPoint))**2,0)/cell.sampleIds.length;
  }
  let output={name:original.name,positions,faces,constraints:[],corners:[]};
  const valid=inspectMesh(output);if(!valid.valid||valid.boundaryEdges)throw new Error(`Dual output is not a closed nondegenerate manifold. ${valid.errors[0]||'Open boundary detected.'} Refine or rotate the grid.`);
  try{triangulateMesh(output);}catch(error){throw new Error(`Dual polygon validation: ${error.message} Refine the grid or use centroid placement.`);}
  record('extract',false);emit({type:'complete',revision,stats:{...stats},elapsed:performance.now()-start});return output;
}
