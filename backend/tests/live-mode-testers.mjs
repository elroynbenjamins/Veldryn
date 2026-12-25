// Testers chosen by name, the shared gate in SQL and TypeScript, the test ledger and the refund, on real saves of the game.
// Build first: cd backend && npx tsc -p tsconfig.online.json. Races: live-mode-testers-concurrency.sh.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
const require=createRequire(import.meta.url),read=path=>readFileSync(new URL(path,import.meta.url),'utf8'),game=path=>require('../dist/online/apps/mobile/src/'+path+'.js');
const {newGame,createCharacter}=game('core/game'),{draftCraftedGearInstance}=game('core/crafted-gear-instances'),{V33_EQUIPMENT_RECIPES}=game('content/equipment-recipes-v33');
const {attemptEquipmentUpgrade,socketGem}=game('core/equipment-enhancement'),{auditCraftedGearOwnership,equipCraftedGearInstance,moveCraftedGearInstance}=game('core/crafted-gear-ownership');
const wear=(state,id)=>equipCraftedGearInstance(moveCraftedGearInstance(state,id,'inventory'),id);
const {switchAccountCharacter}=game('core/account-actions'),gate=require('../dist/online/backend/online/tester-gate-v1.js');
const ledger=require('../dist/online/backend/online/live-mode-test-ledger-v1.js');
const migration=read('../supabase/migrations/20261224165000_live_mode_testers_v1.sql'),rollback=read('../supabase/release-candidates/live_mode_testers_v1.rollback.sql');
const db=new PGlite();await db.exec(read('./fixtures/live-mode-testers-schema.sql'));await db.exec(migration);
const rows=async(sql,params=[])=>(await db.query(sql,params)).rows,one=async(sql,params)=>Object.values((await rows(sql,params))[0]??{})[0];
const uuid=n=>`${String(n).padStart(8,'0')}-0000-4000-8000-000000000000`,cuid=n=>`${String(n).padStart(8,'0')}-0000-4000-8000-0000000000cc`;
const user=(n)=>db.query('insert into auth.users values($1)',[uuid(n)]);
const character=(n,account,name,level=20,cls='BASTION')=>db.query('insert into public.characters(id,account_id,name,class_id,level) values($1,$2,$3,$4,$5)',[cuid(n),uuid(account),name,cls,level]);
const profile=(account,social)=>db.query('insert into public.player_profiles(account_id,social_name) values($1,$2)',[uuid(account),social]);
const configured=mode=>one('select current_value from public.ops_remote_config where config_key=$1',[gate.LIVE_MODE_GATE_KEYS_V1[mode]]);
const add=(characters,parties='',modes='all')=>rows('select * from private.live_mode_testers_add_v1($1,$2,$3)',[characters,parties,modes]);
const remove=(characters,parties='',modes='all')=>rows('select * from private.live_mode_testers_remove_v1($1,$2,$3)',[characters,parties,modes]);
const list=(modes='all')=>rows('select * from private.live_mode_testers_list_v1($1)',[modes]);

