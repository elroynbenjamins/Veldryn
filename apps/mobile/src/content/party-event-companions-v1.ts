import {WARDLING_ID_V1,WARDLING_BASE_STATS_V1,WARDLIGHT_TEMPO_V1} from '../../../../backend/src/shared/wardling-kit-v1';
import type {CompanionDefinition} from '../core/combat-companion-types';

/** Origin shared by every companion sold for Party Sigils. Like the Guild Token Shop, the shop is
 * the only way to obtain one: they are never recruited from client-side requirements. */
export const PARTY_SIGIL_SHOP_ORIGIN_ID='PARTY_SIGIL_SHOP';

/** Prospective real protective kit; old unversioned combat snapshots retain
 * their legacy utility assist. The shop offer remains independently held. */
const WARDLING_ID=WARDLING_ID_V1;
const ACTIVE_DESCRIPTION='Shields the lowest-health living ally below 80% for up to 5 seconds. The shield is bounded to 6% of the caster’s max HP and cannot stack.';
export const PARTY_EVENT_COMBAT_COMPANIONS:readonly CompanionDefinition[]=[{
 id:WARDLING_ID,name:'Runebound Wardling',
 description:'A small rune-etched ward spirit that steadies a party when the seals begin to fail.',
 archetype:'Party support',role:'support',rarity:'elite',
 origin:{type:'meta',id:PARTY_SIGIL_SHOP_ORIGIN_ID,name:'Party Sigil Shop'},
 unlockRequirements:[{type:'meta',target:'party_sigil_shop:'+WARDLING_ID,description:'Purchase this companion with Party Sigils.'}],
 baseStats:{...WARDLING_BASE_STATS_V1},
 activeAbility:{
  id:WARDLING_ID+'_ACTIVE',name:'Wardlight Pulse',description:ACTIVE_DESCRIPTION,
  cooldownSeconds:24,target:'Lowest-HP ally',
  effect:{kind:'shield',value:.03,description:ACTIVE_DESCRIPTION,durationSeconds:5,cap:.06},
  scaling:{baseValue:.03,perLevel:.0008,maxValue:.06},
 },
 passiveAbility:{kind:'haste',value:WARDLIGHT_TEMPO_V1,description:'Runebound Vigil: +1.8% Speed while assisting.'},
 bondTrait:{id:WARDLING_ID+'_BOND',name:'Unbroken Seal',description:'Unbroken Seal',
  effect:{kind:'shield',value:.10,description:'Unbroken Seal: +10% own Wardlight shield strength, within the cap.'}},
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
