/**
 * World Boss V112 — an account's saved characters as World Boss fighters.
 *
 *   account save  ->  one fighter per owned character  ->  frozen party  ->  fight
 *
 * Each fighter is compiled by `deriveOnlineCoopLoadout`: class kit, level,
 * worn Equipment 2.0 with its rolls, set bonuses, gems, and the assist of the
 * companion that character has equipped. World Boss does not synchronise
 * levels. The saved Stat Tree, chosen skills and keystones do NOT count here:
 * a dungeon adds them with `deriveOnlineCoopSavedLoadout`, this mode does not.
 * Counting them raises party damage, so it is decided together with boss health.
 *
 * One tonic may be brought per attempt. It is taken from the account (a
 * character's bag first, then the bank) and applies to the whole party.
 *
 * IMPORTANT: every state passed in here must have been read from
 * `public.online_game_states` by the server. Nothing is taken from a request.
 */
import {itemDef} from '../../apps/mobile/src/content/items';
import {projectCharacter} from '../../apps/mobile/src/core/account-roster';
import {activityBuildStateV1,type ActivityBuildProblemV1,type ActivityBuildV1} from './activity-build-v1';
import {companionOnExpedition,companionOwned,companionOnScoutingTrip} from '../../apps/mobile/src/core/companion-runtime';
import type {GameState,ItemStack} from '../../apps/mobile/src/core/types';
import {combatantFromVerifiedSnapshot} from '../src/server/combat/snapshot-adapter';
import {WORLD_BOSS_MAX_ROSTER_V108,WORLD_BOSS_PARTY_LIMIT_V108} from '../src/server/combat/v2/world-boss-balance-v108';
import {WORLD_BOSS_FIGHTER_SCHEMA_V112,WORLD_BOSS_TONIC_IDS_V112,assertWorldBossFightersV112,isWorldBossTonicV112,
 worldBossPartyDigestV112,type WorldBossFighterV112,type WorldBossFrozenPartyV112,
 type WorldBossRosterSourceV112} from '../src/server/combat/v2/world-boss-fight-v112';
import {applyCharacterLoadoutFullWithReport,characterLoadoutSlotCount,normalizeCharacterLoadouts} from '../../apps/mobile/src/core/character-loadouts';
import {worldBossPersonalTonicCostsV113,type WorldBossPersonalFrozenV113,type WorldBossPersonalSetupV113} from '../src/server/combat/v2/world-boss-service-v109';
import type {WorldBossPersonalPortV113,WorldBossPartyStoreV112,WorldBossSqlV110,WorldBossTonicPortV112} from '../src/server/combat/v2/world-boss-store-pg-v110';
import {validateCompanionLoadout} from '../src/server/companions/policy';
import {deriveRole} from '../src/server/coop/role-readiness';
import {deriveOnlineCoopLoadout} from './coop-loadout';

const fail=(code:string):never=>{throw Error('world_boss_v112_'+code);};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[89ab0-9a-f]{12}$/i;

/** Every character the save holds, active character first, then the others in their saved order. */
export function worldBossCharacterIdsV112(state:GameState):string[]{
 if(!state?.character)return [];
 const ids=[state.character.id,...(state.otherCharacters??[]).map(entry=>entry?.character?.id)].filter((id):id is string=>typeof id==='string'&&id.length>0);
 return [...new Set(ids)].slice(0,WORLD_BOSS_MAX_ROSTER_V108);
}
/**
 * The characters that fight. By default the active character and the next ones in saved order, up to the party
 * limit. An account with more characters than the limit may name its party: `wanted` is honoured only when it is
 * two or three different characters the account owns, in which case they fight in that order. Anything else —
 * missing, malformed, a stranger's character, a single character — falls back to the default, never to an error,
 * so a stale choice on the device cannot lock a player out.
 */