// ---------- Names ----------
await rows("select * from private.live_mode_testers_list_v1()");
for(let i=1;i<=9;i++)await user(i);
await character(11,1,'Bram');await character(12,1,'Second');await profile(1,'BramTheReal');
await character(21,2,'Odin',55,'RAVAGER');await profile(2,'AllFather');
await character(31,3,'odin',12);await profile(3,'LittleOdin');
await character(41,4,"O'Neil; drop--");await character(51,5,'Zoë');await character(61,6,'100%_a');await character(71,7,'100xxa');
await character(81,8,'Leaver');await character(91,9,'WOLF');
await db.query("insert into public.parties(id,short_name) values($1,'WOLF')",[uuid(100)]);await db.query("insert into public.parties(id,short_name,status) values($1,'OLD','disbanded')",[uuid(101)]);
await db.query('insert into public.party_members(party_id,character_id,account_id,left_at) values($1,$2,$3,null),($1,$4,$5,null),($1,$6,$7,now())',[uuid(100),cuid(11),uuid(1),cuid(51),uuid(5),cuid(81),uuid(8)]);
let out=await rows("select * from private.live_mode_testers_preview_v1('bram, Odin','','world_boss')");
assert.equal(out.length,3);assert.equal(out.filter(r=>/SEVERAL ACCOUNTS/.test(r.result)).length,2,'both Odins are shown');
assert.deepEqual(out.filter(r=>r.name_given==='Odin').map(r=>[r.class,r.level,r.social_name]),[['RAVAGER',55,'AllFather'],['BASTION',12,'LittleOdin']]);
out=await add('Bram, Odin, Nobody');assert.ok(out.some(r=>/NOT FOUND/.test(r.result)));assert.ok(out.some(r=>/NOTHING WAS CHANGED/.test(r.result)));
assert.equal(await one('select count(*)::int from public.ops_remote_config'),0,'one unclear name changes nothing at all');
assert.match((await add('AllFather'))[0].result,/write @AllFather/);assert.match((await add('','OLD'))[0].result,/NOT FOUND/);
out=await add('  bRAM ,@allfather,'+uuid(3)+', o\'neil; drop--'.replace(';',''),'','world_boss');assert.ok(out.some(r=>/NOT FOUND/.test(r.result)),'a comma or semicolon separates names');
out=await add('  bRAM ,@allfather,'+uuid(3).toUpperCase()+',ZOE\u0308,100%_a','','world_boss');
assert.ok(out.every(r=>/world_boss: ADDED/.test(r.result)),JSON.stringify(out));assert.equal(out.length,5);
assert.deepEqual((await configured('world_boss')).accounts,[1,2,3,5,6].map(uuid),'wildcards and accents are literal');
assert.match(out[1].warning,/at least 2 characters/);assert.ok(!/at least 2/.test(out[0].warning??''));
assert.deepEqual((await configured('world_boss')).testing,{unlimitedAttempts:true,refundable:true});
assert.equal(await configured('party_events'),undefined,'only the mode that was named');
out=await add('Bram','','world_boss');assert.match(out[0].result,/already a tester/);assert.equal((await configured('world_boss')).accounts.length,5);
await add("O'Neil",'').then(r=>assert.match(r[0].result,/NOT FOUND/));
out=await add('','wolf','party_events');assert.deepEqual((await configured('party_events')).accounts,[uuid(1),uuid(5)],'members now; somebody who left is not one');
assert.deepEqual((await list('party_events')).map(r=>r.names),['party:WOLF','party:WOLF']);
// The party changes; refresh follows it.
await db.query('update public.party_members set left_at=now() where account_id=$1',[uuid(5)]);
await db.query('update public.party_members set left_at=null where account_id=$1',[uuid(8)]);
assert.deepEqual((await configured('party_events')).accounts,[uuid(1),uuid(5)],'nobody comes in unasked');
out=await rows("select * from private.live_mode_testers_refresh_v1('party_events')");
assert.deepEqual(out.map(r=>[r.character_name,r.result]),[['Leaver','party_events: ADDED'],['Zoë','party_events: left the party, REMOVED and refunded']]);
assert.deepEqual((await configured('party_events')).accounts,[uuid(1),uuid(8)]);
await add('Bram','','party_events');out=await remove('','WOLF','party_events');
assert.ok(out.some(r=>r.what==='STAYS a tester'&&r.character_name==='Bram'),'also in by their own name');assert.deepEqual((await configured('party_events')).accounts,[uuid(1)]);
// Removing works by the words of then, also after a rename.
await db.query("update public.characters set name='Bramster' where id=$1",[cuid(11)]);await remove('bram','','party_events');assert.deepEqual((await configured('party_events')).accounts,[]);
await assert.rejects(remove('Nobody'),/NOTHING_CHANGED/);await assert.rejects(remove(''),/NO_NAMES/);await assert.rejects(add('Bramster','','bosses'),/UNKNOWN_MODE/);
await db.query('delete from auth.users where id=$1',[uuid(6)]);await add('WOLF','','world_boss');
assert.deepEqual((await configured('world_boss')).accounts,[1,2,3,5,9].map(uuid),'a deleted account drops out');
// Damaged or released rows are not touched.
await db.query("insert into public.ops_remote_config(config_key,label,value_type,default_value,current_value) values('feature.player_market.live','x','json','{}','{\"mode\":\"all\"}')");
await assert.rejects(add('Bramster','','all'),/OPEN_FOR_EVERYONE/);assert.equal((await configured('party_events')).accounts.length,0,'nothing changed in the other modes');
await db.query("delete from public.ops_remote_config where config_key='feature.player_market.live'");
await assert.rejects(db.query("update public.ops_remote_config set current_value='{\"mode\":\"accounts\",\"accounts\":[\"x\"]}' where config_key='feature.world_boss.live'"),/NOT_READABLE/);
// At most 500.
await db.exec("insert into auth.users select gen_random_uuid() from generate_series(1,500)");
const many=(await rows("select string_agg(id::text,',') s from auth.users where id not in(select account_id from public.characters)"))[0].s;
await assert.rejects(add(many,'','world_boss'),/TOO_MANY_TESTERS/);await db.exec("delete from auth.users where id not in(select account_id from public.characters)");

