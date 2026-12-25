import type {CompanionDefinition} from '../core/combat-companion-types';

/** Origin shared by every companion sold for Party Sigils. Like the Guild Token Shop, the shop is
 * the only way to obtain one: they are never recruited from client-side requirements. */
export const PARTY_SIGIL_SHOP_ORIGIN_ID='PARTY_SIGIL_SHOP';

/**
 * Runebound Wardling, the Party Sigil Shop companion (Support).
 *
 * STAND-IN KIT: every number below (base stats, active/passive/bond effect kinds and values,
 * cooldown, scaling, ascension costs) is copied from GUILD_UNIT_003 "Dawncall Herald", the
 * existing shop-granted Elite Support companion. Only the names and copy are the Wardling's own.
 * The owner will rebalance it; until then it is exactly as strong as the Herald.
 * Its portrait is a stand-in too: see src/theme/party-event-cosmetic-art.ts.
 *
 * The roster has no "epic" rarity; like the guild companions it uses Elite.
 */
const WARDLING_ID='PARTY_COMPANION_WARDLING';
const ACTIVE_DESCRIPTION="Runebound Wardling's ward-forged technique.";
export const PARTY_EVENT_COMBAT_COMPANIONS:readonly CompanionDefinition[]=[{
 id:WARDLING_ID,name:'Runebound Wardling',
 description:'A small rune-etched ward spirit that steadies a party when the seals begin to fail.',
 archetype:'Party support',role:'support',rarity:'elite',
 origin:{type:'meta',id:PARTY_SIGIL_SHOP_ORIGIN_ID,name:'Party Sigil Shop'},
 unlockRequirements:[{type:'meta',target:'party_sigil_shop:'+WARDLING_ID,description:'Purchase this companion with Party Sigils.'}],
 baseStats:{hp:195,power:18,defense:16,attackSpeed:2.25},
 activeAbility:{
  id:WARDLING_ID+'_ACTIVE',name:'Wardlight Pulse',description:ACTIVE_DESCRIPTION,
  cooldownSeconds:22,target:'Lowest-HP ally',
  effect:{kind:'utility',value:.05,description:ACTIVE_DESCRIPTION,durationSeconds:5},
  scaling:{baseValue:.05,perLevel:.001,maxValue:undefined},
 },
 passiveAbility:{kind:'haste',value:.018,description:'Runebound Vigil'},
 bondTrait:{id:WARDLING_ID+'_BOND',name:'Unbroken Seal',description:'Unbroken Seal',
  effect:{kind:'utility',value:.025,description:'Unbroken Seal'}},
 ascensionMaterialId:'TRIAL_SANCTUARY_MATERIAL',
 ascensionMaterialCosts:[
  {tier:1,itemId:'TRIAL_SANCTUARY_MATERIAL',quantity:2},
  {tier:2,itemId:'TRIAL_SANCTUARY_MATERIAL',quantity:4},
  {tier:3,itemId:'TRIAL_SANCTUARY_MATERIAL',quantity:7},
 ],
 availability:{recurringAvailability:'permanent'},
 visual:{portraitId:WARDLING_ID,pixelSize:'96x96',accessibilityLabel:'Runebound Wardling'},
}];

export const PARTY_EVENT_COMPANION_IDS:ReadonlySet<string>=new Set(PARTY_EVENT_COMBAT_COMPANIONS.map(def=>def.id));