export function worldBossPartyIdsV112(state:GameState,wanted?:unknown):string[]{
 const owned=worldBossCharacterIdsV112(state),standard=owned.slice(0,WORLD_BOSS_PARTY_LIMIT_V108);
 if(!Array.isArray(wanted)||wanted.length<2||wanted.length>WORLD_BOSS_PARTY_LIMIT_V108||new Set(wanted).size!==wanted.length||
  wanted.some(id=>typeof id!=='string'||!owned.includes(id)))return standard;
 return [...wanted] as string[];
}

/**
 * The companion a character brings, or null. A companion on a scouting trip
 * fights like any other. One that is on a Sanctuary Expedition in the save, is not
 * owned, or already stands beside an earlier character of this party is left out:
 * the character still fights.
 */
function availableCompanion(state:GameState,taken:ReadonlySet<string>):string|null{
 const character=state.character!,companionId=character.equippedCombatCompanionId;
 if(!companionId||taken.has(companionId)||companionOnExpedition(state,companionId))return null;
 const policy=validateCompanionLoadout({classId:character.classId,companionId,ownedCompanionIds:state.account.unlockedCombatCompanionIds??[],combatMode:'world_boss'});
 if(!policy.ok||!companionOwned(state)[companionId])return null;
 return companionId;
}

/** One saved character as a fighter. `state.character` must be that character (see `projectCharacter`). */
export function worldBossFighterFromStateV112(accountId:string,state:GameState,version:number,takenCompanions:ReadonlySet<string>=new Set(),eventCompanion?:string):WorldBossFighterV112{
 if(!state?.character)return fail('character_required');
 const companionId=eventCompanion??availableCompanion(state,takenCompanions);
 // The deriver reads the equipped companion from the character; hand it the one that is actually coming.
 const fighting:GameState=companionId===(state.character.equippedCombatCompanionId??null)?state
  :{...state,character:{...state.character,equippedCombatCompanionId:companionId??undefined}};
 // V113 is an event-only frozen assist. The authoritative state and its mission custody stay unchanged.
 const projected=eventCompanion?{...fighting,account:{...fighting.account,companionAssignments:[]}}:fighting;
 const record=deriveOnlineCoopLoadout(accountId,projected,version);
 const role=deriveRole(record.classId);
 const actor=combatantFromVerifiedSnapshot({...record.stats,role},record.abilities);
 return {schema:WORLD_BOSS_FIGHTER_SCHEMA_V112,characterId:record.characterId,name:(state.character.name||record.classId).trim().slice(0,24)||record.classId,
  classId:record.classId,role,level:record.characterLevel,companionId,combatPower:Math.round(record.combatPower??0),
  // A JSON round trip detaches the fighter from the save and drops anything that is not data.
  actor:JSON.parse(JSON.stringify(actor))};
}

/**
 * The save with the active character dressed in the build the player assigned to World Bosses, for this fight only.
 *
 * Nothing is written: the fight reads the result and the save keeps what the character wears, so a character that is
 * out hunting is not re-equipped under its own feet. The build is applied by the game's own loadout rules, so a piece
 * the account no longer holds is skipped and the slot keeps what is worn. With automatic switching off, nothing
 * assigned, or a build that cannot be applied at all, the character fights as it stands.
 */
export function worldBossBuildStateV112(state:GameState):ActivityBuildV1{return activityBuildStateV1(state,'world_boss');}

