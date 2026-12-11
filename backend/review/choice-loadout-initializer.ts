/** First-build initialization. Production projects a server-owned default;
 * neither opening Stats nor an eligibility probe writes any data. Explicit
 * legacy create commands and staging keep the original empty-build path. */
import {emptyCharacterBuildStateV2} from '../src/server/combat/v2/build-mutations';
import {defaultChoiceLoadoutsV2,initializeChoiceLoadoutsV2} from '../src/server/combat/v2/choice-loadout-review';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {lockedChoiceCombatLevelV2,type ChoiceLoadoutSqlDepsV2} from '../src/server/combat/v2/choice-loadout-sql-review';
export const resolveCanonicalFirstChoiceV2:ChoiceLoadoutSqlDepsV2['resolveInitial']=async(tx,ctx,game,requestedAction)=>{
 if(ctx.policyVersion!==CONSTELLATION_POLICY_VERSION_V2||
  lockedChoiceCombatLevelV2(game,ctx.authenticatedCharacterId,ctx.verified.classId)!==ctx.verified.level)throw Error('choice_initial_scope');
 // The migration forbids creating the new store alongside the older writers;
 // repeat that check under the account lock before first use.
 const prior=await tx.query<{old_tree:string|null;old_build:string|null}>("select to_regclass('private.combat_v2_choice_allocations_v1')::text as old_tree,to_regclass('private.combat_v2_character_builds_v1')::text as old_build");
 if(prior.rows.length!==1||prior.rows[0].old_tree!==null||prior.rows[0].old_build!==null)throw Error('choice_initial_legacy_reconciliation_required');
 if(ctx.inheritedCombatGear!==undefined&&requestedAction!=='create')return defaultChoiceLoadoutsV2(ctx);
 return initializeChoiceLoadoutsV2(ctx,emptyCharacterBuildStateV2(ctx.authenticatedCharacterId));
};
