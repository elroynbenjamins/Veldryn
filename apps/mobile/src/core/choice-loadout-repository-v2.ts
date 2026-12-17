/** One authenticated character-wide queue, NOT one queue per slot. */
import type {PassiveTreeUiV2,PassiveTreeActionV2} from '../components/PassiveTreeV2Modal';
import type {DurablePendingStore} from './session-pending-store';
export type LoadoutSlotV2=0|1;
/** Stat trees and skills always live on these two server build slots, whatever
 * the account's character loadout capacity is. The switcher above Stats and
 * Skills shows both before the server view arrives, so it never collapses to a
 * single tab while loading or offline. */
export const CHOICE_LOADOUT_SLOT_COUNT=2;
export const LOADOUT_GEAR_SLOTS_V2=['helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring'] as const;
export type LoadoutGearSlotV2=typeof LOADOUT_GEAR_SLOTS_V2[number];
export type LoadoutGearV2=Partial<Record<LoadoutGearSlotV2,string>>;
export type GearDisplayRowV2={key:string;label:string;value:number;unit:'flat'|'percent'|'percentage_points'};
export type LoadoutGearOptionV2={instanceId:string;slot:LoadoutGearSlotV2;tier:string|null;requiredLevel:number|null;eligible:boolean;display:{label:string;rarity:string;quality:number;hands:'one'|'two'|'dual'|null;primary:readonly GearDisplayRowV2[];bonus:readonly GearDisplayRowV2[];innate:readonly GearDisplayRowV2[]}|null};
export type LoadoutSkillsV2={specializationId:string|null;capstoneId:string|null;activeSkills:readonly {skillId:string;variantId:string}[];talentRanks:Readonly<Record<string,number>>;signaturePassiveIds:readonly string[]};
export type LoadoutSkillOptionsV2={activeSlots:number;requireFullActiveSlots?:true;talentPoints:number;signatureSlots:number;specializations:readonly {id:string;label:string;unlocked:boolean;capstoneId:string;capstoneLabel:string;capstoneUnlocked:boolean}[];skills:readonly {id:string;label:string;unlockLevel:number;unlocked:boolean;baseCooldownMs:number;defaultVariantId:string;variants:readonly {id:string;label:string;unlocked:boolean}[]}[];talents:readonly {id:string;label:string;branch:number;index:number;unlockLevel:number;unlocked:boolean;maxRank:number;prerequisite:{id:string;rank:number}|null}[]};
export type LoadoutExtrasV2={faith:Readonly<Record<string,string>>;petId:string|null;companionId:string|null};
export type LoadoutExtrasOptionsV2={faith:readonly {id:string;category:string;label:string}[];pets:readonly {id:string;label:string}[];companions:readonly {id:string;label:string;available:boolean}[]};
export type LoadoutTreeV2=PassiveTreeUiV2&{loadoutSlot:LoadoutSlotV2};
export type LoadoutSlotViewV2={slot:LoadoutSlotV2;allowed:boolean;name:string|null;skillCount:number;activationAllowed:boolean;tree:LoadoutTreeV2|null;gear?:LoadoutGearV2|null;skills?:LoadoutSkillsV2|null;extras?:LoadoutExtrasV2|null;extrasIssue?:string|null};
export type LoadoutBusyReasonV2='combat'|'dungeon'|'world_boss'|'party_event'|'guild_pve'|'equipment_transfer';
export function statTreeActivityMessageV2(reason?:LoadoutBusyReasonV2|null):string{
 switch(reason){
  case 'dungeon':return 'A dungeon run is still open. Open Dungeons to resume or finish it, then refresh your Stat Tree.';
  case 'world_boss':return 'A World Boss attempt is still open. Resolve it, then refresh your Stat Tree.';
  case 'party_event':return 'A party event encounter is still open. Finish it, then refresh your Stat Tree.';
  case 'guild_pve':return 'A guild encounter is still open. Resolve it, then refresh your Stat Tree.';
  case 'equipment_transfer':return 'An equipment transfer is still pending. Finish it, then refresh your Stat Tree.';
  default:return 'The server reports an active encounter or another pending activity. Check Dungeons and your current activities, then refresh your Stat Tree.';
 }
}
export type LoadoutViewV2={characterId:string;classId:string;version:string;revision:number;level:number;busy:boolean;busyReason?:LoadoutBusyReasonV2|null;deferredSkillEdit?:true;activeSlot:LoadoutSlotV2|null;slots:readonly LoadoutSlotViewV2[];gearOptions?:readonly LoadoutGearOptionV2[];skillOptions?:LoadoutSkillOptionsV2;extrasOptions?:LoadoutExtrasOptionsV2|null};
export type LoadoutActionV2={action:'tree_route';slot:LoadoutSlotV2;expectedRevision:number;nodeIds:readonly string[]}|{action:'create';slot:LoadoutSlotV2;expectedRevision:number;name:string;skills:LoadoutSkillsV2;gear:LoadoutGearV2}|{action:'gear';slot:LoadoutSlotV2;expectedRevision:number;selected:LoadoutGearV2}|{action:'skills';slot:LoadoutSlotV2;expectedRevision:number;selected:LoadoutSkillsV2}|{action:'extras';slot:LoadoutSlotV2;expectedRevision:number;selected:LoadoutExtrasV2}|{action:'activate';slot:LoadoutSlotV2;expectedRevision:number}|{action:'tree';slot:LoadoutSlotV2;expectedRevision:number;operation:PassiveTreeActionV2};
/** Why a build slot cannot be made the active one, in the player's words, or
 * null when it can. The server answers with a single `activationAllowed` flag;
 * a slot that fails it used to go unexplained, so stat tree points spent there
 * never reached the character sheet and nothing said why.
 *
 * Kept in step with choiceSlotActivatableV2 on the server: a slot whose skills
 * or specialization were never chosen is completed on activation, so those are
 * deliberately not listed here as blockers. This only reads the projection the
 * server already sends, and never claims a reason it cannot see. */
