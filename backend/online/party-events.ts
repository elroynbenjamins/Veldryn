import {mintPartySigilGearV2,partySigilGearSecretValidV2} from './party-sigil-gear-mint-v2';
/**
 * Party Events: the co-op Edge controller.
 *
 * Every decision is made on trusted data: the caller is an authenticated account id, and the
 * event, roster, saved games, supplies and wallet are read from PostgreSQL through service-role
 * functions (migration 20261224180000). The client sends only intent: which difficulty, which
 * order, which vote, which reward. Three database switches keep the feature off until launch.
 */
import type {GameState,SkillId} from '../../apps/mobile/src/core/types';
import {awardClassSkillXp} from '../../apps/mobile/src/core/class-skills';
import {levelFromXp,totalXpAtLevel} from '../../apps/mobile/src/core/progression';
import {GameplayError,type GameplayServices} from './gameplay';
import {encounterTreeAuthorityActiveV2} from './gameplay-tree-authority-v2';
import {coopSavedSkillCompilerAvailableV2} from './coop-loadout';
import {PARTY_EVENT_FORMATION_VERSION,isPartyEventTargetOrderV1,derivePartyEventFormationV1,revealPartyEventFormationV1,type PartyEventLockedFormationStrategyV1,type PartyEventTargetOrderV1} from '../src/server/party/weekly-party-formation-v1';
import {PARTY_EVENT_MITIGATION_POLICY_V1,type PartyEventMitigationPolicyV1} from '../src/server/party/party-event-mitigation-v1';
import {freezeChosenPartyEventLoadoutV2,partyEventLoadoutOptionsV2,partyEventSnapshotSelectionV2,partyEventOwnCounterSkillsV1,type PartyEventSelectionIntentV2} from './party-event-loadout-v4';
import {planServerPartyEvent,type TrustedPartyParticipant} from '../src/server/party/weekly-party-event-planner-v2';
import {resolvePartyEventDayEightBoss,resolvePartyEventPathEncounter,type FrozenPartyBossLoadout,type VerifiedOrderProgress} from '../src/server/party/weekly-party-boss-v2';
import type {WeeklyPartyDifficulty,WeeklyPartyFamily} from '../src/server/party/weekly-party-events-v2';
import {PARTY_SIGIL_SHOP_CATALOG_V1,partySigilOfferV1} from '../src/server/party/party-sigil-shop-v1';

export type PartyEventRewardChoice='warrior'|'artisan'|'companion';
export interface PartyEventRewardBundle{
 version:string;kind:PartyEventRewardChoice|'participation';performanceBand:number;personalPoints:number;
 gold:number;combatXp:number;skillXp:number;companionEssence:number;bondstones:number;partyRenown:number;materials:Record<string,number>;
}
type Row=Record<string,unknown>;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REQUEST=/^[A-Za-z0-9_-]{8,96}$/;
const DIFFICULTIES:readonly WeeklyPartyDifficulty[]=['standard','veteran','heroic'];
const FAMILIES:readonly WeeklyPartyFamily[]=['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'];
/** What a tester may do to a test event; the database refuses all of it unless testing is on for them. */
const TEST_ACTIONS=['next_day','finish_stage','to_finale','finale_again','encounter_again','reset'] as const;
const savedWindow=(row:{savedFrom?:string;savedUntil?:string})=>row.savedFrom&&row.savedUntil?{fromMs:Date.parse(row.savedFrom),untilMs:Date.parse(row.savedUntil)}:undefined;
const METRICS=['depth','damage','support','shielding','mechanics'] as const;
const PROFESSION_XP_CAP=totalXpAtLevel(100);
const count=(value:unknown,code:string)=>{if(!Number.isSafeInteger(value)||Number(value)<0)throw new GameplayError(code);return Number(value);};

