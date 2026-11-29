import { analyze, fidelity, featureAlignment } from '../metrics/quality.js';
import { crossError } from '../core/direction-field.js';
import { Mesh } from '../core/mesh.js';
import { sub } from '../core/math.js';
function fieldMetrics(data,frames){
  const mesh=new Mesh(data),errors=[];
  for(const edge of mesh.edges.values())if(frames[edge.a])errors.push(crossError(sub(data.positions[edge.b],data.positions[edge.a]),frames[edge.a]));
  return {mean:errors.reduce((s,v)=>s+v,0)/Math.max(1,errors.length),faceErrors:data.faces.map(f=>f?f.reduce((s,id,i)=>s+(frames[id]?crossError(sub(data.positions[f[(i+1)%f.length]],data.positions[id]),frames[id]):0),0)/f.length:null),faceConfidence:data.faces.map(f=>f?f.reduce((s,id)=>s+(frames[id]?.confidence||0),0)/f.length:null)};
}
self.onmessage=({data})=>{try{const started=performance.now();const field=data.sourceField&&data.mesh.field?{source:fieldMetrics(data.original,data.sourceField),result:fieldMetrics(data.mesh,data.mesh.field),lowConfidence:data.sourceField.filter(f=>f&&f.confidence<0.15).length}:null;const result={request:data.request,source:analyze(data.original,data.target),result:analyze(data.mesh,data.target),fidelity:fidelity(data.original,data.mesh),features:{source:featureAlignment(data.original,data.original),result:featureAlignment(data.original,data.mesh)},field};result.computeMs=performance.now()-started;self.postMessage(result);}catch(error){self.postMessage({request:data.request,error:error.message});}};