export function loadoutActivationBlockerV2(view:LoadoutViewV2|null|undefined,slot:LoadoutSlotV2):string|null{
 const row=view?.slots.find(x=>x.slot===slot);
 if(!view||!row||row.activationAllowed)return null;
 if(!row.allowed)return 'This loadout is locked.';
 if(!row.tree&&row.name===null)return 'This loadout is empty. Set it up before equipping it.';
 if(view.busy)return view.busyReason==='dungeon'?'A dungeon run is still open. Finish it before switching loadouts.':'Finish or stop your current activity to switch loadouts.';
 if(row.extrasIssue)return 'A companion, pet or blessing saved to this loadout is not available right now.';
 return 'Gear saved to this loadout is not available right now, so it cannot be equipped.';
}
export type LoadoutCommandV2={characterId:string;policyVersion:string;requestId:string;request:LoadoutActionV2};
export type PendingLoadoutV2={accountId:string;command:LoadoutCommandV2};
/** Validated receipt scope for external gameplay refresh; never sent to the server. */
export type ConfirmedChoiceWriteV2={accountId:string;characterId:string;receiptRevision:number;activeTreeChanged:boolean};
export type LoadoutReplyV2={ok:true;view:LoadoutViewV2;receiptRevision:number|null}|{ok:false;error:string;definitive:boolean};
export type LoadoutTransportV2={read(characterId:string,policyVersion:string):Promise<LoadoutReplyV2>;send(command:LoadoutCommandV2):Promise<LoadoutReplyV2>};
class Rejected extends Error{readonly definitive:boolean;constructor(message:string,definitive:boolean){super(message);this.definitive=definitive;}}
export class ChoiceLoadoutRepositoryV2{
 snapshot:LoadoutViewV2|null=null;
 private tail:Promise<unknown>=Promise.resolve();
 private refreshFlight:Promise<LoadoutViewV2>|null=null;
 readonly accountId:string;readonly characterId:string;readonly classId:string;readonly version:string;
 private readonly transport:LoadoutTransportV2;private readonly pending:DurablePendingStore<PendingLoadoutV2>;private readonly newId:()=>string;private readonly onConfirmedWrite?:(receipt:ConfirmedChoiceWriteV2)=>Promise<void>;
 constructor(accountId:string,characterId:string,classId:string,version:string,transport:LoadoutTransportV2,pending:DurablePendingStore<PendingLoadoutV2>,newId:()=>string,onConfirmedWrite?:(receipt:ConfirmedChoiceWriteV2)=>Promise<void>){
  this.accountId=accountId;this.characterId=characterId;this.classId=classId;this.version=version;this.transport=transport;this.pending=pending;this.newId=newId;this.onConfirmedWrite=onConfirmedWrite;
 }
 private serial<T>(work:()=>Promise<T>){const next=this.tail.then(work);this.tail=next.then(()=>undefined,()=>undefined);return next;}
 private accept(reply:LoadoutReplyV2){
  if(reply.ok!==true)throw new Rejected(reply.error,reply.definitive===true);
  const v=reply.view;
  if(!v||v.characterId!==this.characterId||v.classId!==this.classId||v.version!==this.version||!Number.isSafeInteger(v.revision)||v.revision<0||typeof v.busy!=='boolean'||!Array.isArray(v.slots)||v.slots.length!==2||!(v.activeSlot===null||v.activeSlot===0||v.activeSlot===1))throw Error('loadout_client_scope');
  if(v.deferredSkillEdit!==undefined&&(v.deferredSkillEdit!==true||!v.busy||v.busyReason!=='combat'))throw Error('loadout_client_deferred_scope');
  for(const slot of [0,1] as const){
   const s=v.slots.find(x=>x.slot===slot);
   if(!s||typeof s.allowed!=='boolean'||typeof s.activationAllowed!=='boolean'||(!s.allowed&&s.tree!==null)||(!s.tree&&s.allowed&&s.name!==null))throw Error('loadout_client_slot');
   const t=s.tree;
   // The server deliberately keeps the Stat Tree editable during ordinary
   // combat: the overall loadout is busy, while the tree itself is not.
   if(t&&(t.loadoutSlot!==slot||t.characterId!==v.characterId||t.classId!==v.classId||t.version!==v.version||t.revision!==v.revision||(t.busy!==v.busy&&!(v.busy&&t.busy===false))||!Array.isArray(t.nodes)||!Array.isArray(t.edges)||!Number.isSafeInteger(t.pointsAvailable)||t.pointsAvailable<0))throw Error('loadout_client_tree_scope');
  }
  if(this.snapshot&&v.revision<this.snapshot.revision)throw Error('loadout_client_stale_readback');
  this.snapshot=v;return v;
 }
 private async read(){return this.accept(await this.transport.read(this.characterId,this.version));}
 private async loadPending(){const p=await this.pending.read();if(p&&(p.accountId!==this.accountId||p.command?.characterId!==this.characterId||p.command?.policyVersion!==this.version||![0,1].includes(p.command?.request?.slot)))throw Error('loadout_client_pending_scope');return p;}
 private async send(p:PendingLoadoutV2){
  try{const r=await this.transport.send(p.command);
   if(r.ok===true&&(r.receiptRevision!==p.command.request.expectedRevision+1||r.view.revision<r.receiptRevision))throw Error('loadout_client_receipt');
   const v=this.accept(r);await this.pending.write(null);
   // The choice transaction advances the separate gameplay CAS revision.
   // Refresh only after a validated receipt (including recovery). A failed
   // refresh must never turn a committed allocation into a failed write.
   const request=p.command.request;
   try{await this.onConfirmedWrite?.({accountId:this.accountId,characterId:this.characterId,receiptRevision:request.expectedRevision+1,activeTreeChanged:(request.action==='tree'||request.action==='tree_route')&&v.activeSlot===request.slot});}catch{/* Next gameplay read or CAS recovery reconciles the committed write. */}
   return v;
  }catch(e){if(e instanceof Rejected&&e.definitive)await this.pending.write(null);throw e;}
 }
 /** Read-only eligibility probe. Deliberately never replays durable writes. */
 probeAvailability(){return this.serial(()=>this.read());}
 refresh(){
  // Session/character-local single flight; a mutation establishes a new read boundary.
  if(this.refreshFlight)return this.refreshFlight;
  const task=this.serial(async()=>{const p=await this.loadPending();if(p){try{await this.send(p);}catch(e){if(!(e instanceof Rejected&&e.definitive))throw e;}}return this.read();});
  this.refreshFlight=task;
  const clear=()=>{if(this.refreshFlight===task)this.refreshFlight=null;};
  void task.then(clear,clear);
  return task;
 }
 execute(request:LoadoutActionV2){
  const captured:LoadoutActionV2=request.action==='tree_route'?{...request,nodeIds:[...request.nodeIds]}:request.action==='create'?{...request,gear:{...request.gear},skills:{...request.skills,activeSkills:request.skills.activeSkills.map(x=>({...x})),talentRanks:{...request.skills.talentRanks},signaturePassiveIds:[...request.skills.signaturePassiveIds]}}:request.action==='tree'?{...request,operation:{...request.operation}}:request.action==='gear'?{...request,selected:{...request.selected}}:request.action==='skills'?{...request,selected:{...request.selected,activeSkills:request.selected.activeSkills.map(x=>({...x})),talentRanks:{...request.selected.talentRanks},signaturePassiveIds:[...request.selected.signaturePassiveIds]}}:request.action==='extras'?{...request,selected:{...request.selected,faith:{...request.selected.faith}}}:{...request};
  this.refreshFlight=null;
  return this.serial(async()=>{
   const p=await this.loadPending();
   // Recover the old command, then require a fresh deliberate user action.
   if(p){await this.send(p);throw Error('loadout_client_recovered_refresh');}
   const v=this.snapshot??await this.read(),s=v.slots.find(x=>x.slot===captured.slot);
   if(v.revision!==captured.expectedRevision)throw Error('loadout_client_stale_revision');
   // Only the explicit server capability permits saving skills for a future hunt.
   const deferredSkills=captured.action==='skills'&&v.busyReason==='combat'&&v.deferredSkillEdit===true;
   if((v.busy&&captured.action!=='tree'&&captured.action!=='tree_route'&&!deferredSkills)||!s?.allowed||(captured.action==='create'?(s.name!==null||s.tree!==null||!v.skillOptions||!v.gearOptions):!s.tree)||captured.action==='gear'&&(!v.gearOptions||!s.gear)||captured.action==='skills'&&(!v.skillOptions||!s.skills)||captured.action==='extras'&&!v.extrasOptions||captured.action==='activate'&&!s.activationAllowed)throw Error('loadout_client_blocked');
   const requestId=this.newId();if(!/^[A-Za-z0-9_:-]{1,128}$/.test(requestId))throw Error('loadout_client_request_id');
   const next={accountId:this.accountId,command:{characterId:this.characterId,policyVersion:this.version,requestId,request:captured}};
   await this.pending.write(next);return this.send(next);
  });
 }
}
