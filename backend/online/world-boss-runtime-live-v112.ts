/**
 * World Boss V112 — the live runtime: the season service on Postgres, wired
 * to the account save.
 *
 *   const runtime=createWorldBossLiveRuntimeV112({pg,chestSecret});
 *   const reply=await runtime.handle({accountId: <verified session>},body);
 *
 * Everything a player owns lives in `public.online_game_states`. This module
 * is the only place World Boss touches it:
 *   - the party (every character, each with its own companion) is read from it;
 *   - the one tonic of an attempt is taken from it when the attempt is reserved;
 *   - a War Supplies bundle is taken from it when donated to the War Camp;
 *   - chest loot and World Sigil purchases are put into it, each exactly once.
 * Every write happens inside the command's own transaction and bumps the save
 * revision, so a concurrent gameplay command retries instead of overwriting.
 */
import {readWorldBossPublicBoardV114} from '../src/server/combat/v2/world-boss-public-rankings-v114';
import {itemDef} from '../../apps/mobile/src/content/items';
import {unlockCollectible} from '../../apps/mobile/src/core/collectibles';
import type {GameState,ItemStack} from '../../apps/mobile/src/core/types';
import {grantWorldBossGearInstance,type WorldBossChestGearReceipt} from '../../apps/mobile/src/core/world-boss-gathering-gear';
import {WORLD_BOSS_ROLE_BENCHMARKS_V108} from '../src/server/combat/v2/world-boss-balance-v108';
import {WORLD_SIGIL_EMOTE_IDS_V108} from '../src/server/combat/v2/world-boss-sigil-shop-v108';
import {WORLD_BOSS_TEST_OVER_V112,createWorldBossRuntimeV110,type WorldBossRuntimeV110} from '../src/server/combat/v2/world-boss-runtime-v110';
import type {WorldBossCampLevelsV109,WorldBossCampTrackV109,WorldBossGrantV109} from '../src/server/combat/v2/world-boss-service-v109';
import type {WorldBossDeliveryPortV112,WorldBossEnterPortV112,WorldBossPgV110,WorldBossSqlV110,WorldBossSuppliesPortV110} from '../src/server/combat/v2/world-boss-store-pg-v110';
import {createWorldBossLiveRosterSourceV112,loadWorldBossSaveV112,spendWorldBossTonicPortV112,reserveWorldBossPersonalPortV113,worldBossPartyIdsV112,
 worldBossBusyCharacterIdsV112,worldBossPreparationV112,writeWorldBossSaveV112} from './world-boss-live-v112';
import {WORLD_BOSS_V27_RECIPES} from './world-boss-war-camp-service-v27';

const fail=(code:string):never=>{throw Error('world_boss_v112_'+code);};
type BossId='hollowroot'|'sunscar'|'frostmarch';
const TRACKS:readonly WorldBossCampTrackV109[]=['fortifications','fieldProvisions','siegecraft'];

// ---------- War Supplies ----------
/** The recipe tier a boss's War Camp asks for: materials of the boss's own region band. */
export const WORLD_BOSS_SUPPLY_TIER_V112:Readonly<Record<BossId,1|2|3|4>>={hollowroot:2,sunscar:3,frostmarch:4};
export interface WorldBossSupplyBundleV112{readonly track:WorldBossCampTrackV109;
 readonly materials:readonly {itemId:string;name:string;quantity:number;held:number}[];readonly affordable:boolean;}
