/** Disabled 2.0 review: solo boss rematch cadence only, not a reward grant authority.
 * Durable reservation, locking, entitlement delivery and activation remain separate.
 * Do not substitute account event (World Boss, Party, Guild) identities here.
 */
export const CHARACTER_ZONE_BOSS_REVIEW_RELEASED = false;
export const ZONE_BOSS_REVIEW_RULESET = 'solo-zone-boss-character-v2-review' as const;
export type ZoneBossId = 'FALLEN_KNIGHT' | 'BOSS_002' | 'BOSS_003';
export const ZONE_BOSS_REVIEW_PROFILES = {
 FALLEN_KNIGHT: { level:25, period:'week', cap:3, cooldownMs:0, tier:2 },
 BOSS_002: { level:45, period:'week', cap:3, cooldownMs:300_000, tier:4 },
 BOSS_003: { level:60, period:'week', cap:3, cooldownMs:300_000, tier:5 },
} as const;
export type BossScope = {accountId:string; characterId:string; bossId:ZoneBossId};
export type BossReceipt = BossScope & {
 ruleset:typeof ZONE_BOSS_REVIEW_RULESET; receiptId:string;
 startedAtMs:number; completedAtMs:number; victory:boolean; mode:'rematch';
};
export type BossStatus = {cap:number; victories:number; remaining:number; readyAtMs:number; resetAtMs:number; pending:number; canStart:boolean};
const DAY=86_400_000;
function validTime(value:number){return Number.isSafeInteger(value)&&value>=0&&value<=8_640_000_000_000_000-DAY*7;}
function profile(scope:BossScope){
 if(!scope.accountId||!scope.characterId||!Object.prototype.hasOwnProperty.call(ZONE_BOSS_REVIEW_PROFILES,scope.bossId))throw new Error('invalid_solo_boss_scope');
 return ZONE_BOSS_REVIEW_PROFILES[scope.bossId];
}
function periodStart(ms:number,period:'week'|'day'){
 const day=Math.floor(ms/DAY);
 return (period==='week'?day-((day+3)%7):day)*DAY;
}
export function characterBossRewardKey(scope:BossScope,receiptId:string){
 profile(scope);if(!receiptId)throw new Error('invalid_boss_receipt');
 return JSON.stringify([ZONE_BOSS_REVIEW_RULESET,scope.accountId,scope.characterId,scope.bossId,receiptId]);
}
export function accountBossPityKey(scope:BossScope,dropFamily:string){
 profile(scope);if(!dropFamily)throw new Error('invalid_boss_drop_family');
 return JSON.stringify([ZONE_BOSS_REVIEW_RULESET,scope.accountId,scope.bossId,dropFamily]);
}
function validateReceipt(row:BossReceipt){
 profile(row);
 if(row.ruleset!==ZONE_BOSS_REVIEW_RULESET||row.mode!=='rematch'||!row.receiptId||typeof row.victory!=='boolean'||!validTime(row.startedAtMs)||!validTime(row.completedAtMs)||row.completedAtMs<row.startedAtMs)throw new Error('invalid_boss_receipt');
}
export function reviewCharacterBossStatus(scope:BossScope,receipts:readonly BossReceipt[],pendingStarts:readonly (BossScope&{startedAtMs:number})[],nowMs:number):BossStatus{
 const p=profile(scope);if(!validTime(nowMs))throw new Error('invalid_boss_clock');
 const start=periodStart(nowMs,p.period),resetAtMs=start+(p.period==='week'?7:1)*DAY;
 const same=(r:BossScope)=>r.accountId===scope.accountId&&r.characterId===scope.characterId&&r.bossId===scope.bossId;
 const ids=new Map<string,BossReceipt>();let last=-Infinity,victories=0,pending=0;
 for(const r of receipts){
  validateReceipt(r);if(r.accountId!==scope.accountId)throw new Error('foreign_account_boss_receipt');
  const previous=ids.get(r.receiptId);
  if(previous){if(characterBossRewardKey(previous,previous.receiptId)!==characterBossRewardKey(r,r.receiptId)||previous.startedAtMs!==r.startedAtMs||previous.completedAtMs!==r.completedAtMs||previous.victory!==r.victory)throw new Error('boss_receipt_conflict');continue;}
  ids.set(r.receiptId,r);
  if(r.completedAtMs>nowMs)throw new Error('future_boss_receipt');
  if(!same(r))continue;
  last=Math.max(last,r.startedAtMs);
  // A run belongs to the UTC period of its verified reservation; crossing reset cannot mint a second entitlement.
  if(r.victory&&r.startedAtMs>=start&&r.startedAtMs<resetAtMs)victories++;
 }
 for(const r of pendingStarts){
  profile(r);if(r.accountId!==scope.accountId||!validTime(r.startedAtMs)||r.startedAtMs>nowMs)throw new Error('invalid_pending_boss_start');
  if(!same(r))continue;
  last=Math.max(last,r.startedAtMs);pending++;
 }
 const readyAtMs=Number.isFinite(last)?last+p.cooldownMs:0;
 const remaining=Math.max(0,p.cap-victories);
 return {cap:p.cap,victories,remaining,readyAtMs,resetAtMs,pending,canStart:remaining>0&&pending===0&&readyAtMs<=nowMs};
}
/** The adapter must supply an immutable verified receipt, account-scoped history,
 * and execute the status check + reservation/settlement under a durable lock.
 * This pure function cannot credit XP/items or advance pity by itself.
 */
export function reviewCharacterBossVictory(scope:BossScope,history:readonly BossReceipt[],receipt:BossReceipt,verify:(r:Readonly<BossReceipt>)=>boolean){
 validateReceipt(receipt);profile(scope);
 if(receipt.accountId!==scope.accountId||receipt.characterId!==scope.characterId||receipt.bossId!==scope.bossId||!verify(receipt))throw new Error('unverified_boss_receipt');
 const prior=history.find(r=>r.receiptId===receipt.receiptId);
 if(prior){
  validateReceipt(prior);
  if(characterBossRewardKey(prior,prior.receiptId)!==characterBossRewardKey(receipt,receipt.receiptId)||prior.startedAtMs!==receipt.startedAtMs||prior.completedAtMs!==receipt.completedAtMs||prior.victory!==receipt.victory)throw new Error('boss_receipt_conflict');
  return {duplicate:true,ordinaryRewardEligible:false,history};
 }
 // Evaluate quota at settlement against the receipt's reservation period, including other receipts in that period.
 const status=reviewCharacterBossStatus(scope,history,[],Math.max(receipt.completedAtMs,...history.map(r=>r.completedAtMs)));
 const p=profile(scope),start=periodStart(receipt.startedAtMs,p.period),end=start+(p.period==='week'?7:1)*DAY;
 const wins=new Set(history.filter(r=>r.accountId===scope.accountId&&r.characterId===scope.characterId&&r.bossId===scope.bossId&&r.victory&&r.startedAtMs>=start&&r.startedAtMs<end).map(r=>r.receiptId)).size;
 if(receipt.victory&&wins>=p.cap)throw new Error('character_boss_cap');
 void status; // validation of all history including conflicting duplicates
 return {duplicate:false,ordinaryRewardEligible:receipt.victory,history:[...history,receipt]};
}