/** Party Event failures are player-facing states, not outages: map them to 4xx with a stable code. */
export function partyEventErrorStatus(message:string):number|null{
 const code=message.toLowerCase();
 if(/^(party_weekly_events_disabled|party_event_leaderboards_disabled|party_sigil_shop_unreleased|party_event_leader_required|party_event_member_not_in_party|party_event_member_not_enrolled|party_event_reward_not_eligible|party_event_test_closed|live_mode_test_closed)/.test(code))return 403;
 if(code==='stale_state'||/^(party_event_already_started|party_event_test_run_|party_weekly_vote_conflict|idempotency_)/.test(code))return 409;
 if(/^(party_|invalid_party|insufficient_party_sigils|invalid_weekly|character_required|inventory_|profession_)/.test(code))return 400;
 return null;
}

/** Applies one frozen Day 8 reward bundle to a saved game. Pure: returns the next save or throws.
 * Gold and XP go through the same game rules as every other reward; nothing is clipped
 * silently. The database re-checks the gold delta and writes the result at the same revision. */
export function applyPartyEventReward(state:GameState,bundle:PartyEventRewardBundle,professionSkill?:SkillId):GameState{
 const character=state.character;
 if(!character)throw new GameplayError('character_required');
 for(const key of ['gold','combatXp','skillXp','partyRenown'] as const)count(bundle[key],'party_event_reward_invalid');
 // A Party Event pays Gold and XP only: a bundle holding an item or a companion currency is refused.
 if(bundle.companionEssence!==0||bundle.bondstones!==0||Object.keys(bundle.materials).length>0)throw new GameplayError('party_event_reward_invalid');
 let nextCharacter={...character,gold:count(character.gold,'party_event_reward_state_invalid')+bundle.gold};
 if(bundle.combatXp>0)nextCharacter={...awardClassSkillXp(nextCharacter,bundle.combatXp).character,gold:nextCharacter.gold};
 let skills=state.skills;
 if(bundle.skillXp>0){
  const target=skills.find(skill=>skill.skillId===professionSkill);
  if(!professionSkill||!target)throw new GameplayError('profession_target_required');
  // A capped profession takes what fits; the rest of the bundle is still paid.
  const xp=Math.min(PROFESSION_XP_CAP,count(target.xp,'party_event_reward_state_invalid')+bundle.skillXp);
  skills=skills.map(skill=>skill.skillId===professionSkill?{...skill,xp,level:levelFromXp(xp)}:skill);
 }else if(professionSkill!==undefined)throw new GameplayError('profession_target_unexpected');
 const account={...state.account,
  partyRenown:((state.account as {partyRenown?:number}).partyRenown??0)+bundle.partyRenown} as GameState['account'];
 return {...state,character:nextCharacter,account,skills};
}