/** What the player should know about one fighter: the build it fights in, why its build could not be used, and a companion that is on a Sanctuary Expedition. */
export interface WorldBossFighterNoteV112{readonly build:string|null;readonly buildProblem:ActivityBuildProblemV1|null;readonly companionAway:string|null;}
/** The whole party for these character IDs, in the given order. Each companion stands beside one character only. */
export function worldBossPartyFromStateV112(accountId:string,state:GameState,version:number,characterIds:readonly string[],
 notes?:Map<string,WorldBossFighterNoteV112>):WorldBossFighterV112[]{
 const owned=worldBossCharacterIdsV112(state);
 if(!Array.isArray(characterIds)||characterIds.length<1||characterIds.length>WORLD_BOSS_MAX_ROSTER_V108||
  new Set(characterIds).size!==characterIds.length||characterIds.some(id=>!owned.includes(id)))return fail('character_not_owned');
 const taken=new Set<string>(),fighters:WorldBossFighterV112[]=[];
 // Each character is dressed in its World Boss build on the SAME evolving copy of the save, so a piece taken from
 // the shared bank by one character is no longer there for the next.
 let working=state;
 for(const id of characterIds){
  const dressed=worldBossBuildStateV112(projectCharacter(working,id));
  working=dressed.state;
  const fighter=worldBossFighterFromStateV112(accountId,working,version,taken);
  const wanted=working.character?.equippedCombatCompanionId;
  notes?.set(id,{build:dressed.name,buildProblem:dressed.problem??null,companionAway:wanted&&companionOnExpedition(working,wanted)?wanted:null});
  if(fighter.characterId!==id)return fail('character_not_owned');
  if(fighter.companionId)taken.add(fighter.companionId);
  fighters.push(fighter);
 }
 assertWorldBossFightersV112(fighters);
 return fighters;
}

const personalLoadouts=(state:GameState)=>normalizeCharacterLoadouts(state.character?.savedLoadouts,state.character!.classId,characterLoadoutSlotCount(state));
/** Project exact user-selected loadout and owned companion without changing the saved equipment or missions. */
export function worldBossPersonalPartyV113(accountId:string,state:GameState,version:number,setup:WorldBossPersonalSetupV113):WorldBossFighterV112[]{
 if(setup.schema!=='wb_personal_v113'||setup.fighters.length<2||setup.fighters.length>3)return fail('invalid_personal_setup');
 const ids=setup.fighters.map(f=>f.characterId),owned=worldBossCharacterIdsV112(state);
 if(new Set(ids).size!==ids.length||ids.some(id=>!owned.includes(id)))return fail('character_not_owned');
 const taken=new Set<string>(),fighters:WorldBossFighterV112[]=[];
 let working=structuredClone(state);
 for(const selection of setup.fighters){
  working=projectCharacter(working,selection.characterId);
  if(!working.character||working.character.id!==selection.characterId)return fail('character_not_owned');
  const id=selection.companionId;
  if(!id||taken.has(id)||!companionOwned(working)[id]||!validateCompanionLoadout({classId:working.character.classId,companionId:id,ownedCompanionIds:working.account.unlockedCombatCompanionIds??[],combatMode:'world_boss'}).ok)return fail('invalid_personal_companion');
  if(selection.tonicItemId!==null&&!isWorldBossTonicV112(selection.tonicItemId))return fail('invalid_tonic');
  if(selection.loadoutId!==null){
   const preset=personalLoadouts(working).find(p=>p.id===selection.loadoutId);
   if(!preset)return fail('invalid_personal_loadout');
   let report:ReturnType<typeof applyCharacterLoadoutFullWithReport>;
   try{report=applyCharacterLoadoutFullWithReport({...working,activity:null},preset.id);}catch{return fail('invalid_personal_loadout');}
   if(report.skipped.some(itemId=>itemId!==preset.foodId))return fail('invalid_personal_loadout');
   working={...report.state,activity:working.activity};
  }
  fighters.push(worldBossFighterFromStateV112(accountId,working,version,taken,id));
  taken.add(id);
 }
 assertWorldBossFightersV112(fighters);
 return fighters;
}
const stacksOf=(state:GameState):ItemStack[][]=>[state.inventory?.stacks??[],...(state.otherCharacters??[]).map(entry=>entry?.inventory?.stacks??[]),state.bank?.stacks??[]];
const count=(stacks:readonly ItemStack[],itemId:string)=>stacks.reduce((n,s)=>n+(s?.itemId===itemId&&!s.instanceId&&Number.isSafeInteger(s.quantity)&&s.quantity>0?s.quantity:0),0);
/** Tonics the account can bring: every character's bag and the shared bank. */
export function worldBossTonicStockV112(state:GameState):{itemId:string;name:string;quantity:number}[]{
 return WORLD_BOSS_TONIC_IDS_V112.map(itemId=>({itemId,name:itemDef(itemId).name,quantity:stacksOf(state).reduce((n,stacks)=>n+count(stacks,itemId),0)}))
  .filter(row=>row.quantity>0);
}
/** Take ONE tonic: the active character's bag first, then the other characters' bags, then the bank. */
export function spendWorldBossTonicV112(state:GameState,itemId:string):GameState{
 if(!isWorldBossTonicV112(itemId))return fail('invalid_tonic');
 const next=structuredClone(state);
 for(const stacks of stacksOf(next)){
  const index=stacks.findIndex(s=>s?.itemId===itemId&&!s.instanceId&&Number.isSafeInteger(s.quantity)&&s.quantity>0);
  if(index<0)continue;
  if(stacks[index].quantity===1)stacks.splice(index,1);else stacks[index]={...stacks[index],quantity:stacks[index].quantity-1};
  return next;
 }
 return fail('tonic_not_carried');
}

