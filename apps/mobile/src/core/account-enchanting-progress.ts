import type {EquipmentCraftJob,GameState,SkillState} from './types';
import {levelFromXp,progressWithinLevel,totalXpAtLevel} from './progression';

/** Read-only mirror of the authoritative account_enchanting_v1 row.
 * Only the locked migration and the trusted Enchanting settlement writers may
 * install it. Never derive this marker by summing character XP on client load.
 *
 * Shape copies Exploration (account-exploration-progress.ts); the merge rule
 * copies Faith (account-faith-v2.ts): earnedXp is the sum, over unique
 * characters, of the largest legitimate legacy mirror, and the level is
 * recomputed from that sum on the ordinary profession curve. */
export type AccountEnchantingProgressV1={
 version:1;
 accountId:string;
 xp:number;
};

const MASTERY_XP=totalXpAtLevel(100);
const validXp=(xp:unknown):xp is number=>typeof xp==='number'&&Number.isSafeInteger(xp)&&xp>=0;

export function normalizeAccountEnchantingProgress(value:unknown):AccountEnchantingProgressV1|undefined{
 if(!value||typeof value!=='object')return;
 const v=value as Partial<AccountEnchantingProgressV1>;
 if(v.version!==1||typeof v.accountId!=='string'||!v.accountId||v.accountId.length>128||
  !validXp(v.xp))return;
 // The mirror carries exactly the authoritative fields: any extra key would
 // fail the server's projection-drift guard.
 return {version:1,accountId:v.accountId,xp:v.xp};
}

export function accountEnchantingProgress(state:Pick<GameState,'account'>){
 const p=normalizeAccountEnchantingProgress((state.account as {enchantingProgress?:unknown}).enchantingProgress);
 return p&&state.account.longTermAccountScopeId===p.accountId?p:undefined;
}

/** Legacy skills remain untouched, including on parked characters. */
export function enchantingSkillView(state:Pick<GameState,'account'|'skills'>):SkillState{
 const p=accountEnchantingProgress(state);
 return p?{skillId:'enchanting',xp:p.xp,level:levelFromXp(p.xp)}:
  state.skills.find(s=>s.skillId==='enchanting')??{skillId:'enchanting',xp:0,level:1};
}
export function projectEnchantingSkillRows(state:Pick<GameState,'account'|'skills'>):SkillState[]{
 const p=accountEnchantingProgress(state);
 return p?state.skills.map(s=>s.skillId==='enchanting'?enchantingSkillView(state):s):state.skills;
}
/** Shared progress bar uses the same curve as the displayed account level. */
export function enchantingSkillProgressWithinLevel(state:Pick<GameState,'account'|'skills'>){
 const s=enchantingSkillView(state);
 return progressWithinLevel(s.xp,s.level);
}
/** Convenience for the many call sites that only need the gating level. */
export function enchantingLevel(state:Pick<GameState,'account'|'skills'>){
 return enchantingSkillView(state).level;
}

/* ---------------------------------------------------------------------------
 * Migration planning (Faith's merge rule over the Exploration row shape).
 * ------------------------------------------------------------------------ */

export interface EnchantingMigrationCharacter{
 id:string;
 /** skills[] Enchanting XP. */
 enchantingXp?:number;
 /** Any second legacy mirror that an older save kept for the same character. */
 mirrorXp?:number;
 hasActiveEnchantingJob?:boolean;
 hasEnchantingReservation?:boolean;
}
export type EnchantingMigrationPlan=
 |{status:'ready';progress:AccountEnchantingProgressV1;migrated:boolean}
 |{status:'blocked';reason:'duplicate_character'|'invalid_xp'|'unsettled_enchanting';characterIds:string[]};

const validOptionalXp=(xp:unknown)=>xp===undefined||validXp(xp);

/** Existing character Enchanting rows are mirrors, not additive ledgers.
 * Preserve the larger legitimate legacy mirror once per unique character.
 * Never re-import mirrors after the account record has been committed.
 * Active or orphaned Forge reservations must be settled before cutover. */
export function planAccountEnchantingMigration(
 accountId:string,
 roster:readonly EnchantingMigrationCharacter[],
 existing?:AccountEnchantingProgressV1
):EnchantingMigrationPlan{
 if(!accountId||accountId.length>128)return {status:'blocked',reason:'invalid_xp',characterIds:[]};
 if(existing!==undefined){
  if(existing.version!==1||!validXp(existing.xp)||existing.accountId!==accountId)
   return {status:'blocked',reason:'invalid_xp',characterIds:[]};
  return {status:'ready',progress:existing,migrated:false};
 }
 const seen=new Set<string>(),duplicates=new Set<string>();
 for(const row of roster){
  if(!row.id||seen.has(row.id))duplicates.add(row.id);
  seen.add(row.id);
 }
 if(duplicates.size)return {status:'blocked',reason:'duplicate_character',characterIds:[...duplicates]};
 const invalid=roster.filter(row=>!validOptionalXp(row.enchantingXp)||!validOptionalXp(row.mirrorXp)
  ||(row.enchantingXp??0)>MASTERY_XP||(row.mirrorXp??0)>MASTERY_XP);
 if(invalid.length)return {status:'blocked',reason:'invalid_xp',characterIds:invalid.map(row=>row.id)};
 const unsettled=activeEnchantingOwners(roster);
 if(unsettled.length)return {status:'blocked',reason:'unsettled_enchanting',characterIds:unsettled};
 const xp=roster.reduce((sum,row)=>sum+Math.max(row.enchantingXp??0,row.mirrorXp??0),0);
 if(!validXp(xp))return {status:'blocked',reason:'invalid_xp',characterIds:[]};
 return {status:'ready',progress:{version:1,accountId,xp},migrated:true};
}

