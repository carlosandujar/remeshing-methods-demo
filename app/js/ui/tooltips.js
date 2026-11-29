const controls={
  model:'Choose a reference surface or revisit the imported OBJ.',dense:'Use a more finely tessellated version of the selected example.',import:'Load a polygon mesh from an OBJ file.',details:'Inspect input topology, the displayed remeshing parameters and the applied functions.',
  color:'Map a geometric measurement to face colors and compare its distribution in both meshes.',edges:'Show all polygon edges, including coplanar edges.',features:'Highlight original boundary curves and protected sharp edges.',vertices:'Show the mesh vertices.',pick:'Choose which kind of mesh element a click selects.',
  'reset-camera':'Restore the overview of the model.',algorithm:'Choose a remeshing method; each has its own parameters and editable functions.',paper:'Read the paper describing this method.',run:'Remesh the original surface using these parameters and the last applied functions.',cancel:'Stop the calculation and retain the preceding completed result.',restart:'Return the result to the original mesh.',
  previous:'Go to the preceding remeshing step.',play:'Play or pause the sequence of remeshing steps.',next:'Go to the next remeshing step.',timeline:'Inspect a phase or iteration of the remeshing process.',export:'Download the displayed result as a polygonal OBJ.',
  function:'Choose a key algorithm function to inspect or edit.',restore:'Restore the selected function example; apply it to update the result.',apply:'Apply all edited functions and remesh from the original. Shortcut: Ctrl+Enter.',help:'Read the method stages, suggested experiments and geometric limitations.',
  'inspect-cell':'Inspect the signs, Hermite data, vertex position and QEF residual of an active cell.',
  'inspect-facet':'Inspect the chosen triangle, its Voronoi dual, surface intersection, empty-ball radius and refinement measurements.',
  'source-counts':'Numbers of vertices (V), polygon edges (E) and faces (F).','result-counts':'Numbers of vertices (V), polygon edges (E) and faces (F).',
  'vertical-splitter':'Drag to resize the comparison. Use the arrow keys when focused; Home restores equal widths.','horizontal-splitter':'Drag to resize the code and quality panels. Use arrow keys when focused; Home restores the default height.'
};
export function describe(element,message){if(!element||!message)return;element.dataset.tooltip=message;element.setAttribute('aria-description',message);element.removeAttribute('title');}
export function installTooltips(){
  for(const [id,message] of Object.entries(controls))describe(document.getElementById(id),message);
  const tip=document.createElement('div');tip.id='ui-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);
  let target=null,timer=null;
  const hide=()=>{clearTimeout(timer);if(target?.getAttribute('aria-describedby')===tip.id)target.removeAttribute('aria-describedby');target=null;tip.hidden=true;};
  const show=element=>{hide();if(!element)return;timer=setTimeout(()=>{if(!element.isConnected)return;target=element;tip.textContent=element.dataset.tooltip;tip.style.left='0px';tip.style.top='0px';tip.hidden=false;element.setAttribute('aria-describedby',tip.id);const rect=element.getBoundingClientRect(),width=tip.offsetWidth,height=tip.offsetHeight;tip.style.left=`${Math.max(8,Math.min(innerWidth-width-8,rect.left))}px`;tip.style.top=`${rect.bottom+height+12<innerHeight?rect.bottom+8:Math.max(8,rect.top-height-8)}px`;},180);};
  document.addEventListener('pointerover',e=>{const el=e.target.closest?.('[data-tooltip]');if(el&&el!==e.relatedTarget?.closest?.('[data-tooltip]'))show(el);});
  document.addEventListener('pointerout',e=>{if(e.target.closest?.('[data-tooltip]')!==e.relatedTarget?.closest?.('[data-tooltip]'))hide();});
  document.addEventListener('focusin',e=>show(e.target.closest?.('[data-tooltip]')));
  document.addEventListener('focusout',hide);document.addEventListener('pointerdown',hide);document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});window.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
  return hide;
}