export interface WorldBossLoadedSaveV112{readonly state:GameState;readonly revision:number;}
/** The account's authoritative save, optionally locked for an update in this transaction. */
export async function loadWorldBossSaveV112(sql:WorldBossSqlV110,accountId:string,lock=false):Promise<WorldBossLoadedSaveV112>{
 if(!UUID.test(accountId))return fail('account_save_missing');
 const r=await sql.query<{revision:string|number;state:unknown}>('select revision::text as revision,state from public.online_game_states where account_id=$1::uuid'+
  (lock?' for update':''),[accountId]);
 if(r.rows.length!==1)return fail('account_save_missing');
 const revision=Number(r.rows[0].revision);
 const state=(typeof r.rows[0].state==='string'?JSON.parse(r.rows[0].state):r.rows[0].state) as GameState|null;
 if(!Number.isSafeInteger(revision)||revision<1||!state||typeof state!=='object'||!state.character)return fail('character_required');
 return {state,revision};
}
const TEST_LEDGER='private.live_mode_test_record_save_v1(text,text,uuid,text,jsonb,jsonb)';
/**
 * Write a save changed inside this transaction. The row must have been loaded with `lock`.
 * While the mode is only open to testers whose test is refundable, the difference is also written to the shared test
 * ledger, in the same transaction, so the test can be undone. The database decides that from the gate row; for everyone
 * else, and once the mode is released, the ledger function does nothing.
 */
export async function writeWorldBossSaveV112(sql:WorldBossSqlV110,accountId:string,loaded:WorldBossLoadedSaveV112,state:GameState,
 change:{eventId:string;what:'tonic'|'supplies'|'reward'}):Promise<void>{
 const r=await sql.query<{revision:string}>('update public.online_game_states set state=$2::text::jsonb,revision=revision+1,updated_at=clock_timestamp() '+
  'where account_id=$1::uuid and revision=$3 returning revision::text as revision',[accountId,JSON.stringify(state),loaded.revision]).catch((error:unknown)=>{
   // A rule of the game's own save triggers (SCOUTING_COMPANION_RESERVED, ...) is an answer, not an outage.
   if(error instanceof Error&&/^[A-Z][A-Z0-9_]{5,80}$/.test(error.message)){console.error('world_boss_save_refused',error.message);return fail('save_refused');}
   throw error;
  });
 if(r.rows.length!==1)fail('save_moved');
 const ledger=await sql.query<{installed:boolean}>('select to_regprocedure($1) is not null as installed',[TEST_LEDGER]);
 if(!ledger.rows[0]?.installed)return;
 // Gold is kept in the wallet table and mirrored in the save, which may lag behind: the caller has put the old wallet value into `loaded`.
 // The revision makes the receipt: one save write, one entry.
 await sql.query("select private.live_mode_test_record_save_v1('world_boss',$1::text,$2::uuid,$3::text,$4::text::jsonb,$5::text::jsonb)",
  [change.eventId,accountId,change.what+':r'+loaded.revision,JSON.stringify(loaded.state),JSON.stringify(state)]).catch((error:unknown)=>{
   if(error instanceof Error&&/^LIVE_MODE_TEST_[A-Z_]{4,60}$/.test(error.message)){console.error('world_boss_test_ledger_refused',error.message);return fail('save_refused');}
   throw error;
  });
}

