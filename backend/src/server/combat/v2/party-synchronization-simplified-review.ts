/** Disabled, versioned synchronization projection for simplified stat policy.
 * The old encounter authority and persisted rule identity are untouched.
 * Scoped healing, shielding and DoT effects are not universal Ability Power.
 */
import {planPartySynchronizationV2,listPartySynchronizationsV2,partySynchronizationCapBpsV2,type SyncModeV2,type SyncParticipantV2,type SyncStatV2} from './party-synchronization';
export const SIMPLIFIED_SYNC_RULESET_V2='party-sync-v2-simplified-stats-review-1' as const;
type Stat=Exclude<SyncStatV2,'haste_pct'|'evasion_rating_pct'|'armor_penetration_pct'>|'speed_pct';
type Bonus=readonly [Stat,number];
const cap=(stat:Stat)=>stat==='speed_pct'?1000:partySynchronizationCapBpsV2(stat);
export function listSimplifiedPartySynchronizationsQA(){
 return listPartySynchronizationsV2().map(pair=>{
  const bonuses:Bonus[]=[];
  for(const [stat,bps] of pair.bonuses){
   // Divine Pursuit retains the authored 3% cadence investment. The old
   // relative evasion-rating bonus is replaced, not added as four points.
   if(stat==='evasion_rating_pct'){
    if(pair.id!=='divine_pursuit'||bps!==400||!pair.bonuses.some(([k,v])=>k==='haste_pct'&&v===300))throw Error('simplified_sync_unreviewed_evasion');
    continue;
   }
   if(stat==='haste_pct'){
    if(!['divine_pursuit','phantom_curse'].includes(pair.id)||bps!==300)throw Error('simplified_sync_unreviewed_haste');
    bonuses.push(['speed_pct',bps]);
   }else if(stat==='armor_penetration_pct'){
    if(!((pair.id==='steel_vanguard'&&bps===400)||(pair.id==='shattering_force'&&bps===500)))throw Error('simplified_sync_unreviewed_penetration');
    bonuses.push(['penetration_pct',bps]);
   }else bonuses.push([stat,bps]);
  }
  if(new Set(bonuses.map(([stat])=>stat)).size!==bonuses.length)throw Error('simplified_sync_duplicate_pair_stat');
  return {...pair,bonuses};
 });
}
export function planSimplifiedPartySynchronizationQA(mode:SyncModeV2,roster:readonly SyncParticipantV2[]){
 // Reuse verified roster validation and current link scaling, but aggregate
 // canonical stats BEFORE capping. Never sum independently capped aliases.
 const original=planPartySynchronizationV2(mode,roster);
 const catalogue=new Map(listSimplifiedPartySynchronizationsQA().map(p=>[p.id,p]));
 const raw:Partial<Record<Stat,number>>={};
 const active=original.active.map(p=>{
  const row=catalogue.get(p.id);
  if(!row)throw Error('simplified_sync_missing_pair');
  const bonuses:Bonus[]=row.bonuses.map(([stat,bps])=>{
   const scaled=Math.floor(bps*original.scalePercent/100);
   raw[stat]=(raw[stat]??0)+scaled;
   return [stat,scaled];
  });
  return {...p,bonuses};
 });
 const totalsBps:Partial<Record<Stat,number>>={};
 const cappedStats:{stat:Stat;rawBps:number;cappedBps:number;discardedBps:number}[]=[];
 for(const [stat,bps] of Object.entries(raw) as [Stat,number][]){
  const cappedBps=Math.min(cap(stat),bps);
  totalsBps[stat]=cappedBps;
  if(bps>cappedBps)cappedStats.push({stat,rawBps:bps,cappedBps,discardedBps:bps-cappedBps});
 }
 return {...original,ruleset:SIMPLIFIED_SYNC_RULESET_V2,previousRuleset:original.ruleset,active,totalsBps,cappedStats:cappedStats.sort((a,b)=>a.stat.localeCompare(b.stat)),
  requiresSharedSpeedProjection:true as const,requiresUniversalWardPenetration:true as const,cpApproved:false as const};
}
