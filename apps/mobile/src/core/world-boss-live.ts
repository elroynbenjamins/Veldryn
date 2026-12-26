/**
 * World Boss — the client's view of the live event.
 *
 * The server (`/functions/v1/world-boss`) owns every rule. This module only
 * names the reply shapes and turns a recorded fight into the fight screen's
 * input. Nothing here decides an outcome.
 */
import {WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108,type WorldBossAttemptReceiptV108,type WorldBossChestKindV108} from '../../../../backend/src/server/combat/v2/world-boss-season-v108';
import type {WorldBossPublicBoardV114} from '../../../../backend/src/server/combat/v2/world-boss-public-rankings-v114';
import type {worldSigilShopViewV108,WorldSigilReceiptV108} from '../../../../backend/src/server/combat/v2/world-boss-sigil-shop-v108';
import {ALL_COMBAT_COMPANIONS} from '../content/combat-companions';
import type {WorldBossReplayInput} from './world-boss-replay-presentation';

/** Compiles the feature out of a build when false. The server decides who may actually enter. */
export const WORLD_BOSS_CLIENT_ENABLED=true;
/** Whether the server has released World Bosses to this signed-in account. Set by the app's entry probe. */
let releasedToAccount=false;
export function setWorldBossReleasedToAccount(released:boolean):void{releasedToAccount=released;}
/**
 * A World Boss build is only offered to accounts that can enter: the server has released the mode to this account
 * (so during a tester-only period nobody else sees a setting for a mode they cannot open) and it has two characters.
 */
export function worldBossLoadoutOffered(state:{otherCharacters?:readonly unknown[]}|null|undefined):boolean{
 return WORLD_BOSS_CLIENT_ENABLED&&releasedToAccount&&(state?.otherCharacters?.length??0)>=1;
}

/** Where the boss becomes Exposed and Enraged, in percent of its health: the server's own rule. */
export const WORLD_BOSS_PHASE_MARKS={exposed:WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[0]/100,enraged:WORLD_BOSS_PHASE_THRESHOLDS_BPS_V108[1]/100} as const;
export type WorldBossLiveBossId='hollowroot'|'sunscar'|'frostmarch';
/** What is left in an event that is over: unopened chests and an attempt the server still holds. Chests never expire. */
export interface WorldBossLiveEarlier{eventId:string;bossId:WorldBossLiveBossId;endsAtMs:number;pendingRequestId:string|null;
 chests:{sourceKey:string;kind:WorldBossChestKindV108;opened:boolean}[]}
export type WorldBossLiveTrack='fortifications'|'fieldProvisions'|'siegecraft';
export type WorldBossLiveReceipt=WorldBossAttemptReceiptV108;
export type WorldBossLiveBoard=WorldBossPublicBoardV114;
export type WorldBossLiveShop=ReturnType<typeof worldSigilShopViewV108>;
export type WorldBossLiveShopReceipt=WorldSigilReceiptV108;
export interface WorldBossLivePartyMember{characterId:string;name:string;classId:string;role:'tank'|'damage'|'support';level:number;combatPower:number;companionId:string|null;
 /** Name of the saved build assigned to World Bosses that this character fights in; null or absent when it fights as it stands. */
 build?:string|null;
 /** True while this character is in a live dungeon run: the party cannot attack until it is out. */
 busy?:boolean;
 /** Its companion is on a Sanctuary Expedition, so it fights without one. A companion on a scouting trip fights. */
 companionAway?:string|null;
 /** Why the assigned build is not used, or only in part. */
 buildProblem?:'missing'|'unusable'|'incomplete'|null}