// ---------- The two gate readers agree ----------
const A=uuid(1),on={unlimitedAttempts:true,refundable:true};
await db.exec('alter table public.ops_remote_config disable trigger live_mode_gate_guard_v1');
for(const value of [{mode:'all'},{mode:'all',testing:on},{mode:'accounts',accounts:[A.toUpperCase()],testing:on},JSON.stringify({mode:'accounts',accounts:[A],testing:on}),{mode:'accounts',accounts:[uuid(2)],testing:on},
 {mode:'accounts',accounts:[A],testing:{refundable:'true'}},{mode:'accounts',accounts:[A],testing:[true]},{mode:'accounts',accounts:[A],testing:{'x y':true}},{mode:'accounts',accounts:[A],testing:null},{mode:'accounts',accounts:[A,'x']},
 {mode:'accounts',accounts:[A,7]},{mode:'accounts',accounts:'x'},{mode:'ALL'},{},[],null,true,'not json','"all"',{mode:'accounts',accounts:Array(501).fill(A)}]){
 await db.query("update public.ops_remote_config set current_value=$1::text::jsonb where config_key='feature.world_boss.live'",[JSON.stringify(value)]);
 const parsed=gate.parseTesterGateV1([{current_value:value}]),label=JSON.stringify(value).slice(0,120);
 assert.equal(await one("select private.live_mode_allows_v1('world_boss',$1)",[A]),gate.testerGateAllowsV1(parsed,A),label);
 assert.deepEqual(await one("select private.live_mode_testing_v1('world_boss',$1)",[A]),{...gate.testerGateTestingV1(parsed,A)},label);
}
assert.equal(await one("select private.live_mode_allows_v1('nothing',$1)",[A]),false);
await db.exec("delete from private.live_mode_testers_v1;delete from public.ops_remote_config;alter table public.ops_remote_config enable trigger live_mode_gate_guard_v1");

// ---------- Rights ----------
const exposed=await rows("select p.proname,r.rolname from pg_proc p cross join (values('anon'),('authenticated'),('service_role')) r(rolname) where p.pronamespace='private'::regnamespace and p.proname like 'live\\_mode\\_%' and has_function_privilege(r.rolname,p.oid,'execute') order by 1");
assert.deepEqual(exposed.map(r=>r.rolname+':'+r.proname),['live_mode_allows_v1','live_mode_gate_v1','live_mode_test_note_v1','live_mode_test_record_save_v1','live_mode_testing_v1'].map(n=>'service_role:'+n));
assert.equal(await one("select count(*)::int from pg_class c cross join (values('anon'),('authenticated'),('service_role')) r(n) where c.relnamespace='private'::regnamespace and c.relname like 'live\\_mode%' and c.relkind='r' and has_table_privilege(r.n,c.oid,'select,insert,update,delete')"),0);
assert.equal(await one("select count(*)::int from pg_proc where pronamespace='private'::regnamespace and proname like 'live\\_mode\\_%' and not coalesce(proconfig::text like '%search_path=%',false)"),0);

// ---------- Real saves ----------
const T1=V33_EQUIPMENT_RECIPES.filter(r=>r.classId==='BASTION'&&r.v33EquipmentTier==='T1').map(r=>r.output.itemId),GEM='gem:stat_might:g2';
const account=uuid(1),ids=[cuid(11),cuid(12)];
const save=()=>{
 let s=createCharacter(newGame(0),'BASTION','Bramster');s={...s,character:{...s.character,id:ids[0],gold:5000,level:60}};
 const o=createCharacter(newGame(0),'BASTION','Second');
 return JSON.parse(JSON.stringify({...s,otherCharacters:[{character:{...o.character,id:ids[1],gold:300,level:60},inventory:o.inventory,overflow:o.overflow,activity:null,skills:o.skills,quests:o.quests,currentRegionId:o.currentRegionId}]}));
};
const put=(state,item,n,where='bank')=>{const s=structuredClone(state),l=s[where].stacks,at=l.findIndex(x=>x.itemId===item&&!x.instanceId);
 if(at<0){if(n<0)return null;l.push({itemId:item,quantity:n});}else{if(l[at].quantity+n<0)return null;l[at].quantity+=n;if(!l[at].quantity)l.splice(at,1);}return s;};
