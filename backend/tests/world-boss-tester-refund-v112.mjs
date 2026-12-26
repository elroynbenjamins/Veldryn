/**
 * The World Boss refund, attacked. A tester plays three events while the same account goes on with ordinary play: it earns
 * and spends Gold and materials, wears a chest piece, and puts bought profile rewards on. A twin account does the ordinary
 * play only. After the refund both saves must be equal, whatever was bought: every shop item and option, chest gear of
 * every boss, tonics and War Supplies. Then the late request: one that passed the gate before the test ended must not
 * leave anything behind. Real saves, the shipped runtime and migrations on an embedded PostgreSQL.
 * Build first: npx tsc -p tsconfig.online.json.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),built='../dist/online/backend/',game=path=>require('../dist/online/apps/mobile/src/'+path+'.js');
const {createWorldBossLiveRuntimeV112}=require(built+'online/world-boss-runtime-live-v112.js');
const {buyWorldSigilItemV109}=require(built+'src/server/combat/v2/world-boss-service-v109.js');
const {wbAccountState}=require(built+'online/tests/world-boss-fixtures-v112.js');
const {openWorldBossChestV108}=require(built+'src/server/combat/v2/world-boss-chest-opening-v108.js');
const {WORLD_SIGIL_UTILITY_SHELF_V108,WORLD_SIGIL_COLLECTIBLES_V108}=require(built+'src/server/combat/v2/world-boss-sigil-shop-v108.js');
const {selectCollectible}=game('core/collectibles'),{equipCraftedGearInstance,moveCraftedGearInstance}=game('core/crafted-gear-ownership');
const sql=path=>readFileSync(new URL('../supabase/'+path,import.meta.url),'utf8');

const A='11111111-1111-4111-8111-111111111111',TWIN='22222222-2222-4222-8222-222222222222',HOUR=3_600_000;
const clock={now:Date.UTC(2027,0,1),seeds:0},db=await PGlite.create(),secret=new Uint8Array(32).fill(9);
const one=async(text,params=[])=>(await db.query(text,params)).rows[0];
let chain=Promise.resolve(),beforeWork=null;
const pg={query:async(text,params)=>({rows:(await db.query(text,params)).rows}),
 transaction(work){
  const run=async()=>{await beforeWork?.();await db.query('begin');try{const out=await work(pg);await db.query('commit');return out;}catch(error){await db.query('rollback');throw error;}};
  const next=chain.then(run,run);chain=next.catch(()=>undefined);return next;
 }};
const saveOf=async account=>(await one('select state from public.online_game_states where account_id=$1',[account])).state;
const walletOf=async account=>Number((await one('select w.gold from public.character_wallets w join public.online_game_states s using(character_id) where s.account_id=$1',[account])).gold);
/** What the gameplay server does with a command: a new save under the next revision, and the Gold in the wallet. */
const play=async(accounts,change)=>{for(const account of accounts){
 const row=await one('select state from public.online_game_states where account_id=$1',[account]),next=change(structuredClone(row.state));
 await db.query('update public.online_game_states set state=$2::text::jsonb,revision=revision+1 where account_id=$1',[account,JSON.stringify(next)]);
 await db.query('update public.character_wallets set gold=$2 where character_id=$1',[next.character.id,next.character.gold]);
}};
const give=(state,itemId,quantity)=>{const row=state.bank.stacks.find(s=>s.itemId===itemId&&!s.instanceId);if(row)row.quantity+=quantity;else state.bank.stacks.push({itemId,quantity});return state;};
const take=(state,itemId,quantity)=>{for(const list of [state.bank.stacks,state.inventory.stacks])for(const row of list)if(row.itemId===itemId&&!row.instanceId){const n=Math.min(row.quantity,quantity);row.quantity-=n;quantity-=n;}
 assert.equal(quantity,0,'the twin holds enough of '+itemId);state.bank.stacks=state.bank.stacks.filter(s=>s.quantity>0);state.inventory.stacks=state.inventory.stacks.filter(s=>s.quantity>0);return state;};
/** A save for comparing: the order of stacks and lists, an empty list against a missing one,
 * and the standard profile background against none chosen, mean nothing in the game. */
const plain=value=>{
 if(Array.isArray(value))return value.map(plain).filter(v=>v!==undefined).sort((x,y)=>JSON.stringify(x)<JSON.stringify(y)?-1:1);
 if(value&&typeof value==='object'){const out={};for(const key of Object.keys(value).sort()){const v=plain(value[key]);
  if(v!==undefined&&v!==null&&!(typeof v==='object'&&!Object.keys(v).length)&&!(key==='bondstones'&&v===0)&&!(key==='companionEssence'&&v===0)&&v!=='asterfall-night')out[key]=v;}return out;}
 return value;
};
const WB_TABLES=['accounts','wallets','rankings','replays','rosters','grants'];
const kept=async()=>Object.fromEntries(await Promise.all(WB_TABLES.map(async table=>[table,(await one('select count(*)::int as n from world_boss_v110.'+table)).n])));
const NOTHING=Object.fromEntries(WB_TABLES.map(table=>[table,0]));

