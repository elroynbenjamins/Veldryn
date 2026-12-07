/**
 * 2.0 account Faith foundation. Pure migration/ownership policy only.
 * Do not activate from client normalization: the trusted save authority must
 * settle legacy reservations and persist the migration in one transaction.
 */
import {totalXpAtLevel,levelFromXp} from './progression';

export interface AccountFaithProgressV1 {
  version: 1;
  /** Lifetime earned XP, including legacy XP above the eventual mastery cap. */
  earnedXp: number;
  /** Faith level computed at migration time under the pre-rework XP curve.
   * Blessing and tier unlocks use max(currentLevel, this) so players never
   * lose access to buffs they already earned. */
  guaranteedBlessingLevel?: number;
}
export interface FaithMigrationCharacter {
  id: string;
  faithXp?: number;
  skillXp?: number;
  hasFaithActivity?: boolean;
  hasFaithReservation?: boolean;
}
export type FaithMigrationPlan =
  | {status:'ready'; progress:AccountFaithProgressV1; migrated:boolean}
  | {status:'blocked'; reason:'duplicate_character'|'invalid_xp'|'unsettled_practice'; characterIds:string[]};

const legacyCap=totalXpAtLevel(100);
const validXp=(xp:unknown):xp is number=>typeof xp==='number'&&Number.isSafeInteger(xp)&&xp>=0;
const validOptionalXp=(xp:unknown)=>xp===undefined||validXp(xp);

/** Existing character Faith and skills[] are mirrors, not additive ledgers.
 * Preserve the larger legitimate legacy mirror once per unique character.
 * Never re-import mirrors after the account record has been committed.
 * Active or orphaned reservations must be settled/refunded before cutover.
 */
export function planAccountFaithMigration(
  roster:readonly FaithMigrationCharacter[],
  existing?:AccountFaithProgressV1
):FaithMigrationPlan {
  if(existing!==undefined){
    if(existing.version!==1||!validXp(existing.earnedXp))
      return {status:'blocked',reason:'invalid_xp',characterIds:[]};
    return {status:'ready',progress:existing,migrated:false};
  }
  const seen=new Set<string>(),duplicates=new Set<string>();
  for(const row of roster){
    if(!row.id||seen.has(row.id))duplicates.add(row.id);
    seen.add(row.id);
  }
  if(duplicates.size)return {status:'blocked',reason:'duplicate_character',characterIds:[...duplicates]};
  const invalid=roster.filter(row=>!validOptionalXp(row.faithXp)||!validOptionalXp(row.skillXp)
    ||(row.faithXp??0)>legacyCap||(row.skillXp??0)>legacyCap);
  if(invalid.length)return {status:'blocked',reason:'invalid_xp',characterIds:invalid.map(row=>row.id)};
  const unsettled=activeFaithPracticeOwners(roster);
  if(unsettled.length)return {status:'blocked',reason:'unsettled_practice',characterIds:unsettled};
  const earnedXp=roster.reduce((sum,row)=>sum+Math.max(row.faithXp??0,row.skillXp??0),0);
  if(!validXp(earnedXp))return {status:'blocked',reason:'invalid_xp',characterIds:[]};
  const guaranteedBlessingLevel=Math.min(100,levelFromXp(earnedXp));
  return {status:'ready',progress:{version:1,earnedXp,guaranteedBlessingLevel:guaranteedBlessingLevel>0?guaranteedBlessingLevel:undefined},migrated:true};
}

/** Include parked characters and orphaned escrow, not just the visible hero. */
export function activeFaithPracticeOwners(roster:readonly FaithMigrationCharacter[]):string[]{
  return [...new Set(roster.filter(row=>row.hasFaithActivity||row.hasFaithReservation).map(row=>row.id))];
}

/** Advisory policy; production acquisition must also lock the account row.
 * Queued activities acquire ownership at execution, not when enqueued.
 */
export function canStartAccountFaithPractice(roster:readonly FaithMigrationCharacter[],characterId:string):boolean{
  return roster.some(row=>row.id===characterId)&&activeFaithPracticeOwners(roster).length===0;
}

/** Apply an already-authorized XP award without discarding migrated overflow.
 * The caller supplies the approved 2.0 mastery threshold; no new curve is
 * silently chosen here. Transaction/replay handling belongs to the authority.
 */
export function creditAccountFaithXp(progress:AccountFaithProgressV1,award:number,masteryXp:number){
  if(progress.version!==1||!validXp(progress.earnedXp)||!validXp(award)||!validXp(masteryXp)||masteryXp===0)
    throw new Error('Invalid account Faith XP credit.');
  const creditedXp=Math.min(award,Math.max(0,masteryXp-progress.earnedXp));
  return {progress:{...progress,earnedXp:progress.earnedXp+creditedXp},creditedXp};
}