const gold=(state,n)=>state.character.gold+n<0?null:{...state,character:{...state.character,gold:state.character.gold+n}};
const gear=(state,id,item,source='craft')=>{const made={...draftCraftedGearInstance({itemId:item,ownerCharacterId:state.character.id,jobId:id,createdAtMs:1,roll:.4}),acquireSource:source};
 return {...state,account:{...state.account,craftedGearInstances:[...state.account.craftedGearInstances??[],made]},bank:{...state.bank,stacks:[...state.bank.stacks,{itemId:item,quantity:1,instanceId:made.id}]}};};
const own=(state,list,id)=>({...state,account:{...state.account,[list]:[...new Set([...state.account[list]??[],id])]}});
const number=(state,key,n)=>({...state,account:{...state.account,[key]:(state.account[key]??0)+n}});
const testOnly=async()=>{await db.exec("delete from private.live_mode_test_ledger_v1;delete from private.live_mode_test_settlements_v1");};
const record=(before,after,receipt,mode='world_boss')=>ledger.recordLiveModeTestSaveV1(db,{mode,runId:'event-1',accountId:account,receipt,before,after});
const reverse=state=>one("select private.live_mode_test_reverse_v1($1::text::jsonb,(select coalesce(jsonb_agg(to_jsonb(l) order by id),'[]') from private.live_mode_test_ledger_v1 l where settlement_id is null))",[JSON.stringify(state)]);
// What an account owns, wherever it is kept: gold and stacks as totals, copies with their records.
const holdings=async state=>{const total={};for(const h of await rows('select * from private.live_mode_save_holdings_v1($1::text::jsonb)',[JSON.stringify(state)])){
 const key=h.kind==='gold'?'gold':h.kind+' '+h.item_id;total[key]=(total[key]??0)+Number(h.quantity);if(h.kind==='equipment')total[key+' record']=JSON.stringify(h.payload.record);}
 // Worn starter pieces have no copy of their own; putting test gear on moves them to the bag.
 for(const c of [state.character,...state.otherCharacters.map(o=>o.character)])for(const [slot,item] of Object.entries(c.equipment??{}))if(item&&!c.equipmentInstanceIds?.[slot])total['item '+item]=(total['item '+item]??0)+1;
 return Object.fromEntries(Object.entries(total).filter(([,v])=>v!==0).sort());};
await add('Bramster','','world_boss, player_market');