export function makePartyEventController(services:GameplayServices){
 const rpc=<T>(name:string,args:Row)=>services.rpc<T>(name,args);
 const uuid=(value:unknown,code:string)=>{if(typeof value!=='string'||!UUID.test(value))throw new GameplayError(code);return value;};
 const requestId=(value:unknown)=>{if(typeof value!=='string'||!REQUEST.test(value))throw new GameplayError('invalid_party_event_request');return value;};

 type StrategySource={formationAvailable:boolean;strategy:null|{version:typeof PARTY_EVENT_FORMATION_VERSION;targetOrder:PartyEventTargetOrderV1;
  revision:number;canEdit:boolean;family:WeeklyPartyFamily;seed:number;decidedPath:string[];mitigationPolicy?:PartyEventMitigationPolicyV1}};
 // Nothing the mobile app sends can create capability. The default live Edge has a throwing compiler shim
 // and never sets partyEventFormationAuthority; only the separately built private candidate may do so.
 const formationCapable=()=>services.partyEventFormationAuthority===true&&coopSavedSkillCompilerAvailableV2()&&
  encounterTreeAuthorityActiveV2(services,Date.now())&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.coopSkillTreeAuthorityFromMs},Date.now());
 const formationSource=(accountId:string,eventId:string|null)=>rpc<StrategySource>('party_event_formation_status_server_v1',{p_account_id:accountId,p_event_id:eventId});
 function publicFormation(source:StrategySource,eventId:string|null){
  const row=source.strategy;
  return {formationAvailable:formationCapable()&&source.formationAvailable,
   ...(row&&eventId?{strategy:{version:row.version,targetOrder:row.targetOrder,revision:row.revision,
    canEdit:formationCapable()&&row.canEdit,
    intel:revealPartyEventFormationV1(derivePartyEventFormationV1({eventId,family:row.family,seed:row.seed}),row.decidedPath)}}:{})};
 }
 type Source={state:GameState;revision:number;characterId:string;ownedCharacterIds:string[];savedHash:string|null;
  snapshot:FrozenPartyBossLoadout|null;locked:boolean;currentMember:boolean;startsAt:string;endsAt:string};
 const sourceFor=(accountId:string,eventId:string)=>rpc<Source>('party_event_loadout_source_server_v1',{p_account_id:accountId,p_event_id:eventId});
 /** Stored selection wins over the active character on all automatic refreshes. */
 async function saveLoadout(accountId:string,event:Row,explicit?:PartyEventSelectionIntentV2):Promise<boolean>{
  const eventId=String(event.eventId),source=await sourceFor(accountId,eventId),nowMs=Date.now();
  const formation=await formationSource(accountId,eventId);
  if(formation.strategy&&!formationCapable())throw new GameplayError('party_event_formation_unavailable');
  if(formation.strategy?.mitigationPolicy!==undefined&&formation.strategy.mitigationPolicy!==PARTY_EVENT_MITIGATION_POLICY_V1)throw new GameplayError('party_event_formation_unavailable');
  const previous=partyEventSnapshotSelectionV2(source.snapshot);
  const intent:PartyEventSelectionIntentV2=explicit??(previous?{characterId:previous.characterId,loadoutId:previous.loadoutId,companionId:previous.companionId}:
   {characterId:source.characterId,loadoutId:null,companionId:null});
  // Initial legacy clients have no explicit selection. Default to the actual active owned character,
  // with no companion so a background save cannot silently reserve a shared companion ahead of a player.
  if(!source.currentMember)throw new GameplayError('party_event_member_not_in_party');
  if(source.locked)throw new GameplayError('party_event_loadout_frozen');
  const snapshot=await freezeChosenPartyEventLoadoutV2({accountId,state:source.state,revision:source.revision,
   ownedIds:source.ownedCharacterIds,intent,services,nowMs,requireExactSkills:Boolean(formation.strategy),mitigationPolicy:formation.strategy?.mitigationPolicy,
   eventStartsAtMs:Date.parse(source.startsAt),eventEndsAtMs:Math.max(nowMs+1,Date.parse(source.endsAt))});
  const result=await rpc<{changed:boolean}>('party_event_loadout_save_server_v2',{p_event_id:eventId,p_account_id:accountId,
   p_character_id:intent.characterId,p_loadout_id:snapshot.frozen.loadoutId,p_revision:source.revision,
   p_snapshot_hash:snapshot.frozen.snapshotHash,p_snapshot:snapshot.frozen,p_expected_snapshot_hash:source.savedHash,
   p_explicit:explicit!==undefined});
  return result.changed===true;
 }
 async function lineupStatus(accountId:string,status:Row):Promise<Row>{
  const event=status.event as Row|null;
  if(!status.released||!event)return status;
  const lineup=await rpc<{members:{accountId:string;snapshot:FrozenPartyBossLoadout|null}[];locked:boolean}>('party_event_lineup_server_v2',
   {p_account_id:accountId,p_event_id:event.eventId});
  const byAccount=new Map(lineup.members.map(member=>{
   const selection=partyEventSnapshotSelectionV2(member.snapshot);
   const counterSetup=member.accountId===accountId?partyEventOwnCounterSkillsV1(member.snapshot):undefined;
   return [member.accountId,selection&&counterSetup?{...selection,counterSetup}:selection];
  }));
  const members=(event.members as Row[]).map(member=>({...member,selection:byAccount.get(String(member.accountId))??null}));
  let loadoutOptions;
  if(event.enrolled&&event.status==='active'){
   const source=await sourceFor(accountId,String(event.eventId)).catch(()=>null);
   if(source)loadoutOptions=partyEventLoadoutOptionsV2(accountId,source.state,source.ownedCharacterIds,source.locked,
    encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.coopSkillTreeAuthorityFromMs},Date.now())?'selected':'legacy');
  }
  return {...status,event:{...event,members},...(loadoutOptions?{loadoutOptions}:{})};
 }

 /** Runs the Day 8 finale for an event whose week has closed. Safe to call twice: the roster
  * lock and the single result row make a second caller a no-op. */
 async function resolveFinale(eventId:string):Promise<void>{
  const locked=await rpc<{roster:FrozenPartyBossLoadout[];orders:VerifiedOrderProgress[];family:WeeklyPartyFamily;
   difficulty:WeeklyPartyDifficulty;seed:number;startsAt:string;endsAt:string;serverNow:string;lineupAttempt:number;formationStrategy?:PartyEventLockedFormationStrategyV1;path?:string[]|null;savedFrom?:string;savedUntil?:string}>('party_event_finale_lock_server_v3',{p_event_id:eventId});
  if(locked.formationStrategy&&!formationCapable())throw new GameplayError('party_event_formation_unavailable');
  const resolution=resolvePartyEventDayEightBoss({eventId,family:locked.family,difficulty:locked.difficulty,seed:Number(locked.seed),
   eventStartsAtMs:Date.parse(locked.startsAt),eventEndsAtMs:Date.parse(locked.endsAt),nowMs:Date.parse(locked.serverNow),
   savedWindow:savedWindow(locked),frozen:locked.roster,orders:locked.orders,path:locked.path??[],formationStrategy:locked.formationStrategy});
  await rpc('party_event_finale_record_server_v3',{p_event_id:eventId,p_lineup_attempt:locked.lineupAttempt,p_result:resolution});
 }

 /** Fights an encounter the party path led into, with the members' saved characters. Safe to call
  * twice: the fork takes one result. */
 async function resolveEncounter(eventId:string,day:number):Promise<void>{
  const source=await rpc<{pending:boolean;elite:boolean;roster:FrozenPartyBossLoadout[];family:WeeklyPartyFamily;
   difficulty:WeeklyPartyDifficulty;seed:number;startsAt:string;endsAt:string;lineupAttempt:number;savedFrom?:string;savedUntil?:string}>('party_event_path_encounter_source_server_v2',{p_event_id:eventId,p_day:day});
  if(!source.pending)return;
  const fight=resolvePartyEventPathEncounter({eventId,family:source.family,difficulty:source.difficulty,seed:Number(source.seed),day,elite:source.elite,
   eventStartsAtMs:Date.parse(source.startsAt),eventEndsAtMs:Date.parse(source.endsAt),savedWindow:savedWindow(source),frozen:source.roster??[]});
  await rpc('party_event_path_encounter_record_server_v2',{p_event_id:eventId,p_day:day,p_lineup_attempt:source.lineupAttempt,p_result:fight});
 }

 /** Saves the current character of every member who can be read, so the finale never waits for someone
  * who has not opened the event. Each may replace it until the week ends. */
 async function saveAllLoadouts(event:Row,accountIds:readonly string[]):Promise<void>{
  // One after another: each save locks the event for a moment, and a member who cannot be saved is skipped.
  for(const accountId of accountIds)try{await saveLoadout(accountId,event);}catch{/* the member can still save their own */}
 }

 const controller={
  /** The whole Party Event screen for one player. Also does the two things that must not wait for
   * a button: saving a missing finale loadout, and resolving a finale that has come due. */
  async status(accountId:string):Promise<Row>{
   let status=await rpc<Row>('party_event_status_server_v1',{p_account_id:accountId});
   const event=status.event as Row|null;
   if(!status.released)return status;
   let formation=await formationSource(accountId,event?String(event.eventId):null);
   if(!event)return {...status,formationAvailable:formationCapable()&&formation.formationAvailable};
   const notes:Row={};
   if(formation.strategy&&!formationCapable()&&event.status==='active'){
    const shown=publicFormation(formation,String(event.eventId));
    const lined=await lineupStatus(accountId,status),linedEvent=lined.event as Row;
    return {...lined,formationAvailable:false,event:{...linedEvent,strategy:shown.strategy},
     ...(lined.loadoutOptions?{loadoutOptions:{...(lined.loadoutOptions as Row),locked:true}}:{}),loadoutError:'party_event_formation_unavailable'};
   }
   const endsAtMs=Date.parse(String(event.endsAt)),nowMs=Date.parse(String(status.serverNow));
   const self=(event.members as Row[]).find(member=>member.accountId===accountId);
   if(event.status==='active'&&event.enrolled&&nowMs<endsAtMs+28*86_400_000&&self&&!self.loadoutSaved){
    try{if(await saveLoadout(accountId,event))notes.loadoutSaved=true;}
    catch(error){notes.loadoutError=error instanceof Error?error.message:'party_event_loadout_unavailable';}
   }
   // Encounters on the party path are fought before anything that reads the path, the finale included.
   const waiting=((event.path as {forks?:Row[]}|null)?.forks??[]).filter(fork=>(fork.outcome as Row|null)?.pending===true);
   for(const fork of waiting){
    try{await resolveEncounter(String(event.eventId),Number(fork.day));notes.encounterResolved=true;}
    catch(error){notes.encounterError=error instanceof Error?error.message:'party_event_encounter_unavailable';}
   }
   if(event.finaleDue){
    try{await resolveFinale(String(event.eventId));notes.finaleResolved=true;}
    catch(error){notes.finaleError=error instanceof Error?error.message:'party_event_finale_unavailable';}
   }
   if(notes.loadoutSaved||notes.finaleResolved||notes.encounterResolved){
    status=await rpc<Row>('party_event_status_server_v1',{p_account_id:accountId});
    formation=await formationSource(accountId,(status.event as Row|null)?.eventId as string??null);
   }
   const lined=await lineupStatus(accountId,status),shown=publicFormation(formation,(lined.event as Row|null)?.eventId as string??null);
   return {...lined,formationAvailable:shown.formationAvailable,...(shown.strategy?{event:{...(lined.event as Row),strategy:shown.strategy}}:{}),...notes};
  },
  /** The party leader starts this week's event at a difficulty. Supply orders are sized here from
   * the members' real gathering levels. */
  async start(accountId:string,difficulty:unknown,family?:unknown,formationVersion?:unknown):Promise<Row>{
   if(formationVersion!==undefined&&(formationVersion!==PARTY_EVENT_FORMATION_VERSION||!formationCapable()||!(await formationSource(accountId,null)).formationAvailable))
    throw new GameplayError('party_event_formation_unavailable');
   if(family!==undefined&&!FAMILIES.includes(family as WeeklyPartyFamily))throw new GameplayError('invalid_party_event_request');
   if(!DIFFICULTIES.includes(difficulty as WeeklyPartyDifficulty))throw new GameplayError('invalid_party_event_difficulty');
   const plan=await rpc<{partyId:string;test?:boolean;participants:TrustedPartyParticipant[]}>('party_event_planning_server_v1',{p_account_id:accountId});
   const seed=Math.floor(services.randomRoll()*2147483647);
   // While testing is on for the caller this is a test event: the story they picked, from now on.
   const testFamily=plan.test===true?(family as WeeklyPartyFamily|undefined)??FAMILIES[seed%FAMILIES.length]!:undefined;
   if(family!==undefined&&!testFamily)throw new GameplayError('party_event_test_closed');
   const blueprint=planServerPartyEvent({partyId:plan.partyId,participants:plan.participants,difficulty:difficulty as WeeklyPartyDifficulty,
    seed,atMs:Date.now(),gateEnabled:true,...(testFamily?{testFamily}:{})});
   const {memberIds,...created}=await rpc<Row>(formationVersion?'party_event_start_formation_server_v1':'party_event_start_server_v1',{p_account_id:accountId,p_difficulty:difficulty,p_seed:seed,p_orders:blueprint.orders,
    p_family:testFamily??null,...(formationVersion?{p_formation_version:formationVersion}:{})});
   if(created.alreadyCreated===false&&Array.isArray(memberIds))await saveAllLoadouts(created,memberIds as string[]);
   return created;
  },
  enroll:(accountId:string,eventId:unknown)=>rpc<Row>('party_event_enroll_server_v1',{p_account_id:accountId,p_event_id:uuid(eventId,'invalid_party_event_request')}),
  async donate(accountId:string,orderId:unknown,quantity:unknown,request:unknown):Promise<Row>{
   if(!Number.isSafeInteger(quantity)||Number(quantity)<1||Number(quantity)>20000)throw new GameplayError('invalid_party_event_donation');
   return rpc<Row>('party_event_donate_server_v1',{p_account_id:accountId,p_order_id:uuid(orderId,'invalid_party_event_donation'),
    p_quantity:quantity,p_request_key:requestId(request)});
  },
  /** A member's vote on today's fork of the party path. The server decides what the path hides. */
  async pathVote(accountId:string,eventId:unknown,day:unknown,slot:unknown):Promise<Row>{
   if(!Number.isInteger(day)||Number(day)<1||Number(day)>6||!Number.isInteger(slot)||Number(slot)<1||Number(slot)>3)throw new GameplayError('invalid_party_event_path_vote');
   return rpc<Row>('party_event_path_vote_server_v1',{p_account_id:accountId,p_event_id:uuid(eventId,'invalid_party_event_path_vote'),p_day:day,p_slot:slot});
  },
  /** Explicit selections belong to the caller; an old empty request refreshes its previous choice. */
  async refreshLoadout(accountId:string,input:Row={}):Promise<Row>{
   const status=await rpc<Row>('party_event_status_server_v1',{p_account_id:accountId});
   const event=status.event as Row|null;
   if(!event||event.status!=='active'||!event.enrolled)throw new GameplayError('party_event_member_not_enrolled');
   let intent:PartyEventSelectionIntentV2|undefined;
   if(Object.keys(input).length){
    const {eventId,characterId,loadoutId,companionId}=input;
    if(uuid(eventId,'party_event_invalid_selection')!==event.eventId||
     !(loadoutId===null||typeof loadoutId==='string'&&loadoutId.length>0&&loadoutId.length<=120&&loadoutId!=='current')||
     !(companionId===null||typeof companionId==='string'&&/^[A-Z0-9_]{1,80}$/.test(companionId)))
      throw new GameplayError('party_event_invalid_selection');
    intent={characterId:uuid(characterId,'party_event_invalid_selection'),loadoutId,companionId};
   }
   return {changed:await saveLoadout(accountId,event,intent)};
  },
  async strategy(accountId:string,eventId:unknown,targetOrder:unknown,expectedRevision:unknown):Promise<Row>{
   if(!formationCapable())throw new GameplayError('party_event_formation_unavailable');
   if(!isPartyEventTargetOrderV1(targetOrder)||!Number.isSafeInteger(expectedRevision)||Number(expectedRevision)<1)
    throw new GameplayError('party_event_formation_invalid_strategy');
   return rpc<Row>('party_event_strategy_save_server_v1',{p_account_id:accountId,p_event_id:uuid(eventId,'party_event_formation_invalid_strategy'),
    p_target_order:targetOrder,p_expected_revision:expectedRevision});
  },
  /** Chooses (once) and pays (once) the caller's Day 8 reward. */
  async claim(accountId:string,eventId:unknown,choice:unknown,professionSkill:unknown):Promise<Row>{
   const id=uuid(eventId,'invalid_party_event_request');
   if(choice!==null&&choice!==undefined&&!['warrior','artisan','companion'].includes(choice as string))throw new GameplayError('invalid_party_event_reward_choice');
   if(professionSkill!==undefined&&typeof professionSkill!=='string')throw new GameplayError('profession_target_required');
   const quote=await rpc<{status:string;pays?:boolean;paysXp?:boolean;bundle:PartyEventRewardBundle;sigils:number;state:GameState;revision:number}>(
    'party_event_reward_quote_server_v1',{p_account_id:accountId,p_event_id:id,p_choice:choice??null});
   if(quote.status==='granted')return {status:'already_claimed',bundle:quote.bundle,sigilsGranted:quote.sigils};
   // A test run beyond the week's paid ones shows its reward and pays nothing; the save stays as it is.
   if(quote.pays===false)return rpc<Row>('party_event_reward_close_unpaid_server_v1',{p_account_id:accountId,p_event_id:id});
   // XP opens levels and content and cannot be taken back, so a test that is refunded afterwards pays the rest without it.
   const next=quote.paysXp===false?applyPartyEventReward(quote.state,{...quote.bundle,combatXp:0,skillXp:0})
    :applyPartyEventReward(quote.state,quote.bundle,professionSkill as SkillId|undefined);
   return rpc<Row>('party_event_reward_commit_server_v1',{p_account_id:accountId,p_event_id:id,p_expected_revision:quote.revision,p_state:next});
  },
  /** Testers only: moves their test event along, or fights a finale or a trail encounter again. */
  async test(accountId:string,eventId:unknown,action:unknown,day:unknown):Promise<Row>{
   const id=uuid(eventId,'invalid_party_event_request');
   if(!TEST_ACTIONS.includes(action as typeof TEST_ACTIONS[number])||(action==='encounter_again')!==(day!==undefined)
    ||(day!==undefined&&(!Number.isInteger(day)||Number(day)<1||Number(day)>6)))throw new GameplayError('invalid_party_event_request');
   const before=(await rpc<Row>('party_event_status_server_v1',{p_account_id:accountId})).event as Row|null;
   if(!before||before.eventId!==id||before.isTest!==true)throw new GameplayError('party_event_test_closed');
   if((await formationSource(accountId,id)).strategy&&!formationCapable())throw new GameplayError('party_event_formation_unavailable');
   const members=(before.members as Row[]).map(member=>String(member.accountId));
   if(action==='to_finale'||action==='encounter_again')await saveAllLoadouts(before,members);
   await rpc('party_event_test_action_server_v1',{p_account_id:accountId,p_event_id:id,p_action:action,p_day:day??null});
   // The next try uses the gear everyone wears now, not the gear of the last one.
   if(action==='finale_again')await saveAllLoadouts(before,members);
   return controller.status(accountId);
  },
  async rankings(accountId:string,params:URLSearchParams):Promise<Row>{
   const difficulty=params.get('difficulty')??'standard',metric=params.get('metric')??'depth',week=params.get('week'),size=params.get('partySize');
   if(!DIFFICULTIES.includes(difficulty as WeeklyPartyDifficulty)||!METRICS.includes(metric as typeof METRICS[number])
    ||(week!==null&&!Number.isFinite(Date.parse(week)))||(size!==null&&!['2','3','4'].includes(size)))throw new GameplayError('invalid_party_event_rankings');
   return rpc<Row>('party_event_rankings_server_v1',{p_account_id:accountId,p_event_starts_at:week,p_difficulty:difficulty,p_metric:metric,
    p_party_size:size===null?null:Number(size),p_limit:50});
  },
  /** The Sigil shop: this build's catalogue with the database's live prices and ownership. */
  async shop(accountId:string):Promise<Row>{
   const snapshot=await rpc<{sigils:number;lifetimeSigils:number;shopEnabled:boolean;highestCharacterLevel:number;offers:{offerId:string;price:number;enabled:boolean}[];
    ownedOfferIds:string[];ownedNameStyleIds:string[]}>('party_sigil_shop_snapshot_server_v1',{p_account_id:accountId});
   const live=new Map(snapshot.offers.map(offer=>[offer.offerId,offer] as const));
   return {sigils:count(snapshot.sigils,'invalid_party_sigil_snapshot'),lifetimeSigils:count(snapshot.lifetimeSigils,'invalid_party_sigil_snapshot'),
    shopEnabled:snapshot.shopEnabled===true,highestCharacterLevel:count(snapshot.highestCharacterLevel,'invalid_party_sigil_snapshot'),ownedOfferIds:snapshot.ownedOfferIds,ownedNameStyleIds:snapshot.ownedNameStyleIds,
    // An offer this build does not know is ignored; one the database has not released is shown locked.
    offers:PARTY_SIGIL_SHOP_CATALOG_V1.map(offer=>({offerId:offer.id,price:live.get(offer.id)?.price??offer.sigils,
     available:live.get(offer.id)?.enabled===true&&(offer.grant.kind!=='gear_chest'||partySigilGearSecretValidV2(services.partySigilGearSecretV1))}))};
  },
  async purchase(accountId:string,offerId:unknown,request:unknown):Promise<Row>{
   const offer=typeof offerId==='string'?partySigilOfferV1(offerId):undefined;
   if(!offer||typeof request!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(request))throw new GameplayError('invalid_party_sigil_shop_request');
   const context={p_account_id:accountId,p_offer_id:offer.id,p_request_id:request};
   if(offer.grant.kind!=='gear_chest')return rpc<Row>('party_sigil_shop_purchase_server_v1',{...context,p_roll:services.randomRoll()});
   // Read a committed receipt first, even after the gear feature or secret
   // has been turned off. Never use the legacy raw-stack purchase lane.
   const quote=await rpc<{receipt?:Row;revision?:number;ownerCharacterId?:string}>('party_sigil_gear_quote_server_v2',context);
   if(quote.receipt)return quote.receipt;
   const secret=services.partySigilGearSecretV1;
   if(!partySigilGearSecretValidV2(secret))throw new GameplayError('party_sigil_offer_unavailable');
   if(!Number.isSafeInteger(quote.revision)||!quote.ownerCharacterId)throw new GameplayError('invalid_party_sigil_storage');
   const minted=mintPartySigilGearV2({accountId,ownerCharacterId:quote.ownerCharacterId,offerId:offer.id,requestId:request,tier:offer.grant.tier,secret});
   return rpc<Row>('party_sigil_gear_purchase_server_v2',{...context,p_expected_revision:quote.revision,p_item_roll:minted.itemRoll,p_copy:minted.copy});
  },
 };
 return controller;
}
export type PartyEventController=ReturnType<typeof makePartyEventController>;