export const spendWorldBossTonicPortV112:WorldBossTonicPortV112=async({sql,eventId,accountId,itemId})=>{
 const loaded=await loadWorldBossSaveV112(sql,accountId,true);
 await writeWorldBossSaveV112(sql,accountId,loaded,spendWorldBossTonicV112(loaded.state,itemId),{eventId,what:'tonic'});
};

/** Consume all requested plain tonic stacks on a detached save; any shortage rejects the entire candidate. */
/** Selected fighters share their bags and bank. Unselected characters' bags are never debited. */
function personalTonicBags(state:GameState,ids:readonly string[]):ItemStack[][]{
 const byId=new Map<string,ItemStack[]>([[state.character!.id,state.inventory.stacks],...(state.otherCharacters??[]).map(e=>[e.character.id,e.inventory.stacks] as [string,ItemStack[]])]);
 return ids.map(id=>byId.get(id)??fail('character_not_owned'));
}
export function worldBossPersonalTonicStockV113(state:GameState,ids:readonly string[]){
 const bags=personalTonicBags(state,ids),bank=state.bank?.stacks??[];
 return WORLD_BOSS_TONIC_IDS_V112.map(itemId=>{
  const bagQuantity=bags.reduce((sum,stacks)=>sum+count(stacks,itemId),0),bankQuantity=count(bank,itemId);
  return {itemId,name:itemDef(itemId).name,quantity:bagQuantity+bankQuantity,bagQuantity,bankQuantity};
 }).filter(t=>t.quantity>0);
}
export function spendWorldBossPersonalTonicsV113(state:GameState,setup:WorldBossPersonalSetupV113):GameState{
 const next=structuredClone(state),bags=personalTonicBags(next,setup.fighters.map(f=>f.characterId)),sources=[...bags,next.bank?.stacks??[]];
 for(const [itemId,quantity] of worldBossPersonalTonicCostsV113(setup)){
  if(!isWorldBossTonicV112(itemId))return fail('invalid_tonic');
  let owed=quantity;
  for(const stacks of sources)for(let i=0;i<stacks.length&&owed>0;){
   const stack=stacks[i];
   if(stack.itemId!==itemId||stack.instanceId||!Number.isSafeInteger(stack.quantity)||stack.quantity<=0){i++;continue;}
   const take=Math.min(owed,stack.quantity);owed-=take;
   if(take===stack.quantity)stacks.splice(i,1);else{stacks[i]={...stack,quantity:stack.quantity-take};i++;}
  }
  if(owed>0)return fail('tonic_not_carried');
 }
 return next;
}
export const reserveWorldBossPersonalPortV113:WorldBossPersonalPortV113=async({sql,accountId,eventId,setup})=>{
 const loaded=await loadWorldBossSaveV112(sql,accountId,true);
 if(loaded.revision!==setup.saveRevision)return fail('save_moved');
 const busy=await worldBossBusyCharacterIdsV112(sql,accountId);
 if(setup.fighters.some(f=>busy.has(f.characterId.toLowerCase())))return fail('character_busy');
 if(worldBossPersonalTonicCostsV113(setup).size)await writeWorldBossSaveV112(sql,accountId,loaded,spendWorldBossPersonalTonicsV113(loaded.state,setup),{eventId,what:'tonic'});
};
/** What the World Boss screen shows before an attempt. */
export interface WorldBossPreparationV112{
 readonly party:readonly {characterId:string;name:string;classId:string;role:string;level:number;combatPower:number;companionId:string|null;
  build:string|null;buildProblem:ActivityBuildProblemV1|null;companionAway:string|null}[];
 readonly tonics:readonly {itemId:string;name:string;quantity:number}[];
 /** Every character of the account, when there are more than fit in a party; absent otherwise. For choosing who fights. */
 readonly roster?:readonly {characterId:string;name:string;classId:string;level:number}[];
 readonly personalSetupVersion?:'wb_personal_v113';
 readonly personalTonics?:readonly {itemId:string;name:string;quantity:number;bagQuantity:number;bankQuantity:number}[];
 readonly personalRoster?:readonly {characterId:string;name:string;classId:string;level:number}[];
 readonly personalCompanions?:readonly {id:string;expedition:boolean;scouting:boolean}[];
 readonly personalLoadouts?:readonly {characterId:string;loadouts:readonly {id:string;name:string}[];defaultId:string|null;companionId:string|null}[];
}
export function worldBossPreparationV112(accountId:string,loaded:WorldBossLoadedSaveV112,wanted?:unknown):WorldBossPreparationV112{
 const notes=new Map<string,WorldBossFighterNoteV112>();
 const party=worldBossPartyFromStateV112(accountId,loaded.state,loaded.revision,worldBossPartyIdsV112(loaded.state,wanted),notes);
 const everyone=[loaded.state.character!,...(loaded.state.otherCharacters??[]).map(entry=>entry.character)].filter(c=>!!c?.id).slice(0,WORLD_BOSS_MAX_ROSTER_V108);
 const allRoster=everyone.map(c=>({characterId:c.id,name:(c.name||c.classId).trim().slice(0,24)||c.classId,classId:c.classId,level:c.level}));
 const roster=everyone.length>WORLD_BOSS_PARTY_LIMIT_V108?allRoster:undefined;
 // The saved build each character brings, by name, so the screen shows what will fight; null when it fights as it stands.
 return {party:party.map(f=>({characterId:f.characterId,name:f.name,classId:f.classId,role:f.role,level:f.level,combatPower:f.combatPower,companionId:f.companionId,...notes.get(f.characterId)!})),
  tonics:worldBossTonicStockV112(loaded.state),...(roster?{roster}:{}),
  personalSetupVersion:'wb_personal_v113',personalRoster:allRoster,personalTonics:worldBossPersonalTonicStockV113(loaded.state,party.map(f=>f.characterId)),
  personalCompanions:Object.keys(companionOwned(loaded.state)).filter(id=>loaded.state.account.unlockedCombatCompanionIds?.includes(id)).map(id=>({id,expedition:companionOnExpedition(loaded.state,id),scouting:companionOnScoutingTrip(loaded.state,id)})),
  personalLoadouts:everyone.map(c=>{const projected=projectCharacter(loaded.state,c.id),dressed=worldBossBuildStateV112(projected);return {characterId:c.id,loadouts:personalLoadouts(projected).map(p=>({id:p.id,name:p.name})),defaultId:dressed.problem?null:dressed.presetId,companionId:dressed.state.character?.equippedCombatCompanionId??null};})};
}

