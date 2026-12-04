import assert from 'node:assert/strict';
import {PassiveTreeRepositoryV2} from '../apps/mobile/src/core/passive-tree-repository-v2.ts';
import {ChoiceLoadoutRepositoryV2} from '../apps/mobile/src/core/choice-loadout-repository-v2.ts';

for(const kind of ['tree','loadout']){
 let revision=0,reads=0,sends=0,ids=0,pending=null,failRead=false,loseReply=false,staleRead=false;
 const receipts=new Map();
 const tree=()=>({characterId:'C',classId:'IRONWARDEN',version:'V',revision,pointsAvailable:9,nodes:[],edges:[],busy:false});
 const view=()=>({...tree(),activeSlot:0,slots:[0,1].map(slot=>({slot,allowed:true,name:'Build',activationAllowed:true,tree:{...tree(),loadoutSlot:slot}}))});
 const response=(receiptRevision=null)=>kind==='tree'?{ok:true,tree:tree(),receiptRevision}:{ok:true,view:view(),receiptRevision};
 const storage={read:async()=>structuredClone(pending),write:async v=>{pending=structuredClone(v);}};
 const transport={
  read:async()=>{reads++;if(failRead){failRead=false;throw Error('network');}const r=response();if(staleRead){const v=r.tree??r.view;v.revision--;if(v.slots)for(const s of v.slots)s.tree.revision=v.revision;}return r;},
  send:async command=>{sends++;if(!receipts.has(command.requestId)){const req=command.request??command;assert.equal(req.expectedRevision,revision);receipts.set(command.requestId,++revision);}if(loseReply){loseReply=false;throw Error('lost');}return response(receipts.get(command.requestId));}
 };
 const make=(account='A')=>new (kind==='tree'?PassiveTreeRepositoryV2:ChoiceLoadoutRepositoryV2)(account,'C','IRONWARDEN','V',transport,storage,()=>String(++ids));
 const command=rev=>kind==='tree'?{characterId:'C',policyVersion:'V',expectedRevision:rev,operation:{kind:'allocate',nodeId:'root'}}:{action:'tree',slot:0,expectedRevision:rev,operation:{kind:'allocate',nodeId:'root'}};
 const repo=make();
 const batch=Array.from({length:20},()=>repo.refresh());
 assert(batch.every(p=>p===batch[0]));
 await Promise.all(batch);assert.equal(reads,1);
 const before=repo.refresh(),write=repo.execute(command(0)),after=repo.refresh();
 assert.notEqual(before,after);assert.equal(after,repo.refresh());
 assert.equal((await before).revision,0);assert.equal((await write).revision,1);assert.equal((await after).revision,1);
 assert.equal(reads,3);assert.equal(sends,1);
 // No permanent cache even at equal revision; busy/availability can change.
 await repo.refresh();assert.equal(reads,4);
 failRead=true;const bad=repo.refresh();assert.equal(bad,repo.refresh());await assert.rejects(bad,/network/);
 await repo.refresh();assert.equal(reads,6);
 staleRead=true;await assert.rejects(repo.refresh(),/stale_readback/);staleRead=false;
 assert.equal(repo.snapshot.revision,1);
 loseReply=true;await assert.rejects(repo.execute(command(1)),/lost/);
 assert.equal(revision,2);assert.equal(pending.command.requestId,'2');
 const foreign=make('OTHER');await assert.rejects(foreign.refresh(),/pending_scope/);assert.equal(pending.command.requestId,'2');
 // A new button press recovers the older write, but is never reported as the new action.
 await assert.rejects(repo.execute(command(2)),/recovered_refresh/);
 assert.equal(revision,2);assert.equal(ids,2);assert.equal(pending,null);
 const recover=repo.refresh();assert.equal(recover,repo.refresh());assert.equal((await recover).revision,2);
 // Separate repositories never share a flight, even when character ID matches.
 const another=make('OTHER');const count=reads;await Promise.all([repo.refresh(),another.refresh()]);assert.equal(reads,count+2);
 assert.equal(sends,3);assert.equal(ids,2);
 console.log('PASS '+kind+': overlapping reads, mutation barriers, retry, stale rejection, exact receipt recovery and instance isolation');
}
