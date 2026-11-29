import test from 'node:test';
import assert from 'node:assert/strict';
import { SnapshotHistory } from '../app/js/execution/history.js';
test('analysis cache evicts least-recently-used metrics without changing geometry steps',()=>{
  const history=new SnapshotHistory(100000,10,180),states=Array.from({length:4},(_,id)=>({id,mesh:{positions:[[id,0,0]],faces:[]}}));states.forEach(s=>history.add(s));
  const value={values:new Array(12).fill(1)};
  history.cacheAnalysis(states[0],value);history.cacheAnalysis(states[1],value);history.getAnalysis(states[0]);history.cacheAnalysis(states[2],value);
  assert.equal(history.getAnalysis(states[1]),null);assert.ok(history.getAnalysis(states[0]));assert.ok(history.analysisBytes<=180);assert.equal(history.items.length,4);
});
test('evicting a geometry step releases its metrics and rejects late analysis',()=>{
  const history=new SnapshotHistory(100000,2),first={id:1},middle={id:2},last={id:3};history.add(first);history.add(middle);history.cacheAnalysis(middle,{values:[1,2,3]});history.add(last);
  assert.equal(history.analysisBytes,0);assert.equal(middle.analysis,undefined);history.cacheAnalysis(middle,{values:[1]});assert.equal(history.analyses.size,0);assert.deepEqual(history.items.map(s=>s.id),[1,3]);
});
