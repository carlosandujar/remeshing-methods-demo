/** Jacobi eigendecomposition for tiny real symmetric matrices (at most 3x3). */
export function symmetricEigen(matrix) {
  const n=matrix.length,a=matrix.map(row=>row.slice()),vectors=Array.from({length:n},(_,i)=>Array.from({length:n},(_,j)=>i===j?1:0));
  for(let step=0;step<40;step++) {
    let p=0,q=0,max=0;
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs(a[i][j])>max){max=Math.abs(a[i][j]);p=i;q=j;}
    const scale=Math.max(1,...a.map((row,i)=>Math.abs(row[i])));if(max<scale*1e-14)break;
    const phi=0.5*Math.atan2(2*a[p][q],a[q][q]-a[p][p]),c=Math.cos(phi),s=Math.sin(phi),app=a[p][p],aqq=a[q][q],apq=a[p][q];
    for(let k=0;k<n;k++)if(k!==p&&k!==q){const x=a[k][p],y=a[k][q];a[k][p]=a[p][k]=c*x-s*y;a[k][q]=a[q][k]=s*x+c*y;}
    a[p][p]=c*c*app-2*s*c*apq+s*s*aqq;a[q][q]=s*s*app+2*s*c*apq+c*c*aqq;a[p][q]=a[q][p]=0;
    for(let k=0;k<n;k++){const x=vectors[k][p],y=vectors[k][q];vectors[k][p]=c*x-s*y;vectors[k][q]=s*x+c*y;}
  }
  return {values:a.map((row,i)=>row[i]),vectors:Array.from({length:n},(_,i)=>vectors.map(row=>row[i]))};
}
export function solveSymmetric(matrix,rhs,threshold=1e-10) {
  if(!rhs.length)return [];
  const eig=symmetricEigen(matrix),scale=Math.max(...eig.values.map(Math.abs),1e-30),out=new Array(rhs.length).fill(0);
  eig.values.forEach((value,i)=>{if(Math.abs(value)<=scale*threshold)return;const v=eig.vectors[i],factor=v.reduce((s,x,j)=>s+x*rhs[j],0)/value;for(let j=0;j<out.length;j++)out[j]+=v[j]*factor;});
  return out;
}