// Costs and gains of every kind, one refund.
let base=gear(put(put(put(save(),'COPPER_ORE',40),'TEMPERING_DUST',500),GEM,1),'mine',T1[0]);let state=base;
let next=put(put(gold(state,700),'COPPER_ORE',-40),'BOAR_HIDE',9);await record(state,next,'claim');state=next;
next=number(own(gear(state,'won',T1[1],'world_boss_chest'),'unlockedCosmeticPetIds','PARTY_PET_CARAVAN_001'),'companionEssence',25);await record(state,next,'chest');state=next;
next=own(state,'unlockedCombatCompanionIds','TEST_COMPANION');next.account.combatCompanionProgress={...next.account.combatCompanionProgress,TEST_COMPANION:{level:1,xp:0}};await record(state,next,'companion');state=next;
// The player then wears the test gear, upgrades it with their own materials, and wears the pet.
const won=state.account.craftedGearInstances.at(-1).id;
const materials=V33_EQUIPMENT_RECIPES.find(r=>r.output.itemId===T1[1]).inputs;
const essence=game('content/mining-essence').ASTERFALL_MINERAL_ESSENCE_ID,upgradeInput=id=>/_BINDING_RESIN$/.test(id)?essence:id;
for(const m of materials){state=put(state,upgradeInput(m.itemId),500);base=put(base,upgradeInput(m.itemId),500);}
state=wear(state,won);state=attemptEquipmentUpgrade(state,T1[1],0).state;state=attemptEquipmentUpgrade({...state,...put(state,'TEMPERING_CORE',50)},T1[1],0).state;base=put(base,'TEMPERING_CORE',50);
state=socketGem(state,T1[1],GEM,.5);state=state.state??state;
state.character.selectedCosmeticPetId='PARTY_PET_CARAVAN_001';state.character.equippedCombatCompanionId='TEST_COMPANION';state.settings.chatEmoteTrayIds=[];
let back=await reverse(JSON.parse(JSON.stringify(state)));
assert.deepEqual(await holdings(back.state),await holdings(base),'everything is as if the test never happened, upgrades of a test item included');
assert.ok(!Object.values(back.state.character.equipmentInstanceIds??{}).includes(won));assert.equal(back.state.character.selectedCosmeticPetId,undefined);assert.equal(back.state.character.equippedCombatCompanionId,undefined);
assert.equal(back.state.account.combatCompanionProgress?.TEST_COMPANION,undefined);
const audit=auditCraftedGearOwnership(back.state);assert.deepEqual(audit.problems,[],'the game accepts the save');
// What was used up is written off, and nothing else is taken for it.
await testOnly();base=put(save(),'COPPER_ORE',3);next=gold(put(base,'BOAR_HIDE',10),900);await record(base,next,'gain');
state=gold(put(put(next,'BOAR_HIDE',-8),'COPPER_ORE',1),-5800);back=await reverse(state);
assert.equal(back.state.character.gold,0);assert.deepEqual(back.lines.map(l=>[l.id,Number(l.change),Number(l.missing)]).sort(),[['BOAR_HIDE',-2,8],['gold',-100,800]]);
assert.equal(back.state.bank.stacks.find(s=>s.itemId==='COPPER_ORE').quantity,4);assert.equal(back.state.otherCharacters[0].character.gold,300,'Gold of another character is not touched');
// A tool copy leaves the belt; a companion that is out on a job stops the refund of that account until it is back.
await testOnly();base=save();next=structuredClone(base);next.account.craftedGatheringToolInstances=[{id:'gtool:1',itemId:'TEST_PICK'}];next.bank.stacks.push({itemId:'TEST_PICK',quantity:1,instanceId:'gtool:1'});next.account.unlockedCombatCompanionIds=['AWAY'];await record(base,next,'tool');
state=structuredClone(next);state.bank.stacks=base.bank.stacks;Object.assign(state.character,{equippedToolIds:{...state.character.equippedToolIds,MINING:'TEST_PICK'},equippedToolIdsByTier:{MINING:{1:'TEST_PICK'}},equippedToolInstanceIdsByTier:{MINING:{1:'gtool:1'}}});
back=await reverse(state);assert.ok(!/gtool:1|TEST_PICK/.test(JSON.stringify(back.state)));
state.account.companionAssignments=[{companionIds:['AWAY'],status:'active'}];await assert.rejects(reverse(state),/COMPANION_IS_AWAY/);
// A full bank and bag: the stack waits in the reward inbox.
await testOnly();base=put(save(),'COPPER_ORE',7);next=put(base,'COPPER_ORE',-7);await record(base,next,'spent');
state=structuredClone(next);state.bank.stacks=Array.from({length:state.bank.capacity},(_,i)=>({itemId:'BANK_'+i,quantity:1}));state.inventory.stacks=Array.from({length:state.inventory.capacity},(_,i)=>({itemId:'BAG_'+i,quantity:1}));
back=await reverse(state);assert.deepEqual(back.mail,[{itemId:'COPPER_ORE',quantity:7}]);assert.deepEqual(back.state,state);
// Receipts and what cannot be refunded.
await assert.rejects(record(base,next,'spent'),/RECEIPT_REUSED/);
const xp=structuredClone(base);xp.character.xp=(xp.character.xp??0)+5;await assert.rejects(record(base,xp,'xp'),/XP_NOT_REFUNDABLE/);
const skill=structuredClone(base);skill.skills[0].xp+=5;await assert.rejects(record(base,skill,'skill'),/XP_NOT_REFUNDABLE/);
const region=structuredClone(base);region.currentRegionId='X';await assert.rejects(record(base,region,'region'),/UNTRACKED_CHANGE/);
await assert.rejects(ledger.recordLiveModeTestSaveV1(db,{mode:'world_boss',runId:'e',accountId:uuid(2),receipt:'r',before:base,after:next}),/LIVE_MODE_TEST_CLOSED/,'not a tester');

