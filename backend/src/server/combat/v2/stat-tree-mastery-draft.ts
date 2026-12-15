/** Draft Stat Tree 2.1 mechanics. NOT live combat authority.
 * Stable constellation node IDs; one source namespace distinct from gems and skills.
 * Candidate numbers require simulation, UI and server agreement before release.
 * Gem family names are adapter references, not fake worn gems or ownership claims.
 */
import type {ClassIdV2} from './build-contract';
export const STAT_MASTERY_RELEASE_ENABLED = false as const;
export type MasteryTrigger = 'resource_spend'|'full_resource_spend'|'shield_absorb'|'shield_depleted'|'heal_received'|'native_debuff_apply'|'damage_taken'|'direct_hit'|'periodic_hit'|'damage_dealt'|'fatal_hit'|'effective_heal'|'ally_low_hp'|'build_projection';
export type MasteryAction = 'damage_reduction'|'queued_damage'|'armor_to_penetration'|'self_heal_max_hp'|'missing_hp_heal_multiplier'|'ally_shield_max_hp'|'self_heal_missing_hp'|'enemy_damage_reduction'|'queued_crit_damage'|'stacking_speed'|'queued_spender_damage'|'cast_penetration'|'missing_hp_damage_multiplier'|'survive_at_one_hp'|'ramping_periodic_damage'|'self_shield_max_hp'|'crit_rate_to_crit_damage'|'other_skill_cooldown_reduction'|'overheal_to_shield'|'armor_to_shield_multiplier'|'queued_heal_echo'|'queued_nature_damage';
export interface MasteryDraft {
 readonly classId:ClassIdV2;readonly path:0|1|2;readonly name:string;
 readonly trigger:MasteryTrigger;readonly action:MasteryAction;
 readonly value:number;readonly cap:number;readonly durationMs:number;readonly cooldownMs:number;
 readonly gemReference:string|null;readonly constraints:string;
}
export const MASTERY_DRAFTS:readonly MasteryDraft[] = [
 {"classId":"IRONWARDEN","path":0,"name":"Unbreakable Oath","trigger":"resource_spend","action":"damage_reduction","value":0.025,"cap":0.075,"durationMs":4000,"cooldownMs":6000,"gemReference":"effect2_bulwark","constraints":"Per Guard Mark spent; self only."},
 {"classId":"IRONWARDEN","path":1,"name":"Iron Reckoning","trigger":"shield_absorb","action":"queued_damage","value":0.12,"cap":0.12,"durationMs":6000,"cooldownMs":6000,"gemReference":"effect2_retaliation","constraints":"Queue on real incoming damage absorbed; next native direct strike only."},
 {"classId":"IRONWARDEN","path":2,"name":"Siegebreaker","trigger":"build_projection","action":"armor_to_penetration","value":0.00015,"cap":0.06,"durationMs":0,"cooldownMs":0,"gemReference":null,"constraints":"Armor rating to penetration percentage points; final global cap applies."},
 {"classId":"BASTION","path":0,"name":"Living Fortress","trigger":"shield_depleted","action":"self_heal_max_hp","value":0.035,"cap":0.035,"durationMs":0,"cooldownMs":8000,"gemReference":"effect2_aegis","constraints":"Only a depleted eligible native shield, never expiry or proc shield."},
 {"classId":"BASTION","path":1,"name":"Second Heart","trigger":"heal_received","action":"missing_hp_heal_multiplier","value":0.18,"cap":0.18,"durationMs":0,"cooldownMs":0,"gemReference":"effect2_mercy","constraints":"Scales continuously with missing-health fraction before effective heal."},
 {"classId":"BASTION","path":2,"name":"Unyielding Protector","trigger":"resource_spend","action":"ally_shield_max_hp","value":0.025,"cap":0.075,"durationMs":6000,"cooldownMs":8000,"gemReference":"effect2_guardians_gift","constraints":"Per Barrier Layer; lowest-health living ally other than caster."},
 {"classId":"DREADGUARD","path":0,"name":"Blood Pact","trigger":"resource_spend","action":"self_heal_missing_hp","value":0.025,"cap":0.125,"durationMs":0,"cooldownMs":6000,"gemReference":"effect2_sustenance","constraints":"Per Dread spent; no secondary resource award."},
 {"classId":"DREADGUARD","path":1,"name":"Aura of Terror","trigger":"native_debuff_apply","action":"enemy_damage_reduction","value":0.06,"cap":0.06,"durationMs":5000,"cooldownMs":8000,"gemReference":"effect2_opportunist","constraints":"Only authored Dreadguard hostile debuffs; refresh same caster/target key."},
 {"classId":"DREADGUARD","path":2,"name":"Crimson Vengeance","trigger":"damage_taken","action":"queued_damage","value":0.12,"cap":0.12,"durationMs":6000,"cooldownMs":6000,"gemReference":"effect2_retaliation","constraints":"Queue on actual health loss; next native offensive cast only."},
 {"classId":"WAYFINDER","path":0,"name":"Perfect Shot","trigger":"full_resource_spend","action":"queued_crit_damage","value":0.2,"cap":0.2,"durationMs":6000,"cooldownMs":5000,"gemReference":"effect2_momentum","constraints":"Next successful native direct critical hit before expiry. Ordinary hits and misses preserve the charge; does not force crit."},
 {"classId":"WAYFINDER","path":1,"name":"Windrunner","trigger":"direct_hit","action":"stacking_speed","value":0.01,"cap":0.05,"durationMs":5000,"cooldownMs":1000,"gemReference":"effect2_momentum","constraints":"Five stacks, no multi-hit or proc farming; global Speed cap."},
 {"classId":"WAYFINDER","path":2,"name":"Nature's Pursuit","trigger":"direct_hit","action":"queued_spender_damage","value":0.04,"cap":0.12,"durationMs":8000,"cooldownMs":1000,"gemReference":"effect2_ruin","constraints":"Successful native direct nature hits only, capped at three stacks; a spending action cannot consume its own new charge."},
 {"classId":"RAVAGER","path":0,"name":"Colossal Impact","trigger":"full_resource_spend","action":"cast_penetration","value":0.08,"cap":0.08,"durationMs":0,"cooldownMs":0,"gemReference":"effect2_execution","constraints":"Only direct damage effects on the spending cast."},
 {"classId":"RAVAGER","path":1,"name":"Blood Frenzy","trigger":"damage_dealt","action":"missing_hp_damage_multiplier","value":0.18,"cap":0.18,"durationMs":0,"cooldownMs":0,"gemReference":"effect2_execution","constraints":"Scales continuously with missing-health fraction; no proc damage."},
 {"classId":"RAVAGER","path":2,"name":"Death Defiant","trigger":"fatal_hit","action":"survive_at_one_hp","value":1,"cap":1,"durationMs":0,"cooldownMs":0,"gemReference":"effect2_last_stand","constraints":"Once per encounter and not reset per endurance room; excludes scripted unavoidable defeat."},
 {"classId":"HEXWEAVER","path":0,"name":"Arcane Overload","trigger":"full_resource_spend","action":"queued_damage","value":0.14,"cap":0.14,"durationMs":8000,"cooldownMs":6000,"gemReference":"effect2_cadence","constraints":"Next native direct spell after the spend; not the spending cast."},
 {"classId":"HEXWEAVER","path":1,"name":"Eternal Affliction","trigger":"periodic_hit","action":"ramping_periodic_damage","value":0.025,"cap":0.15,"durationMs":0,"cooldownMs":0,"gemReference":"effect2_ruin","constraints":"Per elapsed native tick, per effect identity; refresh/replacement must not inherit ramp."},
 {"classId":"HEXWEAVER","path":2,"name":"Runic Sanctuary","trigger":"resource_spend","action":"self_shield_max_hp","value":0.012,"cap":0.06,"durationMs":6000,"cooldownMs":8000,"gemReference":"effect2_aegis","constraints":"Per Thread spent, no resource gain from proc shield."},
 {"classId":"KNIFE_DANCER","path":0,"name":"Fatal Precision","trigger":"build_projection","action":"crit_rate_to_crit_damage","value":0.35,"cap":0.15,"durationMs":0,"cooldownMs":0,"gemReference":null,"constraints":"35% of effective critical rate as bonus crit damage; final cap applies."},
 {"classId":"KNIFE_DANCER","path":1,"name":"Endless Dance","trigger":"full_resource_spend","action":"other_skill_cooldown_reduction","value":0.15,"cap":0.15,"durationMs":0,"cooldownMs":8000,"gemReference":"effect2_cadence","constraints":"One deterministic eligible offensive cooldown; exclude triggering skill and capstones."},
 {"classId":"KNIFE_DANCER","path":2,"name":"Living Shadow","trigger":"damage_taken","action":"damage_reduction","value":0.1,"cap":0.1,"durationMs":3000,"cooldownMs":12000,"gemReference":"effect2_bulwark","constraints":"After taking a native direct hit; not retroactive."},
 {"classId":"DAWNKEEPER","path":0,"name":"Solar Ascension","trigger":"resource_spend","action":"queued_damage","value":0.03,"cap":0.15,"durationMs":8000,"cooldownMs":6000,"gemReference":"effect2_cadence","constraints":"Per Radiance spent; next native offensive cast."},
 {"classId":"DAWNKEEPER","path":1,"name":"Overflowing Light","trigger":"effective_heal","action":"overheal_to_shield","value":0.25,"cap":0.08,"durationMs":6000,"cooldownMs":5000,"gemReference":"effect2_mercy","constraints":"25% of actual overheal, capped at 8% recipient max HP; no proc loop."},
 {"classId":"DAWNKEEPER","path":2,"name":"Divine Intervention","trigger":"ally_low_hp","action":"ally_shield_max_hp","value":0.08,"cap":0.08,"durationMs":6000,"cooldownMs":20000,"gemReference":"effect2_guardians_gift","constraints":"Living ally crosses below 30% HP; once per cooldown."},
 {"classId":"STONECALLER","path":0,"name":"Heart of the Mountain","trigger":"build_projection","action":"armor_to_shield_multiplier","value":0.0003,"cap":0.15,"durationMs":0,"cooldownMs":0,"gemReference":null,"constraints":"Armor rating contribution to native shield coefficient, capped."},
 {"classId":"STONECALLER","path":1,"name":"Ancestral Echo","trigger":"full_resource_spend","action":"queued_heal_echo","value":0.2,"cap":0.2,"durationMs":8000,"cooldownMs":8000,"gemReference":"effect2_mercy","constraints":"Next native effective heal, echo capped by target missing HP; no secondary trigger."},
 {"classId":"STONECALLER","path":2,"name":"Storm Conduit","trigger":"resource_spend","action":"queued_nature_damage","value":0.03,"cap":0.15,"durationMs":8000,"cooldownMs":6000,"gemReference":"effect2_cadence","constraints":"Per Resonance spent; next native nature attack only."},
];
export function masteryNodeId(row:MasteryDraft):string{return row.classId+':'+row.path+':k';}
/** Read-only design preview. No effect application and no client authority.
 * Live consumers must use a versioned validated allocation and combat snapshot.
 */
export function previewMasteryDrafts(classId:ClassIdV2,selectedNodeIds:readonly string[]):readonly MasteryDraft[]{
 const selected=new Set(selectedNodeIds);
 return MASTERY_DRAFTS.filter(row=>row.classId===classId&&selected.has(masteryNodeId(row)));
}
