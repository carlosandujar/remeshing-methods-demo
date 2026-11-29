import { symmetricEigen, solveSymmetric } from './linear.js';
import { add, sub, mul, dot, clamp } from './math.js';

/** Cell-local mass-point QEF with box active sets; no inverse of a 3x3 matrix. */
export function solveQEF(samples,min,max,regularization=0.00001) {
  if(!samples.length)throw new Error('A QEF needs Hermite samples.');
  if(!Number.isFinite(regularization)||regularization<0)throw new Error('Invalid QEF regularization.');
  const h=max[0]-min[0],mass=samples.reduce((sum,s)=>add(sum,s.point),[0,0,0]).map(v=>v/samples.length);
  const low=min.map((v,i)=>(v-mass[i])/h),high=max.map((v,i)=>(v-mass[i])/h),a=Array.from({length:3},()=>[0,0,0]),b=[0,0,0];
  for(const sample of samples){const n=sample.normal,d=dot(n,mul(sub(sample.point,mass),1/h));for(let i=0;i<3;i++){b[i]+=n[i]*d;for(let j=0;j<3;j++)a[i][j]+=n[i]*n[j];}}
  const eigen=symmetricEigen(a),maxEigen=Math.max(...eigen.values),rank=eigen.values.filter(v=>v>maxEigen*1e-8).length;
  const lambda=regularization*samples.length;for(let i=0;i<3;i++)a[i][i]+=lambda;
  const energy=y=>samples.reduce((sum,s)=>sum+dot(s.normal,sub(y,mul(sub(s.point,mass),1/h)))**2,0)+lambda*dot(y,y);
  let best=mass.map(()=>0),bestEnergy=Infinity;
  const accept=y=>{if(y.some((v,i)=>!Number.isFinite(v)||v<low[i]-1e-10||v>high[i]+1e-10))return;const e=energy(y);if(e<bestEnergy){best=y;bestEnergy=e;}};
  const freeSolution=solveSymmetric(a,b);accept(freeSolution);
  if(!Number.isFinite(bestEnergy))for(let code=1;code<27;code++) {
    let value=code;const state=[],fixed=[],free=[],y=[0,0,0];
    for(let i=0;i<3;i++){state[i]=value%3;value=Math.floor(value/3);if(state[i]===0)free.push(i);else{fixed.push(i);y[i]=state[i]===1?low[i]:high[i];}}
    const rhs=free.map(i=>b[i]-fixed.reduce((s,j)=>s+a[i][j]*y[j],0)),mat=free.map(i=>free.map(j=>a[i][j])),solution=solveSymmetric(mat,rhs);
    free.forEach((i,j)=>y[i]=solution[j]);accept(y);
  }
  if(!Number.isFinite(bestEnergy))throw new Error('Unable to find a finite in-cell QEF minimizer.');
  const point=best.map((v,i)=>clamp(mass[i]+h*v,min[i],max[i]));
  const residual=samples.reduce((s,item)=>s+dot(item.normal,sub(point,item.point))**2,0)/samples.length;
  return {point,centroid:mass,rank,residual};
}
