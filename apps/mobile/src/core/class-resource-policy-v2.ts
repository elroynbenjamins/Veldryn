/** Mirror of backend/src/server/combat/v2/class-resource-policy-v2.ts.
 * The standalone backend rootDir and mobile package remain isolated; the online
 * contract test requires exact policy parity. Do not edit one copy alone. */
export const RESOURCE_BY_CLASS_V2 = {
  IRONWARDEN:'guard',BASTION:'barrier',DREADGUARD:'dread',WAYFINDER:'focus',
  RAVAGER:'fury',HEXWEAVER:'threads',KNIFE_DANCER:'rhythm',DAWNKEEPER:'radiance',
  STONECALLER:'resonance',
} as const;

export type CombatV2Resource=typeof RESOURCE_BY_CLASS_V2[keyof typeof RESOURCE_BY_CLASS_V2];
export const RESOURCE_NAME_V2:Record<CombatV2Resource,string>={
  guard:'Guard Marks',barrier:'Barrier Layers',dread:'Dread',focus:'Focus',
  fury:'Fury',threads:'Threads',rhythm:'Rhythm',radiance:'Radiance',resonance:'Resonance',
};
export const RESOURCE_CAP_V2:Record<CombatV2Resource,number>={
  guard:3,barrier:3,dread:5,focus:3,fury:5,threads:5,rhythm:5,radiance:5,resonance:5,
};
export type ResourceTriggerV2='direct_hit'|'periodic_hit'|'damage_taken'|'shield_absorb'|
  'effective_heal'|'shield_granted'|'taunt'|'interrupt'|'evade';
export const TRIGGERS_V2:Readonly<Record<CombatV2Resource,readonly ResourceTriggerV2[]>>={
  guard:['taunt','interrupt','shield_absorb'],
  barrier:['shield_absorb','shield_granted'],
  dread:['taunt','damage_taken'],
  focus:['direct_hit'],
  fury:['direct_hit','damage_taken'],
  threads:['periodic_hit'],
  rhythm:['direct_hit','evade'],
  radiance:['effective_heal','shield_granted'],
  resonance:['effective_heal','shield_granted'],
};