export interface WorldBossLiveTonic{itemId:string;name:string;quantity:number;bagQuantity?:number;bankQuantity?:number}
export interface WorldBossLiveSupplyBundle{track:WorldBossLiveTrack;materials:{itemId:string;name:string;quantity:number;held:number}[];affordable:boolean}
/** One of the account's characters, as offered for the party when the account has more than fit. */
export interface WorldBossLiveRosterEntry{characterId:string;name:string;classId:string;level:number}
export interface WorldBossPersonalSelection{characterId:string;companionId:string;loadoutId:string|null;tonicItemId:string|null}
export interface WorldBossPersonalSetup{schema:'wb_personal_v113';fighters:WorldBossPersonalSelection[]}
export type WorldBossPersonalDraft=Record<string,Partial<Omit<WorldBossPersonalSelection,'characterId'>>>;
export interface WorldBossLivePreparation{party:WorldBossLivePartyMember[];tonics:WorldBossLiveTonic[];saveRevision:number;supplies:WorldBossLiveSupplyBundle[];roster?:WorldBossLiveRosterEntry[];
 personalSetupVersion?:'wb_personal_v113';
 personalRoster?:WorldBossLiveRosterEntry[];
 personalTonics?:WorldBossLiveTonic[];
 personalCompanions?:{id:string;expedition:boolean;scouting:boolean}[];
 personalLoadouts?:{characterId:string;loadouts:{id:string;name:string}[];defaultId:string|null;companionId:string|null}[];
 campBundles:Record<WorldBossLiveTrack,number>|null;campGoals:{tier1At:number;tier2At:number}|null}
/** Local draft only. Server independently verifies ownership and stock from its locked save. */
export function worldBossPersonalDraft(prep:WorldBossLivePreparation|undefined|null,draft:WorldBossPersonalDraft):WorldBossPersonalSetup{
 const taken=new Set<string>();
 const fighters=(prep?.party??[]).map(member=>{
  const id=member.characterId,options=prep?.personalLoadouts?.find(p=>p.characterId===id),chosen=draft[id]??{};
  const candidate=chosen.companionId??options?.companionId??member.companionId??'';
  const companionId=(!taken.has(candidate)&&prep?.personalCompanions?.some(c=>c.id===candidate))?candidate:'';
  if(companionId)taken.add(companionId);
  const loadoutId=chosen.loadoutId===undefined?(options?.defaultId??null):chosen.loadoutId;
  return {characterId:id,companionId,loadoutId:loadoutId??null,tonicItemId:chosen.tonicItemId??null};
 });
 return {schema:'wb_personal_v113',fighters};
}
export function worldBossPersonalStock(setup:WorldBossPersonalSetup,tonics:readonly WorldBossLiveTonic[],except?:string){
 const rows=tonics.map(tonic=>({...tonic,selected:setup.fighters.filter(f=>f.characterId!==except&&f.tonicItemId===tonic.itemId).length}));
 for(const fighter of setup.fighters)if(fighter.characterId!==except&&fighter.tonicItemId&&!rows.some(t=>t.itemId===fighter.tonicItemId)){
  rows.push({itemId:fighter.tonicItemId,name:fighter.tonicItemId,quantity:0,selected:setup.fighters.filter(f=>f.characterId!==except&&f.tonicItemId===fighter.tonicItemId).length});
 }
 return rows;
}
export function worldBossPersonalReady(setup:WorldBossPersonalSetup,tonics:readonly WorldBossLiveTonic[],prep?:WorldBossLivePreparation|null):boolean{
 const fighters=setup.fighters,ids=fighters.map(f=>f.companionId);
 return fighters.length>=2&&fighters.length<=3&&ids.every(Boolean)&&new Set(ids).size===ids.length&&
  (!prep||fighters.every(f=>prep.personalCompanions?.some(c=>c.id===f.companionId)&&(f.loadoutId===null||prep.personalLoadouts?.find(p=>p.characterId===f.characterId)?.loadouts.some(l=>l.id===f.loadoutId))))&&
  fighters.every(f=>!f.tonicItemId||tonics.some(t=>t.itemId===f.tonicItemId&&t.quantity>=fighters.filter(x=>x.tonicItemId===t.itemId).length));
}
export interface WorldBossLiveOverview{
 eventId:string;bossId:WorldBossLiveBossId;startsAtMs:number;endsAtMs:number;open:boolean;
 phase:'armored'|'exposed'|'enraged';remainingBps:number;defeated:boolean;worldMaxHp:number;remainingHp:number;
 campLevels:Record<WorldBossLiveTrack,0|1|2>;attemptsLeft:number;donationsLeft:number;
 /** Attempts fought so far; `attempts` lists the latest ones only. `unlimitedAttempts`: a tester without the limit of three. */
 attemptsUsed?:number;unlimitedAttempts?:boolean;
 sigilsThisEvent:number;sigilCap:number;impactTotal:number;creditedTotal:number;pendingRequestId:string|null;
 attempts:WorldBossLiveReceipt[];chests:{sourceKey:string;kind:WorldBossChestKindV108;opened:boolean}[];
 walletBalance:number;shop:WorldBossLiveShop;preparation:WorldBossLivePreparation|null;
 earlier:WorldBossLiveEarlier[];waitingRewards:number;
 /** Rewards that reached the save while the server answered: the app reads the save again. */
 deliveredRewards:number;
}
/** The screen between events. */
export interface WorldBossLiveRest{eventId:null;walletBalance:number;earlier:WorldBossLiveEarlier[];waitingRewards:number;deliveredRewards:number}
export type WorldBossLiveView=WorldBossLiveOverview|WorldBossLiveRest;
export interface WorldBossLiveChestReceipt{sourceKey:string;kind:WorldBossChestKindV108;
 resources:{itemId:string;name:string;quantity:number}[];
 gear:null|{instanceId:string;itemId:string;name:string;rarity:string;quality:number;skill:string;slot:string;gatheringSpeedBasisPoints:number;
  bonusStats:{stat:string;skill:string;bonusBasisPoints:number}[]}}
