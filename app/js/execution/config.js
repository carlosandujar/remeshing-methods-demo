export const demoIds=['isotropic','quad-dominant','dual-contouring','restricted-delaunay'];
const contracts={
  isotropic:{parameters:['targetRatio','iterations','smoothing','areaWeighted','protectFeatures','featureAngle','splitRatio','collapseRatio','detailSteps'],functions:['targetLength','flipScore','smoothVertex']},
  'quad-dominant':{parameters:['targetRatio','iterations','alignmentStrength','protectFeatures','featureAngle','minQuadQuality','fieldSmoothing','aggregationAngle','postIterations'],functions:['targetLength','alignVertex','quadScore']},
  'dual-contouring':{parameters:['depth','placement','regularization','gridRotation'],functions:['placeVertex']},
  'restricted-delaunay':{parameters:['targetRatio','minAngle','approximation','initialSamples','maxInsertions','seed'],functions:['facetPriority']}
};
export function validateConfig(config) {
  const contract=contracts[config.id];if(!contract||config.algorithm!==config.id)throw new Error('Unknown demo or algorithm.');
  if(!Array.isArray(config.parameters)||!Array.isArray(config.editable)||!Array.isArray(config.stages))throw new Error('Invalid demo configuration.');
  if(!Array.isArray(config.models)||!config.models.includes(config.initialModel)||config.models.some(id=>!['patch','sphere','torus','cylinder','box','head'].includes(id)))throw new Error('Invalid model configuration.');
  const seen=new Set();
  for(const p of config.parameters){
    if(!contract.parameters.includes(p.id)||seen.has(p.id))throw new Error(`Unknown or duplicate parameter: ${p.id}`);
    if(!['number','boolean','select'].includes(p.type)||typeof p.label!=='string'||p.type==='number'&&(!Number.isFinite(p.min)||!Number.isFinite(p.max)||!Number.isFinite(p.step)||p.step<=0||p.min>p.max))throw new Error(`Invalid descriptor for ${p.id}.`);
    if(p.type==='select'&&(!Array.isArray(p.options)||!p.options.length||p.options.some(o=>typeof o.value!=='string'||typeof o.label!=='string')))throw new Error(`Invalid options for ${p.id}.`);
    seen.add(p.id);
  }
  if(seen.size!==contract.parameters.length)throw new Error('Missing demo parameters.');
  for(const fn of config.editable)if(!contract.functions.includes(fn.id)||!/^\.\/editable\/[a-z-]+\.js$/.test(fn.path))throw new Error('Invalid editable function reference.');
  if(new Set(config.editable.map(f=>f.id)).size!==contract.functions.length||config.editable.length!==contract.functions.length)throw new Error('Missing or duplicate editable functions.');
  validateParameters(config,Object.fromEntries(config.parameters.map(p=>[p.id,p.default])));
  return config;
}
export function validateParameters(config,values) {
  for(const key of Object.keys(values))if(!config.parameters.some(p=>p.id===key))throw new Error(`Unknown parameter ${key}.`);
  for(const p of config.parameters){const value=values[p.id];if(p.type==='boolean'){if(typeof value!=='boolean')throw new Error(`${p.label} must be boolean.`);}
    else if(p.type==='select'){if(!p.options.some(o=>o.value===value))throw new Error(`Invalid choice for ${p.label}.`);}
    else if(!Number.isFinite(value)||value<p.min||value>p.max||(p.integer||p.id==='iterations')&&!Number.isInteger(value))throw new Error(`${p.label} must be between ${p.min} and ${p.max}.`);}
  if(values.collapseRatio>=values.splitRatio)throw new Error('Collapse threshold must be below the split threshold.');
  return values;
}
