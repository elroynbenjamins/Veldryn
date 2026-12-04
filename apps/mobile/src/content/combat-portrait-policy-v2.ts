/** Shared presentation-only identity rules. The host supplies public identity
 * and viewer-relative relationships from its already loaded roster/cache.
 * No account identifiers, social queries, or changes to combat class/role.
 */
import type {ClassId} from '../core/types';
export type CombatPortraitKindV2='player'|'echo'|'npc'|'enemy';
export interface CombatPortraitIdentityV2{
 readonly kind:CombatPortraitKindV2;
 readonly name:string;
 readonly profileIconId?:string|null;
 readonly friend?:boolean;
 readonly guildMember?:boolean;
}
export interface CombatPortraitActorV2{
 readonly id:string;
 readonly classId?:ClassId;
 readonly identity?:CombatPortraitIdentityV2;
}
export function combatPortraitPolicyV2(actor:CombatPortraitActorV2,enemy:boolean,focused=false){
 const supplied=actor.identity;
 const kind:CombatPortraitKindV2=enemy?'enemy':supplied?.kind==='echo'?'echo':supplied?.kind==='npc'?'npc':'player';
 const social=kind==='player'||kind==='echo';
 const raw=typeof supplied?.profileIconId==='string'?supplied.profileIconId:undefined;
 const profileIconId=social&&raw&&/^[A-Za-z0-9:_-]{1,128}$/.test(raw)&&!['__proto__','constructor','prototype'].includes(raw)?raw:undefined;
 const name=typeof supplied?.name==='string'&&supplied.name.trim()?supplied.name.trim().slice(0,64):enemy?'Enemy':actor.classId??'Ally';
 return {kind,name,profileIconId,friend:social&&supplied?.friend===true,guildMember:social&&supplied?.guildMember===true,focused:!enemy&&focused,classId:enemy?undefined:actor.classId};
}
