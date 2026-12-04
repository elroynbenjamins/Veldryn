import assert from 'node:assert/strict';
import {createStarterHandoffPreferenceStore} from '../src/core/starter-handoff-preferences-review';
async function run(){
 const data=new Map<string,string>();let fail=false;
 const storage={async getItem(key:string){return data.get(key)??null;},async setItem(key:string,value:string){if(fail)throw Error('offline');data.set(key,value);}};
 const store=createStarterHandoffPreferenceStore(storage);
 assert.equal(await store.load('a'),false);
 await Promise.all([store.acknowledge('a'),store.acknowledge('a')]);
 assert.equal(await store.load('a'),true);assert.equal(await store.load('b'),false);
 assert.equal(await createStarterHandoffPreferenceStore(storage).load('a'),true);
 assert.equal(await createStarterHandoffPreferenceStore(storage).load('b'),false);
 await store.acknowledge('');assert.equal(data.size,1);
 fail=true;await store.acknowledge('b');assert.equal(await store.load('b'),true);
 assert.equal(await createStarterHandoffPreferenceStore(storage).load('b'),false);
 fail=false;await store.acknowledge('b');assert.equal(await createStarterHandoffPreferenceStore(storage).load('b'),true);
 let finish:(value:string|null)=>void=()=>{};
 const delayed=createStarterHandoffPreferenceStore({getItem:()=>new Promise(resolve=>{finish=resolve;}),setItem:async()=>{}});
 const old=delayed.load('c');await delayed.acknowledge('c');finish(null);
 assert.equal(await old,true);assert.equal(await delayed.load('c'),true);
 console.log('PASS account-scoped starter handoff persistence, restart, concurrent load and storage failure');
}
void run().catch(error=>{console.error(error);process.exitCode=1;});
