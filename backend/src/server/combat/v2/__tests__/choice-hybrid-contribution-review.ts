/** Test-only observed encounter metrics. No speculative attribution of
 * ally DPS, prevented damage, or absorbed shields to individual casters. */
import type {CombatResult,CombatEvent} from '../../types';
const round=(n:number)=>Math.round(n*100)/100;
const sum=(events:readonly CombatEvent[],field:'amount'|'absorbed')=>events.reduce((n,e)=>n+(e[field]??0),0);
const ratio=(a:number,b:number)=>b>0?round(100*a/b):null;
export function observedRoleContributionV2(result:CombatResult,actorId:string){
 const actor=result.players.find(p=>p.definition.id===actorId);
 if(!actor)throw Error('choice_contribution_missing_actor');
 const players=new Set(result.players.map(p=>p.definition.id)),enemies=new Set(result.enemies.map(p=>p.definition.id));
 const own=result.events.filter(e=>e.actorId===actorId);
 const other=(e:CombatEvent)=>!!e.targetId&&e.targetId!==actorId&&players.has(e.targetId);
 const buffs=own.filter(e=>e.type==='status_apply'&&e.statusKind==='buff'&&other(e));
 const debuffs=own.filter(e=>e.type==='status_apply'&&e.statusKind==='debuff'&&!!e.targetId&&enemies.has(e.targetId));
 const heals=own.filter(e=>e.type==='heal'||e.type==='hot_tick');
 const shields=own.filter(e=>e.type==='shield');
 // Report observed application counts and target diversity, not uptime:
 // statuses can be overwritten, cleansed, or end when an actor dies.
 const totalTaken=result.players.reduce((n,p)=>n+p.damageTaken,0);
 const damageRoles=result.players.filter(p=>p.definition.role==='damage');
 const peerMean=damageRoles.length?damageRoles.reduce((n,p)=>n+p.damageDone,0)/damageRoles.length:0;
 const incoming=result.events.filter(e=>!!e.targetId&&players.has(e.targetId)&&(e.type==='damage'||e.type==='dot_tick'));
 return {damage:round(actor.damageDone),damagePctOfMeanDamageRole:ratio(actor.damageDone,peerMean),
  healing:round(actor.healingDone),loggedAllyHealing:round(sum(heals.filter(other),'amount')),
  loggedSelfHealing:round(sum(heals.filter(e=>e.targetId===actorId),'amount')),
  allyShieldGranted:round(sum(shields.filter(other),'amount')),selfShieldGranted:round(sum(shields.filter(e=>e.targetId===actorId),'amount')),
  allyBuffApplications:buffs.length,allyBuffTargets:new Set(buffs.map(e=>e.targetId)).size,enemyDebuffApplications:debuffs.length,
  allyBuffTags:[...new Set(buffs.map(e=>e.statusTag??'unknown'))].sort(),enemyDebuffTags:[...new Set(debuffs.map(e=>e.statusTag??'unknown'))].sort(),
  cleansedAllyDots:own.filter(e=>e.type==='status_remove'&&e.statusKind==='dot'&&other(e)).length,
  interrupts:actor.interrupts,damageTaken:round(actor.damageTaken),damageTakenShare:ratio(actor.damageTaken,totalTaken),
  remainingHpPct:ratio(actor.hp,actor.definition.stats.maxHp),alive:actor.alive,
  partyObservedShieldAbsorbed:round(sum(incoming,'absorbed'))};
}
