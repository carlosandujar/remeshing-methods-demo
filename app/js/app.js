import { Mesh, inspectMesh } from './core/mesh.js';
import { bounds, distance } from './core/math.js';
import { classifyConstraints } from './core/constraints.js';
import { parseOBJ, exportOBJ } from './io/obj.js';
import { models, example } from './io/examples.js';
import { MeshViewer, mapColors, metricColor } from './viewer/viewer.js';
import { RemeshRunner } from './execution/runner.js';
import { SnapshotHistory } from './execution/history.js';
import { validateConfig, validateParameters, demoIds } from './execution/config.js';
import { parameterHelp, overlayHelp, measurementHelp, stageName, guideFor } from './ui/help.js';
import { describe, installTooltips } from './ui/tooltips.js';

const $=id=>document.getElementById(id),runner=new RemeshRunner();
let config,original,referenceBounds,report,history=new SnapshotHistory(),stateIndex=0,modelRevision=0,runRevision=0,analysisRevision=0;
let analysisWorker=null,analysis=null,imported=null,playing=null,busy=false,loading=false,defaults={},drafts={},applied={},editor=null,currentFunction=null,displayedParameters=null;
const viewers=[];
const demos=new Map();
const profiling={imports:[],loads:[],runs:[],analyses:[],rebuilds:[]};
const remember=(key,value)=>{profiling[key].push(value);if(profiling[key].length>20)profiling[key].shift();};
function analysisStatus(state,message=''){const el=$('analysis-state');el.dataset.state=state;el.textContent=message;document.querySelector('.metrics-panel').setAttribute('aria-busy',String(state==='computing'));}
const text=(id,value)=>{$(id).textContent=value;};
function status(message,error=false){text('status',message);$('status').hidden=!message;$('status').classList.toggle('error',error);}
const format=(n,digits=3)=>n===null||n===undefined||!Number.isFinite(n)?'—':Math.abs(n)<1e-10?'0':n.toLocaleString('en-US',{maximumFractionDigits:digits});
const freeze=value=>{if(value&&typeof value==='object'){Object.values(value).forEach(freeze);Object.freeze(value);}return value;};
const snapshot=()=>history.items[stateIndex];
const sourcesEqual=(a,b)=>config.editable.every(f=>a[f.id]===b[f.id]);
function readParameters(){return Object.fromEntries(config.parameters.map(p=>[p.id,p.type==='boolean'?$(p.id).checked:p.type==='select'?$(p.id).value:Number($(p.id).value)]));}
function parameters(){return validateParameters(config,readParameters());}
function inputProblem(){if(!report?.valid)return report?.errors[0]||'No mesh loaded.';if(config.requirements.includes('closed')&&report.boundaryEdges)return `${config.title} requires a closed surface. This model has open boundary edges; choose a closed model or close the OBJ first.`;if(config.requirements.includes('unprotected')&&(original?.constraints?.length||original?.corners?.length))return 'Restricted Delaunay does not support protected feature curves or corners.';return '';}
function targetLength(){const step=snapshot()?.diagnostics?.grid?.step;if(step)return step;return displayedParameters?.targetRatio?displayedParameters.targetRatio*referenceBounds.extent:displayedParameters?.depth?(referenceBounds.extent*1.25/2**displayedParameters.depth):Number($('targetRatio')?.value||0.1)*referenceBounds.extent;}
function setBusy(value){busy=value;$('run').disabled=value||loading||Boolean(inputProblem());$('apply').disabled=value||loading||Boolean(inputProblem());$('cancel').hidden=!value;$('restart').disabled=value||loading;$('play').disabled=value||loading||history.items.length<2;}
function counts(data){const m=new Mesh(data);return `${data.positions.filter(Boolean).length.toLocaleString()} V  ·  ${m.edges.size.toLocaleString()} E  ·  ${data.faces.filter(Boolean).length.toLocaleString()} F`;}
function showDialog(title,html){text('dialog-title',title);$('dialog-body').innerHTML=html;$('dialog').showModal();}
const escape=string=>String(string).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function init(){
  await Promise.all(demoIds.map(async id=>{const r=await fetch(`./demos/${id}.json`);if(!r.ok)throw new Error(`Cannot load ${id} configuration.`);const demo=validateConfig(await r.json());const code=Object.fromEntries(await Promise.all(demo.editable.map(async f=>{const r=await fetch(f.path);if(!r.ok)throw new Error(`Cannot load ${f.path}.`);return [f.id,await r.text()];})));demos.set(id,{config:demo,defaults:code,drafts:{...code},applied:{...code},values:null});}));
  $('algorithm').replaceChildren(...demoIds.map(id=>new Option(demos.get(id).config.title,id)));activateDemo('isotropic',true);
  for(const model of models.filter(m=>config.models.includes(m.id)))$('model').add(new Option(model.label,model.id));
  $('model').value=config.initialModel;for(const id of ['edges','vertices','features'])$(id).checked=config.display[id];
  for(let i=0;i<2;i++)viewers.push(new MeshViewer($(i?'result-view':'source-view'),selection=>select(i,selection),changed=>{const peer=viewers.find(v=>v!==changed);peer?.syncFrom(changed);}));
  viewers[1].syncFrom(viewers[0]);
  if(window.CodeMirror){editor=window.CodeMirror.fromTextArea($('code'),{mode:'javascript',lineNumbers:true,indentUnit:2,tabSize:2,lineWrapping:true,extraKeys:{'Ctrl-Enter':()=>applyDraft(),'Cmd-Enter':()=>applyDraft()}});editor.on('change',()=>{if(currentFunction){drafts[currentFunction]=editor.getValue();updateDraft();}});}
  else $('code').addEventListener('input',()=>{drafts[currentFunction]=$('code').value;updateDraft();});
  $('code').addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();applyDraft();}});
  $('function').addEventListener('change',loadFunction);loadFunction();
  $('run').addEventListener('click',()=>execute());$('apply').addEventListener('click',applyDraft);
  $('cancel').addEventListener('click',()=>{runRevision++;runner.cancel();setBusy(false);status('Calculation canceled. The previous result is retained.');});
  $('restore').addEventListener('click',()=>{drafts[currentFunction]=defaults[currentFunction];loadFunction();updateDraft();});
  $('restart').addEventListener('click',()=>{stopPlaying();resetHistory();status('Result reset to the original.');});
  $('model').addEventListener('change',()=>loadModel());$('dense').addEventListener('change',()=>loadModel());
  $('algorithm').addEventListener('change',()=>activateDemo($('algorithm').value));
  $('inspect-cell').addEventListener('click',showCellInspector);$('inspect-facet').addEventListener('click',showFacetInspector);
  $('import').addEventListener('click',()=>$('file').click());$('file').addEventListener('change',importFile);
  for(const id of ['edges','features','vertices'])$(id).addEventListener('change',updateDisplay);
  $('color').addEventListener('change',updateColors);$('pick').addEventListener('change',()=>viewers.forEach(v=>v.pickMode=$('pick').value));
  $('reset-camera').addEventListener('click',()=>viewers[0].reset());
  $('timeline').addEventListener('input',()=>{stopPlaying();showState(Number($('timeline').value));});
  $('previous').addEventListener('click',()=>{stopPlaying();showState(Math.max(0,stateIndex-1));});$('next').addEventListener('click',()=>{stopPlaying();showState(Math.min(history.items.length-1,stateIndex+1));});
  $('play').addEventListener('click',()=>{if(playing){stopPlaying();return;}if(stateIndex===history.items.length-1)showState(0);text('play','Ⅱ');playing=setInterval(()=>{if(stateIndex>=history.items.length-1){stopPlaying();return;}showState(stateIndex+1);},650);});
  $('export').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([exportOBJ(snapshot().mesh)],{type:'text/plain'})),a=document.createElement('a');a.href=url;a.download='remeshed.obj';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  $('details').addEventListener('click',showDetails);$('help').addEventListener('click',()=>showDialog(`${config.title} · guide`,guideFor(config)));$('close-dialog').addEventListener('click',()=>$('dialog').close());
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open)viewers.forEach((v,i)=>select(i,null));});
  bindSplitters();installTooltips();await loadModel();
  const draw=()=>{viewers.forEach(v=>v.render());requestAnimationFrame(draw);};requestAnimationFrame(draw);
  window.addEventListener('beforeunload',()=>{runner.cancel();analysisWorker?.terminate();viewers.forEach(v=>v.dispose());stopPlaying();});
}
function activateDemo(id,initial=false){
  if(!initial&&config){const previous=demos.get(config.id);previous.drafts={...drafts};previous.applied={...applied};previous.values=readParameters();}
  runRevision++;runner.cancel();stopPlaying();const demo=demos.get(id);config=demo.config;defaults={...demo.defaults};drafts={...demo.drafts};applied={...demo.applied};currentFunction=null;
  $('algorithm').value=id;$('paper').href=config.reference;$('paper').textContent=config.subtitle+' ↗';describe($('paper'),`Read the ${config.subtitle} reference paper.`);
  $('parameters').replaceChildren();$('advanced-parameters').replaceChildren();
  for(const p of config.parameters){
    const label=document.createElement('label');label.className='parameter'+(p.type==='boolean'?' boolean':'');
    const input=document.createElement(p.type==='select'?'select':'input');input.id=p.id;const value=demo.values?.[p.id]??p.default;
    if(p.type==='select'){for(const o of p.options)input.add(new Option(o.label,o.value));input.value=value;}
    else{input.type=p.type==='boolean'?'checkbox':'number';if(p.type==='boolean')input.checked=value;else Object.assign(input,{min:p.min,max:p.max,step:p.step,value});}
    const title=document.createElement('span');title.textContent=p.label;
    if(p.type==='boolean')label.append(input,title);else{label.append(title,input);if(p.unit){const unit=document.createElement('small');unit.textContent=p.unit;label.append(unit);}}
    $(p.advanced?'advanced-parameters':'parameters').append(label);
    describe(label,p.tooltip||parameterHelp[p.id]);describe(input,p.tooltip||parameterHelp[p.id]);
    input.addEventListener('change',()=>{try{parameters();status('Parameters changed. Run to update the result.');}catch(error){status(error.message,true);}});
  }
  $('advanced-parameters').parentElement.hidden=!config.parameters.some(p=>p.advanced);
  $('function').replaceChildren(...config.editable.map(f=>new Option(f.label,f.id)));loadFunction();
  for(const key of ['alignment','confidence']){const old=$('color').querySelector(`option[value="${key}"]`);old?.remove();if(config.metrics.includes(key))$('color').add(new Option(key==='alignment'?'Field alignment':'Field confidence',key));}
  if(!$('color').value)$('color').value='solid';
  $('algorithm-overlays').replaceChildren();for(const option of config.overlays||[]){const label=document.createElement('label'),input=document.createElement('input');input.id=`overlay-${option.id}`;input.type='checkbox';input.checked=option.default;label.append(input,document.createTextNode(option.label));describe(label,option.tooltip||overlayHelp[option.id]);describe(input,option.tooltip||overlayHelp[option.id]);input.addEventListener('change',updateOverlays);$('algorithm-overlays').append(label);}
  $('inspect-cell').hidden=id!=='dual-contouring';$('inspect-facet').hidden=id!=='restricted-delaunay';for(const key of ['edges','vertices','features'])$(key).checked=config.display[key];
  if(!initial&&original){installModel(original,false);status(inputProblem(),Boolean(inputProblem()));}setBusy(false);
}
function updateDraft(){const dirty=!sourcesEqual(drafts,applied);text('draft-label',dirty?'Unapplied changes':'');$('draft-label').classList.toggle('dirty',dirty);}
function loadFunction(){currentFunction=$('function').value;const f=config.editable.find(f=>f.id===currentFunction);if(editor)editor.setValue(drafts[currentFunction]);else $('code').value=drafts[currentFunction];text('function-help',`${f.signature} — ${f.help}`);updateDraft();}
function applyDraft(){execute({...drafts},true);}
function stopPlaying(){if(playing)clearInterval(playing);playing=null;text('play','▶');}
async function loadModel(){
  const started=performance.now();
  const revision=++modelRevision;runRevision++;runner.cancel();stopPlaying();loading=true;setBusy(false);status('Loading mesh…');
  try {
    const id=$('model').value;$('dense').disabled=id==='head'||id==='imported';
    let data;
    if(id==='head'){const r=await fetch('./examples/human-head.obj');if(!r.ok)throw new Error('Cannot load human head.');data=parseOBJ(await r.text(),'Human head');}
    else data=id==='imported'?structuredClone(imported):example(id,$('dense').checked);
    if(revision!==modelRevision)return;const parsed=performance.now();installModel(data);remember('loads',{model:id,loadAndParseMs:parsed-started,prepareAndDisplayMs:performance.now()-parsed});status(inputProblem(),Boolean(inputProblem()));
  }catch(error){if(revision===modelRevision)status(error.message,true);}
  finally{if(revision===modelRevision){loading=false;setBusy(false);}}
}
function installModel(data,resetCamera=true){
  report=inspectMesh(data);referenceBounds=bounds(data.positions);
  const mesh=new Mesh(data),p=readParameters();classifyConstraints(mesh,Number.isFinite(p.featureAngle)?p.featureAngle:45,p.protectFeatures??false);
  original=freeze({...mesh.snapshot(),warnings:data.warnings||[],faceSources:data.faceSources||[]});
  text('source-name',data.name);text('source-counts',counts(original));
  resetHistory();if(resetCamera)viewers[0].reset();setBusy(false);
}
async function importFile(){
  const file=$('file').files[0];$('file').value='';if(!file)return;
  try {const started=performance.now();if(file.size>12*1024*1024)throw new Error('OBJ import is limited to 12 MB.');const data=parseOBJ(await file.text(),file.name);remember('imports',{bytes:file.size,readAndParseMs:performance.now()-started});
    if(data.positions.length>30000||data.faces.length>60000)throw new Error('OBJ import is limited to 30,000 vertices and 60,000 faces.');
        imported=data;if(!$('model').querySelector('option[value="imported"]'))$('model').add(new Option(file.name,'imported'));else $('model').querySelector('option[value="imported"]').textContent=file.name;
    $('model').value='imported';await loadModel();
  }catch(error){status(`${error.message} Previous model preserved.`,true);}
}
function resetHistory(){history=new SnapshotHistory();displayedParameters=null;history.add({mesh:structuredClone(original),stage:'initial',iteration:0,sequence:0,stats:{},elapsed:0});viewers[0].setMesh(original,referenceBounds);showState(0);text('source-selection','');$('source-selection').hidden=true;}
async function execute(candidate=applied,applyCode=false){
  if(busy||loading||!original)return;let p;try{p=parameters();if(inputProblem())throw new Error(inputProblem());}catch(error){status(error.message,true);return;}
  stopPlaying();const revision=++runRevision,model=modelRevision,pending=new SnapshotHistory();const initial=new Mesh(original);classifyConstraints(initial,p.featureAngle??45,p.protectFeatures??false);pending.add({mesh:initial.snapshot(),stage:'initial',iteration:0,sequence:0,stats:{},elapsed:0});
  const started=performance.now();let validationMs=0;setBusy(true);status('Remeshing…');text('editor-feedback','');
  try {
    const done=await runner.run({algorithm:config.id,original,parameters:p,sources:candidate},event=>{
      if(revision!==runRevision||model!==modelRevision)return;
      if(event.type==='progress')status(`${event.iteration?`Iteration ${event.iteration} / ${p.iterations} · `:''}${event.stage}…`);
      if(event.type==='notice')text('editor-feedback',event.message);
      if(event.type==='snapshot'){
        const s=event.snapshot;
        if(!s||!Array.isArray(s.mesh?.positions)||!Array.isArray(s.mesh?.faces)||s.mesh.positions.length>35000||s.mesh.faces.length>150000)throw new Error('The calculation returned an invalid or oversized mesh.');
        const checkStart=performance.now(),valid=inspectMesh(s.mesh);validationMs+=performance.now()-checkStart;if(!valid.valid)throw new Error(`Invalid result: ${valid.errors[0]}`);
        pending.add({...s,sequence:s.sequence+1});
      }
    });
    if(revision!==runRevision||model!==modelRevision)return;
    if(pending.items.length<2)throw new Error('The calculation produced no result.');
    history=pending;displayedParameters={...p};if(applyCode)applied={...candidate};updateDraft();
    remember('runs',{algorithm:config.id,parameters:{...p},wallMs:performance.now()-started,workerMs:done.elapsed,validationMs,...done.delivery,historyBytes:history.bytes,states:history.items.length});
    // Original geometry is unchanged; only the recorded restriction overlays change.
    const sourceSelection=viewers[0].selection,sourceMesh=new Mesh(original);classifyConstraints(sourceMesh,p.featureAngle??45,p.protectFeatures??false);viewers[0].setMesh(sourceMesh.snapshot(),referenceBounds);select(0,sourceSelection);
    showState(history.items.length-1);if(config.id==='restricted-delaunay')status(`Completed ${done.stats.insertions} insertion${done.stats.insertions===1?'':'s'} in ${format(done.elapsed/1000,2)} s. ${done.stats.restrictedFaces} triangles · ${done.stats.stopReason}${done.stats.criteriaMet?'':` · ${done.stats.badFacets} facets still fail criteria`}.`);else status(`Completed ${p.iterations?`${p.iterations} iterations`:'uniform extraction'} in ${format(done.elapsed/1000,2)} s. ${done.stats.quads!==undefined?`${done.stats.quads} quads${done.stats.activeCells?` · ${done.stats.activeCells} active cells`:''}`:`${done.stats.split} splits · ${done.stats.collapse} collapses · ${done.stats.flip} flips`}.`);
    text('editor-feedback','');
  }catch(error){if(revision===runRevision&&model===modelRevision){status(`${error.message} Last completed result preserved.`,true);text('editor-feedback',error.message);updateDraft();}}
  finally{if(revision===runRevision)setBusy(false);}
}
function showState(index){
  if(!history.items.length)return;const started=performance.now();stateIndex=index;const s=snapshot();viewers[1].setMesh(s.mesh,referenceBounds);updateDisplay();text('result-counts',counts(s.mesh));remember('rebuilds',{stage:s.stage,ms:performance.now()-started});
  const title=`${s.iteration?`Iteration ${s.iteration} · `:''}${stageName(s.stage,config.id)}${s.detail?` · ${s.detail}`:''}`;
  text('result-stage',title);text('state-label',`${s.iteration?`${s.iteration} · `:''}${stageName(s.stage,config.id)}`);
  $('timeline').max=history.items.length-1;$('timeline').value=index;$('previous').disabled=index===0;$('next').disabled=index===history.items.length-1;$('play').disabled=history.items.length<2||busy;
  text('history-label',`${index+1} / ${history.items.length} steps`);describe($('history-label'),history.evicted?'Intermediate steps may be omitted in longer sequences.':'Position in the sequence of remeshing steps.');
  $('result-selection').hidden=true;text('operations',s.stats.split!==undefined?`Operations through this state: ${s.stats.split} splits · ${s.stats.collapse} collapses · ${s.stats.flip} flips · ${s.stats.smooth||0} smoothing · ${s.stats.equalize||0} area equalizations · ${s.stats.rejected||0} rejected.`:'');
  if(s.stats.insertions!==undefined)text('operations',`${s.stats.samples} samples · ${s.stats.tetrahedra} tetrahedra · ${s.stats.restrictedFaces} restricted facets · ${s.stats.badFacets} failing facets${s.stats.stopReason?' · '+s.stats.stopReason:''}.`);
  else if(s.stats.activeCells!==undefined)text('operations',`Grid ${s.stats.resolution}³ · ${s.stats.activeCells} active cells · ${s.stats.hermiteSamples} Hermite samples · ${s.stats.rankDeficient||0} rank-deficient QEFs.`);
  else if(s.stats.align!==undefined)text('operations',`${s.stats.align} aligned updates · ${s.stats.quads} extracted quads · ${s.stats.postMerge} post merges · ${s.stats.postSmooth} regular-quad relocations · ${s.stats.chains} aggregated chains.`);
  $('export').disabled=Boolean(s.diagnostics?.referenceOnly);updateOverlays();
  requestAnalysis();
}
function updateOverlays(){if(!viewers.length||!history.items.length)return;const s=snapshot(),options=Object.fromEntries((config.overlays||[]).map(o=>[o.id,$(`overlay-${o.id}`)?.checked]));viewers[0].setDiagnostics({kind:'quad',field:s.sourceField},options);viewers[1].setDiagnostics({...s.diagnostics,field:s.mesh.field},options);}
function requestAnalysis(){
  const request=++analysisRevision;analysisWorker?.terminate();analysisWorker=null;analysis=null;const s=snapshot(),cached=history.getAnalysis(s);
  if(cached){analysis=cached;renderAnalysis();return;}
  if(s.diagnostics?.referenceOnly){analysisStatus('reference',config.id==='restricted-delaunay'?'Assembling surface':'Before extraction');$('metrics').replaceChildren();text('metric-note',config.id==='restricted-delaunay'?'Inspect samples, restricted facets and dual intersections. Quality is measured when the restricted complex forms a closed surface.':'Inspect cell signs, intersections and vertex placement. Quality is measured on the extracted surface.');viewers.forEach(v=>v.setColors());$('source-histogram').hidden=$('result-histogram').hidden=true;return;}
  analysisStatus('computing','Measuring…');$('metrics').replaceChildren();text('metric-note','');viewers.forEach(v=>v.setColors());$('source-histogram').hidden=$('result-histogram').hidden=true;
  const started=performance.now(),worker=new Worker(new URL('./execution/analysis-worker.js',import.meta.url),{type:'module'});analysisWorker=worker;
  const dispose=()=>{worker.terminate();if(analysisWorker===worker)analysisWorker=null;};
  worker.onmessage=({data})=>{try{if(request!==analysisRevision||snapshot()!==s)return;if(data.error){analysisStatus('error','Unable to measure this mesh.');return;}remember('analyses',{stage:s.stage,wallMs:performance.now()-started,computeMs:data.computeMs});history.cacheAnalysis(s,data);analysis=data;renderAnalysis();}finally{dispose();}};
  worker.onerror=()=>{if(request===analysisRevision)analysisStatus('error','Unable to measure this mesh.');dispose();};
  const target=targetLength();
  worker.postMessage({request,original:viewers[0].data,mesh:s.mesh,target,sourceField:s.sourceField});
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
  if(analysis.field){row('Cross-field edge error · mean (°)',analysis.field.source.mean,analysis.field.result.mean);row('Low-confidence reference vertices',analysis.field.lowConfidence, '—');}
  $('metrics').replaceChildren(...rows.map(cells=>{const tr=document.createElement('tr');cells.forEach((value,index)=>{const td=document.createElement('td');td.textContent=value;if(index===0){const help=measurementHelp[value];if(help){describe(td,help);td.tabIndex=0;}}tr.append(td);});return tr;}));
  analysisStatus('ready');
  text('metric-note',`Lengths in model units · areas in squared units.${a.degenerate+b.degenerate?` ${a.degenerate+b.degenerate} degenerate faces.`:''}`);
  describe($('metric-note'),`Distances and normal differences use ${f.samples} samples in both directions. Distances are estimates, not exact Hausdorff bounds. Means are arithmetic; CV is standard deviation divided by mean.`);
  updateColors();viewers.forEach((v,i)=>{if(v.selection)select(i,v.selection);});
}
function updateDisplay(){const options={edges:$('edges').checked,features:$('features').checked,vertices:$('vertices').checked};viewers.forEach(v=>v.setDisplay(options));}
function updateColors(){
  const mode=$('color').value;if(!analysis||mode==='solid'){viewers.forEach(v=>v.setColors());$('source-histogram').hidden=$('result-histogram').hidden=true;return;}
  let range,title,unit='';const target=targetLength();
  if(mode==='quality'){range=[0,1];title='Face quality · higher is better';}
  if(mode==='valence'){range=[2,10];title='Mean vertex valence per face';}
  if(mode==='length'){range=[0,target*2];title='Mean polygon-edge length';unit=' model units';}
  if(mode==='area'){range=[0,target*target];title='Polygon area';unit=' model units²';}
  if(mode==='distance'){range=[0,referenceBounds.extent*0.02];title='Face-centroid surface distance';unit=' model units';}
  if(mode==='alignment'){range=[0,45];title='Cross-field edge error (°)';}
  if(mode==='confidence'){range=[0,1];title='Field confidence · higher is clearer';}
  viewers.forEach((v,index)=>{
    const m=index?analysis.result:analysis.source,data=v.data;
    const values=data.faces.map((f,id)=>{if(!f)return null;if(mode==='alignment'||mode==='confidence')return analysis.field?.[index?'result':'source'][mode==='alignment'?'faceErrors':'faceConfidence'][id]??null;if(mode==='quality')return m.faceQuality[id];if(mode==='area')return m.areas[id];if(mode==='valence')return f.reduce((s,id)=>s+m.degrees[id],0)/f.length;if(mode==='length')return f.reduce((s,id,i)=>s+distance(data.positions[id],data.positions[f[(i+1)%f.length]]),0)/f.length;return (index?analysis.fidelity.backward:analysis.fidelity.forward).faceDistances[id];});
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
  const caption=document.createElement('div');caption.className='metric-note';caption.textContent=`${finite.length} ${population}${unit}${values.filter(v=>v===null).length?' · unmeasured elements excluded':''}`;el.replaceChildren(heading,svg,legend,labels,caption);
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
  const state=snapshot(),values=displayedParameters;
  const table=values?'<table class="cell-table">'+config.parameters.map(p=>'<tr><td>'+escape(p.label)+'</td><td>'+escape(p.type==='select'?(p.options.find(o=>o.value===values[p.id])?.label||values[p.id]):p.type==='boolean'?(values[p.id]?'On':'Off'):format(values[p.id],6))+'</td></tr>').join('')+'</table>':'<p>Original surface.</p>';
  showDialog('Mesh details','<h3>'+escape(original.name)+'</h3><p>'+escape(counts(original))+'. '+report.components+' component(s), '+report.boundaryEdges+' boundary edges.</p><h3>Topology</h3><p>'+(report.errors.length?report.errors.slice(0,25).map(escape).join('<br>'):'No manifold, orientation or degeneracy issues detected.')+'</p>'+(report.warnings.length?'<p>'+report.warnings.slice(0,25).map(escape).join('<br>')+'</p>':'')+'<h3>'+escape(config.title)+' · '+escape(stageName(state.stage,config.id))+'</h3>'+table+'<h3>Applied functions</h3>'+config.editable.map(fn=>'<details><summary>'+escape(fn.label)+'</summary><pre>'+escape(applied[fn.id])+'</pre></details>').join('')+(original.name==='Human head'?'<p>Human head: MakeHuman HM08 derivative, CC0.</p>':''));
}
function showFacetInspector(){
  const d=snapshot()?.diagnostics,f=d?.selected;
  if(!f){showDialog('Restricted facet','<p>Run restricted Delaunay, then select a facet-choice or insertion step.</p>');return;}
  const row=(key,value)=>'<tr><td>'+escape(key)+'</td><td>'+escape(value)+'</td></tr>',point=p=>p.map(v=>format(v,6)).join(', ');
  showDialog('Restricted facet', '<table class="cell-table">'+[
    ['Minimum angle',format(f.minAngle,2)+'°'],['Triangle quality',format(f.quality,4)],['Surface ball radius',format(f.radius,6)],['Circumcenter-to-surface-center distance',format(f.error,6)],['Surface intersections on dual',f.crossings],['Voronoi dual',f.dualKind==='ray'?'Hull ray (clipped to reference bounds)':'Segment (clipped to reference bounds)'],['Facet circumcenter',point(f.circumcenter)],['Surface ball center',point(f.center)],['Dual start',point(f.dual[0])],['Dual end',point(f.dual[1])],['Inserted sample',d.inserted?point(d.inserted):'Not inserted in this state']
  ].map(([key,value])=>row(key,String(value))).join('')+'</table><p>The surface ball center is a dual–surface intersection. The facet circumcenter generally lies elsewhere.</p>');
}
function showCellInspector(){
  const diag=snapshot()?.diagnostics;
  if(!diag?.grid){showDialog('Cell inspector','<p>Run dual contouring, then select a classification, Hermite, vertex or extraction state.</p>');return;}
  const grid=diag.grid;showDialog('Uniform octree · cell inspector',`<p>${grid.cells.length} active leaves at depth ${grid.depth}; all cells have side length ${format(grid.step,6)}. Octree nodes per level: ${grid.octreeLevels.join(' / ')}.</p><label>Cell <input id="cell-index" type="number" min="0" max="${grid.cells.length-1}" step="1" value="0"></label><div id="cell-data"></div>`);
  const update=()=>{
    const id=Math.max(0,Math.min(grid.cells.length-1,Math.floor(Number($('cell-index').value)||0))),cell=grid.cells[id],sampleData=cell.sampleIds.map(i=>diag.samples[i]),bits=Array.from({length:8},(_,i)=>(cell.mask>>i)&1);
    $('cell-data').replaceChildren();const table=document.createElement('table');table.className='cell-table';
    for(const [key,value] of [['Lattice cell',cell.ijk.join(', ')],['Grid-frame bounds',`${cell.min.map(v=>format(v,5)).join(', ')} → ${cell.min.map(v=>format(v+grid.step,5)).join(', ')}`],['Corner signs (1 = inside)',bits.join(' ')],['Hermite samples',cell.sampleIds.length],['Vertex ID',cell.vertex??'Not placed yet'],['QEF rank',cell.rank??'Not solved yet'],['Mean squared plane error',cell.residual===null?'Not solved yet':cell.residual.toExponential(5)],['Placed vertex (model frame)',cell.vertex===null?'Not placed yet':diag.dualPoints[cell.vertex].map(v=>format(v,6)).join(', ')]]){const tr=document.createElement('tr');for(const text of [key,String(value)]){const td=document.createElement('td');td.textContent=text;tr.append(td);}table.append(tr);}
    const pre=document.createElement('pre');pre.textContent=JSON.stringify(sampleData.map(s=>({point:s.point,normal:s.normal})),null,2);$('cell-data').append(table,pre);
  };describe($('cell-index'),'Choose an active cell to inspect its corner signs, Hermite samples and vertex placement.');$('cell-index').addEventListener('input',update);update();
}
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

/** Read-only measurements for local verification; never displayed in the UI. */
export function applicationDiagnostics(){return {algorithm:config?.id,busy,loading,cameras:viewers.map(v=>({position:v.camera.position.toArray(),target:v.controls.target.toArray(),zoom:v.camera.zoom,aspect:v.camera.aspect})),renderers:viewers.map(v=>({geometries:v.renderer.info.memory.geometries,textures:v.renderer.info.memory.textures,programs:v.renderer.info.programs?.length||0,...v.renderStats})),history:{states:history.items.length,bytes:history.bytes,analysisBytes:history.analysisBytes,analysisEntries:history.analyses.size},workers:{calculation:Boolean(runner.active),analysis:Boolean(analysisWorker),frames:document.querySelectorAll('iframe').length},timings:structuredClone(profiling)};}
/** Explicit profiler entry: GPU completion is deliberately outside normal rendering. */
export function measureRendering(samples=3){return viewers.map(v=>{const count=Math.max(1,Math.min(5,Math.floor(samples)||1)),gl=v.renderer.getContext();gl.finish();const start=performance.now();for(let i=0;i<count;i++){v.render(true);gl.finish();}return {meanMs:(performance.now()-start)/count,width:v.renderer.domElement.width,height:v.renderer.domElement.height};});}