/** Include parked characters and orphaned Forge escrow, not just the visible hero. */
export function activeEnchantingOwners(roster:readonly EnchantingMigrationCharacter[]):string[]{
 return [...new Set(roster.filter(row=>row.hasActiveEnchantingJob||row.hasEnchantingReservation).map(row=>row.id))];
}

/* ---------------------------------------------------------------------------
 * Ownership lock. Two characters must not enchant into the same ledger at once.
 * ------------------------------------------------------------------------ */

const ENCHANTING_JOB_PREFIXES=['gem_combine:','gem_refine:'];
/** Does this Forge job credit the shared Enchanting ledger? */
export function isEnchantingCraftJob(job:Pick<EquipmentCraftJob,'recipeId'>,recipeSkillId?:string){
 return recipeSkillId==='enchanting'||ENCHANTING_JOB_PREFIXES.some(prefix=>job.recipeId.startsWith(prefix));
}
/** The character holding the ledger right now: the owner of any Enchanting job
 * that has not been claimed yet. The authoritative lock lives on the account row;
 * this is the offline-safe mirror of it. */
export function accountEnchantingOwner(state:Pick<GameState,'account'>,nowMs?:number):string|undefined{
 const p=accountEnchantingProgress(state);
 if(!p)return undefined;
 const queue=state.account.equipmentCraftingQueue??[];
 const held=queue.filter(job=>isEnchantingCraftJob(job)&&(nowMs===undefined||job.completesAtMs>nowMs));
 return held[0]?.ownerCharacterId;
}
/** Advisory policy; production acquisition must also lock the account row. */
export function canStartAccountEnchanting(state:Pick<GameState,'account'>,characterId:string,nowMs?:number):boolean{
 if(!accountEnchantingProgress(state))return true;
 const owner=accountEnchantingOwner(state,nowMs);
 return !owner||owner===characterId;
}
export function assertAccountEnchantingOwnership(state:Pick<GameState,'account'>,characterId:string,nowMs?:number){
 if(!canStartAccountEnchanting(state,characterId,nowMs))
  throw new Error('Another character is already enchanting; settle their Forge job first.');
}

/* ---------------------------------------------------------------------------
 * Rate freeze. A job settles on the level captured at its previous settlement
 * boundary (reservation), never on a newly merged account level for work that
 * already elapsed. On the next boundary the latest shared level is captured.
 * ------------------------------------------------------------------------ */

export function normalizeEnchantingJobLevel(value:unknown){
 return typeof value==='number'&&Number.isInteger(value)&&value>=1&&value<=100?value:undefined;
}
/** Level to capture when a new Enchanting job or batch is reserved. */
export function nextEnchantingJobLevel(state:Pick<GameState,'account'|'skills'>){
 return accountEnchantingProgress(state)?enchantingSkillView(state).level:undefined;
}
/** Level an in-flight job must settle at. Old saves lacking a capture use the
 * historical character rate, never the account's latest merged level. */
export function enchantingJobLevel(state:Pick<GameState,'account'|'skills'>,job?:Pick<EquipmentCraftJob,'enchantingLevel'>){
 if(!accountEnchantingProgress(state))return enchantingSkillView(state).level;
 return normalizeEnchantingJobLevel(job?.enchantingLevel)
  ??normalizeEnchantingJobLevel(state.skills.find(s=>s.skillId==='enchanting')?.level)??1;
}

/* ---------------------------------------------------------------------------
 * Credit. Mirrors the authoritative server award so offline play agrees.
 * ------------------------------------------------------------------------ */

/** Apply an already-authorized XP award to the shared ledger. The caller
 * supplies the approved mastery threshold; no new curve is chosen here.
 * Transaction/replay handling belongs to the save authority. */
export function creditAccountEnchantingXp(progress:AccountEnchantingProgressV1,award:number,masteryXp:number=MASTERY_XP){
 if(progress.version!==1||!validXp(progress.xp)||!validXp(award)||!validXp(masteryXp)||masteryXp===0)
  throw new Error('Invalid account Enchanting XP credit.');
 const creditedXp=Math.min(award,Math.max(0,masteryXp-progress.xp));
 return {progress:{...progress,xp:progress.xp+creditedXp},creditedXp};
}
/** State-level helper: credits the ledger when active, otherwise reports that
 * the caller must fall back to the character's own skills[] row. */
export function creditEnchantingXpToState(state:GameState,award:number):{state:GameState;credited:boolean}{
 const progress=accountEnchantingProgress(state);
 if(!progress)return {state,credited:false};
 const next=creditAccountEnchantingXp(progress,Math.max(0,Math.floor(award)));
 return {state:{...state,account:{...state.account,enchantingProgress:next.progress}},credited:true};
}