/**
 * Characters of this account that are inside a live dungeon run right now.
 *
 * Idle work (hunting, gathering, crafting) does not count: in this game a character is always doing some of it, and
 * a World Boss fight reads the save without touching that work. A dungeon is different: the character is in a fight
 * the player is steering, so it cannot also be at the World Boss. The game's own records decide: the run is still
 * `active`, the account still holds its run reservation (abandoned runs release it), and the character is in the
 * run as itself, not as an echo another player borrowed.
 */
export async function worldBossBusyCharacterIdsV112(sql:WorldBossSqlV110,accountId:string):Promise<ReadonlySet<string>>{
 const r=await sql.query<{id:string}>(
  'select m.character_id::text as id from public.expedition_run_members m '+
  'join public.expedition_runs r on r.id=m.run_id and r.status=\'active\' '+
  'join public.coop_account_reservations v on v.account_id=m.account_id and v.run_id=r.id and v.reservation_kind=\'run\' '+
  'where m.account_id=$1::uuid and coalesce(m.member_kind,case when m.echo_profile_version is null then \'human\' else \'echo\' end)=\'human\'',[accountId]);
 return new Set(r.rows.map(row=>String(row.id).toLowerCase()));
}

/** The roster source for saved characters: verify and freeze on reserve, thaw for the fight. */
export function createWorldBossLiveRosterSourceV112(deps:{sql:WorldBossSqlV110;parties:WorldBossPartyStoreV112}):WorldBossRosterSourceV112{
 const checked=(accountId:string,value:unknown):WorldBossFrozenPartyV112=>{
  const party=value as WorldBossFrozenPartyV112|null;
  if(!party||typeof party!=='object'||!Array.isArray(party.fighters)||(party.tonicItemId!==null&&!isWorldBossTonicV112(party.tonicItemId)))return fail('unknown_roster_snapshot');
  assertWorldBossFightersV112(party.fighters);
  if(party.personalSetup){
   const setup=party.personalSetup;
   if(party.tonicItemId!==null||setup.schema!=='wb_personal_v113'||!Number.isSafeInteger(setup.saveRevision)||!Array.isArray(setup.fighters)||setup.fighters.length!==party.fighters.length||
    setup.fighters.some((f,i)=>f.characterId!==party.fighters[i].characterId||!f.companionId||f.companionId!==party.fighters[i].companionId||(f.tonicItemId!==null&&!isWorldBossTonicV112(f.tonicItemId))))return fail('unknown_roster_snapshot');
  }
  return party;
 };
 return {
  async freeze({accountId,eventId,characterIds,tonicItemId,personalSetup}){
   if(tonicItemId!==null&&!isWorldBossTonicV112(tonicItemId))return fail('invalid_tonic');
   const loaded=await loadWorldBossSaveV112(deps.sql,accountId);
   // Every fighter must also have its own ownership row.
   const owned=await deps.sql.query<{id:string}>('select id::text as id from public.characters where account_id=$1::uuid',[accountId]);
   const ownedIds=new Set(owned.rows.map(row=>String(row.id).toLowerCase()));
   if(characterIds.some(id=>!ownedIds.has(id.toLowerCase())))return fail('character_not_owned');
   // A character that is in a live dungeon run cannot be at the World Boss at the same time.
   const busy=await worldBossBusyCharacterIdsV112(deps.sql,accountId);
   if(characterIds.some(id=>busy.has(id.toLowerCase())))return fail('character_busy');
   if(tonicItemId!==null&&!worldBossTonicStockV112(loaded.state).some(row=>row.itemId===tonicItemId))return fail('tonic_not_carried');
   if(personalSetup&&(tonicItemId!==null||personalSetup.fighters.map(f=>f.characterId).join(',')!==characterIds.join(',')))return fail('invalid_personal_setup');
   if(personalSetup)spendWorldBossPersonalTonicsV113(loaded.state,personalSetup);
   const party:WorldBossFrozenPartyV112=personalSetup?{fighters:worldBossPersonalPartyV113(accountId,loaded.state,loaded.revision,personalSetup),tonicItemId:null,personalSetup:{...personalSetup,saveRevision:loaded.revision}}:{fighters:worldBossPartyFromStateV112(accountId,loaded.state,loaded.revision,characterIds),tonicItemId};
   const digest=worldBossPartyDigestV112(accountId,party);
   await deps.parties.put({accountId,eventId,digest,party});
   return {digest,party};
  },
  async thaw({accountId,digest}){
   const party=checked(accountId,await deps.parties.get({accountId,digest}));
   // A stored party that no longer matches the digest in the reservation is never fought.
   if(worldBossPartyDigestV112(accountId,party)!==digest)return fail('roster_snapshot_changed');
   return party;
  },
 };
}
