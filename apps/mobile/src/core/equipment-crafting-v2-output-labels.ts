/** Launch Equipment 2.0 display terms. Keep persisted roll IDs unchanged. */
export const OUTPUT_BONUS_LABELS_V2={
 abilityDamage:'Ability Damage',
 healingAndShielding:'Healing & Shielding',
} as const;
export const OUTPUT_BONUS_DESCRIPTIONS_V2={
 abilityDamage:'Increases direct damage and damage over time from class abilities. Does not affect basic attacks.',
 healingAndShielding:'Increases healing, healing over time and shields from class abilities. Does not affect potions.',
} as const;

/** Canonical V2 terms, distinct from historical V1 item receipts. */
export const SIMPLIFIED_STAT_LABELS_V2={
 speed:'Speed',
 abilityPower:'Ability Power',
 penetration:'Penetration',
} as const;
export const SIMPLIFIED_STAT_DESCRIPTIONS_V2={
 speed:'Increases basic attack frequency and ability cooldown recovery, with a smaller evasion chance bonus. Speed has diminishing returns.',
 abilityPower:'Increases direct and periodic damage, healing and shields from class abilities. Does not increase basic attacks or potion effectiveness.',
 penetration:'Ignores a fraction of enemy Defense and magical Ward. True damage bypasses both.',
} as const;