const everyStack=(state:GameState):ItemStack[][]=>[state.inventory?.stacks??[],...(state.otherCharacters??[]).map(e=>e?.inventory?.stacks??[]),state.bank?.stacks??[]];
// Only plain stacks are spendable: a stack that is a unique physical copy is never taken as a material.
const plain=(s:ItemStack|undefined,itemId:string)=>!!s&&s.itemId===itemId&&!s.instanceId&&Number.isSafeInteger(s.quantity)&&s.quantity>0;
const held=(state:GameState,itemId:string)=>everyStack(state).reduce((n,stacks)=>n+stacks.reduce((m,s)=>m+(plain(s,itemId)?s.quantity:0),0),0);
export function worldBossSupplyBundlesV112(state:GameState,bossId:BossId):WorldBossSupplyBundleV112[]{
 const tier=WORLD_BOSS_SUPPLY_TIER_V112[bossId]??fail('unknown_boss');
 return TRACKS.map(track=>{
  const recipe=WORLD_BOSS_V27_RECIPES.find(r=>r.tier===tier&&r.track===track)??fail('unknown_supply_recipe');
  const materials=recipe.materials.map(m=>({itemId:m.itemId,name:itemDef(m.itemId).name,quantity:m.quantity,held:held(state,m.itemId)}));
  return {track,materials,affordable:materials.every(m=>m.held>=m.quantity)};
 });
}
/** Take one bundle: bags first (active character, then the others), then the bank. */
export function spendWorldBossSuppliesV112(state:GameState,bossId:BossId,track:WorldBossCampTrackV109):GameState{
 const bundle=worldBossSupplyBundlesV112(state,bossId).find(b=>b.track===track)??fail('unknown_supply_recipe');
 if(!bundle.affordable)return fail('supplies_missing');
 const next=structuredClone(state);
 for(const material of bundle.materials){
  let owed=material.quantity;
  for(const stacks of everyStack(next)){
   for(let i=stacks.length-1;i>=0&&owed>0;i--){
    if(!plain(stacks[i],material.itemId))continue;
    const take=Math.min(owed,stacks[i].quantity);owed-=take;
    if(take===stacks[i].quantity)stacks.splice(i,1);else stacks[i]={...stacks[i],quantity:stacks[i].quantity-take};
   }
   if(owed===0)break;
  }
  if(owed!==0)return fail('supplies_missing');
 }
 return next;
}
const campLevel=(bundles:number,goals:{tier1At:number;tier2At:number})=>bundles>=goals.tier2At?2:bundles>=goals.tier1At?1:0;
export const worldBossSuppliesPortV112:WorldBossSuppliesPortV110=async({sql,eventId,accountId,track})=>{
 if(!TRACKS.includes(track))return fail('unknown_supply_recipe');
 const ev=await sql.query<{boss_id:BossId}>('select boss_id from world_boss_v110.events where event_id=$1',[eventId]);
 if(ev.rows.length!==1)return fail('no_event');
 const loaded=await loadWorldBossSaveV112(sql,accountId,true);
 await writeWorldBossSaveV112(sql,accountId,loaded,spendWorldBossSuppliesV112(loaded.state,ev.rows[0].boss_id,track),{eventId,what:'supplies'});
 // The row stays locked from this update to the end of the transaction, so the tier is computed on a stable count.
 const counted=await sql.query<{camp_bundles:unknown;camp_goals:unknown}>('update world_boss_v110.events set camp_bundles=jsonb_set(camp_bundles,array[$2::text],'+
  'to_jsonb(coalesce((camp_bundles->>$2)::int,0)+1)) where event_id=$1 returning camp_bundles,camp_goals',[eventId,track]);
 const json=<T>(v:unknown)=>(typeof v==='string'?JSON.parse(v):v) as T;
 const bundles=json<Record<string,number>>(counted.rows[0].camp_bundles),goals=json<{tier1At:number;tier2At:number}>(counted.rows[0].camp_goals);
 if(!Number.isSafeInteger(goals?.tier1At)||!Number.isSafeInteger(goals?.tier2At)||goals.tier1At<1||goals.tier2At<=goals.tier1At)return fail('invalid_camp_goals');
 const levels=Object.fromEntries(TRACKS.map(t=>[t,campLevel(bundles[t]??0,goals)])) as unknown as WorldBossCampLevelsV109;
 await sql.query('update world_boss_v110.events set camp_levels=$2::text::jsonb where event_id=$1',[eventId,JSON.stringify(levels)]);
 return levels;
};

// ---------- Reward delivery ----------
/** Chest resource ids that are account currencies rather than bank items. */
const RESOURCE_ITEM:Readonly<Record<string,string>>={gem_dust:'GEM_DUST',tempering_dust:'TEMPERING_DUST'};
function bank(state:GameState,stack:ItemStack):void{
 const stacks=state.bank.stacks;
 if(stack.instanceId){if(!everyStack(state).some(list=>list.some(s=>s?.instanceId===stack.instanceId)))stacks.push(stack);return;}
 const i=stacks.findIndex(s=>plain(s,stack.itemId));
 if(i>=0)stacks[i]={...stacks[i],quantity:stacks[i].quantity+stack.quantity};else stacks.push(stack);
}
const whole=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0&&n<=1e9;
/**
 * One reward applied to a save. Returns the new save and the gold to add to
 * the active character's wallet (gold is kept in `character_wallets`).
 * Items go to the shared bank: it belongs to every character of the account.
 */
