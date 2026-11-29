// Bundle a fixed list of trusted local ES modules into a classic Worker string.
// No build step and no network capability are needed inside the sandbox.
const modulePaths=['core/math','core/linear','core/qef','core/triangulate','io/obj','core/mesh','core/spatial','core/constraints','core/direction-field','metrics/quality','algorithms/isotropic','algorithms/quad-dominant','algorithms/dual-contouring','vendor/delaunay','algorithms/restricted-delaunay'];
const moduleURL=path=>new URL(path==='vendor/delaunay'?'../../vendor/delaunay/triangulate.js':`../${path}.js`,import.meta.url);
let bundlePromise;
async function workerSource(){
  if(!bundlePromise)bundlePromise=(async()=>{
    const modules=await Promise.all(modulePaths.map(async path=>{
      const url=moduleURL(path),response=await fetch(url);if(!response.ok)throw new Error(`Cannot load worker module ${path}.`);
      let source=await response.text();const exports=[];
      source=source.replace(/import\s+\{([^}]+)\}\s+from\s+['"]([^'"]+)['"];?/g,(_,names,relative)=>{
        const resolved=new URL(relative,url).href,match=modulePaths.find(p=>resolved===moduleURL(p).href);if(!match)throw new Error('Unknown worker dependency.');return `const {${names}} = require(${JSON.stringify(match)});`;
      });
      source=source.replace(/export\s+(class|function|const|let)\s+(\w+)/g,(_,kind,name)=>{exports.push(name);return `${kind} ${name}`;});
      if(/\b(?:import|export)\s/.test(source.replace(/\/\/[^\n]*/g,'')))throw new Error(`Unsupported worker module syntax in ${path}.`);
      return `${JSON.stringify(path)}: (require) => {${source}\nreturn {${exports.join(',')}};}`;
    }));
    return `"use strict";const modules={${modules.join(',\n')}};const cache={};function require(id){return cache[id]||(cache[id]=modules[id](require));}\nself.onmessage=({data})=>{try{const registry={isotropic:()=>require('algorithms/isotropic').runIsotropic,'quad-dominant':()=>require('algorithms/quad-dominant').runQuadDominant,'dual-contouring':()=>require('algorithms/dual-contouring').runDualContouring,'restricted-delaunay':()=>require('algorithms/restricted-delaunay').runRestrictedDelaunay};const entry=registry[data.algorithm||'isotropic'];if(!entry)throw new Error('Unknown algorithm.');entry()(data,event=>{event.sentAt=Date.now();self.postMessage(event);});}catch(error){self.postMessage({type:'error',message:error.message});}};`;
  })().catch(error=>{bundlePromise=null;throw error;});
  return bundlePromise;
}
function sandboxBridge(){
  let worker=null;
  window.addEventListener('message',event=>{
    if(event.source!==parent||event.data!=='connect-remesher'||!event.ports[0])return;
    const port=event.ports[0];
    port.onmessage=({data})=>{
      if(data.type==='stop'){worker?.terminate();worker=null;port.postMessage({type:'stopped'});return;}
      if(data.type!=='run')return;
      const url=URL.createObjectURL(new Blob([data.workerSource],{type:'text/javascript'}));
      try{worker=new Worker(url);worker.onmessage=({data})=>port.postMessage(data);worker.onerror=e=>{e.preventDefault();port.postMessage({type:'error',message:'Unable to complete this calculation.'});};worker.postMessage(data.input);}
      catch(error){port.postMessage({type:'error',message:error.message});}finally{URL.revokeObjectURL(url);}
    };port.start();port.postMessage({type:'ready'});
  },{once:true});
}
export class RemeshRunner {
  constructor(){this.active=null;this.revision=0;}
  async run(input,onEvent){
    this.cancel();const preparedAt=performance.now(),revision=++this.revision,worker=await workerSource(),preparationMs=performance.now()-preparedAt;
    if(revision!==this.revision)throw new Error('Calculation superseded.');
    return new Promise((resolve,reject)=>{
      const frame=document.createElement('iframe');frame.hidden=true;frame.title='Isolated remeshing evaluator';frame.setAttribute('sandbox','allow-scripts');
      const csp="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; worker-src blob:; connect-src 'none'";
      frame.srcdoc=`<meta http-equiv="Content-Security-Policy" content="${csp}"><script>(${sandboxBridge.toString()})()<\/script>`;
      const channel=new MessageChannel(),latencies=[];let settled=false;
      const dispose=()=>{channel.port1.close();frame.remove();};
      const finish=(error,result)=>{if(settled)return;settled=true;clearTimeout(timer);channel.port1.postMessage({type:'stop'});setTimeout(dispose,80);if(this.active?.revision===revision)this.active=null;error?reject(error):resolve(result);};
      const timer=setTimeout(()=>finish(new Error('Calculation stopped after 60 seconds. Check custom loops or use a coarser target.')),60000);
      this.active={revision,cancel:()=>finish(new Error('Calculation canceled.'))};
      channel.port1.onmessage=({data})=>{
        if(data.type==='stopped'){dispose();return;}if(settled)return;
        if(data.type==='ready')channel.port1.postMessage({type:'run',workerSource:worker,input:{...input,revision}});
        else if(data.type==='error')finish(new Error(String(data.message)));
        else if(data.type==='complete')finish(null,{...data,delivery:{preparationMs,snapshots:latencies.length,transferMeanMs:latencies.reduce((s,v)=>s+v,0)/Math.max(1,latencies.length),transferMaxMs:Math.max(0,...latencies)}});
        else {try{if(data.type==='snapshot'&&Number.isFinite(data.sentAt))latencies.push(Math.max(0,Date.now()-data.sentAt));onEvent(data);}catch(error){finish(error);}}
      };
      channel.port1.start();frame.onload=()=>frame.contentWindow.postMessage('connect-remesher','*',[channel.port2]);document.body.append(frame);
    });
  }
  cancel(){this.revision++;this.active?.cancel();this.active=null;}
}
