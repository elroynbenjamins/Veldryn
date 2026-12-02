import {strict as assert} from 'node:assert';
import {canonicalSoloGoldWritersReviewV2,projectCanonicalSoloGoldV2} from '../solo-reward-canonical-gold-review';
import type {CombatV2RewardSqlTransaction} from '../solo-reward-transactional-store';
import type {SoloRewardReceiptV2,SoloRewardGrantV2} from '../solo-reward-settlement';
const scope={accountId:'00000000-0000-4000-a000-000000000011',characterId:'00000000-0000-4000-a000-000000000022',encounterId:'QA_GOLD'};
const sourceKey='combat-v2:solo:'+scope.encounterId;
const grant:SoloRewardGrantV2={kind:'gold',resourceId:'gold',amount:17,grantSourceId:sourceKey+':0'};
const receipt={...scope,sourceKey,grants:[grant]} as unknown as SoloRewardReceiptV2;
const state={character:{id:scope.characterId,gold:100,level:25},account:{companionEssence:7},inventory:{stacks:[{itemId:'ORE',quantity:123}],gear:[{instanceId:'COPY_1'}]},otherCharacters:[{character:{id:'OTHER',gold:999}}]};
const before=JSON.stringify(state);
const args={state,characterId:scope.characterId,walletGold:'100',characterGold:'100',amount:17};
const plan=projectCanonicalSoloGoldV2(args);
assert.deepEqual(plan.state,{...state,character:{...state.character,gold:117}});
assert.equal(JSON.stringify(state),before);
for(const bad of [{...args,walletGold:'99'},{...args,characterGold:'101'},{...args,characterId:scope.accountId},{...args,amount:0},{...args,amount:NaN},{...args,amount:Number.MAX_SAFE_INTEGER}])assert.throws(()=>projectCanonicalSoloGoldV2(bad));
assert.throws(()=>canonicalSoloGoldWritersReviewV2(),/disabled/);
let calls:string[]=[];
let wallet='100',character='100',saved=structuredClone(state),revision='9';
let source:Record<string,string>|undefined;
let mail:Record<string,unknown>|undefined;
const tx:CombatV2RewardSqlTransaction={async query<Row=Record<string,unknown>>(sql:string,params:readonly unknown[]=[]){
 calls.push(sql);
 const rows=(r:unknown[])=>({rows:r as Row[]});
 if(sql.startsWith('select pg_advisory'))return rows([]);
 if(sql.startsWith('select character_id::text'))return rows([{character_id:scope.characterId,revision,state:saved}]);
 if(sql.startsWith('select gold::text from public.characters '))return rows([{gold:character}]);
 if(sql.startsWith('select gold::text from public.character_wallets '))return rows([{gold:wallet}]);
 if(sql.startsWith('insert into private.combat_v2_canonical_gold_sources_review_v1')){
  if(source)return rows([]);
  source={grant_source_id:String(params[0]),account_id:String(params[1]),character_id:String(params[2]),amount:String(params[3])};return rows([source]);
 }
 if(sql.startsWith('update public.character_wallets')){wallet=String(params[0]);return rows([{gold:wallet}]);}
 if(sql.startsWith('update public.characters')){character=String(params[0]);return rows([{gold:character}]);}
 if(sql.startsWith('update public.online_game_states')){saved=JSON.parse(String(params[0]));revision=String(Number(revision)+1);return rows([{character_id:scope.characterId,revision,state:saved}]);}
 if(sql.startsWith('select grant_source_id'))return rows(source?[source]:[]);
 if(sql.startsWith('with identity')){if(mail)return rows([]);mail={account_id:params[0],source_key:params[1],source_kind:'combat_v2_solo',claimed:true,attachments:JSON.parse(String(params[2]))};return rows([mail]);}
 throw Error('unexpected SQL '+sql);
}};
async function run(){
 const w=canonicalSoloGoldWritersReviewV2(true);
 await assert.rejects(w.applyGrant(tx,scope,{...grant,kind:'material'}),/unsupported_grant/);
 assert.equal(calls.length,0);
 assert.deepEqual(await w.applyGrant(tx,scope,grant),grant);
 assert.equal(wallet,'117');assert.equal(character,'117');assert.equal(revision,'10');
 assert.deepEqual(saved,plan.state);
 assert.match(calls[0],/party-reward:/);assert.match(calls[1],/party-account:/);
 await assert.rejects(w.applyGrant(tx,scope,grant),/source_exists_without_receipt/);
 assert.equal(wallet,'117');
 const proof=await w.appendInbox(tx,scope,receipt);
 assert.deepEqual(proof,{sourceKey,accountId:scope.accountId,characterId:scope.characterId});
 assert.equal(mail?.claimed,true);
 await assert.rejects(w.appendInbox(tx,scope,receipt),/inbox_exists_without_receipt/);
 await assert.rejects(w.appendInbox(tx,{...scope,accountId:scope.characterId},receipt),/receipt_scope/);
 console.log('PASS: canonical Gold review, all three balances exact, unrelated assets unchanged, source/inbox fences; mock SQL only');
}
void run().catch(e=>{console.error(e);process.exitCode=1;});
