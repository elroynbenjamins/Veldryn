import assert from 'node:assert/strict';
import {liveModesFor,rememberLiveModes,subscribeLiveModes} from '../src/core/live-modes';
import {refreshAfterModeWrite} from '../src/core/external-write-refresh';
import {liveModeText} from '../src/i18n/live-modes';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
let changes=0;const stop=subscribeLiveModes(()=>{changes++;});
assert.deepEqual(liveModesFor(undefined),[]);assert.deepEqual(liveModesFor('a'),[]);
rememberLiveModes('a',{liveModes:['world_boss','something_new',7]});
assert.deepEqual(liveModesFor('a'),['world_boss']);assert.deepEqual(liveModesFor('b'),[],'another account never inherits access');
const kept=liveModesFor('a');rememberLiveModes('a',{liveModes:['world_boss']});assert.equal(liveModesFor('a'),kept,'an equal answer must not re-render');assert.equal(changes,1);
rememberLiveModes('a',{liveModesUnknown:true});assert.equal(liveModesFor('a'),kept,'a server that could not read the list closes nothing');
rememberLiveModes('b',{liveModesUnknown:true});assert.deepEqual(liveModesFor('a'),[]);assert.deepEqual(liveModesFor('b'),[],'and opens nothing for another account');rememberLiveModes('a',{liveModes:['world_boss']});changes=1;
rememberLiveModes('a',{});assert.deepEqual(liveModesFor('a'),[],'a load without modes closes them');assert.equal(changes,2);
for(const junk of [null,undefined,'x',{liveModes:'world_boss'}]){rememberLiveModes('a',junk);assert.deepEqual(liveModesFor('a'),[]);}
stop();
for(const language of SUPPORTED_LANGUAGES)for(const key of ['World Bosses','Player Market','Early access'] as const){const text=liveModeText(language,key);assert.ok(text);if(language!=='en')assert.notEqual(text,key,language+': '+key);}
void (async()=>{
 let calls=0;const waits:number[]=[];const wait=async(ms:number)=>{waits.push(ms);};
 assert.equal(await refreshAfterModeWrite(async()=>{if(++calls<3)throw Error('busy');},wait),true);assert.deepEqual(waits,[400,1200]);
 calls=0;assert.equal(await refreshAfterModeWrite(async()=>{calls++;throw Error('offline');},wait),false,'it reports, never throws');assert.equal(calls,5);
 console.log('live-modes: ok');
})().catch(error=>{console.error(error);process.exitCode=1;});
