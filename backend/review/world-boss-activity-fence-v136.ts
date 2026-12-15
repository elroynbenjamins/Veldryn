/** V136 candidate, same-connection activity evidence.
 * Local saved activity, World Boss reservation, gathering snapshots and
 * companion custody are concrete checks. Co-op/other combat authority is
 * deliberately not inferred from a missing local activity. Every external
 * mode needs an explicit, transaction-bound authoritative reader.
 */
import type {WorldBossSqlV110,WorldBossCharacterReaderV110} from '../src/server/combat/v2/world-boss-roster-live-v110';
import type {WorldBossSavedRosterDepsV114} from './world-boss-saved-roster-v114';
import {createWorldBossSavedCharacterReaderV114} from './world-boss-saved-roster-v114';
import type {GatheringActivityFenceV125} from '../src/server/combat/v2/world-boss-gathering-loadouts-v125';
import type {GatheringSettlementPortV126} from './world-boss-gathering-settlement-v126';
import {busyCompanionIds} from '../src/server/companions/assignments';
import type {GameState,CharacterState,ActiveActivity} from '../../apps/mobile/src/core/types';
import {GATHERING} from '../../apps/mobile/src/content/skills';

export const WORLD_BOSS_ACTIVITY_FENCE_V136_LIVE=false as const;
export const WORLD_BOSS_EXTERNAL_MODES_V136=['dungeon','guild_boss','party_event','regional_final_boss','other_combat'] as const;
type Mode=typeof WORLD_BOSS_EXTERNAL_MODES_V136[number];
type Scope={accountId:string;characterId:string;gameRevision?:number;companionId?:string};
type Operation='raid'|'equip'|'start'|'settle'|'resume'|'queue'|'mixed_queue'|'switch_outgoing'|'switch_incoming'|'native';
import {isMixedQueueActivityV163,isMixedQueueEntryV163} from './world-boss-mixed-queue-v163';
import {isWorldBossNativeForegroundV158} from './world-boss-native-activity-v157';
type ModeEvidence={accountId:string;characterId:string;gameRevision:number;mode:Mode;busy:boolean;companionId?:string;companionBusy?:boolean};
export type WorldBossExternalActivityReadersV136=Readonly<Record<Mode,(input:{sql:WorldBossSqlV110;accountId:string;characterId:string;gameRevision:number;companionId?:string})=>Promise<ModeEvidence>>>;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const decode=(v:unknown)=>typeof v==='string'?JSON.parse(v):v;
type SavedCharacter={character:CharacterState;activity:ActiveActivity|null};
const scopeCheck=(s:Scope)=>{if(!UUID.test(s.accountId)||!UUID.test(s.characterId))return fail('invalid_activity_scope');};
async function readLockedCharacter(sql:WorldBossSqlV110,scope:Scope){
 scopeCheck(scope);
 await sql.query("select pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[scope.accountId]);
 const saved=await sql.query<{character_id:string;revision:string;state:unknown}>('select character_id::text,revision::text,state from public.online_game_states where account_id=$1::uuid for update',[scope.accountId]);
 const row=saved.rows[0],state=row?decode(row.state):null,revision=Number(row?.revision);
 if(saved.rows.length!==1||!Number.isSafeInteger(revision)||revision<1||scope.gameRevision!==undefined&&scope.gameRevision!==revision||
  !object(state)||!object(state.account)||!object(state.character)||state.character.id!==row.character_id)return fail('activity_save_unverified');
 const own=await sql.query<{id:string}>('select id::text from public.characters where account_id=$1::uuid and id=$2::uuid for update',[scope.accountId,scope.characterId]);
 if(own.rows.length!==1)return fail('character_not_owned');
 const s=state as unknown as GameState;
 if(s.otherCharacters!==undefined&&!Array.isArray(s.otherCharacters))return fail('activity_save_unverified');
 const slots=[{character:s.character,activity:s.activity},...(s.otherCharacters??[])].filter(x=>x.character?.id===scope.characterId);
 if(slots.length!==1||!slots[0].character||slots[0].activity===undefined||
  slots[0].activity!==null&&!object(slots[0].activity))return fail('activity_save_unverified');
 return {state:s,revision,saved:slots[0] as SavedCharacter,isActive:row.character_id===scope.characterId};
}
async function inspect(sql:WorldBossSqlV110,scope:Scope,operation:Operation,external:WorldBossExternalActivityReadersV136){
 const {state,revision,saved,isActive}=await readLockedCharacter(sql,scope),c=saved.character,a=saved.activity;
 const selectedCompanion=c.equippedCombatCompanionId;
 if(scope.companionId!==undefined&&scope.companionId!==selectedCompanion)return fail('activity_companion_changed');
 const companionId=operation==='raid'?selectedCompanion:undefined;
 if(c.activityQueue!==undefined&&!Array.isArray(c.activityQueue))return fail('activity_save_unverified');
 const mixed=operation==='mixed_queue'||operation==='switch_outgoing'||operation==='switch_incoming';
 let busy=!!(c.classTraining||(!mixed&&c.activityQueueCombatRecovery)||(operation!=='queue'&&!mixed&&c.activityQueue?.length));
 if(mixed){
  if(isActive!==(operation!=='switch_incoming')||a&&!isMixedQueueActivityV163(a)||(c.activityQueue??[]).some(e=>!isMixedQueueEntryV163(e)))busy=true;
 }else if(operation==='queue'){
  const supported=['mining','woodcutting','fishing'];
  if(!isActive||a&&!supported.includes(a.kind)||(c.activityQueue??[]).some(e=>!e||e.kind!=='gathering'||!GATHERING.some(n=>n.id===e.targetId&&supported.includes(n.skillId))))busy=true;
 }else if(operation==='native'){
  if(!isActive||!a||!isWorldBossNativeForegroundV158(a))busy=true;
 }else if(operation==='settle'||operation==='resume'){
  if((operation==='settle'&&!isActive)||(operation==='resume'&&isActive)||!a||!['mining','woodcutting','fishing'].includes(a.kind)||a.queueManaged)busy=true;
 }else if(a!==null)busy=true;
 if(operation==='start'&&!isActive)busy=true;

 // An unresolved World Boss reservation conservatively occupies the account,
 // including during crash recovery. Do not expire it by elapsed time.
 const w=await sql.query<{busy:boolean}>("select exists(select 1 from world_boss_v110.accounts where account_id=$1::uuid and doc->'reservation' is not null and doc->'reservation'<>'null'::jsonb) as busy",[scope.accountId]);
 const g=await sql.query<{busy:boolean}>('select exists(select 1 from world_boss_v110.gathering_activity_snapshots where account_id=$1::uuid and character_id=$2::uuid) as busy',[scope.accountId,scope.characterId]);
 if(w.rows.length!==1||g.rows.length!==1||typeof w.rows[0].busy!=='boolean'||typeof g.rows[0].busy!=='boolean')return fail('activity_authority_unverified');
 busy=busy||w.rows[0].busy||(mixed?g.rows[0].busy!==!!(a&&['mining','woodcutting','fishing'].includes(a.kind)):operation==='queue'?g.rows[0].busy!==(a!==null):(operation==='settle'||operation==='resume')?!g.rows[0].busy:g.rows[0].busy);
 let companionBusy=false;
 if(companionId){
  // Legacy assignment/trial custody and current relational Scouting 2
  // assignments remain locked until claimed/cancelled, not just timer expiry.
  const legacy=state.account.companionAssignments??[];
  if(!Array.isArray(legacy)||legacy.some(x=>!x||!Array.isArray(x.companionIds)||typeof x.status!=='string'))return fail('activity_companion_unverified');
  companionBusy=busyCompanionIds(legacy).has(companionId)||
   !!state.account.companionTrialProgress?.season.activeRun?.teamCompanionIds.includes(companionId)||
   !!(state.account.companionTrialProjection?.activeRunId&&state.account.companionTrialProjection.teamCompanionIds?.includes(companionId));
  const scout=await sql.query<{busy:boolean}>("select exists(select 1 from public.scouting_assignments_v1 where account_id=$1::uuid and $2=any(companion_ids) and status not in ('claimed','cancelled')) as busy",[scope.accountId,companionId]);
  if(scout.rows.length!==1||typeof scout.rows[0].busy!=='boolean')return fail('activity_companion_unverified');
  companionBusy=companionBusy||scout.rows[0].busy;
 }
 // These ports MUST read the real mode's custody on this same connection,
 // while its writers serialize on party-account. No optional idle default.
 for(const mode of WORLD_BOSS_EXTERNAL_MODES_V136){
  const read=external[mode];
  if(typeof read!=='function')return fail('activity_authority_unverified');
  const e=await read({sql,accountId:scope.accountId,characterId:scope.characterId,gameRevision:revision,...(companionId?{companionId}:{})});
  if(!e||e.mode!==mode||e.accountId!==scope.accountId||e.characterId!==scope.characterId||e.gameRevision!==revision||
   typeof e.busy!=='boolean'||companionId&&(e.companionId!==companionId||typeof e.companionBusy!=='boolean'))return fail('activity_authority_unverified');
  busy=busy||e.busy;companionBusy=companionBusy||e.companionBusy===true;
 }
 return {accountId:scope.accountId,characterId:scope.characterId,gameRevision:revision,allModesVerified:true as const,busy,
  ...(companionId?{companion:{id:companionId,allModesVerified:true as const,busy:companionBusy}}:{})};
}
export function createWorldBossActivityPortsV136(external:WorldBossExternalActivityReadersV136,readEquipment?:WorldBossSavedRosterDepsV114['readEquipment']){
 if(!external||WORLD_BOSS_EXTERNAL_MODES_V136.some(mode=>typeof external[mode]!=='function'))return fail('activity_authority_unverified');
 // Capture the declared readers once rather than allow them to change during a reservation.
 const readers=Object.freeze({...external});
 const scheduledCharacterReader=(sql:WorldBossSqlV110):WorldBossCharacterReaderV110=>createWorldBossSavedCharacterReaderV114({
  sql,readEquipment,readActivity:scope=>inspect(sql,scope,'raid',readers),
 });
 const gatheringActivityFence:GatheringActivityFenceV125=async({sql,accountId,characterId})=>!(await inspect(sql,{accountId,characterId},'equip',readers)).busy;
 const verifyActivityFence:GatheringSettlementPortV126['verifyActivityFence']=async(sql,accountId,characterId,operation)=>!(await inspect(sql,{accountId,characterId},operation,readers)).busy;
 const verifySwitchFence=async(sql:WorldBossSqlV110,accountId:string,characterId:string,kind:'outgoing_gather'|'incoming_gather'|'idle')=>!(await inspect(sql,{accountId,characterId},kind==='outgoing_gather'?'settle':kind==='incoming_gather'?'resume':'equip',readers)).busy;
 const verifyQueueFence=async(sql:WorldBossSqlV110,accountId:string,characterId:string)=>!(await inspect(sql,{accountId,characterId},'queue',readers)).busy;
 const verifyNativeActivityFence=async(sql:WorldBossSqlV110,accountId:string,characterId:string)=>!(await inspect(sql,{accountId,characterId},'native',readers)).busy;
 const verifyMixedQueueFence=async(sql:WorldBossSqlV110,accountId:string,characterId:string)=>!(await inspect(sql,{accountId,characterId},'mixed_queue',readers)).busy;
 const verifyExtendedSwitchFence=async(sql:WorldBossSqlV110,accountId:string,characterId:string,direction:'outgoing'|'incoming')=>!(await inspect(sql,{accountId,characterId},direction==='outgoing'?'switch_outgoing':'switch_incoming',readers)).busy;
 return {scheduledCharacterReader,gatheringActivityFence,verifyActivityFence,verifySwitchFence,verifyQueueFence,verifyMixedQueueFence,verifyNativeActivityFence,verifyExtendedSwitchFence};
}