export interface WorldBossLiveReplay{
 bossId:string;phase:'armored'|'exposed'|'enraged';tonicItemId:string|null;
 party:{characterId:string;name:string;classId:string;level:number;maxHp:number;companionId:string|null;tonicItemId?:string|null}[];
 events:{round:number;type:string;abilityId:string;actorId?:string;targetId?:string;amount?:number;absorbed?:number;detail?:string}[];
 ledger:{characterId:string;role:string;bossHpDamage:number;effectiveHealing:number;shieldConsumed:number;tankProtection:number;
  cleansePrevented:number;interrupts:number;companionAssists:number;survived:boolean;damageDone?:number;damageTaken?:number;shieldGranted?:number;companionContribution?:{damage:number;healing:number;shieldGranted:number}}[];
}

export function worldBossCompanionName(companionId:string|null|undefined):string|null{
 if(!companionId)return null;
 return ALL_COMBAT_COMPANIONS.find(row=>row.id===companionId)?.name??null;
}
const COMPANION_BEAT:Readonly<Record<string,string>>={companion_strike:'strike',companion_heal:'heal',companion_shield:'shield'};
/**
 * A recorded fight as the fight screen plays it. A companion's assist is shown
 * as an action of its character, named after the companion.
 */
export function worldBossLiveBattleInput(replay:WorldBossLiveReplay,receipt:Pick<WorldBossLiveReceipt,'worldHpBefore'|'worldHpDamage'>,worldMaxHp:number,
 reduceMotion:boolean):Omit<WorldBossReplayInput,'party'>&{party:{characterId:string;name:string;classId:string;maxHp:number;tonicItemId?:string|null;companionId?:string|null}[]}{
 const events=replay.events.map(e=>{
  const type=COMPANION_BEAT[e.type];
  if(!type)return e;
  const name=worldBossCompanionName(e.abilityId.replace(/^COMPANION_/,''));
  return {...e,type,abilityId:name?name.toUpperCase().replace(/[^A-Z0-9]+/g,'_').replace(/^_+|_+$/g,''):e.abilityId};
 });
 return {bossId:replay.bossId,phase:replay.phase,tonicItemId:replay.tonicItemId,
  party:replay.party.map(p=>({characterId:p.characterId,name:p.name,classId:p.classId,maxHp:p.maxHp,companionId:p.companionId,...(p.tonicItemId!==undefined?{tonicItemId:p.tonicItemId}:{})})),
  events,ledger:replay.ledger,reduceMotion,
  world:{maxHp:Math.max(1,worldMaxHp),hpBefore:receipt.worldHpBefore,creditedHp:receipt.worldHpDamage}};
}