// The World Boss's own reward delivery writes nothing the refund cannot undo.
const {applyWorldBossGrantV112}=require('../dist/online/backend/online/world-boss-runtime-live-v112.js');await testOnly();base=save();state=base;let delivered=0;
for(const grant of [{kind:'refund',itemId:'COPPER_ORE',quantity:1},{kind:'chest',loot:{gear:null,resources:[{itemId:'gold',quantity:40},{itemId:'bondstones',quantity:2},{itemId:'companion_essence',quantity:3},{itemId:'BOAR_HIDE',quantity:5}]}},
 {kind:'item',grant:{kind:'collectible',itemId:'WBS_HOLLOWROOT_EMOTE',quantity:1}},{kind:'item',grant:{kind:'collectible',itemId:'WBS_SUNSCAR_PET',quantity:1}},{kind:'item',grant:{kind:'bondstones',itemId:null,quantity:4}}]){
 const {state:s,gold:earned}=applyWorldBossGrantV112(state,grant,1);s.character.gold+=earned;await record(state,s,'grant'+delivered++);state=s;}
back=await reverse(state);assert.deepEqual(back.state.account.unlockedCosmeticPetIds??[],[]);assert.deepEqual(await holdings(back.state),await holdings(base));

// Random play: ordinary actions and test actions mixed; afterwards only the ordinary ones remain.
let seed=20261224;const random=n=>{seed=(Math.imul(seed,1103515245)+12345)>>>0;return Math.floor(seed/2**32*n);};
const items=['COPPER_ORE','BOAR_HIDE','MOSS_FIBER',GEM],pets=['PET_A','PET_B','PET_C'],change=(n)=>{const item=items[random(items.length)],q=random(30)-12||1,where=random(2)?'bank':'inventory',money=random(400)-150;
 return [s=>put(s,item,q,where),s=>gold(s,money),s=>gear(s,'g'+n,T1[random(1)+n%T1.length]),s=>number(s,'companionEssence',random(1)+5),s=>own(s,'unlockedCosmeticPetIds','P'+n),s=>own(s,'unlockedEmoteIds','E'+n)][random(6)];};
let sequences=0,recorded=0;
for(let run=0;run<60;run++){
 await testOnly();let real=put(put(save(),'TEMPERING_DUST',9),'COPPER_ORE',20),ordinary=structuredClone(real);const testGear=[];
 for(let step=0;step<14;step++){
  const kind=random(10);
  if(kind<4){const op=change(run*100+step),r=op(real),o=op(ordinary);if(r&&o){real=r;ordinary=o;}}
  else if(kind<8){const op=change(run*100+step),r=op(real);if(!r)continue;const made=(r.account.craftedGearInstances??[]).at(-1);if(made&&!(real.account.craftedGearInstances??[]).some(x=>x.id===made.id))testGear.push(made.id);await record(real,r,'r'+step,random(2)?'world_boss':'player_market');real=r;recorded++;}
  else if(kind===8){const to=real.otherCharacters[0].character.id;real=switchAccountCharacter(real,to,1000+step);ordinary=switchAccountCharacter(ordinary,to,1000+step);}
  else if(testGear.length){const id=testGear[random(testGear.length)];if(real.bank.stacks.some(s=>s.instanceId===id))real=wear(real,id);}
 }
 // Whatever a test gained can only be missing when it was used; ordinary actions here never use more than the ordinary save has.
 const result=await reverse(JSON.parse(JSON.stringify(real))),want=await holdings(ordinary),got=await holdings(result.state);
 for(const mail of result.mail)got['item '+mail.itemId]=(got['item '+mail.itemId]??0)+mail.quantity;
 if(result.lines.some(l=>Number(l.missing)>0))continue;
 assert.deepEqual(Object.fromEntries(Object.entries(got).sort()),want,'run '+run);assert.deepEqual(auditCraftedGearOwnership(result.state).problems,[]);
 assert.deepEqual(result.state.skills,ordinary.skills);assert.equal(result.state.character.xp,ordinary.character.xp);sequences++;
}
assert.ok(sequences>=45&&recorded>200,`${sequences} sequences, ${recorded} test actions`);

