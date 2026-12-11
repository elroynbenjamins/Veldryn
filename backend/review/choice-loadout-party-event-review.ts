/** Private Day 8 rehearsal over the existing exact V90/V92 boss and trait
 * pipeline, V96 replay, V2 reward eligibility and tier band. No grants. */
import {partyEventTierBossV2,partyEventPerformanceBandV2,partyEventRosterMedianLevel,PARTY_EVENT_BOSS_MAX_TIERS} from '../src/server/party/weekly-party-boss-v2';
import {preparePartyEventBossTraitKitV90} from '../src/server/party/weekly-party-boss-traits-v90';
import {reviewFrozenPartyEventOutcomeV96} from '../src/server/party/weekly-party-event-replay-v96';
import {partyEventRewardOffers} from '../src/server/party/weekly-party-rewards-v2';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import type {FrozenPartyEventV92Witness,VerifiedPartyEventV92Ports} from '../src/server/party/weekly-party-event-eq2-traits-v92';
import type {CombatantDefinition} from '../src/server/combat/types';
import type {VerifiedV2EquipmentEffectSource} from '../src/server/combat/v2/equipment-trait-engine-authority';
const fail=(s:string):never=>{throw Error('choice_party_event_'+s);};
export function reviewChoicePartyEventFinaleV2(input:{witness:FrozenPartyEventV92Witness;players:readonly CombatantDefinition[];sources:readonly VerifiedV2EquipmentEffectSource[];personalPoints:Readonly<Record<string,number>>;ports:VerifiedPartyEventV92Ports},verifyWeek:(proof:string)=>boolean,reviewOnly=false){
 if(reviewOnly!==true||process.env.NODE_ENV==='production'||typeof verifyWeek!=='function'||!input.witness.choiceReview||input.witness.tier!==1)return fail('disabled_or_scope');
 const {witness,players,sources,personalPoints}=structuredClone({witness:input.witness,players:input.players,sources:input.sources,personalPoints:input.personalPoints});
 const pin=digest({witness,players,sources,personalPoints});
 if(Object.keys(personalPoints).length!==witness.roster.length||!witness.roster.every(m=>Number.isSafeInteger(personalPoints[m.accountId])&&personalPoints[m.accountId]>=0&&personalPoints[m.accountId]<=60)||verifyWeek(pin)!==true)return fail('week_unverified');
 const median=partyEventRosterMedianLevel(players.map(p=>p.level)),tiers=[];
 let cleared=0,fraction=0;
 for(let tier=1;tier<=PARTY_EVENT_BOSS_MAX_TIERS;tier++){
  const w={...witness,tier,encounterId:witness.encounterId+':t'+tier,seed:witness.seed+':tier:'+tier};
  const enemy=preparePartyEventBossTraitKitV90(partyEventTierBossV2(w.family,players.length,median,tier,w.difficulty),w.family,tier,true);
  const combat={seed:w.seed,players:[...players],enemies:[enemy],maxDurationMs:90_000};
  const outcome=reviewFrozenPartyEventOutcomeV96({witness:w,combat,sources,ports:input.ports},true);
  const hp=outcome.result.enemies[0].hp,maxHp=enemy.stats.maxHp;
  if(!Number.isFinite(hp)||hp<0||hp>maxHp)return fail('result');
  tiers.push({tier,cleared:outcome.result.victory,bossHp:hp,bossMaxHp:maxHp,review:outcome.review});
  if(!outcome.result.victory){fraction=(maxHp-hp)/maxHp;break;}cleared++;
 }
 const performanceBand=partyEventPerformanceBandV2(cleared,fraction);
 const contributions=witness.roster.map(m=>{
  const rows=tiers.map(t=>t.review.audit.contributions.find(c=>c.accountId===m.accountId)!);
  return {accountId:m.accountId,characterId:m.characterId,damageDone:rows.reduce((n,r)=>n+r.damageDone,0),healingDone:rows.reduce((n,r)=>n+r.healingDone,0),
   shieldsCreated:rows.reduce((n,r)=>n+r.shieldsCreated,0),damageTaken:rows.reduce((n,r)=>n+r.damageTaken,0),interrupts:rows.reduce((n,r)=>n+r.interrupts,0),
   personalPoints:personalPoints[m.accountId],offers:partyEventRewardOffers({difficulty:witness.difficulty,performanceBand,personalPoints:personalPoints[m.accountId]})};
 });
 return {pin,tiersCleared:cleared,performanceBand,tiers,contributions,releaseReady:false as const,claimable:false as const,rewardGranted:false as const};
}
