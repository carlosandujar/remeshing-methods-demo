import * as THREE from 'three';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { Mesh } from '../core/mesh.js';
import { triangulateMesh } from '../io/obj.js';
// UPC blue and the lime, orange and fuchsia reference families (style guide, p. 4).
export const mapColors={quality:['#cb007d','#f2ad2e','#7dcb00'],valence:['#007bc0','#f2f2f2','#cb7000'],length:['#007bc0','#f2f2f2','#cb7000'],area:['#007bc0','#f2f2f2','#cb7000'],distance:['#f2f2f2','#f2ad2e','#cb007d']};
mapColors.alignment=['#7dcb00','#f2ad2e','#cb007d'];mapColors.confidence=['#b2b2b2','#99def6','#007bc0'];
export function metricColor(value,range,mode) {
  if(!Number.isFinite(value))return new THREE.Color('#b2b2b2');
  const t=Math.max(0,Math.min(1,(value-range[0])/(range[1]-range[0]||1))),palette=mapColors[mode]||mapColors.quality;
  return new THREE.Color(palette[t<0.5?0:1]).lerp(new THREE.Color(palette[t<0.5?1:2]),t<0.5?t*2:(t-0.5)*2);
}
export class MeshViewer {
  constructor(container,onSelect,onCameraChange) {
    this.container=container;this.onSelect=onSelect;this.onCameraChange=onCameraChange;this.mode='solid';this.pickMode='face';this.selection=null;this.dirty=true;this.renderStats={frames:0,lastMs:0,totalMs:0};
    this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#f2f2f2');
    this.camera=new THREE.PerspectiveCamera(38,1,0.005,1000);this.camera.up.set(0,0,1);
    this.renderer=new THREE.WebGLRenderer({antialias:true});this.renderer.setPixelRatio(Math.min(devicePixelRatio,2));this.renderer.setClearColor('#f2f2f2');
    this.renderer.domElement.tabIndex=0;this.renderer.domElement.setAttribute('aria-label','Interactive mesh: drag to rotate, right-drag to pan, scroll to zoom. Click to select.');container.prepend(this.renderer.domElement);
    this.renderer.domElement.dataset.tooltip='Drag to rotate, right-drag to pan, and scroll to zoom. Click a face, edge or vertex to inspect it.';
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=false;this.controls.minDistance=0.02;this.controls.maxDistance=80;
    this.controls.addEventListener('change',()=>{this.dirty=true;if(!this.syncing)this.onCameraChange(this);});
    this.scene.add(new THREE.HemisphereLight(0xffffff,0x666666,2.3));const light=new THREE.DirectionalLight(0xffffff,2.2);light.position.set(2,-3,5);this.scene.add(light);
    this.group=new THREE.Group();this.diagnosticGroup=new THREE.Group();this.scene.add(this.group,this.diagnosticGroup);this.ray=new THREE.Raycaster();
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);
    let down=null;this.renderer.domElement.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];});
    this.renderer.domElement.addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<4&&e.button===0)this.pick(e);down=null;});
    this.reset();this.resize();
  }
  reset(){this.syncing=true;this.camera.position.set(2.5,-3.6,2.2);this.camera.zoom=1;this.controls.target.set(0,0,0);this.camera.updateProjectionMatrix();this.controls.update();this.syncing=false;this.onCameraChange?.(this);}
  syncFrom(other){this.syncing=true;this.camera.position.copy(other.camera.position);this.camera.quaternion.copy(other.camera.quaternion);this.camera.up.copy(other.camera.up);this.camera.zoom=other.camera.zoom;this.controls.target.copy(other.controls.target);this.camera.updateProjectionMatrix();this.controls.update();this.syncing=false;}
  resize(){const w=this.container.clientWidth,h=this.container.clientHeight;if(w&&h){this.renderer.setSize(w,h);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.dirty=true;}}
  clear(){const geometries=new Set();for(const child of [...this.group.children]){if(child.geometry)geometries.add(child.geometry);if(Array.isArray(child.material))child.material.forEach(m=>m.dispose());else child.material?.dispose();this.group.remove(child);}for(const geometry of geometries)geometry.dispose();}
  setMesh(data,referenceBounds){
    this.clear();this.clearDiagnostics();this.selectionObject=null;this.data=data;this.mesh=new Mesh(data);this.referenceBounds=referenceBounds;this.selection=null;
    const {triangles,faceIds}=triangulateMesh(data);this.triangles=triangles;this.faceIds=faceIds;
    const coords=[];for(const t of triangles)for(const id of t)coords.push(...this.displayPoint(data.positions[id]));
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(new Float32Array(coords.length),3));geometry.computeVertexNormals();
    this.surface=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:0.85,metalness:0,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));this.group.add(this.surface);
    // A depth-only opaque pass lets a translucent reference still occlude samples.
    this.depthSurface=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:true,depthTest:true,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1}));this.depthSurface.renderOrder=-10;this.depthSurface.visible=false;this.group.add(this.depthSurface);
    const lines=[],features=[];
    for(const e of this.mesh.edges.values()){const points=[...this.displayPoint(data.positions[e.a]),...this.displayPoint(data.positions[e.b])];lines.push(...points);if(this.mesh.constraints.has(e.key))features.push(...points);}
    const line=(array,color,opacity)=>new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(array,3)),new THREE.LineBasicMaterial({color,transparent:true,opacity}));
    this.edges=line(lines,'#333333',0.62);this.features=line(features,'#cb7000',0.95);this.group.add(this.edges,this.features);
    this.points=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(data.positions.filter(Boolean).flatMap(p=>this.displayPoint(p)),3)),new THREE.PointsMaterial({color:'#333333',size:3.5,sizeAttenuation:false}));this.group.add(this.points);
    this.setDisplay(this.display||{edges:true,vertices:false,features:true});this.setColors();
  }
  displayPoint(p){return p.map((v,i)=>(v-this.referenceBounds.center[i])*this.referenceBounds.scale);}
  setDisplay(options){this.display=options;this.dirty=true;if(!this.edges)return;this.edges.visible=options.edges;this.points.visible=options.vertices;this.features.visible=options.features;}
  setColors(values=null,range=[0,1],mode='solid'){
    if(!this.surface)return;this.dirty=true;this.mode=mode;const colors=this.surface.geometry.attributes.color;
    this.faceIds.forEach((fid,i)=>{const c=values?metricColor(values[fid],range,mode):new THREE.Color('#99def6');for(let j=0;j<3;j++)colors.setXYZ(i*3+j,c.r,c.g,c.b);});colors.needsUpdate=true;
  }
  setSelection(selection){
    this.selection=selection;this.dirty=true;
    if(this.selectionObject){this.selectionObject.geometry.dispose();this.selectionObject.material.dispose();this.group.remove(this.selectionObject);this.selectionObject=null;}
    if(!selection)return;
    const {type,id}=selection;let object;
    if(type==='vertex')object=new THREE.Points(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...this.displayPoint(this.data.positions[id]))]),new THREE.PointsMaterial({color:'#cb007d',size:11,sizeAttenuation:false,depthTest:true,depthWrite:false,transparent:true}));
    else {
      const ids=type==='face'?this.data.faces[id]:id.split(':').map(Number),points=[];
      for(let i=0;i<(type==='face'?ids.length:1);i++)for(const v of [ids[i],ids[(i+1)%ids.length]])points.push(new THREE.Vector3(...this.displayPoint(this.data.positions[v])));
      object=new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#cb007d',depthTest:false}));
    }
    object.renderOrder=10;this.selectionObject=object;this.group.add(object);
  }
  pick(event){
    if(!this.surface)return;const rect=this.renderer.domElement.getBoundingClientRect(),mouse=new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);
    this.ray.setFromCamera(mouse,this.camera);const hit=this.ray.intersectObject(this.surface)[0];if(!hit){this.onSelect(null);return;}
    const fid=this.faceIds[hit.faceIndex],face=this.data.faces[fid];let selection={type:'face',id:fid};
    const screen=id=>{const p=new THREE.Vector3(...this.displayPoint(this.data.positions[id])).project(this.camera);return [(p.x+1)*rect.width/2+rect.left,(1-p.y)*rect.height/2+rect.top];};
    if(this.pickMode==='vertex') {
      let best=Infinity,id=null;for(const v of face){const p=screen(v),d=Math.hypot(p[0]-event.clientX,p[1]-event.clientY);if(d<best){best=d;id=v;}}selection=best<=16?{type:'vertex',id}:null;
    }else if(this.pickMode==='edge') {
      let best=Infinity,id=null;for(let i=0;i<face.length;i++){const a=screen(face[i]),b=screen(face[(i+1)%face.length]),dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((event.clientX-a[0])*dx+(event.clientY-a[1])*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(event.clientX-a[0]-t*dx,event.clientY-a[1]-t*dy);if(d<best){best=d;const x=face[i],y=face[(i+1)%face.length];id=x<y?`${x}:${y}`:`${y}:${x}`;}}selection=best<=12?{type:'edge',id}:null;
    }
    this.onSelect(selection);
  }
  render(force=false){if(!force&&!this.dirty)return false;const start=performance.now();this.renderer.render(this.scene,this.camera);const elapsed=performance.now()-start;this.renderStats.frames++;this.renderStats.lastMs=elapsed;this.renderStats.totalMs+=elapsed;this.dirty=false;return true;}
  clearDiagnostics(){for(const child of [...this.diagnosticGroup.children]){child.geometry.dispose();child.material.dispose();this.diagnosticGroup.remove(child);}}
  setDiagnostics(data={},options={}){
    this.clearDiagnostics();this.dirty=true;if(!this.referenceBounds)return;
    const scale=this.referenceBounds.extent*0.025;
    if(this.surface){this.surface.material.transparent=Boolean(data.referenceOnly);this.surface.material.opacity=data.referenceOnly?0.18:1;this.surface.material.depthWrite=!data.referenceOnly;}
    if(this.depthSurface)this.depthSurface.visible=Boolean(data.referenceOnly);
    const lines=(coords,color,opacity=0.8)=>{if(!coords.length)return;const geometry=new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(coords.flatMap(p=>this.displayPoint(p)),3));const line=new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({color,transparent:true,opacity}));this.diagnosticGroup.add(line);};
    const points=(coords,color,size=4)=>{if(!coords.length)return;const object=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(coords.flatMap(p=>this.displayPoint(p)),3)),new THREE.PointsMaterial({color,size,sizeAttenuation:false,depthTest:true,depthWrite:false,transparent:true}));object.renderOrder=5;this.diagnosticGroup.add(object);};
    if(options.directions&&data.field){const strong=[],uncertain=[],stride=Math.max(1,Math.ceil(data.field.length/350));data.field.forEach((frame,id)=>{if(!frame||id%stride||!this.data.positions[id])return;const out=frame.confidence<0.15?uncertain:strong,p=this.data.positions[id];for(const axis of [frame.x,frame.y])out.push(p.map((v,i)=>v-axis[i]*scale),p.map((v,i)=>v+axis[i]*scale));});lines(strong,'#007bc0');lines(uncertain,'#b2b2b2',0.65);}
    if(options.candidates&&data.candidates){const coords=[];for(const key of data.candidates){const [a,b]=key.split(':').map(Number);if(this.data.positions[a]&&this.data.positions[b])coords.push(this.data.positions[a],this.data.positions[b]);}lines(coords,'#cb007d',0.85);}
    if(data.kind==='delaunay'){
      const faceLines=faces=>faces.flatMap(f=>f.flatMap((v,i)=>[data.points[v],data.points[f[(i+1)%f.length]]]));
      if(options.restricted&&data.referenceOnly)lines(faceLines(data.restrictedFaces||[]),'#333333',0.8);
      if(options.surfaceSamples)points(data.points||[],'#007bc0',4);
      if(options.newFacets)lines(faceLines(data.addedFaces||[]),'#cb7000',0.95);
      const selected=data.selected;
      if(selected){
        if(options.chosenFacet){lines(selected.points.flatMap((p,i)=>[p,selected.points[(i+1)%3]]),'#cb007d',1);points([selected.center],'#cb007d',8);}
        if(options.voronoiDual){lines(selected.dual,'#cb007d',1);points([selected.circumcenter],'#cb7000',5);lines([selected.circumcenter,selected.center],'#cb7000');}
        if(options.delaunayBall){
          const radius=selected.radius*this.referenceBounds.scale,geometry=new THREE.SphereGeometry(radius,20,12),sphere=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:'#cb007d',wireframe:true,transparent:true,opacity:0.25,depthWrite:false}));
          sphere.position.set(...this.displayPoint(selected.center));this.diagnosticGroup.add(sphere);
        }
      }
      if(data.inserted)points([data.inserted],'#cb007d',9);
    }
    if(data.kind==='dual'&&data.grid){
      const grid=data.grid,{center,c,s}=grid.transform,toWorld=p=>[center[0]+c*p[0]-s*p[1],center[1]+s*p[0]+c*p[1],center[2]+p[2]],offsets=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
      if(options.cells){const coords=[],stride=Math.max(1,Math.ceil(grid.cells.length/1200));grid.cells.forEach((cell,id)=>{if(id%stride)return;const corners=offsets.map(o=>toWorld(cell.min.map((v,i)=>v+o[i]*grid.step)));for(let i=0;i<8;i++)for(const bit of [1,2,4])if(!(i&bit))coords.push(corners[i],corners[i|bit]);});lines(coords,'#666666',0.26);}
      if(options.signs){points(grid.signPoints.filter(p=>p.inside).map(p=>p.point),'#007bc0',3);points(grid.signPoints.filter(p=>!p.inside).map(p=>p.point),'#cb7000',3);}
      if(options.samples)points((data.samples||[]).filter((_,i)=>i%Math.max(1,Math.ceil(data.samples.length/2500))===0).map(s=>s.point),'#e47d03',4);
      if(options.normals){const coords=[],stride=Math.max(1,Math.ceil((data.samples?.length||0)/1200));for(let i=0;i<(data.samples?.length||0);i+=stride){const sample=data.samples[i];coords.push(sample.point,sample.point.map((v,j)=>v+sample.normal[j]*scale));}lines(coords,'#cb7000');}
      if(options.dualPoints)points((data.dualPoints||[]).filter((_,i)=>i%Math.max(1,Math.ceil(data.dualPoints.length/3500))===0),'#cb007d',5);
    }
  }
  dispose(){this.clear();this.clearDiagnostics();this.controls.dispose();this.resizeObserver.disconnect();this.renderer.dispose();this.renderer.domElement.remove();}
}