// ---------- The transaction around it ----------
await testOnly();base=put(save(),'COPPER_ORE',40);next=gold(put(base,'COPPER_ORE',-40),700);
await db.query('insert into public.online_game_states(account_id,character_id,state,revision) values($1,$2,$3::text::jsonb,7)',[account,ids[0],JSON.stringify(next)]);
await db.query('insert into public.character_wallets(character_id,gold) values($1,5700),($2,300)',ids);await record(base,next,'claim');
await db.query("select private.live_mode_test_note_v1('world_boss','event-1',$1,'claim','world_sigils',12)",[account]);
out=await rows('select * from private.live_mode_test_refund_preview_v1()');assert.ok(out.some(r=>r.item==='COPPER_ORE'&&Number(r.change)===40));assert.ok(out.some(r=>/no cleanup function/.test(r.note??'')));
assert.equal(await one('select revision::int from public.online_game_states where account_id=$1',[account]),7,'a preview changes nothing');
out=await rows('select * from private.live_mode_test_refund_v1()');assert.match(out.find(r=>r.what==='NOT DONE').note,/HAS_NO_CLEANUP/);assert.equal(await one('select revision::int from public.online_game_states where account_id=$1',[account]),7);
await db.exec("create table private.fake_sigils(account_id uuid,n int);create function private.live_mode_test_wipe_world_boss_v1(p uuid[]) returns jsonb language plpgsql set search_path='' as $$declare n int;begin delete from private.fake_sigils where account_id=any(p);get diagnostics n=row_count;return jsonb_build_object('sigils',n);end$$;"+
 "create function private.live_mode_test_wipe_player_market_v1(p uuid[]) returns jsonb language sql set search_path='' as $$select '{}'::jsonb$$");
await db.query('insert into private.fake_sigils values($1,12)',[account]);
await assert.rejects(rows("select private.live_mode_open_for_everyone_v1('world_boss')"),/TEST_NOT_REFUNDED/);
await assert.rejects(rows("update public.ops_remote_config set current_value='{\"mode\":\"all\"}' where config_key='feature.world_boss.live'"),/TEST_NOT_REFUNDED/,'also by hand');
await assert.rejects(db.exec(rollback),/TEST_NOT_REFUNDED/);await db.exec('rollback');
out=await rows("select * from private.live_mode_test_refund_v1('Bramster')");assert.ok(!out.some(r=>r.what==='NOT DONE'),JSON.stringify(out));
const after=(await rows('select s.state,s.revision::int,w.gold::int,c.gold::int cgold from public.online_game_states s join public.character_wallets w using(character_id) join public.characters c on c.id=s.character_id where s.account_id=$1',[account]))[0];
assert.deepEqual([after.revision,after.gold,after.cgold,after.state.character.gold],[8,5000,5000,5000]);assert.deepEqual(await holdings(after.state),await holdings(base));assert.equal(await one('select count(*)::int from private.fake_sigils'),0);
out=await rows('select * from private.live_mode_test_refund_v1()');assert.equal(await one('select revision::int from public.online_game_states where account_id=$1',[account]),8,'a second refund does nothing');
assert.deepEqual((await configured('world_boss')).accounts,[account],'still a tester');
// A new round after the refund; then the end of the test closes the mode, and an action that was still running fails.
await record(base,next,'claim-2');await db.query('update public.online_game_states set state=$2::text::jsonb where account_id=$1',[account,JSON.stringify(next)]);await db.query('update public.character_wallets set gold=5700 where character_id=$1',[ids[0]]);
out=await rows('select * from private.live_mode_test_finish_v1()');assert.ok(!out.some(r=>r.what==='NOT DONE'),JSON.stringify(out));
assert.equal(await one("select private.live_mode_allows_v1('world_boss',$1)",[account]),false);await assert.rejects(record(base,next,'late'),/LIVE_MODE_TEST_CLOSED/);
await assert.rejects(rows("select private.live_mode_open_for_everyone_v1('world_boss')"),/WAIT_ONE_MINUTE/);
await db.exec("update private.live_mode_testers_v1 set settled_at=settled_at-interval '2 minutes'");await rows("select private.live_mode_open_for_everyone_v1('world_boss')");
assert.equal(await one("select private.live_mode_allows_v1('world_boss',$1)",[uuid(9)]),true);
await record(base,xp,'released');assert.equal(await one("select count(*)::int from private.live_mode_test_ledger_v1 where receipt='released'"),0,'after release nothing is written and XP is normal');
await rows("select private.live_mode_open_for_testers_v1('player_market')");assert.equal(await one("select private.live_mode_allows_v1('player_market',$1)",[account]),true);
await rows("select private.live_mode_close_v1('all')");assert.equal(await one("select private.live_mode_allows_v1('world_boss',$1)",[account]),false);
// Gold gained by a character that is parked now comes off that character: save, wallet and character row.
await rows("select private.live_mode_open_for_testers_v1('player_market')");base=switchAccountCharacter(save(),ids[1],5);next=gold(base,250);await record(base,next,'second','player_market');
state=switchAccountCharacter(next,ids[0],6);await db.query('update public.online_game_states set state=$2::text::jsonb,character_id=$3 where account_id=$1',[account,JSON.stringify(state),ids[0]]);
await db.query('update public.character_wallets set gold=case when character_id=$1 then 5000 else 550 end',[ids[0]]);await db.exec('update public.characters set gold=550');
out=await rows("select * from private.live_mode_test_refund_v1('','','player_market')");assert.ok(!out.some(r=>r.what==='NOT DONE'),JSON.stringify(out));
assert.deepEqual(await rows('select w.gold::int w,c.gold::int c from public.character_wallets w join public.characters c on c.id=w.character_id where c.account_id=$1 order by c.id',[account]),[{w:5000,c:5000},{w:300,c:300}]);
assert.equal(await one("select (state#>>'{otherCharacters,0,character,gold}')::int from public.online_game_states where account_id=$1",[account]),300);
// Things carried from one test into another: refunding one mode alone would give them away for free, in either order.
await db.exec("create function private.live_mode_test_wipe_party_events_v1(p uuid[]) returns jsonb language sql set search_path='' as $$select '{}'::jsonb$$;delete from private.live_mode_test_ledger_v1;"+
 "delete from private.live_mode_testers_v1;delete from public.ops_remote_config where config_key like 'feature.%.live';");
