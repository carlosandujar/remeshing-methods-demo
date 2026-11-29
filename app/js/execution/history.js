/** Retain exact snapshots. Eviction never interpolates or reruns user code. */
export class SnapshotHistory {
  constructor(budget=24*1024*1024,maxStates=80,analysisBudget=8*1024*1024){this.budget=budget;this.maxStates=maxStates;this.items=[];this.bytes=0;this.evicted=0;this.analysisBudget=analysisBudget;this.analysisBytes=0;this.analyses=new Map();}
  add(snapshot){const bytes=JSON.stringify(snapshot).length*2;this.items.push(snapshot);this.bytes+=bytes;snapshot.storageBytes=bytes;
    while((this.bytes>this.budget||this.items.length>this.maxStates)&&this.items.length>2){const [removed]=this.items.splice(1,1);this.bytes-=removed.storageBytes;this.dropAnalysis(removed);this.evicted++;}
  }
  dropAnalysis(snapshot){if(this.analyses.has(snapshot)){this.analysisBytes-=this.analyses.get(snapshot);this.analyses.delete(snapshot);}delete snapshot.analysis;}
  cacheAnalysis(snapshot,data){if(!this.items.includes(snapshot))return;this.dropAnalysis(snapshot);const bytes=JSON.stringify(data).length*2;snapshot.analysis=data;this.analyses.set(snapshot,bytes);this.analysisBytes+=bytes;
    while(this.analysisBytes>this.analysisBudget&&this.analyses.size>1)this.dropAnalysis(this.analyses.keys().next().value);
  }
  getAnalysis(snapshot){if(!this.analyses.has(snapshot))return null;const bytes=this.analyses.get(snapshot);this.analyses.delete(snapshot);this.analyses.set(snapshot,bytes);return snapshot.analysis;}
}
