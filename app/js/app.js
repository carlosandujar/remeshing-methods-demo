import { Mesh, inspectMesh } from './core/mesh.js';
import { bounds, distance } from './core/math.js';
import { classifyConstraints } from './core/constraints.js';
import { parseOBJ, exportOBJ } from './io/obj.js';
import { models, example } from './io/examples.js';
import { MeshViewer, mapColors, metricColor } from './viewer/viewer.js';
import { RemeshRunner } from './execution/runner.js';
import { SnapshotHistory } from './execution/history.js';
import { validateConfig, validateParameters } from './execution/config.js';

const $=id=>document.getElementById(id),runner=new RemeshRunner();
let config,original,referenceBounds,report,history=new SnapshotHistory(),stateIndex=0,modelRevision=0,runRevision=0,analysisRevision=0;
let analysisWorker=null,analysis=null,imported=null,playing=null,busy=false,loading=false,defaults={},drafts={},applied={},editor=null,currentFunction=null,displayedParameters=null;
const viewers=[];
const text=(id,value)=>{$(id).textContent=value;};
function status(message,error=false){text('status',message);$('status').hidden=!message;$('status').classList.toggle('error',error);}
const format=(n,digits=3)=>n===null||n===undefined||!Number.isFinite(n)?'—':Math.abs(n)<1e-10?'0':n.toLocaleString('en-US',{maximumFractionDigits:digits});
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const snapshot=()=>history.items[stateIndex];
const sourcesEqual=(a,b)=>config.editable.every(f=>a[f.id]===b[f.id]);
function parameters(){return validateParameters(config,Object.fromEntries(config.parameters.map(p=>[p.id,p.type==='boolean'?$(p.id).checked:Number($(p.id).value)])));}
function setBusy(value){busy=value;$('run').disabled=value||loading||!report?.valid;$('apply').disabled=value||loading||!report?.valid;$('cancel').hidden=!value;$('restart').disabled=value||loading;$('play').disabled=value||loading||history.items.length<2;}
function counts(data){const m=new Mesh(data);return `${data.positions.filter(Boolean).length.toLocaleString()} V  ·  ${m.edges.size.toLocaleString()} E  ·  ${data.faces.filter(Boolean).length.toLocaleString()} F`;}
function showDialog(title,html){text('dialog-title',title);$('dialog-body').innerHTML=html;$('dialog').showModal();}
const escape=string=>String(string).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function init(){
  const response=await fetch('./demos/isotropic.json');if(!response.ok)throw new Error('Cannot load demo configuration.');config=validateConfig(await response.json());
  defaults=Object.fromEntries(await Promise.all(config.editable.map(async f=>{const response=await fetch(f.path);if(!response.ok)throw new Error(`Cannot load ${f.path}.`);return [f.id,await response.text()];})));drafts={...defaults};applied={...defaults};
  $('paper').href=config.reference;
  $('algorithm').options[0].textContent=config.title;
  for(const model of models.filter(m=>config.models.includes(m.id)))$('model').add(new Option(model.label,model.id));
  $('model').value=config.initialModel;for(const id of ['edges','vertices','features'])$(id).checked=config.display[id];
  for(const p of config.parameters){
    const label=document.createElement('label');label.className='parameter'+(p.type==='boolean'?' boolean':'');
    const input=document.createElement('input');input.id=p.id;input.type=p.type==='boolean'?'checkbox':'number';if(p.type==='boolean')input.checked=p.default;else Object.assign(input,{min:p.min,max:p.max,step:p.step,value:p.default});
    const title=document.createElement('span');title.textContent=p.label;
    if(p.type==='boolean')label.append(input,title);else{label.append(title,input);if(p.unit){const unit=document.createElement('small');unit.textContent=p.unit;label.append(unit);}}
    $(p.advanced?'advanced-parameters':'parameters').append(label);
    input.addEventListener('change',()=>{try{parameters();status('Parameters changed. Run remeshing to apply them; the displayed result retains its recorded settings.');}catch(error){status(error.message,true);}});
  }
  for(let i=0;i<2;i++)viewers.push(new MeshViewer($(i?'result-view':'source-view'),selection=>select(i,selection),changed=>{const peer=viewers.find(v=>v!==changed);peer?.syncFrom(changed);}));
  viewers[1].syncFrom(viewers[0]);
  for(const f of config.editable)$('function').add(new Option(f.label,f.id));
  if(window.CodeMirror){editor=window.CodeMirror.fromTextArea($('code'),{mode:'javascript',lineNumbers:true,indentUnit:2,tabSize:2,lineWrapping:true,extraKeys:{'Ctrl-Enter':()=>applyDraft(),'Cmd-Enter':()=>applyDraft()}});editor.on('change',()=>{if(currentFunction){drafts[currentFunction]=editor.getValue();updateDraft();}});}
  else $('code').addEventListener('input',()=>{drafts[currentFunction]=$('code').value;updateDraft();});
  $('code').addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();applyDraft();}});
  $('function').addEventListener('change',loadFunction);loadFunction();
  $('run').addEventListener('click',()=>execute());$('apply').addEventListener('click',applyDraft);
  $('cancel').addEventListener('click',()=>{runRevision++;runner.cancel();setBusy(false);status('Calculation canceled. The last completed result is preserved.');});
  $('restore').addEventListener('click',()=>{drafts[currentFunction]=defaults[currentFunction];loadFunction();updateDraft();});
  $('restart').addEventListener('click',()=>{stopPlaying();resetHistory();status('Result reset to the original.');});
  $('model').addEventListener('change',()=>loadModel());$('dense').addEventListener('change',()=>loadModel());
  $('import').addEventListener('click',()=>$('file').click());$('file').addEventListener('change',importFile);
  for(const id of ['edges','features','vertices'])$(id).addEventListener('change',updateDisplay);
  $('color').addEventListener('change',updateColors);$('pick').addEventListener('change',()=>viewers.forEach(v=>v.pickMode=$('pick').value));
  $('reset-camera').addEventListener('click',()=>viewers[0].reset());
  $('timeline').addEventListener('input',()=>{stopPlaying();showState(Number($('timeline').value));});
  $('previous').addEventListener('click',()=>{stopPlaying();showState(Math.max(0,stateIndex-1));});$('next').addEventListener('click',()=>{stopPlaying();showState(Math.min(history.items.length-1,stateIndex+1));});
  $('play').addEventListener('click',()=>{if(playing){stopPlaying();return;}if(stateIndex===history.items.length-1)showState(0);text('play','Ⅱ');playing=setInterval(()=>{if(stateIndex>=history.items.length-1){stopPlaying();return;}showState(stateIndex+1);},650);});
  $('export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([exportOBJ(snapshot().mesh)],{type:'text/plain'})),a=document.createElement('a');a.href=url;a.download='remeshed.obj';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  $('details').addEventListener('click',showDetails);$('help').addEventListener('click',showHelp);$('close-dialog').addEventListener('click',()=>$('dialog').close());
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open)viewers.forEach((v,i)=>select(i,null));});
  bindSplitters();await loadModel();
  const draw=()=>{viewers.forEach(v=>v.render());requestAnimationFrame(draw);};requestAnimationFrame(draw);
  window.addEventListener('beforeunload',()=>{runner.cancel();analysisWorker?.terminate();viewers.forEach(v=>v.dispose());stopPlaying();});
}
function updateDraft(){const dirty=!sourcesEqual(drafts,applied);text('draft-label',dirty?'Unapplied changes':'Applied code');$('draft-label').classList.toggle('dirty',dirty);}
function loadFunction(){currentFunction=$('function').value;const f=config.editable.find(f=>f.id===currentFunction);if(editor)editor.setValue(drafts[currentFunction]);else $('code').value=drafts[currentFunction];text('function-help',`${f.signature} — ${f.help}`);updateDraft();}
function applyDraft(){execute({...drafts},true);}
function stopPlaying(){if(playing)clearInterval(playing);playing=null;text('play','▶');}
async function loadModel(){
  const revision=++modelRevision;runRevision++;runner.cancel();stopPlaying();loading=true;setBusy(false);status('Loading mesh…');
  try {
    const id=$('model').value;$('dense').disabled=id==='head'||id==='imported';
    let data;
    if(id==='head'){const r=await fetch('./examples/human-head.obj');if(!r.ok)throw new Error('Cannot load human head.');data=parseOBJ(await r.text(),'Human head');}
    else data=id==='imported'?structuredClone(imported):example(id,$('dense').checked);
    if(revision!==modelRevision)return;installModel(data);status(report.valid?'':`Remeshing unavailable: ${report.errors.slice(0,2).join(' ')}`,!report.valid);
  }catch(error){if(revision===modelRevision)status(error.message,true);}
  finally{if(revision===modelRevision){loading=false;setBusy(false);}}
}
function installModel(data){
  report=inspectMesh(data);referenceBounds=bounds(data.positions);
  const mesh=new Mesh(data),p=parameters();classifyConstraints(mesh,p.featureAngle,p.protectFeatures);
  original=freeze({...mesh.snapshot(),warnings:data.warnings||[],faceSources:data.faceSources||[]});
  text('source-name',data.name);text('source-counts',counts(original));viewers[0].setMesh(original,referenceBounds);viewers[0].reset();
  resetHistory();setBusy(false);
}
async function importFile(){
  const file=$('file').files[0];$('file').value='';if(!file)return;
  try {if(file.size>12*1024*1024)throw new Error('OBJ import is limited to 12 MB for this teaching demo.');const data=parseOBJ(await file.text(),file.name);
    if(data.positions.length>30000||data.faces.length>60000)throw new Error('OBJ import is limited to 30,000 vertices and 60,000 faces.');
    const r=inspectMesh(data); // Keep inspectable topological errors, reject bad syntax in the parser.
    imported=data;if(!$('model').querySelector('option[value="imported"]'))$('model').add(new Option(file.name,'imported'));else $('model').querySelector('option[value="imported"]').textContent=file.name;
    $('model').value='imported';await loadModel();
  }catch(error){status(`${error.message} Previous model preserved.`,true);}
}
function resetHistory(){history=new SnapshotHistory();displayedParameters=null;history.add({mesh:structuredClone(original),stage:'initial',iteration:0,sequence:0,stats:{},elapsed:0});viewers[0].setMesh(original,referenceBounds);showState(0);text('source-selection','');$('source-selection').hidden=true;}
async function execute(candidate=applied,applyCode=false){
  if(busy||loading||!original)return;let p;try{p=parameters();if(!report.valid)throw new Error(report.errors[0]);}catch(error){status(error.message,true);return;}
  stopPlaying();const revision=++runRevision,model=modelRevision,pending=new SnapshotHistory();const initial=new Mesh(original);classifyConstraints(initial,p.featureAngle,p.protectFeatures);pending.add({mesh:initial.snapshot(),stage:'initial',iteration:0,sequence:0,stats:{},elapsed:0});
  setBusy(true);status('Starting isolated remesher…');text('editor-feedback',applyCode?'Evaluating draft functions…':'Running the last applied functions…');
  try {
    const done=await runner.run({original,parameters:p,sources:candidate},event=>{
      if(revision!==runRevision||model!==modelRevision)return;
      if(event.type==='progress')status(`Iteration ${event.iteration} / ${p.iterations} · ${event.stage}…`);
      if(event.type==='notice')text('editor-feedback',event.message);
      if(event.type==='snapshot'){
        const s=event.snapshot;
        if(!s||!Array.isArray(s.mesh?.positions)||!Array.isArray(s.mesh?.faces)||s.mesh.positions.length>35000||s.mesh.faces.length>150000)throw new Error('The evaluator returned an invalid or oversized mesh.');
        const valid=inspectMesh(s.mesh);if(!valid.valid)throw new Error(`Worker output rejected: ${valid.errors[0]}`);
        pending.add({...s,sequence:s.sequence+1});
      }
    });
    if(revision!==runRevision||model!==modelRevision)return;
    if(pending.items.length<2)throw new Error('The evaluator produced no result.');
    history=pending;displayedParameters={...p};if(applyCode)applied={...candidate};updateDraft();
    // Original geometry is unchanged; only the recorded restriction overlays change.
    const sourceSelection=viewers[0].selection,sourceMesh=new Mesh(original);classifyConstraints(sourceMesh,p.featureAngle,p.protectFeatures);viewers[0].setMesh(sourceMesh.snapshot(),referenceBounds);select(0,sourceSelection);
    showState(history.items.length-1);status(`Completed ${p.iterations} iterations in ${format(done.elapsed/1000,2)} s. ${done.stats.split} splits · ${done.stats.collapse} collapses · ${done.stats.flip} flips.`);
    text('editor-feedback','Applied functions completed successfully. All stored states passed mesh validation.');
  }catch(error){if(revision===runRevision&&model===modelRevision){status(`${error.message} Last completed result preserved.`,true);text('editor-feedback',error.message);updateDraft();}}
  finally{if(revision===runRevision)setBusy(false);}
}
function showState(index){
  if(!history.items.length)return;stateIndex=index;const s=snapshot();viewers[1].setMesh(s.mesh,referenceBounds);updateDisplay();text('result-counts',counts(s.mesh));
  const title=s.stage==='initial'?'Original · not remeshed':`${s.iteration?`Iteration ${s.iteration} · `:''}${s.stage}${s.detail?` · ${s.detail}`:''}`;
  text('result-stage',title);text('state-label',s.stage==='initial'?'Original':`${s.iteration||0} · ${s.stage}`);text('result-validity',s.stage==='initial'?'Original geometry':`State ${s.sequence} · ${format(s.elapsed/1000,2)} s`);
  $('timeline').max=history.items.length-1;$('timeline').value=index;$('previous').disabled=index===0;$('next').disabled=index===history.items.length-1;$('play').disabled=history.items.length<2||busy;
  text('history-label',`${index+1} / ${history.items.length} stored states${history.evicted?` · ${history.evicted} evicted`:''}`);
  $('result-selection').hidden=true;text('operations',s.stats.split!==undefined?`Operations through this state: ${s.stats.split} splits · ${s.stats.collapse} collapses · ${s.stats.flip} flips · ${s.stats.smooth||0} smoothing · ${s.stats.equalize||0} area equalizations · ${s.stats.rejected||0} rejected.`:'');
  requestAnalysis();
}
function requestAnalysis(){
  analysisWorker?.terminate();analysisWorker=null;analysis=null;const s=snapshot();
  if(s.analysis){analysis=s.analysis;renderAnalysis();return;}
  text('analysis-state','Calculating…');$('metrics').replaceChildren();viewers.forEach(v=>v.setColors());$('source-histogram').hidden=$('result-histogram').hidden=true;
  const request=++analysisRevision;analysisWorker=new Worker(new URL('./execution/analysis-worker.js',import.meta.url),{type:'module'});
  analysisWorker.onmessage=({data})=>{if(request!==analysisRevision||snapshot()!==s)return;if(data.error){text('analysis-state',data.error);return;}s.analysis=data;analysis=data;renderAnalysis();analysisWorker?.terminate();analysisWorker=null;};
  analysisWorker.onerror=()=>text('analysis-state','Analysis failed; geometry remains available.');
  const target=(displayedParameters?.targetRatio||Number($('targetRatio').value))*referenceBounds.extent;
  analysisWorker.postMessage({request,original:viewers[0].data,mesh:s.mesh,target});
}
function renderAnalysis(){
  const a=analysis.source,b=analysis.result,f=analysis.fidelity;const rows=[];
  const row=(label,x,y,d=3)=>rows.push([label,typeof x==='string'?x:format(x,d),typeof y==='string'?y:format(y,d)]);
  row('Triangles / quads / other',`${a.counts.triangles} / ${a.counts.quads} / ${a.counts.other}`,`${b.counts.triangles} / ${b.counts.quads} / ${b.counts.other}`);
  row('Triangle / quad proportion',`${format(a.counts.triangles/a.faces*100,1)}% / ${format(a.counts.quads/a.faces*100,1)}%`,`${format(b.counts.triangles/b.faces*100,1)}% / ${format(b.counts.quads/b.faces*100,1)}%`);
  row('Triangle quality · mean / min',`${format(a.triangles.quality.mean)} / ${format(a.triangles.quality.min)}`,`${format(b.triangles.quality.mean)} / ${format(b.triangles.quality.min)}`);
  row('Triangle min angle · mean / min (°)',`${format(a.triangles.minAngle.mean,1)} / ${format(a.triangles.minAngle.min,1)}`,`${format(b.triangles.minAngle.mean,1)} / ${format(b.triangles.minAngle.min,1)}`);
  row('Edge length · mean',a.lengths.mean,b.lengths.mean);row('Edge length · min / max',`${format(a.lengths.min)} / ${format(a.lengths.max)}`,`${format(b.lengths.min)} / ${format(b.lengths.max)}`);
  row('Relative target length error · mean',a.relativeLengthError?.mean,b.relativeLengthError?.mean);
  row('Face area · mean',a.faceAreas.mean,b.faceAreas.mean);row('Face area variation · CV',a.faceAreas.cv,b.faceAreas.cv);row('Vertex area variation · CV',a.vertexAreaStats.cv,b.vertexAreaStats.cv);
  const val=m=>m.valence.target?`${m.valence.irregular} / ${m.valence.interior.length} (target ${m.valence.target})`:'Mixed polygons · no target';
  row('Irregular interior vertices',val(a),val(b));row('Boundary / feature vertices',`${a.valence.boundary.length} / ${a.valence.feature.length}`,`${b.valence.boundary.length} / ${b.valence.feature.length}`);
  if(a.counts.quads||b.counts.quads){row('Quad angle error · mean (°)',a.quads.angularError.mean,b.quads.angularError.mean);row('Quad side ratio · mean',a.quads.aspect.mean,b.quads.aspect.mean);row('Quad relative warpage · mean',a.quads.warpage.mean,b.quads.warpage.mean);row('Concave / degenerate quads',`${a.quads.concave} / ${a.quads.degenerate}`,`${b.quads.concave} / ${b.quads.degenerate}`);}
  row('Distance to other surface · mean',f.forward.distance.mean,f.backward.distance.mean);row('Distance to other surface · sampled max',f.forward.distance.max,f.backward.distance.max);
  row('Normal error · mean (°)',f.forward.normal.mean,f.backward.normal.mean);
  row('Curve alignment error · mean (°)',analysis.features.source.angle.mean,analysis.features.result.angle.mean);
  row('Protected-curve drift · max',analysis.features.source.drift.max,analysis.features.result.drift.max);
  $('metrics').replaceChildren(...rows.map(cells=>{const tr=document.createElement('tr');for(const value of cells){const td=document.createElement('td');td.textContent=value;tr.append(td);}return tr;}));
  text('analysis-state',snapshot().stage==='initial'?'Original state':`State ${snapshot().sequence} · cached`);
  text('metric-note',`Model units · arithmetic means · CV = standard deviation / mean. Distances and normals: ${f.samples} deterministic samples in both directions; not exact Hausdorff. ${a.degenerate+b.degenerate} degenerate faces.`);
  updateColors();viewers.forEach((v,i)=>{if(v.selection)select(i,v.selection);});
}
function updateDisplay(){const options={edges:$('edges').checked,features:$('features').checked,vertices:$('vertices').checked};viewers.forEach(v=>v.setDisplay(options));}
function updateColors(){
  const mode=$('color').value;if(!analysis||mode==='solid'){viewers.forEach(v=>v.setColors());$('source-histogram').hidden=$('result-histogram').hidden=true;return;}
  let range,title,unit='';const target=(displayedParameters?.targetRatio||Number($('targetRatio').value))*referenceBounds.extent;
  if(mode==='quality'){range=[0,1];title='Face quality · higher is better';}
  if(mode==='valence'){range=[2,10];title='Mean vertex valence per face';}
  if(mode==='length'){range=[0,target*2];title='Mean polygon-edge length';unit=' model units';}
  if(mode==='area'){range=[0,target*target];title='Polygon area';unit=' model units²';}
  if(mode==='distance'){range=[0,referenceBounds.extent*0.02];title='Face-centroid surface distance';unit=' model units';}
  viewers.forEach((v,index)=>{
    const m=index?analysis.result:analysis.source,data=v.data;
    const values=data.faces.map((f,id)=>{if(!f)return null;if(mode==='quality')return m.faceQuality[id];if(mode==='area')return m.areas[id];if(mode==='valence')return f.reduce((s,id)=>s+m.degrees[id],0)/f.length;if(mode==='length')return f.reduce((s,id,i)=>s+distance(data.positions[id],data.positions[f[(i+1)%f.length]]),0)/f.length;return (index?analysis.fidelity.backward:analysis.fidelity.forward).faceDistances[id];});
    const distribution=mode==='valence'?m.degrees.filter((_,id)=>data.positions[id]):values.filter((_,id)=>data.faces[id]);
    v.setColors(values,range,mode);histogram(index,distribution,range,mode,mode==='valence'?'Vertex valence distribution':title,unit,mode==='valence'?'vertices':'faces');
  });
}
function histogram(index,values,range,mode,title,unit,population='faces'){
  const el=$(index?'result-histogram':'source-histogram');el.hidden=false;
  const bins=new Array(16).fill(0),finite=values.filter(Number.isFinite);for(const v of finite)bins[Math.max(0,Math.min(15,Math.floor((v-range[0])/(range[1]-range[0])*16)))]++;
  const peak=Math.max(1,...bins),svgNS='http://www.w3.org/2000/svg',svg=document.createElementNS(svgNS,'svg');svg.setAttribute('viewBox','0 0 174 51');
  bins.forEach((count,i)=>{const rect=document.createElementNS(svgNS,'rect'),h=count/peak*44;rect.setAttribute('x',i*10.85);rect.setAttribute('y',48-h);rect.setAttribute('width','9');rect.setAttribute('height',h);rect.setAttribute('fill',`#${metricColor(range[0]+(i+0.5)/16*(range[1]-range[0]),range,mode).getHexString()}`);const tooltip=document.createElementNS(svgNS,'title');tooltip.textContent=`${format(range[0]+i/16*(range[1]-range[0]))} – ${format(range[0]+(i+1)/16*(range[1]-range[0]))}: ${count} ${population} (${format(count/Math.max(1,finite.length)*100,1)}%). End bins include clipped values.`;rect.append(tooltip);svg.append(rect);});
  const heading=document.createElement('div');heading.className='hist-title';heading.textContent=title;
  const legend=document.createElement('div');legend.className='legend';legend.style.background=`linear-gradient(to right,${mapColors[mode].join(',')})`;
  const labels=document.createElement('div');labels.className='labels';for(const value of range){const span=document.createElement('span');span.textContent=format(value);labels.append(span);}
  const caption=document.createElement('div');caption.className='metric-note';caption.textContent=`${finite.length} ${population}${unit} · common scale${values.filter(v=>v===null).length?' · unmeasured elements excluded':''}`;el.replaceChildren(heading,svg,legend,labels,caption);
}
function select(index,selection){
  const viewer=viewers[index];viewer.setSelection(selection);const el=$(index?'result-selection':'source-selection');el.hidden=!selection;if(!selection)return;
  const {type,id}=selection,data=viewer.data,m=analysis?(index?analysis.result:analysis.source):null;let message=`${type[0].toUpperCase()+type.slice(1)} ${id}`;
  if(type==='vertex'){message+=`\nx ${format(data.positions[id][0])} · y ${format(data.positions[id][1])} · z ${format(data.positions[id][2])}\nValence ${viewer.mesh.vertices[id].edges.size}${viewer.mesh.corners.has(id)?' · fixed corner':viewer.mesh.isBoundary(id)?' · boundary':viewer.mesh.vertexCurves(id).size?' · feature':' · interior'}`;if(m)message+=`\nAssociated area ${format(m.vertexAreas[id])}`;}
  else if(type==='edge'){const [a,b]=id.split(':').map(Number);message+=`\nVertices ${a}, ${b}\nLength ${format(distance(data.positions[a],data.positions[b]))}${viewer.mesh.constraints.has(id)?' · protected curve':''}`;}
  else {message+=`\nVertices ${data.faces[id].join(', ')}`;if(m)message+=`\nArea ${format(m.areas[id])} · quality ${format(m.faceQuality[id])}`;const q=m?.quads.details.find(q=>q.face===id);if(q)message+=`\nAngle error ${format(q.angularError,1)}° · side ratio ${format(q.aspect)}\nWarpage ${format(q.warpage)}${q.concave?' · concave':''}${q.degenerate?' · degenerate':''}`;}
  el.textContent=message;
}
function showDetails(){
  const s=snapshot();showDialog('Mesh details',`<h3>${escape(original.name)}</h3><p>${escape(counts(original))}. ${report.components} component(s), ${report.boundaryEdges} boundary edges. Coordinates remain in original model units. Coincident positions are not welded.</p><h3>Input diagnostics</h3><p>${report.errors.length?report.errors.slice(0,25).map(escape).join('<br>'):'No manifold, winding or degeneracy issues detected.'}</p><p>${report.warnings.slice(0,25).map(escape).join('<br>')||'No additional warnings.'}</p><p>These checks do not detect all self-intersections.</p><h3>Displayed result</h3><p>${escape(s.stage)} · iteration ${s.iteration}. ${history.items.length} exact stored states; ${history.evicted} intermediate states evicted. No interpolation or rerunning custom code during playback.</p><pre>${escape(displayedParameters?JSON.stringify(displayedParameters,null,2):'Original state; no remeshing settings applied.')}</pre><h3>Recorded code</h3>${config.editable.map(fn=>`<details><summary>${escape(fn.label)}</summary><pre>${escape(applied[fn.id])}</pre></details>`).join('')}<p>Human head: MakeHuman HM08 derivative, CC0. See app/examples/CREDITS.md and MAKEHUMAN-CC0.txt.</p>`);
}
function showHelp(){showDialog('Remeshing Lab · guide',`<p>Compare an original polygonal mesh with an isotropically remeshed surface. Rotate, pan or zoom either viewport to move both cameras. Selection is independent.</p><h3>1. Choose a model</h3><p>Use a predefined surface or import OBJ. Polygons are preserved in the original; remeshing uses a triangulated working copy. Sharp box and cylinder illustrate real polygon edges without render diagonals.</p><h3>2. Run the method</h3><p>Target length is a fraction of the original bounding-box extent. Each iteration splits long edges, collapses short ones, improves valence with flips and smooths tangentially. Optional area equalization adds an area-weighted smoothing pass. Boundaries and sharp features are constrained to their original curves; corners stay fixed.</p><h3>3. Inspect the evolution</h3><p>The slider visits exact stored states. Original coordinates and camera framing stay fixed. Advanced options enable individual-operation recording for inputs with at most 250 triangles; history is bounded to 80 states and approximately 24 MB, retaining the initial and final state.</p><h3>4. Experiment with code</h3><p>Select a function to edit its JavaScript. Run uses the last applied code; Apply &amp; run evaluates all current drafts. Restore replaces only the selected draft. Code runs in an isolated, network-blocked Worker with a 60-second limit. Invalid results preserve the last completed run.</p><h3>Quality and fidelity</h3><p>Triangle quality is 1 for an equilateral triangle. Quad quality combines angles, side ratio and warpage; its definition differs from the triangle measure. Valence maps show the average of polygon vertex degrees. Distances and normal errors use deterministic samples in both directions, not an exact Hausdorff distance. Histograms share scales; end bins include clipped values. Curvature-field alignment belongs to the later quad-dominant demo.</p><p>The implemented reference is <a href="${config.reference}" target="_blank" rel="noopener">Botsch &amp; Kobbelt (2004), section 4</a>, with explicit reprojection and feature preservation extensions. Only remeshing is implemented.</p>`);}
function bindSplitters(){
  let split=50,inspector=270;
  const vertical=value=>{split=Math.max(25,Math.min(75,value));$('viewers').style.gridTemplateColumns=`minmax(0,${split}fr) 5px minmax(0,${100-split}fr)`;$('vertical-splitter').setAttribute('aria-valuenow',Math.round(split));};
  const horizontal=value=>{inspector=Math.max(170,Math.min(Math.min(600,innerHeight*.55),value));document.documentElement.style.setProperty('--inspector',`${inspector}px`);$('horizontal-splitter').setAttribute('aria-valuenow',Math.round(inspector));editor?.refresh();};
  for(const [id,update,coordinate] of [['vertical-splitter',vertical,'clientX'],['horizontal-splitter',horizontal,'clientY']]){
    const el=$(id);el.addEventListener('pointerdown',e=>{el.setPointerCapture(e.pointerId);const move=e=>{if(coordinate==='clientX'){const r=$('viewers').getBoundingClientRect();update((e.clientX-r.left)/r.width*100);}else update(innerHeight-e.clientY);};const end=()=>{el.removeEventListener('pointermove',move);el.removeEventListener('pointerup',end);};el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);});
    el.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;e.preventDefault();const value=id==='vertical-splitter'?split:inspector;update(e.key==='Home'?(id==='vertical-splitter'?50:270):value+(['ArrowLeft','ArrowDown'].includes(e.key)?-1:1)*(id==='vertical-splitter'?2:15));});
  }
}
init().catch(error=>{status(`Startup failed: ${error.message}`,true);console.error(error);});
