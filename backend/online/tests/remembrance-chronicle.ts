import {REMEMBRANCE_2026 as season} from '../../../apps/mobile/src/content/remembrance-policy';
import {readRemembranceChronicle,type ChronicleSnapshot} from '../remembrance-chronicle';
function ok(value:unknown,label:string){if(!value)throw Error(label);}
async function rejects(fn:()=>Promise<unknown>,code:string){try{await fn();}catch(e){if(e instanceof Error&&e.message===code)return;throw e;}throw Error('Expected '+code);}
async function main(){
 const accountId='account-a',created=Date.UTC(2026,9,23),cutoff=season.revealAtMs;
 const frozen:ChronicleSnapshot={accountId,year:2026,cutoffAtMs:cutoff,accountCreatedAtMs:created,capturedAtMs:cutoff,
  metrics:[{key:'monstersDefeated',value:100,coverage:'complete',trackedSinceMs:created},
   {key:'oreMined',value:45,coverage:'partial',trackedSinceMs:Date.UTC(2026,10,24)},
   {key:'foodEaten',value:73,coverage:'partial',trackedSinceMs:Date.UTC(2026,10,25)},
   {key:'charactersOwned',value:2,coverage:'partial',trackedSinceMs:Date.UTC(2026,11,10)},
   {key:'petsOwned',value:0,coverage:'partial',trackedSinceMs:Date.UTC(2026,11,10)},
   {key:'combatSeconds',value:3600,coverage:'partial',trackedSinceMs:Date.UTC(2026,11,4)},
   {key:'dungeonRunsCompleted',value:42,coverage:'partial',trackedSinceMs:Date.UTC(2026,9,30)},
   {key:'activeDays',value:12,coverage:'complete',trackedSinceMs:created}]};
 let reads=0,snapshot:ChronicleSnapshot|null=frozen;
 const input={accountId,accountCreatedAtMs:created,eventReleased:true,serverNowMs:cutoff,repository:{
  readFrozen:async(id:string,year:number)=>{ok(id===accountId&&year===2026,'account and year isolation');reads++;return snapshot;}
 }};
 ok((await readRemembranceChronicle({...input,eventReleased:false})).status==='closed','unreleased season');
 ok((await readRemembranceChronicle({...input,serverNowMs:season.startsAtMs-1})).status==='closed','no pre-event teaser');
 const sealed=await readRemembranceChronicle({...input,serverNowMs:cutoff-1});
 ok(sealed.status==='sealed'&&Object.keys(sealed).length===3&&reads===0,'no data read or leaked before reveal');
 const ready=await readRemembranceChronicle(input);
 ok(ready.status==='ready'&&ready.metrics.length===7,'2026 active days hidden');
 if(ready.status!=='ready')throw Error('not ready');
 ok(ready.metrics[1].coverage==='partial','retain source coverage');
 ok(ready.metrics.some(m=>m.key==='foodEaten'&&m.value===73&&m.coverage==='partial'),'verified food total retains partial coverage');
 ok(ready.metrics.some(m=>m.key==='petsOwned'&&m.value===0),'observed zero preserved');
 ok(ready.metrics.some(m=>m.key==='combatSeconds'&&m.value===3600),'per-activity duration preserved');
 ok(ready.metrics.some(m=>m.key==='dungeonRunsCompleted'&&m.value===42),'recorded dungeon count preserved');
 ok(!('accountId' in ready),'no account identifier in response');
 const archived=await readRemembranceChronicle({...input,serverNowMs:season.claimsEndAtMs+86400000});
 ok(JSON.stringify(ready)===JSON.stringify(archived),'stable archived recap after expiry');
 const before=reads;
 ok((await readRemembranceChronicle({...input,accountCreatedAtMs:cutoff})).status==='not_applicable'&&reads===before,'account created after cutoff has no recap');
 snapshot=null;ok((await readRemembranceChronicle(input)).status==='pending','no fake zero totals');
 snapshot={...frozen,accountId:'account-b'};await rejects(()=>readRemembranceChronicle(input),'chronicle_invalid_snapshot');
 snapshot={...frozen,cutoffAtMs:cutoff+1};await rejects(()=>readRemembranceChronicle(input),'chronicle_invalid_snapshot');
 snapshot={...frozen,metrics:[{key:'oreMined',value:45,coverage:'complete',trackedSinceMs:Date.UTC(2026,10,24)}]};await rejects(()=>readRemembranceChronicle(input),'chronicle_invalid_metric');
 snapshot={...frozen,metrics:[{key:'charactersOwned',value:2,coverage:'complete',trackedSinceMs:created}]};await rejects(()=>readRemembranceChronicle(input),'chronicle_invalid_metric');
 console.log('PASS: Chronicle private reveal, coverage, archive and account isolation');
}
void main().catch(error=>{console.error(error);throw error;});
