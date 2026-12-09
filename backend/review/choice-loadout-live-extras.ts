/** Read-only compatibility bridge for current character selections. Never equip,
 * unlock, spend XP, or silently change an account's loadout. Saved extras may
 * only be used after the canonical selections already match; activation is a
 * separate transaction. Old save-only rows inherit the equipped selections. */
import {FAITH_BLESSINGS,faithBlessingGroup} from '../../apps/mobile/src/content/faith';
import {faithLevel,accountFaithXp,selectedFaithBlessings} from '../../apps/mobile/src/core/faith';
import {collectibleCatalogForState,collectionBonusBreakdown} from '../../apps/mobile/src/core/collectibles';
import {characterPermanentMultipliers} from '../../apps/mobile/src/core/permanent-boosts';
import {companionOwned,companionAvailability} from '../../apps/mobile/src/core/companion-runtime';
import {companionServerDefinition} from '../src/server/companions/content';
import {validateCompanionLoadout} from '../src/server/companions/policy';
import {checkLoadoutExtrasV2,type LoadoutExtrasV2,type LoadoutExtrasCatalogV2} from '../src/server/combat/v2/choice-loadout-extras-review';
import type {GameState} from '../../apps/mobile/src/core/types';

const fail=(reason:string):never=>{throw Error('choice_live_extras_'+reason);};
const same=(a:Readonly<Record<string,string>>,b:Readonly<Record<string,string>>)=>Object.keys(a).length===Object.keys(b).length&&Object.entries(a).every(([k,v])=>b[k]===v);
export function projectCurrentChoiceExtrasV2(state:GameState,saved:LoadoutExtrasV2|null){
 const c=state.character;if(!c)return fail('character');
 const progress=state.account.faithProgress;
 if(progress&&(progress.version!==1||!Number.isSafeInteger(progress.earnedXp)||progress.earnedXp<0||
  progress.guaranteedBlessingLevel!==undefined&&(!Number.isSafeInteger(progress.guaranteedBlessingLevel)||progress.guaranteedBlessingLevel<1||progress.guaranteedBlessingLevel>100)))return fail('faith_progress');
 const level=faithLevel(state);
 const owned=companionOwned(state);
 const collectibleCatalog=collectibleCatalogForState(state);
 const catalog:LoadoutExtrasCatalogV2={
  faith:FAITH_BLESSINGS.filter(b=>b.level<=level).flatMap(b=>{const category=faithBlessingGroup(b);return category?[{id:b.id,category,label:b.name}]:[];}),
  pets:collectibleCatalog.filter(p=>p.kind==='pet'&&state.account.unlockedCosmeticPetIds?.includes(p.id)).map(p=>({id:p.id,label:p.name})),
  companions:Object.keys(owned).flatMap(id=>{const def=companionServerDefinition(id),status=companionAvailability(state,id).status;
   return def?[{id,label:def.name,available:status==='available'||status==='equipped'}]:[];}),
 };
 const blessings=selectedFaithBlessings(state);
 const current:LoadoutExtrasV2={faith:Object.fromEntries(blessings.map(b=>[faithBlessingGroup(b)!,b.id])),petId:c.selectedCosmeticPetId??null,companionId:c.equippedCombatCompanionId??null};
 const problem=checkLoadoutExtrasV2(current,catalog,true);if(problem)return fail(problem);
 if(saved!==null){
  const invalid=checkLoadoutExtrasV2(saved,catalog,true);if(invalid)return fail(invalid);
  if(!same(current.faith,saved.faith)||current.petId!==saved.petId||current.companionId!==saved.companionId)return fail('activation_required');
 }
 const companion=current.companionId?owned[current.companionId]:undefined;
 const policy=validateCompanionLoadout({classId:c.classId,companionId:current.companionId??undefined,ownedCompanionIds:Object.keys(owned)});
 if(!policy.ok||current.companionId&&!companion)return fail('companion_not_owned');
 return {current,selectionSource:saved===null?'current_compatibility' as const:'confirmed_current' as const,catalog,
  faith:{level,xp:accountFaithXp(state),accountWide:!!progress,blessings},collection:collectionBonusBreakdown(state,collectibleCatalog),
  multipliers:characterPermanentMultipliers(state),companion:companion?structuredClone(companion):null};
}
