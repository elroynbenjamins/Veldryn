/**
 * Party Events controller: one event played through the real server code.
 *
 * The database is a small in-memory stand-in that answers the service functions of migration
 * 20261224180000 (its SQL is covered by tests/party-events-live-service-disposable.mjs).
 * Everything else is the real thing: loadout freezing with custody checks, the planner, the
 * Day 8 finale resolver on the shared combat engine, and the reward application.
 */
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel,gatheringTotalXpAtLevel,totalXpAtLevel,skillLevelFromXp} from '../../../apps/mobile/src/core/progression';
import {EQ2_GEAR_ITEMS} from '../../../apps/mobile/src/content/equipment-v2-items';
import type {ClassId,GameState,GearSlot} from '../../../apps/mobile/src/core/types';
import {coopHandler} from '../coop';
import {GameplayError,type GameplayServices} from '../gameplay';
import {applyPartyEventReward,makePartyEventController,partyEventErrorStatus,type PartyEventRewardBundle} from '../party-events';
import {PARTY_SIGIL_SHOP_CATALOG_V1,PARTY_SIGIL_NAME_STYLES,partySigilsForReward} from '../../src/server/party/party-sigil-shop-v1';
import {PARTY_EVENT_BOSS_RULESET} from '../../src/server/party/weekly-party-boss-v2';
import {PARTY_EVENT_PIECES,partyEventPieceById} from '../../../apps/mobile/src/content/party-event-equipment';
import {EQUIPMENT_V2_CLASS_WEAPONS} from '../../../apps/mobile/src/content/equipment-v2-catalog';
import {RECIPES} from '../../../apps/mobile/src/content/skills';
import {MONSTERS} from '../../../apps/mobile/src/content/monsters';
import {companionMaterialUseLabels} from '../../../apps/mobile/src/core/resource-codex';
import {PARTY_EVENT_COMBAT_COMPANIONS,PARTY_EVENT_COMPANION_IDS} from '../../../apps/mobile/src/content/party-event-companions-v1';
import {PARTY_SIGIL_COMPANIONS_DISCOVERABLE,visibleCombatCompanions} from '../../../apps/mobile/src/content/combat-companions';
import {PARTY_SIGIL_COLLECTIBLES_DISCOVERABLE} from '../../../apps/mobile/src/content/party-event-collectibles-v1';
import {defaultLaunchPreviewFiltersV2,launchPreviewItemsV2} from '../../../apps/mobile/src/core/equipment-launch-preview-v2';
import {guildBossReferenceGearV1} from '../guild-boss-gear-v1';

const SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
function hero(classId:ClassId,index:number,level=30):GameState{
 const state=createCharacter(newGame(0),classId,'Hero '+'ABCDEFGHIJ'[index]);
 const character=state.character!;
 character.id='22222222-2222-4222-8222-00000000000'+index;
 character.xp=characterTotalXpAtLevel(level);character.level=level;character.gold=500;
 character.equipment=Object.fromEntries(SLOTS.flatMap(slot=>{
  const options=EQ2_GEAR_ITEMS.filter(item=>!item.id.startsWith('EQ2_PARTY_')&&item.slot===slot&&item.requiredLevel<=level
   &&(!item.classRestriction||item.classRestriction===classId)&&(!item.classRestrictions||item.classRestrictions.includes(classId)))
   .sort((a,b)=>b.equipmentTier-a.equipmentTier||a.id.localeCompare(b.id));
  return options.length?[[slot,options[0]!.id]]:[];
 })) as typeof character.equipment;
 return state;
}

