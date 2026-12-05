/** Detached migration rehearsal for legacy T1-T4 tool pointers.
 * The existing single-tool field remains the compatibility pointer.
 * Never grant tools, synthesize rolls, or move an inventory copy. No save,
 * storage adapter, or reward calculation is wired to this review. */
import {gatheringToolDef} from '../content/gathering-tools';
import {reviewGatheringToolCustody} from './gathering-tool-custody-review';
const skills=['mining','woodcutting','fishing'] as const;
type Row=Record<string,unknown>;
type MigrationEntry={characterId:string;skill:typeof skills[number];tier:number;itemId:string};
const fail=(why:string):never=>{throw Error('tool_migration_'+why);};
function row(x:unknown):Row{
 if(!x||typeof x!=='object'||Array.isArray(x)||
  (Object.getPrototypeOf(x)!==Object.prototype&&Object.getPrototypeOf(x)!==null))return fail('invalid_row');
 return x as Row;
}
function map(x:unknown):Row{return x===undefined?{}:row(x);}
const own=(x:Row,k:string)=>Object.prototype.hasOwnProperty.call(x,k);
function stable(x:unknown):string{
 if(x===null||typeof x==='boolean'||typeof x==='string')return JSON.stringify(x);
 if(typeof x==='number'&&Number.isFinite(x))return JSON.stringify(x);
 if(Array.isArray(x))return '['+Array.from(x,stable).join(',')+']';
 if(x&&typeof x==='object'){
  const entries=Object.entries(row(x)).filter(([,v])=>v!==undefined);
  return '{'+entries.sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+':'+stable(v)).join(',')+'}';
 }
 return fail('invalid_snapshot_value');
}
function custodySignature(a:ReturnType<typeof reviewGatheringToolCustody>){
 // Order of observations can change when a legacy pointer becomes a tier
 // slot. All physical locations, identities, quantities and rolls must not.
 return stable({exact:a.exactCopies.map(stable).sort(),legacy:a.legacyCopies.map(stable).sort(),quantity:a.physicalQuantity});
}
function requireIdle(c:Row,activity:unknown){
 if(activity!=null||c.classTraining!=null||
  (c.activityQueue!==undefined&&(!Array.isArray(c.activityQueue)||c.activityQueue.length!==0)))
  fail('requires_idle_roster');
}
export function reviewLegacyToolMigration(snapshot:unknown,ownedCharacterIds:readonly string[],qaEnabled=false){
 if(qaEnabled!==true)fail('disabled');
 const original=stable(snapshot),before=reviewGatheringToolCustody(snapshot,ownedCharacterIds,true);
 const next=structuredClone(snapshot),state=row(next),changes:MigrationEntry[]=[];
 const convert=(c:Row,activity:unknown)=>{
  requireIdle(c,activity);
  const old=map(c.equippedToolIds),existing=map(c.equippedToolIdsByTier);
  const converted={...existing};
  let changed=false;
  for(const skill of skills){
   if(own(existing,skill)||old[skill]===undefined)continue;
   const def=typeof old[skill]==='string'?gatheringToolDef(old[skill] as string):undefined;
   if(!def||def.skillId!==skill)return fail('invalid_legacy_tool');
   // Exactly one legacy item already exists in this location. Do not invent
   // instance IDs, reserve copies, rarity, quality, XP or a craft receipt.
   converted[skill]={[String(def.tier)]:def.id};
   if(typeof c.id!=='string')return fail('invalid_character');
   changes.push({characterId:c.id,skill,tier:def.tier,itemId:def.id});
   changed=true;
  }
  if(changed)c.equippedToolIdsByTier=converted;
 };
 convert(row(state.character),state.activity);
 for(const entry of (state.otherCharacters??[]) as unknown[]){
  const holder=row(entry);convert(row(holder.character),holder.activity);
 }
 const after=reviewGatheringToolCustody(next,ownedCharacterIds,true);
 if(custodySignature(before)!==custodySignature(after)||stable(snapshot)!==original)fail('conservation');
 // Invert only the fields introduced by this migration. Exact restoration
 // proves unrelated save fields (including existing tier maps) are unchanged.
 const restored=structuredClone(next),restoredState=row(restored),source=row(snapshot);
 const undo=(target:Row,old:Row)=>{
  if(own(old,'equippedToolIdsByTier'))target.equippedToolIdsByTier=structuredClone(old.equippedToolIdsByTier);
  else delete target.equippedToolIdsByTier;
 };
 undo(row(restoredState.character),row(source.character));
 const oldOthers=(source.otherCharacters??[]) as unknown[];
 ((restoredState.otherCharacters??[]) as unknown[]).forEach((entry,index)=>
  undo(row(row(entry).character),row(row(oldOthers[index]).character)));
 if(stable(restored)!==original)fail('unrelated_state_changed');
 return {candidate:next,changes,physicalQuantity:after.physicalQuantity,
  exactCopyCount:after.exactCopies.length,legacyCopyQuantity:after.legacyCopies.reduce((n,c)=>n+c.quantity,0),
  releaseReady:false as const,canCommit:false as const,rewardGranted:false as const};
}
