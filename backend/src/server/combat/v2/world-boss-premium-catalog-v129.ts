/** Shared pure Premium Currency cosmetic catalogue; no DB or account writes. */
import {TARGET_COSMETIC_SET_PREMIUM_PRICE_V121} from './world-boss-contribution-policy-v121';
import {WORLD_SIGIL_COLLECTIBLES_V108} from './world-boss-sigil-shop-v108';
import type {WorldBossIdV108} from './world-boss-season-v108';
export type PremiumCosmeticSlotV124='icon'|'border'|'background'|'pet';
export type PremiumCosmeticSetV124={
 readonly id:string;readonly name:string;readonly bossId:WorldBossIdV108;readonly price:number;
 readonly pieces:readonly {readonly id:string;readonly name:string;readonly slot:PremiumCosmeticSlotV124}[];
};
const labels={hollowroot:'Heartwood Sanctuary',sunscar:'Scorched Dominion',frostmarch:'Frozen Citadel'} as const;
export const WORLD_BOSS_PREMIUM_SETS_V124:readonly PremiumCosmeticSetV124[]=(['hollowroot','sunscar','frostmarch'] as const).map(bossId=>({
 id:'WB_PREMIUM_'+bossId.toUpperCase(),name:labels[bossId],bossId,price:TARGET_COSMETIC_SET_PREMIUM_PRICE_V121,
 pieces:WORLD_SIGIL_COLLECTIBLES_V108.filter(p=>p.bossId===bossId).map(p=>({id:p.itemId,name:p.name,slot:p.slot})),
}));