/** HTTP surface under /coop/party-event. Returns null for a path it does not own. */
export async function routePartyEvent(controller:PartyEventController,accountId:string,request:Request,path:string,
 json:(value:unknown,status?:number)=>Response):Promise<Response|null>{
 const match=path.match(/\/coop\/party-event(?:\/(start|enroll|donate|path|loadout|strategy|reward|test|rankings|shop))?$/);
 if(!match)return null;
 const action=match[1];
 try{
  if(request.method==='GET'){
   if(!action)return json(await controller.status(accountId));
   if(action==='rankings')return json(await controller.rankings(accountId,new URL(request.url).searchParams));
   if(action==='shop')return json(await controller.shop(accountId));
   return json({error:'method_not_allowed'},405);
  }
  if(request.method!=='POST'||!action||action==='rankings')return json({error:'method_not_allowed'},405);
  const raw=await request.text();
  if(raw.length>1024)return json({error:'request_too_large'},413);
  let body:unknown;
  try{body=raw?JSON.parse(raw):{};}catch{throw new GameplayError('invalid_json');}
  if(!body||typeof body!=='object'||Array.isArray(body))throw new GameplayError('invalid_party_event_request');
  const input=body as Row;
  const only=(...keys:string[])=>{if(Object.keys(input).some(key=>!keys.includes(key)))throw new GameplayError('invalid_party_event_request');};
  switch(action){
   case 'start':only('difficulty','family','formationVersion');return json(await controller.start(accountId,input.difficulty,input.family,input.formationVersion));
   case 'test':only('eventId','action','day');return json(await controller.test(accountId,input.eventId,input.action,input.day));
   case 'enroll':only('eventId');return json(await controller.enroll(accountId,input.eventId));
   case 'donate':only('orderId','quantity','requestId');return json(await controller.donate(accountId,input.orderId,input.quantity,input.requestId));
   case 'path':only('eventId','day','slot');return json(await controller.pathVote(accountId,input.eventId,input.day,input.slot));
   case 'loadout':only('eventId','characterId','loadoutId','companionId');return json(await controller.refreshLoadout(accountId,input));
   case 'strategy':only('eventId','targetOrder','expectedRevision');return json(await controller.strategy(accountId,input.eventId,input.targetOrder,input.expectedRevision));
   case 'reward':only('eventId','choice','professionSkill');return json(await controller.claim(accountId,input.eventId,input.choice,input.professionSkill));
   default:only('offerId','requestId');return json(await controller.purchase(accountId,input.offerId,input.requestId));
  }
 }catch(error){
  const message=error instanceof Error?error.message:'server_error',status=partyEventErrorStatus(message);
  if(status===null)throw error;
  return json({error:message.toLowerCase()},status);
 }
}
