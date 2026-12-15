/** Faith escrow ownership for the staged mixed queue and roster paths.
 * A modern parked activity reservation may exist without a legacy mirror. */
import type {GameState,CharacterState,ActiveActivity} from '../../apps/mobile/src/core/types';
import {FAITH_TIERS} from '../../apps/mobile/src/content/faith';
const fail=():never=>{throw Error('world_boss_v110_faith_reservation_unverified');};
function owner(c:CharacterState,a:ActiveActivity|null){
 const p=c.faith?.practice,r=a?.faithPractice;
 if(a?.kind!=='faith'){if(p||r)return fail();return false;}
 if(!r)return fail();
 const tier=FAITH_TIERS.find(t=>t.id===r.tierId);
 if(!tier||a.targetId!==r.tierId||!Number.isSafeInteger(r.remainingPractices)||r.remainingPractices<1||!Number.isSafeInteger(r.lastClaimAtMs)||r.lastClaimAtMs!==a.lastClaimAtMs||!Number.isFinite(r.progressFraction)||r.progressFraction<0||r.progressFraction>=1)return fail();
 if(p&&(p.tierId!==r.tierId||p.remaining!==r.remainingPractices||p.lastClaimAtMs!==r.lastClaimAtMs||!Number.isSafeInteger(p.progressMs)||Math.abs(p.progressMs-r.progressFraction*tier.seconds*1000)>1))return fail();
 return true;
}
export function assertFaithCustodyV170(s:GameState){
 if(!s.character||!Array.isArray(s.otherCharacters??[]))return fail();
 // Legacy accounts have character-local practice; do not reinterpret them
 // as migrated. Their existing reducer remains authoritative.
 if(!s.account.faithProgress)return;
 const progress=s.account.faithProgress;
 if(progress.version!==1||!Number.isSafeInteger(progress.earnedXp)||progress.earnedXp<0)return fail();
 const lanes=[{character:s.character,activity:s.activity},...(s.otherCharacters??[])];
 if(lanes.some(p=>!p?.character)||new Set(lanes.map(p=>p.character.id)).size!==lanes.length)return fail();
 if(lanes.filter(p=>owner(p.character,p.activity)).length>1)return fail();
}
export function assertFaithLaunchV170(s:GameState){
 assertFaithCustodyV170(s);
 if(s.account.faithProgress&&(s.activity?.kind==='faith'||s.character?.faith?.practice||(s.otherCharacters??[]).some(p=>p.activity?.kind==='faith'||p.activity?.faithPractice||p.character.faith?.practice)))throw Error('Another character is already practicing Faith.');
}
