import { triangulatePolygon } from '../core/triangulate.js';
import { bounds } from '../core/math.js';
export function parseOBJ(text,name='Imported mesh') {
  const positions=[],faces=[],warnings=[],faceSources=[];
  let logical='',firstLine=0;
  const fail=(line,message)=>{throw new Error(`OBJ line ${line}: ${message}`);};
  for(const [index,raw] of text.replace(/^\uFEFF/,'').split(/\r?\n/).entries()) {
    let line=raw.split('#')[0].trim(); if(!logical)firstLine=index+1;
    const continued=line.endsWith('\\'); if(continued)line=line.slice(0,-1);
    logical+=` ${line}`; if(continued)continue;
    const [command,...fields]=logical.trim().split(/\s+/);logical='';
    if(command==='v') {
      const point=fields.slice(0,3).map(Number);
      if(point.length!==3||!point.every(Number.isFinite))fail(firstLine,'A vertex needs three finite coordinates.');
      positions.push(point);
    } else if(command==='f') {
      if(fields.length<3)fail(firstLine,'A face needs at least three vertices.');
      const ids=fields.map(field=>{
        const token=field.split('/')[0];if(!/^[+-]?\d+$/.test(token))fail(firstLine,'Invalid position index.');
        const rawId=Number(token),id=rawId>0?rawId-1:positions.length+rawId;
        if(!Number.isSafeInteger(rawId)||rawId===0||id<0||id>=positions.length)fail(firstLine,`Position index ${token} is out of range.`);
        return id;
      });
      try {const result=triangulatePolygon(ids,positions);if(result.nonplanar)warnings.push(`Line ${firstLine}: nonplanar polygon uses a dominant-plane triangulation.`);}
      catch(error){fail(firstLine,error.message);}
      if(new Set(ids).size!==ids.length)fail(firstLine,'A face repeats an index.');
      faces.push(ids);faceSources.push({line:firstLine});
    }
  }
  if(logical.trim())fail(firstLine,'Unfinished line continuation.');
  if(!faces.length)throw new Error('The OBJ must contain positions and polygon faces.');
  bounds(positions);
  return {name,positions,faces,warnings,faceSources};
}
export function triangulateMesh(mesh) {
  const triangles=[],faceIds=[];
  mesh.faces.forEach((f,id)=>{if(f)for(const t of triangulatePolygon(f,mesh.positions).triangles){triangles.push(t);faceIds.push(id);}});
  return {triangles,faceIds};
}
export function exportOBJ(mesh) {
  const ids=new Map();let count=0;const lines=['# Remeshing Lab — model units'];
  mesh.positions.forEach((p,id)=>{if(p){ids.set(id,++count);lines.push(`v ${p.join(' ')}`);}});
  for(const f of mesh.faces)if(f)lines.push(`f ${f.map(id=>ids.get(id)).join(' ')}`);
  return lines.join('\n')+'\n';
}
