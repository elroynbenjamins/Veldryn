/** Shared presentation-only identity rules. The host supplies public identity
 * and viewer-relative relationships from its already loaded roster/cache.
 * No account identifiers, social queries, or changes to combat class/role.
 */
import type {ClassId} from '../core/types';
const classes:readonly ClassId[]=['IRONWARDEN','BASTION','DREADGUARD','WAYFINDER','RAVAGER','HEXWEAVER','KNIFE_DANCER','DAWNKEEPER','STONECALLER'];
const validClass=(value:unknown):value is ClassId=>typeof value==='string'&&classes.includes(value as ClassId);
export type CombatPortraitKindV2='player'|'echo'|'npc'|'enemy';
export interface CombatPortraitIdentityV2{
 readonly kind:CombatPortraitKindV2;
 readonly name:string;
 readonly profileIconId?:string|null;
 readonly friend?:boolean;
 readonly guildMember?:boolean;
}
export type CombatPortraitRoleV2='tank'|'damage'|'support';
const validRole=(v:unknown):v is CombatPortraitRoleV2=>v==='tank'||v==='damage'||v==='support';
export interface CombatPortraitActorV2{
 readonly id:string;
 readonly classId?:ClassId;readonly role?:CombatPortraitRoleV2;
 readonly identity?:CombatPortraitIdentityV2;
}
export function combatPortraitPolicyV2(actor:CombatPortraitActorV2,enemy:boolean,focused=false){
 const supplied=actor.identity;
 const kind:CombatPortraitKindV2=enemy?'enemy':supplied?.kind==='echo'?'echo':supplied?.kind==='npc'?'npc':'player';
 const social=kind==='player'||kind==='echo';
 const raw=typeof supplied?.profileIconId==='string'?supplied.profileIconId:undefined;
 const profileIconId=social&&raw&&/^[A-Za-z0-9:_-]{1,128}$/.test(raw)&&!Object.prototype.hasOwnProperty.call(Object.prototype,raw)&&raw!=='prototype'&&(!raw.startsWith('class:')||validClass(raw.slice(6)))?raw:undefined;
 const classId=!enemy&&validClass(actor.classId)?actor.classId:undefined;
 const role=!enemy&&validRole(actor.role)?actor.role:undefined;
 const name=typeof supplied?.name==='string'&&supplied.name.trim()?supplied.name.trim().slice(0,64):enemy?'Enemy':classId??'Ally';
 return {kind,name,profileIconId,friend:social&&supplied?.friend===true,guildMember:social&&supplied?.guildMember===true,focused:!enemy&&focused,classId,role};
}

/** Adapt the already-loaded cooperative roster. Relationships are explicit
 * encounter-member IDs from the viewer's cached social state, never guessed
 * from player names, class, guild role or the presence of a profile icon.
 */
export interface CoopPortraitSlotV2{
 readonly memberId?:string;readonly name:string;readonly echo:boolean;readonly npc?:boolean;
 readonly classId?:string;readonly role?:string;readonly profileIconId?:string|null;
}
export function coopPortraitActorsV2(slots:readonly CoopPortraitSlotV2[],friends:readonly string[]=[],guildMembers:readonly string[]=[]):readonly CombatPortraitActorV2[]|null{
 if(!Array.isArray(slots)||slots.length<1||slots.length>4)return null;
 const friendIds=new Set(friends),guildIds=new Set(guildMembers);
 const actors:CombatPortraitActorV2[]=[];
 for(const slot of slots){
  if(!slot||typeof slot.memberId!=='string'||!slot.memberId||typeof slot.name!=='string'||!slot.name.trim())return null;
  const kind=slot.npc===true?'npc':slot.echo===true?'echo':'player';
  const actor={id:slot.memberId,classId:validClass(slot.classId)?slot.classId:undefined,role:validRole(slot.role)?slot.role:undefined,identity:{kind,name:slot.name,profileIconId:slot.profileIconId,friend:kind!=='npc'&&friendIds.has(slot.memberId),guildMember:kind!=='npc'&&guildIds.has(slot.memberId)}} as const;
  const p=combatPortraitPolicyV2(actor,false);
  actors.push({id:actor.id,classId:p.classId,role:p.role,identity:{kind:p.kind,name:p.name,profileIconId:p.profileIconId,friend:p.friend,guildMember:p.guildMember}});
 }
 return new Set(actors.map(a=>a.id)).size===actors.length?actors:null;
}
