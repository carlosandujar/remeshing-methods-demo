/** Retain exact snapshots. Eviction never interpolates or reruns user code. */
export class SnapshotHistory {
  constructor(budget=24*1024*1024,maxStates=80){this.budget=budget;this.maxStates=maxStates;this.items=[];this.bytes=0;this.evicted=0;}
  add(snapshot){const bytes=JSON.stringify(snapshot).length*2;this.items.push(snapshot);this.bytes+=bytes;snapshot.storageBytes=bytes;
    while((this.bytes>this.budget||this.items.length>this.maxStates)&&this.items.length>2){const [removed]=this.items.splice(1,1);this.bytes-=removed.storageBytes;this.evicted++;}
  }
}