async function run(){
 const accounts=['11111111-1111-4111-8111-000000000001','11111111-1111-4111-8111-000000000002','11111111-1111-4111-8111-000000000003'];
 const classes:ClassId[]=['IRONWARDEN','DAWNKEEPER','RAVAGER'];
 const eventId='33333333-3333-4333-8333-333333333333',week=Date.UTC(2026,10,9);
 let clock=week+3*86400000,released=true;
 const saves=new Map<string,{state:GameState;revision:number}>(accounts.map((id,i)=>[id,{state:hero(classes[i]!,i+1),revision:5}]));
 const loadouts=new Map<string,{hash:string;snapshot:unknown}>();
 let roster:string[]=[accounts[0]!],orders:Record<string,unknown>[]=[],result:Record<string,unknown>|null=null,event:Record<string,unknown>|null=null;
 const rewards=new Map<string,{status:string;bundle:PartyEventRewardBundle|null;choice:string|null}>();
 const wallets=new Map<string,number>();
 const calls:string[]=[];
 const realNow=Date.now;
 Date.now=()=>clock;
 const status=(accountId:string)=>({released,rankingsReleased:true,serverNow:new Date(clock).toISOString(),sigils:wallets.get(accountId)??0,
  cadence:{active:true,family:'broken_caravan'},party:{partyId:'p',isLeader:accountId===accounts[0],memberCount:3},
  event:event&&{...event,enrolled:roster.includes(accountId),status:result?'completed':'active',
   members:roster.map(id=>({accountId:id,name:'Hero',activityPoints:20,specialPoints:0,loadoutSaved:loadouts.has(id)})),
   supplyOrders:orders,finale:result&&{tiersCleared:result.tiersCleared,rewardBand:result.rewardBand},
   finaleDue:!result&&clock>=week+7*86400000+3600000,
   reward:rewards.has(accountId)?{status:rewards.get(accountId)!.status,bundle:rewards.get(accountId)!.bundle}:null}});
 const services:GameplayServices={
  authenticate:async token=>accounts[Number(token)]??null,
  randomId:()=>'id',randomRoll:()=>.42,
  rpc:async <T>(name:string,args:Record<string,unknown>):Promise<T>=>{
   calls.push(name);
   const account=String(args.p_account_id??'');
   switch(name){
    case 'party_event_status_server_v1':return status(account) as T;
    case 'party_event_planning_server_v1':
     if(account!==accounts[0])throw new GameplayError('PARTY_EVENT_LEADER_REQUIRED');
     return {partyId:'44444444-4444-4444-8444-444444444444',participants:accounts.map(accountId=>({accountId,levels:{woodcutting:20,mining:20,herbalism:20}}))} as T;
    case 'party_event_start_server_v1':
     orders=(args.p_orders as Record<string,unknown>[]).map((order,i)=>({...order,orderId:'o'+i,targetQuantity:order.quantity,donatedQuantity:0}));
     event={eventId,startsAt:new Date(week).toISOString(),endsAt:new Date(week+7*86400000).toISOString(),family:'broken_caravan',
      difficulty:args.p_difficulty,seed:args.p_seed,stage:1,eventPoints:0,targetPoints:135,memberCount:3};
     return {alreadyCreated:false,eventId} as T;
    case 'party_event_enroll_server_v1':roster=[...new Set([...roster,account])];return {eventId} as T;
    case 'party_event_loadout_source_server_v1':
     if(!roster.includes(account))throw new GameplayError('PARTY_EVENT_MEMBER_NOT_ENROLLED');
     return {...saves.get(account)!,characterId:saves.get(account)!.state.character!.id,
      ownedCharacterIds:[saves.get(account)!.state.character!.id,...(saves.get(account)!.state.otherCharacters??[]).map(row=>row.character.id)],
      snapshot:loadouts.get(account)?.snapshot??null,savedHash:loadouts.get(account)?.hash??null,locked:false,currentMember:true,startsAt:event!.startsAt,endsAt:event!.endsAt} as T;
    case 'party_event_formation_status_server_v1':return {formationAvailable:false,strategy:null} as T;
    case 'party_event_lineup_server_v2':
     return {members:roster.map(accountId=>({accountId,snapshot:loadouts.get(accountId)?.snapshot??null})),locked:false} as T;
    case 'party_event_loadout_save_server_v2':
     assert.match(String(args.p_snapshot_hash),/^[a-f0-9]{64}$/);
     const old=loadouts.get(account)?.snapshot as Record<string,unknown>|undefined,next=args.p_snapshot as Record<string,unknown>;
     const same=(row:Record<string,unknown>)=>{const {savedAtMs,snapshotHash,...rest}=row;return JSON.stringify(rest);};
     if(old&&same(old)===same(next))return {changed:false} as T;
     loadouts.set(account,{hash:String(args.p_snapshot_hash),snapshot:JSON.parse(JSON.stringify(args.p_snapshot))});return {changed:true} as T;
    case 'party_event_finale_lock_server_v3':
     return {roster:[...loadouts.values()].map(row=>row.snapshot),orders:orders.map(order=>({...order,donatedQuantity:order.targetQuantity})),
      family:'broken_caravan',difficulty:event!.difficulty,seed:event!.seed,startsAt:event!.startsAt,endsAt:event!.endsAt,serverNow:new Date(clock).toISOString(),lineupAttempt:0} as T;
    case 'party_event_finale_record_server_v3':{
     const stored=JSON.parse(JSON.stringify(args.p_result)) as Record<string,unknown>;
     assert.ok(JSON.stringify(stored).length<131072,'a finale result fits the result row');
     result=stored;for(const id of roster)rewards.set(id,{status:'pending',bundle:null,choice:null});return {alreadyRecorded:false} as T;}
    case 'party_event_reward_quote_server_v1':{
     const reward=rewards.get(account);if(!reward)throw new GameplayError('PARTY_EVENT_REWARD_NOT_ELIGIBLE');
     const band=Number(result!.rewardBand);
     reward.bundle??={version:'party-event-rewards-v2',kind:args.p_choice as 'warrior',performanceBand:band,personalPoints:20,gold:Math.round((1250+band*450)*1.2),
      combatXp:args.p_choice==='warrior'?2000:0,skillXp:args.p_choice==='artisan'?2500:0,companionEssence:0,
      bondstones:0,partyRenown:12,materials:{}};
     return {status:reward.status,bundle:reward.bundle,sigils:partySigilsForReward({band,difficulty:'veteran',participationOnly:false}),...saves.get(account)!} as T;}
    case 'party_event_reward_commit_server_v1':{
     const save=saves.get(account)!,reward=rewards.get(account)!;
     if(save.revision!==args.p_expected_revision)throw new GameplayError('stale_state');
     const next=args.p_state as GameState;
     assert.equal(next.character!.gold,save.state.character!.gold+reward.bundle!.gold,'the database would accept this gold delta');
     saves.set(account,{state:next,revision:save.revision+1});reward.status='granted';
     const sigils=partySigilsForReward({band:Number(result!.rewardBand),difficulty:'veteran',participationOnly:false});
     wallets.set(account,(wallets.get(account)??0)+sigils);
     return {status:'claimed',bundle:reward.bundle,sigilsGranted:sigils,sigils:wallets.get(account)} as T;}
    case 'party_sigil_shop_snapshot_server_v1':
     return {sigils:wallets.get(account)??0,lifetimeSigils:wallets.get(account)??0,shopEnabled:true,highestCharacterLevel:30,ownedOfferIds:[],ownedNameStyleIds:[],
      offers:[{offerId:'psigil_gear_chest_t2',price:90,enabled:true},{offerId:'psigil_retired_offer',price:1,enabled:true}]} as T;
    case 'party_sigil_shop_purchase_server_v1':
     assert.equal(args.p_roll,.42,'the chest roll is drawn on the server');
     return {status:'purchased',offerId:args.p_offer_id,rewardId:'EQ2_PARTY_WEAPON_T2_RAVAGER',sigils:1} as T;
    case 'party_event_path_vote_server_v1':return {voted:true,day:args.p_day,slot:args.p_slot} as T;
    default:throw new Error('unexpected rpc '+name);
   }
  },
 } as GameplayServices;
 const handler=coopHandler(services);
 const call=async(who:number|null,method:string,path:string,body?:unknown)=>{
  const response=await handler(new Request('https://x.test/functions/v1/coop'+path,{method,
   headers:who===null?{}:{authorization:'Bearer '+who},...(body===undefined?{}:{body:JSON.stringify(body)})}));
  return {status:response.status,body:await response.json() as Record<string,any>};
 };
 try{
  // --- Access -------------------------------------------------------------------------------------
  assert.equal((await call(null,'GET','/coop/party-event')).status,401);
  released=false;
  const dark=await call(0,'GET','/coop/party-event');
  assert.equal(dark.status,200);assert.equal(dark.body.released,false);assert.deepEqual(calls,['party_event_status_server_v1'],'a dark feature reads status and nothing else');
  released=true;

  // --- The leader starts the event; supply orders are planned on the server -------------------------
  const denied=await call(1,'POST','/coop/party-event/start',{difficulty:'veteran'});
  assert.equal(denied.status,403);assert.equal(denied.body.error,'party_event_leader_required');
  assert.equal((await call(0,'POST','/coop/party-event/start',{difficulty:'mythic'})).status,400);
  assert.equal((await call(0,'POST','/coop/party-event/start',{difficulty:'veteran',seed:1})).status,400,'a client cannot pick the seed');
  const started=await call(0,'POST','/coop/party-event/start',{difficulty:'veteran'});
  assert.equal(started.status,200);assert.equal(started.body.eventId,eventId);
  assert.ok(orders.length>=6&&orders.length<=8&&orders.every(order=>Number(order.quantity)>=100&&[1,2,3].includes(Number(order.stage))),'real supply orders were planned');
  assert.equal(event!.seed,Math.floor(.42*2147483647));

  // --- Members join; opening the screen saves a missing finale loadout exactly once ----------------
  assert.equal((await call(1,'POST','/coop/party-event/enroll',{eventId:'not-a-uuid'})).status,400);
  for(const who of [1,2])assert.equal((await call(who,'POST','/coop/party-event/enroll',{eventId})).status,200);
  for(const who of [0,1,2]){
   const view=await call(who,'GET','/coop/party-event');
   assert.equal(view.status,200);assert.equal(view.body.loadoutSaved,true);assert.equal(view.body.loadoutError,undefined);
   assert.ok(view.body.event.members.find((m:any)=>m.accountId===accounts[who]).loadoutSaved);
  }
  assert.equal(loadouts.size,3);
  const before=calls.filter(name=>name==='party_event_loadout_save_server_v2').length;
  await call(0,'GET','/coop/party-event');
  assert.equal(calls.filter(name=>name==='party_event_loadout_save_server_v2').length,before,'a saved loadout is not re-saved on every read');
  assert.deepEqual((await call(0,'POST','/coop/party-event/loadout',{})).body,{changed:false});
  saves.get(accounts[0]!)!.state.character!.equipment.ring=undefined;saves.get(accounts[0]!)!.revision++;
  assert.deepEqual((await call(0,'POST','/coop/party-event/loadout',{})).body,{changed:true},'changing gear re-freezes the loadout on request');

  // --- Donations and path votes are passed through with validated shapes ---------------------------
  assert.equal((await call(1,'POST','/coop/party-event/donate',{orderId:eventId,quantity:0,requestId:'request-0001'})).status,400);
  assert.equal((await call(1,'POST','/coop/party-event/vote',{voteId:eventId,choice:'storm_the_camp'})).status,404,'the stage votes are gone');
  assert.deepEqual((await call(1,'POST','/coop/party-event/path',{eventId,day:2,slot:3})).body,{voted:true,day:2,slot:3},'a path vote reaches the database');
  assert.equal((await call(1,'POST','/coop/party-event/path',{eventId,day:7,slot:1})).status,400,'the seventh day has no fork');
  assert.equal((await call(1,'POST','/coop/party-event/path',{eventId,day:1,slot:4})).status,400);
  assert.equal((await call(1,'POST','/coop/party-event/path',{eventId:'nope',day:1,slot:1})).status,400);
  assert.equal((await call(1,'POST','/coop/party-event/reward',{eventId,choice:'everything'})).status,400);

  // --- Day 8: the first member to look resolves the finale on the real combat engine ----------------
  clock=week+7*86400000+2*3600000;
  const finale=await call(2,'GET','/coop/party-event');
  assert.equal(finale.body.finaleResolved,true,String(finale.body.finaleError));
  const fought=result as unknown as Record<string,unknown>;
  assert.equal(fought.ruleset,PARTY_EVENT_BOSS_RULESET);
  assert.ok(Number(fought.tiersCleared)>=1&&Number(fought.tiersCleared)<=12,'a level-30 trio in ordinary gear clears at least one Veteran tier');
  assert.equal((fought.contributions as unknown[]).length,3);assert.equal(finale.body.event.status,'completed');
  const lockCalls=calls.filter(name=>name==='party_event_finale_lock_server_v3').length;
  await call(0,'GET','/coop/party-event');
  assert.equal(calls.filter(name=>name==='party_event_finale_lock_server_v3').length,lockCalls,'a resolved finale is not run again');

  // --- Rewards: applied by game rules, written at the quoted revision, paid once --------------------
  const warriorBefore=JSON.parse(JSON.stringify(saves.get(accounts[0]!)!.state)) as GameState;
  const warrior=await call(0,'POST','/coop/party-event/reward',{eventId,choice:'warrior'});
  assert.equal(warrior.status,200);assert.equal(warrior.body.status,'claimed');
  const warriorAfter=saves.get(accounts[0]!)!.state;
  assert.equal(warriorAfter.character!.gold,warriorBefore.character!.gold+rewards.get(accounts[0]!)!.bundle!.gold);
  const classXp=(state:GameState)=>(state.character!.classSkills??[]).reduce((sum,skill)=>sum+skill.xp,0);
  assert.ok(classXp(warriorAfter)>classXp(warriorBefore),'combat XP goes to the class skills');
  assert.deepEqual(warriorAfter.inventory,warriorBefore.inventory,'a reward is Gold and XP: nothing lands in the bag');
  assert.equal((warriorAfter.account as {partyRenown?:number}).partyRenown,12);
  assert.equal(warrior.body.sigils,warrior.body.sigilsGranted);
  const replay=await call(0,'POST','/coop/party-event/reward',{eventId,choice:'warrior'});
  assert.equal(replay.body.status,'already_claimed');assert.equal(wallets.get(accounts[0]!),warrior.body.sigilsGranted,'a replay pays nothing');
  assert.equal((await call(1,'POST','/coop/party-event/reward',{eventId,choice:'artisan'})).body.error,'profession_target_required');
  const artisan=await call(1,'POST','/coop/party-event/reward',{eventId,choice:'artisan',professionSkill:'mining'});
  assert.equal(artisan.body.status,'claimed');
  assert.equal(saves.get(accounts[1]!)!.state.skills.find(skill=>skill.skillId==='mining')!.xp,2500);
  saves.get(accounts[2]!)!.revision++;
  const stale=saves.get(accounts[2]!)!;
  const original=services.rpc;
  services.rpc=(async(name:string,args:Record<string,unknown>)=>name==='party_event_reward_commit_server_v1'
   ?original(name,{...args,p_expected_revision:Number(args.p_expected_revision)-1}):original(name,args)) as typeof services.rpc;
  const conflict=await makePartyEventController(services).claim(accounts[2]!,eventId,'companion',undefined).catch(error=>error as Error);
  assert.ok(conflict instanceof GameplayError&&conflict.message==='stale_state');assert.equal(partyEventErrorStatus('stale_state'),409);
  assert.equal(saves.get(accounts[2]!),stale,'a stale claim writes nothing');
  services.rpc=original;

  // --- Reward application edge cases ----------------------------------------------------------------
  const base=hero('HEXWEAVER',9),bundle:PartyEventRewardBundle={version:'v',kind:'warrior',performanceBand:1,personalPoints:20,gold:10,combatXp:0,skillXp:0,
   companionEssence:0,bondstones:0,partyRenown:10,materials:{}};
  const full={...base,inventory:{...base.inventory,stacks:Array.from({length:base.inventory.capacity},(_,i)=>({itemId:'FILLER_'+i,quantity:1}))}} as GameState;
  const paid=applyPartyEventReward(full,bundle);
  assert.equal(paid.character!.gold,510);assert.equal(paid.inventory,full.inventory,'a full bag never blocks a reward: it holds no items');
  assert.equal(paid.account.companionEssence,base.account.companionEssence);assert.equal(paid.account.bondstones,base.account.bondstones);
  for(const extra of [{materials:{GEM_DUST:3}},{bondstones:1},{companionEssence:7}])
   assert.throws(()=>applyPartyEventReward(base,{...bundle,...extra}),/party_event_reward_invalid/,'Gem Dust, Bondstones and Companion Essence are never paid');
  assert.equal(base.character!.gold,500,'the input save is not mutated');
  assert.throws(()=>applyPartyEventReward(base,{...bundle,materials:{CROWN_JEWELS:1}}),/party_event_reward_invalid/);
  assert.throws(()=>applyPartyEventReward(base,{...bundle,gold:-5}),/party_event_reward_invalid/);
  assert.throws(()=>applyPartyEventReward(base,bundle,'mining'),/profession_target_unexpected/);
  // Reward application must honor each gathering curve without confiscating legacy XP.
  const gatheringBundle={...bundle,kind:'artisan' as const,skillXp:2500};
  for(const id of ['mining','woodcutting','fishing','herbalism'] as const){
   const cap=gatheringTotalXpAtLevel(100),earned=gatheringTotalXpAtLevel(80);
   assert.ok(earned>totalXpAtLevel(100));
   for(const before of [earned,cap-1,cap+37]){
    const target={...base,skills:base.skills.map(skill=>skill.skillId===id?{...skill,xp:before,level:skillLevelFromXp(id,before)}:skill)};
    const result=applyPartyEventReward(target,gatheringBundle,id);
    const expected=before+Math.min(2500,Math.max(0,cap-before));
    assert.equal(result.skills.find(skill=>skill.skillId===id)!.xp,expected);
    assert.equal(result.skills.find(skill=>skill.skillId===id)!.level,skillLevelFromXp(id,expected));
    assert.equal(result.character!.gold,510,'other reward components still granted at cap');
   }
  }

  // --- Rankings and the Sigil shop ------------------------------------------------------------------
  assert.equal((await call(0,'GET','/coop/party-event/rankings?metric=gold')).status,400);
  const shop=await call(0,'GET','/coop/party-event/shop');
  assert.equal(shop.body.offers.length,PARTY_SIGIL_SHOP_CATALOG_V1.length,'an offer this build does not know is ignored');
  assert.deepEqual(shop.body.offers[0],{offerId:'psigil_gear_chest_t2',price:90,available:true},'the database price wins');
  assert.equal(shop.body.offers[1].available,false,'an offer the database has not released is locked');
  assert.equal(shop.body.highestCharacterLevel,30,'the shop says which chest tiers the account can wear');
  assert.equal((await call(0,'POST','/coop/party-event/shop',{offerId:'psigil_free_everything',requestId:'request-0001'})).status,400);
  assert.equal((await call(0,'POST','/coop/party-event/shop',{offerId:'psigil_gear_chest_t2',requestId:'request-0001'})).body.status,'purchased');
  assert.equal((await call(0,'DELETE','/coop/party-event/shop')).status,405);

  // --- The database seed matches this build ---------------------------------------------------------
  const sql=readFileSync(join(__dirname,'../../../../../supabase/migrations/20261224180000_party_events_live_service_v1.sql'),'utf8');
  for(const offer of PARTY_SIGIL_SHOP_CATALOG_V1){
   const row=sql.match(new RegExp("\\('"+offer.id+"','((?:[^']|'')+)',(\\d+),'(\\w+)',(null|'\\w+'),(null|'[^']+'),(null|\\d),(true|false),"+(offer.grant.kind==='gear_chest'?'false':'true')+"\\)"));
   assert.ok(row,'seed row for '+offer.id);
   assert.equal(row![1]!.replace(/''/g,"'"),offer.name);assert.equal(Number(row![2]),offer.sigils,offer.id+' price');assert.equal(row![3],offer.grant.kind);
   assert.equal(row![7]==='true',offer.permanent===true);
   if(offer.grant.kind==='gear_chest')assert.equal(Number(row![6]),offer.grant.tier);
   else assert.equal(row![5],"'"+(offer.grant.kind==='profile_collectible'?offer.grant.rewardId:offer.grant.kind==='name_style'?offer.grant.styleId:offer.grant.companionId)+"'");
  }
  for(const style of PARTY_SIGIL_NAME_STYLES)
   assert.ok(sql.includes("('"+style.id+"','"+style.name+"','"+(style.colors.length>1?'gradient':'solid')+"',array["+style.colors.map(c=>"'"+c+"'").join(',')+"],'"+style.animation+"')"),'name style seed '+style.id);
  assert.ok(PARTY_SIGIL_NAME_STYLES.every(style=>style.colors.length<=3),'the name style table allows at most three gradient colours');
  for(const tier of [2,3,4,5] as const){
   const pieces=PARTY_EVENT_PIECES.filter(piece=>piece.tier===tier);
   assert.ok(pieces.length>0&&PARTY_SIGIL_SHOP_CATALOG_V1.some(offer=>offer.grant.kind==='gear_chest'&&offer.grant.tier===tier),'a chest for every gear tier '+tier);
   for(const piece of pieces){
    assert.ok(EQ2_GEAR_ITEMS.some(item=>item.id===piece.id),'the server knows '+piece.id);
    const suffix=piece.kind==='weapon'?piece.classId!:piece.setKey!.toUpperCase();
    assert.ok(sql.includes("'"+suffix+"'"),'the chest pool covers '+piece.id);
   }
  }
  // --- Hidden from ordinary play ---------------------------------------------------------------------
  // The gear, pets and companion exist in every build, but only the Sigil shop hands them out.
  for(const piece of PARTY_EVENT_PIECES){
   assert.ok(!RECIPES.some(recipe=>recipe.output.itemId===piece.id||recipe.inputs.some(input=>input.itemId===piece.id)),'no recipe knows '+piece.id);
   assert.ok(!MONSTERS.some(monster=>monster.drops.some(drop=>drop.itemId===piece.id)),'no monster drops '+piece.id);
  }
  for(const acquisition of ['craft','dungeon'] as const)
   assert.ok(!launchPreviewItemsV2({...defaultLaunchPreviewFiltersV2,classScope:'all',acquisition},undefined).some(piece=>partyEventPieceById(piece.id)),'the Workshop does not list it ('+acquisition+')');
  for(const {classId} of EQUIPMENT_V2_CLASS_WEAPONS)for(const level of [1,12,26,40,56,60])
   assert.ok(!Object.values(guildBossReferenceGearV1(classId,level)).some(id=>partyEventPieceById(id!)),'it does not raise the Guild boss bar: '+classId+' '+level);
  const fresh={account:{unlockedCombatCompanionIds:[] as string[]}};
  for(const def of PARTY_EVENT_COMBAT_COMPANIONS)for(const id of [def.ascensionMaterialId,...(def.ascensionMaterialCosts??[]).map(cost=>cost.itemId)])
   assert.ok(!companionMaterialUseLabels(id!).some(use=>use.includes(def.name)),'the info on '+id+' does not name the companion');
  assert.ok(!visibleCombatCompanions(fresh.account as never).some(def=>PARTY_EVENT_COMPANION_IDS.has(def.id)),'the roster does not show the companion');
  assert.ok(PARTY_SIGIL_COLLECTIBLES_DISCOVERABLE===false&&PARTY_SIGIL_COMPANIONS_DISCOVERABLE===false,'pets, frames, scenes and the companion show only to their owner until the release');
  for(const [band,difficulty,only,expected] of [[1,'standard',false,60],[3,'heroic',false,135],[6,'heroic',false,216],[3,'heroic',true,30],[6,'veteran',true,41]] as const)
   assert.equal(partySigilsForReward({band,difficulty,participationOnly:only}),expected);
  assert.ok(sql.includes('case when p_participation_only then 10+4*p_band else 40+20*p_band end')&&sql.includes("when 'veteran' then 1.2 when 'heroic' then 1.35"),'the SQL Sigil formula is the same one');
  console.log('PASS: party events controller (start, loadouts, finale, rewards, rankings, Sigil shop, seed parity)');
 }finally{Date.now=realNow;}
}
run().catch(error=>{console.error(error);process.exit(1);});