export function applyWorldBossGrantV112(state:GameState,grant:WorldBossGrantV109,nowMs=Date.now()):{state:GameState;gold:number}{
 let next=structuredClone(state),gold=0;
 next.bank??={stacks:[],capacity:0};next.bank.stacks??=[];
 const add=(key:'companionEssence'|'bondstones',n:number)=>{next.account={...next.account,[key]:(next.account[key]??0)+n};};
 const resource=(itemId:string,quantity:number)=>{
  if(!whole(quantity))return fail('invalid_grant');
  if(itemId==='gold')gold+=quantity;
  else if(itemId==='companion_essence')add('companionEssence',quantity);
  else if(itemId==='bondstones')add('bondstones',quantity);
  else{const id=RESOURCE_ITEM[itemId]??itemId;if(itemDef(id).id!==id)return fail('unknown_grant_item');bank(next,{itemId:id,quantity});}
 };
 if(grant.kind==='refund'){
  // A tonic handed back goes to the shared bank, where the next attempt finds it.
  if(!whole(grant.quantity)||grant.quantity<1)return fail('invalid_grant');
  resource(grant.itemId,grant.quantity);
 }else if(grant.kind==='chest'){
  for(const r of grant.loot.resources)resource(r.itemId,r.quantity);
  // A gathering piece is an exact-copy equipment record plus its physical copy in the shared bank.
  const gear=grant.loot.gear as unknown as WorldBossChestGearReceipt|null;
  if(gear)next=grantWorldBossGearInstance(next,gear,'bank',nowMs);
 }else{
  const g=grant.grant;
  if(g.kind==='collectible'){
   // Emotes are not bonus collectibles: they are owned through the account's chat emote list.
   if(/^WBS_[A-Z]+_EMOTE$/.test(g.itemId)){
    const emoteId=WORLD_SIGIL_EMOTE_IDS_V108[g.itemId]??fail('unknown_grant_item');
    const owned=next.account.unlockedEmoteIds??[];
    if(!owned.includes(emoteId))next.account={...next.account,unlockedEmoteIds:[...owned,emoteId]};
   }else next=unlockCollectible(next,g.itemId);
  }else if(g.kind==='item')resource(g.itemId??fail('unknown_grant_item'),g.quantity);
  else resource(g.kind,g.quantity);
 }
 return {state:next,gold};
}
export const deliverWorldBossGrantPortV112:WorldBossDeliveryPortV112=async({sql,accountId,eventId,grant})=>{
 let loaded=await loadWorldBossSaveV112(sql,accountId,true);
 const applied=applyWorldBossGrantV112(loaded.state,grant);
 if(applied.gold>0){
  const wallet=await sql.query<{gold:string|number}>('insert into public.character_wallets(character_id,gold) select character_id,$2::bigint from public.online_game_states '+
   'where account_id=$1::uuid and character_id is not null on conflict(character_id) do update set gold=public.character_wallets.gold+excluded.gold,updated_at=clock_timestamp() returning gold::text as gold',
   [accountId,applied.gold]);
  if(wallet.rows.length!==1)return fail('character_required');
  const gold=Number(wallet.rows[0].gold);
  // The Market and the Party Event reward refuse an account whose character row shows other Gold.
  await sql.query('update public.characters c set gold=$2::bigint,updated_at=clock_timestamp() from public.online_game_states g '+
   'where g.account_id=$1::uuid and c.id=g.character_id and c.account_id=g.account_id',[accountId,gold]);
  applied.state.character!.gold=gold;
  loaded={...loaded,state:{...loaded.state,character:{...loaded.state.character!,gold:gold-applied.gold}}};
 }
 await writeWorldBossSaveV112(sql,accountId,loaded,applied.state,{eventId,what:'reward'});
};