try{
 await db.exec(sql('../tests/fixtures/live-mode-testers-schema.sql'));
 await db.exec('create table public.expedition_runs(id uuid primary key,status text not null default \'active\');create table public.expedition_run_members(run_id uuid,character_id uuid,account_id uuid,echo_profile_version bigint,member_kind text);'+
  'create table public.coop_account_reservations(account_id uuid primary key,run_id uuid,reservation_kind text not null);create table public.scouting_assignments_v1(account_id uuid not null,assignment_id text not null,companion_ids text[] not null,status text not null);');
 await db.exec(sql('migrations/20261224165000_live_mode_testers_v1.sql'));
 await db.exec(sql('migrations/20261224170100_world_boss_runtime_v110.sql'));

 for(const role of ['anon','authenticated','service_role'])for(const fn of ['world_boss_enter_v1(uuid)','live_mode_test_wipe_world_boss_v1(uuid[])'])
  assert.equal((await one('select has_function_privilege($1,$2,\'execute\') as may',[role,'private.'+fn])).may,false,role+' may not call '+fn);

 // One save for both; only the ids of account and characters differ.
 const base=wbAccountState('hollowroot',[{classId:'IRONWARDEN',companionId:'UNIT_001'},{classId:'WAYFINDER'},{classId:'STONECALLER'}]);
 base.character.gold=5_000;base.character.level=60;base.bank.capacity=400;
 for(const [itemId,quantity] of [['GREATER_VIGOR_TONIC',5],['IRONWOOD_LOG',900],['ASTER_IRON_INGOT',300],['ASTER_IRON_ORE',600],['REINFORCED_FITTING',50],['MOSS_FIBER',50]])give(base,itemId,quantity);
 const twin=structuredClone(base);
 for(const [n,entry] of [twin.character,...twin.otherCharacters.map(e=>e.character)].entries())entry.id='99999999-0000-4000-8000-00000000000'+n;
 for(const [account,state,name] of [[A,base,'Tester'],[TWIN,twin,'Twin']]){
  await db.query('insert into auth.users values($1)',[account]);
  for(const [i,c] of [state.character,...state.otherCharacters.map(e=>e.character)].entries())await db.query('insert into public.characters(id,account_id,name,class_id,level) values($1,$2,$3,$4,$5)',[c.id,account,name+(i||''),c.classId,c.level]);
  await db.query('insert into public.character_wallets(character_id,gold) values($1,$2)',[state.character.id,state.character.gold]);
  await db.query('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::jsonb)',[account,state.character.id,JSON.stringify(state)]);
 }
 const same=async message=>{
  const text=JSON.stringify(plain(await saveOf(TWIN)));
  const ids=[twin.character,...twin.otherCharacters.map(e=>e.character)].map(c=>c.id),mine=[base.character,...base.otherCharacters.map(e=>e.character)].map(c=>c.id);
  assert.deepEqual(plain(await saveOf(A)),plain(JSON.parse(ids.reduce((s,id,i)=>s.replaceAll(id,mine[i]),text))),message);
  assert.equal(await walletOf(A),await walletOf(TWIN),message+': wallet');
 };
 await same('the twins start equal');

 const both=[A,TWIN];
 await db.query("select * from private.live_mode_testers_add_v1('Tester','','world_boss')");
 const runtime=createWorldBossLiveRuntimeV112({pg,chestSecret:secret,nowMs:()=>clock.now,seed:()=>'REFUND_SEED_'+String(++clock.seeds).padStart(6,'0')});
 const tester={accountId:A,unlimitedAttempts:true};
 const ok=async body=>{const r=await runtime.handle(tester,body);assert.equal(r.ok,true,JSON.stringify(r)+' '+JSON.stringify(body));return r.data;};
 let buys=0;
 for(const [round,bossId] of ['hollowroot','sunscar','frostmarch'].entries()){
  const eventId='refund-'+bossId;
  await runtime.store.addEvent({eventId,bossId,startsAtMs:clock.now,endsAtMs:clock.now+4*HOUR,shopClosesAtMs:clock.now+5*HOUR,worldMaxHp:20_000});
  await db.query("update world_boss_v110.events set camp_goals='{\"tier1At\":1,\"tier2At\":2}' where event_id=$1",[eventId]);
  clock.now+=60_000;
  if(round===0)for(const [n,track] of ['fortifications','siegecraft'].entries())await ok({action:'donate',requestId:'refund-donate-'+n,track});
  for(let n=0;n<3;n++)await ok({action:'attack',requestId:'refund-attack-'+bossId+n,...(n===0?{tonicItemId:'GREATER_VIGOR_TONIC'}:{})});
  // Ordinary play goes on in between, on both accounts alike.
  await play(both,state=>{state.character.gold+=777;take(state,'MOSS_FIBER',5);return give(state,'GREENWOOD_LOG',11);});
  const open=await ok({action:'overview'});
  assert.ok(open.chests.length>=(round===0?3:2));
  const opened=await ok({action:'open_chest',eventId,sourceKeys:open.chests.map(c=>c.sourceKey)});assert.equal(opened.delivered,true);
  // Enough Sigils to buy the whole shop: what is tested here is the refund of the goods, not the price.
  await db.query("update world_boss_v110.wallets set balance=10000,doc=jsonb_set(doc,'{balance}','10000') where account_id=$1",[A]);
  for(const item of [...WORLD_SIGIL_UTILITY_SHELF_V108,...WORLD_SIGIL_COLLECTIBLES_V108.filter(i=>i.bossId===bossId)])for(let n=0;n<(item.perEventLimit??1);n++){
   const option=item.options?item.options[(round+n)%item.options.length].optionId:null;
   const purchase={eventId,requestId:'refund-buy-'+(++buys),itemId:item.itemId,...(option?{optionId:option}:{})};
   // Seed real pre-V115 utility receipts and pending grants by invoking the historical service
   // policy, on this disposable DB only. Collection purchases still use the shipped runtime.
   const legacy=item.shelf==='utility'?await buyWorldSigilItemV109({...runtime.ports,collectionOnlyShop:false},{accountId:A,...purchase}):null;
   if(legacy)assert.equal(legacy.repeated,false);
   const bought=await ok({action:'buy',...purchase});
   assert.equal(bought.delivered,true,item.itemId+' reaches the save');
   if(legacy){
    assert.equal(bought.repeated,true);assert.deepEqual(bought.receipt,JSON.parse(JSON.stringify(legacy.receipt)));assert.equal(bought.balance,legacy.balance);
    const delivered=await saveOf(A);
    assert.equal((await ok({action:'buy',...purchase})).repeated,true);
    assert.deepEqual(await saveOf(A),delivered,'legacy receipt delivery is exactly once');
    assert.deepEqual(await runtime.handle(tester,{action:'buy',...purchase,requestId:purchase.requestId+'-new'}),{ok:false,code:'world_sigil_shop_v108_closed'});
    assert.deepEqual(await saveOf(A),delivered,'new utility purchase does not modify save');
   }else assert.equal(bought.repeated,false);
  }
  // A chest piece of this boss, delivered the way a chest delivers it.
  let piece=null;
  for(let n=0;!piece&&n<400;n++){const loot=openWorldBossChestV108({secret,sourceKey:'wb108:'+eventId+':'+A+':piece_'+n,bossId,kind:'three_attempts',ownedSlots:[]});if(loot.gear)piece=loot;}
  assert.ok(piece,'a chest piece of '+bossId);
  await db.query('insert into world_boss_v110.grants(grant_key,account_id,event_id,grant_doc) values($1,$2,$3,$4::text::jsonb)',['chest:'+piece.sourceKey,A,eventId,JSON.stringify({kind:'chest',loot:{resources:piece.resources,gear:piece.gear}})]);
  assert.equal((await ok({action:'overview'})).deliveredRewards,1);
  // The tester uses what it got: wears the piece, border, background and pet, and puts the emote in its tray.
  await play([A],state=>{
   state=equipCraftedGearInstance(moveCraftedGearInstance(state,piece.gear.instanceId,'inventory'),piece.gear.instanceId);
   state.character.selectedCosmeticPetId='WBS_'+bossId.toUpperCase()+'_PET';
   for(const kind of ['background','border'])state=selectCollectible(state,kind,'WBS_'+bossId.toUpperCase()+'_'+kind.toUpperCase());
   return state;
  });
  clock.now+=6*HOUR;
 }
 const used=await saveOf(A);
 assert.equal(used.account.unlockedEmoteIds.filter(id=>/rooted|sunforged|frozen/.test(id)).length,3);
 // What a piece replaced went from the slot into the bags; the refund cannot put it back on. The twin takes the same off.
 const worn=used.character.equipment,before=base.character.equipment;
 await play([TWIN],state=>{for(const slot of Object.keys(before))if(worn[slot]!==before[slot]){const itemId=state.character.equipment[slot];delete state.character.equipment[slot];if(state.character.equipmentInstanceIds)delete state.character.equipmentInstanceIds[slot];
  const row=state.inventory.stacks.find(s=>s.itemId===itemId&&!s.instanceId);if(row)row.quantity++;else state.inventory.stacks.push({itemId,quantity:1});}return state;});

 // A refund in the middle of the test, then again: the second one finds nothing.
 const refund=async()=>(await db.query("select * from private.live_mode_test_refund_v1('','','world_boss')")).rows;
 const lines=await refund();
 assert.ok(!lines.some(l=>l.what==='NOT DONE'),JSON.stringify(lines));assert.ok(!lines.some(l=>l.not_returned),'nothing was used up: '+JSON.stringify(lines.filter(l=>l.not_returned)));
 await same('after the refund only ordinary play is left');
 assert.deepEqual(await kept(),NOTHING);
 const revision=(await one('select revision::text from public.online_game_states where account_id=$1',[A])).revision;
 await refund();assert.equal((await one('select revision::text from public.online_game_states where account_id=$1',[A])).revision,revision);await same('a second refund changes nothing');

 // The tester goes on, in a new event and from nothing.
 await runtime.store.addEvent({eventId:'refund-again',bossId:'hollowroot',startsAtMs:clock.now,endsAtMs:clock.now+4*HOUR,shopClosesAtMs:clock.now+5*HOUR,worldMaxHp:20_000});
 clock.now+=60_000;
 const again=await ok({action:'attack',requestId:'refund-attack-again',tonicItemId:'GREATER_VIGOR_TONIC'});
 assert.equal(again.receipt.ordinal,1);assert.ok(again.view.walletBalance<=100);

 // A refund that lands between choosing the party and reserving the attempt takes the frozen party with it. That attempt can
 // never be fought, so it is given back at once instead of blocking the account.
 let step=0;beforeWork=async()=>{if(++step===2)await refund();};
 assert.deepEqual(await runtime.handle(tester,{action:'attack',requestId:'refund-attack-orphan',tonicItemId:'GREATER_VIGOR_TONIC'}),{ok:false,code:'world_boss_v109_attempt_released'});
 beforeWork=null;
 assert.equal((await ok({action:'overview'})).pendingRequestId,null);await same('the tonic of an attempt that was given back is back');
 assert.equal((await ok({action:'attack',requestId:'refund-attack-after-orphan'})).receipt.ordinal,1);

 // The test ends. A request that passed the gate a moment earlier arrives now, and one is caught between its fight and its result.
 let ended=false;
 const finish=async()=>{ended=true;const rows=(await db.query("select * from private.live_mode_test_finish_v1('world_boss')")).rows;assert.ok(!rows.some(l=>l.what==='NOT DONE'),JSON.stringify(rows));};
 let turn=0;beforeWork=async()=>{if(!ended&&++turn===3)await finish();};
 const caught=await runtime.handle(tester,{action:'attack',requestId:'refund-attack-caught'});
 beforeWork=null;assert.equal(ended,true,'the test ended during the attack');
 assert.equal(caught.ok,false);assert.deepEqual(await kept(),{...NOTHING,rosters:(await kept()).rosters},'an attack caught by the end leaves nothing');
 for(const body of [{action:'attack',requestId:'refund-attack-late'},{action:'attack',requestId:'refund-attack-late-2',tonicItemId:'GREATER_VIGOR_TONIC'},{action:'overview'},
  {action:'donate',requestId:'refund-donate-late',track:'siegecraft'},{action:'buy',requestId:'refund-buy-late',itemId:'WBS_BASIC_SUPPLY_CRATE',optionId:'moss_fiber'}])
  assert.deepEqual(await runtime.handle(tester,body),{ok:false,code:'feature_disabled'},body.action+' after the end is answered like a closed mode');
 assert.deepEqual(await kept(),{...NOTHING,rosters:(await kept()).rosters},'no Sigils, attempts, rankings or chests of a finished test are left for the release');
 await same('nor anything in the save');

 // After the release the same account starts like everybody else, and nothing asks for the tester list any more.
 await db.query("update private.live_mode_testers_v1 set settled_at=now()-interval '2 minutes'");
 await db.query("select private.live_mode_open_for_everyone_v1('world_boss')");
 const released=await runtime.handle({accountId:A,unlimitedAttempts:false},{action:'overview'});
 assert.deepEqual([released.ok,released.data.attemptsUsed,released.data.attemptsLeft,released.data.walletBalance],[true,0,3,0]);
 const first=await runtime.handle({accountId:TWIN,unlimitedAttempts:false},{action:'attack',requestId:'release-attack-1'});assert.equal(first.ok,true,JSON.stringify(first));
 assert.equal((await one('select count(*)::int as n from private.live_mode_test_ledger_v1 where settlement_id is null')).n,0);
 console.log('world-boss-tester-refund-v112: PASS');
}finally{await db.close();}
