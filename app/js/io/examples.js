import { unit } from '../core/math.js';
export const models=[
  {id:'patch',label:'Irregular patch',description:'Open curved patch · fixed corners and boundary curves'},
  {id:'sphere',label:'Irregular sphere',description:'Closed smooth surface · nonuniform starting tessellation'},
  {id:'torus',label:'Torus',description:'Closed genus-one surface · varying curvature'},
  {id:'cylinder',label:'Cylinder',description:'Closed cylinder · polygon caps and sharp rims'},
  {id:'box',label:'Sharp box',description:'Six polygon faces · eight protected corners'},
  {id:'head',label:'Human head',description:'MakeHuman CC0 · open neck · 2,198 triangles'}
];
export function example(id,dense=false) {
  const positions=[],faces=[];const name=models.find(m=>m.id===id)?.label||id;
  if(id==='patch') {
    const n=dense?18:9;
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++) {
      const inner=i>0&&j>0&&i<n&&j<n;
      const x=-1+2*i/n+(inner?0.065*Math.sin(i*11+j*7):0),y=-1+2*j/n+(inner?0.065*Math.cos(i*9+j*13):0);
      positions.push([x,y,0.22*Math.cos(x*1.7)*Math.cos(y*1.7)]);
    }
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+1,c=b+n+1,d=a+n+1;faces.push([a,b,c],[a,c,d]);}
  } else if(id==='sphere') {
    const rings=dense?22:12,segs=dense?40:24;positions.push([0,0,1]);
    for(let j=1;j<rings;j++)for(let i=0;i<segs;i++) {
      const phi=Math.PI*j/rings+0.027*Math.sin(i*4+j*7),theta=2*Math.PI*i/segs+0.025*Math.cos(i*7+j*3);
      positions.push([Math.sin(phi)*Math.cos(theta),Math.sin(phi)*Math.sin(theta),Math.cos(phi)]);
    }
    const at=(j,i)=>1+(j-1)*segs+(i+segs)%segs,bottom=positions.length;positions.push([0,0,-1]);
    for(let i=0;i<segs;i++)faces.push([0,at(1,i),at(1,i+1)]);
    for(let j=1;j<rings-1;j++)for(let i=0;i<segs;i++)faces.push([at(j,i),at(j+1,i),at(j+1,i+1)],[at(j,i),at(j+1,i+1),at(j,i+1)]);
    for(let i=0;i<segs;i++)faces.push([at(rings-1,i),bottom,at(rings-1,i+1)]);
  } else if(id==='torus') {
    const n=dense?48:28,m=dense?24:12,at=(i,j)=>((i+n)%n)*m+(j+m)%m;
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){const u=2*Math.PI*i/n,v=2*Math.PI*j/m,r=0.33;positions.push([(0.8+r*Math.cos(v))*Math.cos(u),(0.8+r*Math.cos(v))*Math.sin(u),r*Math.sin(v)]);}
    for(let i=0;i<n;i++)for(let j=0;j<m;j++){const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1);faces.push([a,b,c],[a,c,d]);}
  } else if(id==='cylinder') {
    const n=dense?48:20,rings=dense?10:5;
    for(let j=0;j<=rings;j++)for(let i=0;i<n;i++){const t=2*Math.PI*i/n;positions.push([0.65*Math.cos(t),0.65*Math.sin(t),-0.85+1.7*j/rings]);}
    for(let j=0;j<rings;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n;faces.push([a,b,b+n,a+n]);}
    faces.push(Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>rings*n+i));
  } else if(id==='box') {
    positions.push([-0.8,-0.65,-0.8],[0.8,-0.65,-0.8],[0.8,0.65,-0.8],[-0.8,0.65,-0.8],[-0.8,-0.65,0.8],[0.8,-0.65,0.8],[0.8,0.65,0.8],[-0.8,0.65,0.8]);
    faces.push([3,2,1,0],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]);
  } else throw new Error(`Unknown procedural example: ${id}`);
  return {name,positions,faces,warnings:[]};
}