/** private.world_boss_enter_v1: while the mode is hidden, a command and the refund of a test never overlap. */
export const enterWorldBossPortV112:WorldBossEnterPortV112=async({sql,accountId})=>{
 await sql.query('select private.world_boss_enter_v1($1::uuid)',[accountId]).catch((error:unknown)=>{
  throw error instanceof Error&&error.message==='LIVE_MODE_TEST_CLOSED'?Error(WORLD_BOSS_TEST_OVER_V112):error;
 });
};

// ---------- Events ----------
/**
 * A world pool sized for the expected turnout: every account's three attempts
 * at the reference damage of an on-band party of three, of which `share` is
 * needed to defeat the boss. The pool is fixed when the event is created.
 *
 * A rough figure for tests and previews only. A real event is sized from activity and measured party strength:
 * see `world-boss-size-event-v112.ts` and the go-live runbook.
 */
export function worldBossSuggestedWorldHpV112(bossId:BossId,expectedAccounts:number,share=.6):number{
 if(!Number.isSafeInteger(expectedAccounts)||expectedAccounts<1||expectedAccounts>5_000_000||!(share>0&&share<=1))return fail('invalid_event');
 const rows=WORLD_BOSS_ROLE_BENCHMARKS_V108[bossId]??fail('unknown_boss');
 const party=(['armored','exposed','enraged'] as const).map(phase=>{const r=rows[phase][2];return r.tank+r.damage+r.support;});
 return Math.round(expectedAccounts*3*(party.reduce((a,b)=>a+b,0)/3)*share);
}

export function createWorldBossLiveRuntimeV112(deps:{pg:WorldBossPgV110;chestSecret:Uint8Array;nowMs?:()=>number;seed?:()=>string}):WorldBossRuntimeV110{
 const {pg}=deps;
 return createWorldBossRuntimeV110({enabled:true,collectionOnlyShop:true,pg,chestSecret:deps.chestSecret,nowMs:deps.nowMs,seed:deps.seed,
  roster:parties=>createWorldBossLiveRosterSourceV112({sql:pg,parties}),
  characterIds:async(accountId,wanted)=>worldBossPartyIdsV112((await loadWorldBossSaveV112(pg,accountId)).state,wanted),
  preparation:async(accountId,eventId,wanted)=>{
   const loaded=await loadWorldBossSaveV112(pg,accountId);
   const ev=await pg.query<{boss_id:BossId;camp_bundles:unknown;camp_goals:unknown}>('select boss_id,camp_bundles,camp_goals from world_boss_v110.events where event_id=$1',[eventId]);
   const prepared=worldBossPreparationV112(accountId,loaded,wanted),busy=await worldBossBusyCharacterIdsV112(pg,accountId);
   const scout=await pg.query<{id:string}>("select distinct unnest(companion_ids) as id from public.scouting_assignments_v1 where account_id=$1::uuid and status in ('active','completed')",[accountId]);
   const scouting=new Set(scout.rows.map(row=>row.id));
   // `busy` marks a party member that is in a live dungeon run: the attack is refused until it is out.
   return {...prepared,personalCompanions:prepared.personalCompanions?.map(c=>({...c,scouting:c.scouting||scouting.has(c.id)})),party:prepared.party.map(member=>({...member,busy:busy.has(member.characterId.toLowerCase())})),saveRevision:loaded.revision,
    supplies:ev.rows.length===1?worldBossSupplyBundlesV112(loaded.state,ev.rows[0].boss_id):[],
    campBundles:ev.rows[0]?.camp_bundles??null,campGoals:ev.rows[0]?.camp_goals??null};
  },
  supplies:worldBossSuppliesPortV112,spendTonic:spendWorldBossTonicPortV112,reservePersonal:reserveWorldBossPersonalPortV113,deliver:deliverWorldBossGrantPortV112,enter:enterWorldBossPortV112,
  publicRankings:(accountId,board)=>readWorldBossPublicBoardV114(pg,accountId,board),
  displayName:async accountId=>{
   const name=(await loadWorldBossSaveV112(pg,accountId)).state.character?.name;
   return (typeof name==='string'&&name.trim()?name.trim():'Adventurer').slice(0,24);
  }});
}
// Kept so a build fails loudly if the save type loses the fields delivery writes.
export type WorldBossSaveFieldsV112=Pick<GameState,'bank'|'account'|'character'|'inventory'|'otherCharacters'>;
export type {WorldBossSqlV110};
