import {dungeonCombatClassFx} from './dungeon-combat-fx';
import {partyEventCanonicalClassId,type PartyEventEnemyRole,type PartyEventFormationBeatKind} from './party-events-live';

export type PartyFormationFxShape='slash'|'heavy'|'projectile'|'magic'|'heal'|'shield';
export type PartyFormationFxKind='damage'|'heal'|'shield'|'miss'|'cast'|'phase'|'interrupt'|'down';
export type PartyFormationFxAccent='gold'|'cyan'|'danger'|'violet'|'success';
export type PartyFormationImpactPlan={kind:PartyFormationFxKind;accent:PartyFormationFxAccent;shape?:PartyFormationFxShape;travel?:PartyFormationFxShape};
/** Presentation only: event kind comes from the authoritative replay; class/role chooses
 * a familiar silhouette, never a new action, hit, outcome or damage amount. */
export function partyFormationImpactPlan(kind:PartyEventFormationBeatKind|undefined,actorClass?:string,enemyRole?:PartyEventEnemyRole,family?:string):PartyFormationImpactPlan|undefined{
 if(kind==='miss')return {kind:'miss',accent:'cyan'};
 if(kind==='cast_complete')return {kind:'cast',accent:enemyRole==='healer'?'success':enemyRole==='buffer'?'cyan':'gold'};
 if(kind==='phase')return {kind:'phase',accent:'violet'};
 if(kind==='interrupt')return {kind:'interrupt',accent:'cyan'};
 if(kind==='down'||kind==='death')return {kind:'down',accent:'danger'};
 if(kind==='heal'||kind==='hot_tick')return {kind:'heal',accent:'success',shape:'heal',...(kind==='heal'?{travel:'heal' as const}:{})};
 if(kind==='shield')return {kind:'shield',accent:'cyan',shape:'shield',travel:'shield'};
 if(kind==='dot_tick')return {kind:'damage',accent:'danger',shape:'magic'};
 if(kind!=='damage')return undefined;
 const profile=dungeonCombatClassFx(partyEventCanonicalClassId(actorClass));
 const shape:PartyFormationFxShape=enemyRole==='ranger'?(family==='broken_wards'||family==='lost_reliquary'?'magic':'projectile'):enemyRole==='fighter'?(family==='nightfall_hunt'?'slash':'heavy'):enemyRole==='healer'||enemyRole==='buffer'?'magic':
  enemyRole==='boss'?(family==='broken_wards'?'magic':'heavy'):
  profile?.damageMotion==='projectile'?(profile.damageAccent==='violet'?'magic':'projectile'):
  profile?.damageMotion==='smash'||profile?.damageMotion==='brace'?'heavy':
  profile?.damageMotion==='cast'||profile?.damageMotion==='pulse'?'magic':'slash';
 return {kind:'damage',accent:profile?.damageAccent??(enemyRole==='ranger'?'cyan':shape==='magic'?'violet':'danger'),
  shape:shape==='projectile'?'slash':shape,...(shape==='projectile'||shape==='magic'?{travel:shape}:{})};
}