/** A fresh idempotency key for one tap. Retrying the same tap must reuse it. */
export function newWorldBossRequestId(kind:'attack'|'donate'|'buy',random:()=>number=Math.random,nowMs=Date.now()):string{
 return `wb-${kind}-${nowMs.toString(36)}-${Math.floor(random()*0xffffffff).toString(36).padStart(7,'0')}`;
}
export type WorldBossLiveErrorKind='hidden'|'no_event'|'no_attempts'|'closed'|'released'|'tonic'|'supplies'|'sigils'|'busy'|'crowded'|'pending'|'two_characters'|'character'|'save'|'changed'|
 'in_dungeon'|'offline'|'other';
/** What a refusal means to the player. `hidden` = not released for this account: show nothing. */
export function worldBossLiveErrorKind(code:string):WorldBossLiveErrorKind{
 if(code==='feature_disabled')return 'hidden';
 if(/v110_busy$/.test(code))return 'crowded';
 if(/attempt_in_progress/.test(code))return 'pending';
 if(/invalid_personal_(setup|companion|loadout)/.test(code))return 'changed';
 if(/two_characters_required/.test(code))return 'two_characters';
 if(/character_required/.test(code))return 'character';
 if(/save_refused/.test(code))return 'save';
 if(/no_event|unknown_event/.test(code))return 'no_event';
 if(/no_attempts_left/.test(code))return 'no_attempts';
 // The server gave up on an attempt whose fight kept failing: the attempt and its tonic are back with the player.
 if(/attempt_released/.test(code))return 'released';
 if(/event_closed|shop_closed|closed/.test(code))return 'closed';
 if(/tonic/.test(code))return 'tonic';
 if(/supplies/.test(code))return 'supplies';
 if(/insufficient|sold_out|limit/.test(code))return 'sigils';
 if(/character_busy/.test(code))return 'in_dungeon';
 if(/world_moved|save_moved|reservation|pending/.test(code))return 'busy';
 if(code==='world_boss_unavailable'||code==='network')return 'offline';
 return 'other';
}
/**
 * What a failed command means for its request ID and the screen. The ID stays only while the outcome is unknown (no
 * answer, a server fault): the retry then finds what the first try did. Every refusal is an outcome, so its ID is
 * finished, and a 409 also means the screen is out of date.
 */
export function worldBossAfterFailure(status:number,code:string):{keepId:boolean;reload:boolean}{
 const answered=status>=400&&status<500&&status!==408&&status!==429&&status!==401&&code!=='network';
 return {keepId:!answered,reload:status===409};
}
/** Hands out numbers for overlapping reads: only an answer that is newer than everything shown may be shown. */
export function worldBossOrder(){
 let issued=0,shown=0;
 return {next:():number=>++issued,
  /** True when this answer is the newest so far. */
  accept:(ticket:number):boolean=>{if(ticket<=shown)return false;shown=ticket;return true;}};
}
/** Time without a tap after which the changed party is sent. */
export const WORLD_BOSS_PARTY_DEBOUNCE_MS=400;

export const WORLD_BOSS_PARTY_SIZE=3;
/**
 * Tapping a character in the party picker. A member leaves unless that would drop the party below two; a
 * non-member joins unless the party is full. Returns the same array when the tap changes nothing.
 */
export function worldBossPartyToggle(party:readonly string[],characterId:string):readonly string[]{
 if(party.includes(characterId))return party.length>2?party.filter(id=>id!==characterId):party;
 return party.length<WORLD_BOSS_PARTY_SIZE?[...party,characterId]:party;
}
/** A remembered choice is used only while it is still two or three different characters of the offered roster. */
export function worldBossPartyChoice(saved:unknown,roster:readonly {characterId:string}[]|undefined):string[]|null{
 if(!roster||!Array.isArray(saved)||saved.length<2||saved.length>WORLD_BOSS_PARTY_SIZE||new Set(saved).size!==saved.length)return null;
 return saved.every(id=>typeof id==='string'&&roster.some(row=>row.characterId===id))?[...saved] as string[]:null;
}