await add(account);await rows("select private.live_mode_open_for_testers_v1('all')");
const chain=async()=>{await db.query("update public.online_game_states set state=jsonb_set(state,'{character,gold}','5000') where account_id=$1",[account]);await db.query('update public.character_wallets set gold=5000 where character_id=$1',[ids[0]]);
 const start=(await rows('select state from public.online_game_states where account_id=$1',[account]))[0].state;let at=start;
 for(const [mode,next] of [['world_boss',s=>gold(s,10000)],['player_market',s=>put(gold(s,-14000),'COPPER_ORE',100)],['party_events',s=>put(s,'COPPER_ORE',-100)]]){const after=next(at);await record(at,after,'chain-'+mode+Math.random(),mode);at=after;}
 await db.query('update public.online_game_states set state=$2::text::jsonb where account_id=$1',[account,JSON.stringify(at)]);await db.query('update public.character_wallets set gold=$2 where character_id=$1',[ids[0],at.character.gold]);return start;};
const stored=async()=>(await rows('select state from public.online_game_states where account_id=$1',[account]))[0].state;
let start=await chain();
for(const mode of ['world_boss','player_market']){const spent=await holdings(await stored());out=await rows('select * from private.live_mode_test_refund_v1($1,$2,$3)',['','',mode]);
 assert.match(out.find(r=>r.what==='NOT DONE')?.note??'',/^REFUND_TOGETHER/,mode);assert.deepEqual(await holdings(await stored()),spent,'nothing was changed');}
out=await rows('select * from private.live_mode_test_refund_v1()');assert.ok(!out.some(r=>r.what==='NOT DONE'||Number(r.not_returned)>0),JSON.stringify(out));assert.deepEqual(await holdings(await stored()),await holdings(start));
start=await chain();for(const mode of ['party_events','player_market','world_boss']){out=await rows('select * from private.live_mode_test_finish_v1($1)',[mode]);assert.ok(!out.some(r=>r.what==='NOT DONE'),mode+JSON.stringify(out));}
assert.deepEqual(await holdings(await stored()),await holdings(start),'the order that gives things back first needs no joint refund');
await rows("select private.live_mode_open_for_testers_v1('player_market')").catch(()=>{});await add(account,'','player_market');base=save();next=gold(base,250);
// An account can always be deleted, open entries included.
await rows("select private.live_mode_open_for_testers_v1('player_market')");await record(base,next,'open','player_market');
await db.query('delete from public.online_game_states where account_id=$1',[account]);await db.query('delete from public.party_members where account_id=$1',[account]);await db.query('delete from auth.users where id=$1',[account]);
assert.equal(await one('select count(*)::int from private.live_mode_test_ledger_v1'),0);
await db.exec(rollback);assert.equal(await one("select count(*)::int from pg_proc where proname like 'live\\_mode%' and proname not like '%wipe%'"),0);
await db.close();console.log(`live-mode-testers: ok (${sequences} random runs, ${recorded} test actions)`);
