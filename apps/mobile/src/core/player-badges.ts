import {isUltraLuxeBadge} from './ultra-luxe-cosmetics';

/** Player badges are verified by server identity, never by a client-chosen unlock. */
export const COLLECTIBLE_PLAYER_BADGE_IDS=['founder','veteran','guild_leader','community_champion','event_champion','ascendant_sovereign_of_stars','ascendant_dragon_sovereign','ascendant_monarch_of_deep','ascendant_beyond_existence','ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest'] as const;
export const VIP_BADGE_IDS=['vip','vip_plus'] as const;
export const SUPPORTER_BADGE_IDS=['supporter','supporter_3m','supporter_6m','supporter_12m'] as const;
export type CollectiblePlayerBadgeId=typeof COLLECTIBLE_PLAYER_BADGE_IDS[number];
export type SupporterBadgeId=typeof SUPPORTER_BADGE_IDS[number];
export type VipBadgeId=typeof VIP_BADGE_IDS[number];
export type EquippablePlayerBadgeId=SupporterBadgeId|CollectiblePlayerBadgeId|VipBadgeId;
export type PlayerBadgeId='admin'|'moderator'|EquippablePlayerBadgeId;
export type SupporterTenureTier=0|1|3|6|12;
export interface PlayerBadgeIdentity{
 staff:'admin'|'moderator'|null;
 /** Active AND selected Supporter; legacy field remains for older clients. */
 supporter:boolean;
 /** Server entitlement state, independent of which badge is equipped. */
 supporterAvailable?:boolean;
 extras?:CollectiblePlayerBadgeId[];
 /** The player's chosen profile showcase: up to three unlocked badges, in their own order.
  * Independent of `equippedBadgeId`, which is the single badge worn beside the name. */
 featured?:EquippablePlayerBadgeId[];
 /** null means explicitly unequipped, undefined means a legacy badge projection. */
 equippedBadgeId?:EquippablePlayerBadgeId|null;
 supporterTierMonths?:SupporterTenureTier;
 validUntilMs:number;
}
export const PLAYER_BADGE_LABELS:Record<PlayerBadgeId,string>={
 admin:'Admin',moderator:'Moderator',
 vip:'VIP',vip_plus:'VIP+',
 supporter:'Supporter',supporter_3m:'Supporter · 3 Months',supporter_6m:'Supporter · 6 Months',supporter_12m:'Supporter · 12 Months',
 founder:'Founder',veteran:'Veteran',guild_leader:'Guild Leader',
 community_champion:'Community Champion',event_champion:'Event Champion',
 ascendant_sovereign_of_stars:'Sovereign of the Stars',ascendant_dragon_sovereign:'Dragon Sovereign',ascendant_monarch_of_deep:'Monarch of the Deep',ascendant_beyond_existence:'Beyond Existence',
 ascendant_sakura_blossom_crest:'Sakura Blossom Crest',ascendant_stormforged_wolf_crest:'Stormforged Wolf Crest',
};
/** Friendly explanations for badge info bubbles, independent of ownership or unlock state. */
export const PLAYER_BADGE_DESCRIPTIONS:Record<PlayerBadgeId,string>={
 admin:'Official Veldryn administrator.',
 moderator:'Official Veldryn community moderator.',
 vip:'VIP membership badge.',
 vip_plus:'VIP+ membership badge.',
 supporter:'Awarded for supporting Veldryn.',
 supporter_3m:'Three verified months of Supporter membership.',
 supporter_6m:'Six verified months of Supporter membership.',
 supporter_12m:'Twelve verified months of Supporter membership.',
 founder:'Awarded to founding players of Veldryn.',
 veteran:'Recognizes 90 days of adventuring in Veldryn.',
 guild_leader:'Recognizes leadership of an active guild.',
 community_champion:'Awarded for outstanding community contributions.',
 event_champion:'Awarded for special event achievements.',
 ascendant_sovereign_of_stars:'Ascendant badge from the Celestial Sovereign collection.',ascendant_dragon_sovereign:'Ascendant badge from the Draconic Dominion collection.',ascendant_monarch_of_deep:'Ascendant badge from the Abyssal Majesty collection.',ascendant_beyond_existence:'Ascendant badge from the Paradox Eternal collection.',
 ascendant_sakura_blossom_crest:'Ascendant badge from the Sakura Enchantment collection.',ascendant_stormforged_wolf_crest:'Ascendant badge from the Stormforged Sovereign collection.',
};
export const PLAYER_BADGE_UNLOCK_HINTS:Record<CollectiblePlayerBadgeId,string>={
 founder:'Awarded to founding players.',
 veteran:'Play Veldryn for 90 days.',
 guild_leader:'Lead an active guild.',
 community_champion:'Awarded for outstanding community contributions.',
 event_champion:'Awarded for special event achievements.',
 ascendant_sovereign_of_stars:'Ascendant collection entitlement.',ascendant_dragon_sovereign:'Ascendant collection entitlement.',ascendant_monarch_of_deep:'Ascendant collection entitlement.',ascendant_beyond_existence:'Ascendant collection entitlement.',
 ascendant_sakura_blossom_crest:'Ascendant collection entitlement.',ascendant_stormforged_wolf_crest:'Ascendant collection entitlement.',
};
export const VIP_BADGE_UNLOCK_HINTS:Record<VipBadgeId,string>={
 vip:'Unlock with VIP or VIP+ on your account.',
 vip_plus:'Unlock with VIP+ on your account.',
};
export const SUPPORTER_BADGE_UNLOCK_HINTS:Record<SupporterBadgeId,string>={
 supporter:'Unlock with an active Supporter entitlement.',
 supporter_3m:'Unlock after 3 total verified months of Supporter.',
 supporter_6m:'Unlock after 6 total verified months of Supporter.',
 supporter_12m:'Unlock after 12 total verified months of Supporter.',
};
/** Public rendering trusts the verified server projection. Private ultra-luxe badges
 * are visible in the chooser only to accounts whose owned badge projection includes them. */
export function playerBadgeReleased(_id:EquippablePlayerBadgeId){return true;}
export function visibleCollectiblePlayerBadgeIds(owned:readonly CollectiblePlayerBadgeId[]=[]):readonly CollectiblePlayerBadgeId[]{
 return COLLECTIBLE_PLAYER_BADGE_IDS.filter(id=>!isUltraLuxeBadge(id)||owned.includes(id));
}
/** One elective earned or Supporter badge beside the name, in chat and every name row.
 * Staff role is shown independently and never costs the player a slot. */
export const MAX_EQUIPPED_PLAYER_BADGES=1;
export const MAX_DISPLAYED_PLAYER_BADGES=2;
/** The profile has room to tell a longer story than a chat line does: three badges of
 * the player's choosing, so a Supporter star does not have to displace a Founder mark. */
export const MAX_FEATURED_PLAYER_BADGES=3;
export function isCollectiblePlayerBadgeId(value:unknown):value is CollectiblePlayerBadgeId{
 return typeof value==='string'&&(COLLECTIBLE_PLAYER_BADGE_IDS as readonly string[]).includes(value);
}
export function isSupporterBadgeId(value:unknown):value is SupporterBadgeId{
 return typeof value==='string'&&(SUPPORTER_BADGE_IDS as readonly string[]).includes(value);
}
export function isVipBadgeId(value:unknown):value is VipBadgeId{
 return typeof value==='string'&&(VIP_BADGE_IDS as readonly string[]).includes(value);
}
export function isEquippablePlayerBadgeId(value:unknown):value is EquippablePlayerBadgeId{
 return isCollectiblePlayerBadgeId(value)||isSupporterBadgeId(value)||isVipBadgeId(value);
}
function cleanExtras(value:unknown):CollectiblePlayerBadgeId[]{
 if(!Array.isArray(value))return [];
 return [...new Set(value.filter(isCollectiblePlayerBadgeId))].slice(0,MAX_EQUIPPED_PLAYER_BADGES);
}
function cleanFeatured(value:unknown,supporterAvailable:boolean,tier:SupporterTenureTier):EquippablePlayerBadgeId[]{
 if(!Array.isArray(value))return [];
 // Collectible ownership is a server fact we cannot recompute here, the same way
 // equippedBadgeId is trusted. Supporter tenure we can check, so we do.
 return [...new Set(value.filter(isEquippablePlayerBadgeId))]
  .filter(id=>!isSupporterBadgeId(id)||canEquipSupporterBadge(id,supporterAvailable,tier))
  .slice(0,MAX_FEATURED_PLAYER_BADGES);
}
export function supporterTierMonths(value:unknown,active:boolean):SupporterTenureTier{
 if(!active)return 0;
 return value===12?12:value===6?6:value===3?3:1;
}
export function canEquipSupporterBadge(id:SupporterBadgeId,active:boolean,tier:SupporterTenureTier):boolean{
 return active && tier>=(id==='supporter_12m'?12:id==='supporter_6m'?6:id==='supporter_3m'?3:1);
}
// Only pass trusted server identity projections here, never mutable save metadata.
export function normalizePlayerBadges(value:unknown):PlayerBadgeIdentity|undefined{
 if(!value||typeof value!=='object'||Array.isArray(value))return undefined;
 const row=value as Record<string,unknown>;
 if(typeof row.validUntilMs!=='number'||!Number.isSafeInteger(row.validUntilMs)||row.validUntilMs<=0)return undefined;
 const staff=row.staff==='admin'||row.staff==='moderator'?row.staff:null;
 const supporter=row.supporter===true;
 const supporterAvailable=row.supporterAvailable===true||supporter;
 const tier=supporterTierMonths(row.supporterTierMonths,supporterAvailable);
 const extras=cleanExtras(row.extras);
 const hasEquipped=Object.prototype.hasOwnProperty.call(row,'equippedBadgeId');
 const candidate=row.equippedBadgeId;
 let equippedBadgeId:EquippablePlayerBadgeId|null|undefined;
 if(hasEquipped){
  equippedBadgeId=isEquippablePlayerBadgeId(candidate)?candidate:null;
  if(equippedBadgeId&&isSupporterBadgeId(equippedBadgeId)&&!canEquipSupporterBadge(equippedBadgeId,supporterAvailable,tier))equippedBadgeId=null;
  if(equippedBadgeId&&isCollectiblePlayerBadgeId(equippedBadgeId)&&!extras.includes(equippedBadgeId))equippedBadgeId=null;
 }
 const featured=cleanFeatured(row.featured,supporterAvailable,tier);
 return {staff,supporter,supporterAvailable,extras,validUntilMs:row.validUntilMs,supporterTierMonths:tier,
  ...(featured.length?{featured}:{}),...(hasEquipped?{equippedBadgeId}:{})};
}
export function playerBadgeIds(identity:PlayerBadgeIdentity|undefined,nowMs=Date.now()):PlayerBadgeId[]{
 identity=normalizePlayerBadges(identity);
 if(!identity||!Number.isFinite(nowMs)||identity.validUntilMs<=nowMs)return [];
 const featured=identity.equippedBadgeId===undefined
  ?identity.extras?.[0]??(identity.supporter?'supporter':undefined)
  :identity.equippedBadgeId??undefined;
 return [...(identity.staff?[identity.staff]:[]),...(featured?[featured]:[])].slice(0,MAX_DISPLAYED_PLAYER_BADGES);
}
/** The profile shelf: only what the player deliberately featured. The name row beside it
 * already carries their staff mark and the badge they wear, so neither is repeated here;
 * a player who has featured nothing simply has no shelf. */
export function profileBadgeIds(identity:PlayerBadgeIdentity|undefined,nowMs=Date.now()):PlayerBadgeId[]{
 const normalized=normalizePlayerBadges(identity);
 if(!normalized||!Number.isFinite(nowMs)||normalized.validUntilMs<=nowMs)return [];
 return (normalized.featured??[]).slice(0,MAX_FEATURED_PLAYER_BADGES);
}
/** Premium showcase layout only: keep the name clear when a premium piece or badge is worn. */
export function usesPremiumProfileBadgeShelf(identity:PlayerBadgeIdentity|undefined,nowMs:number,...cosmeticIds:(string|null|undefined)[]):boolean{
 return cosmeticIds.some(id=>!!id&&(id.startsWith('premium:')||id.startsWith('ascendant-')))||playerBadgeIds(identity,nowMs).some(isUltraLuxeBadge);
}
/** Presentation-only union. The three stored featured slots and chat badge stay unchanged. */
export function premiumProfileBadgeIds(identity:PlayerBadgeIdentity|undefined,nowMs=Date.now()):PlayerBadgeId[]{
 return [...new Set([...profileBadgeIds(identity,nowMs),...playerBadgeIds(identity,nowMs)])];
}
/** Validate a showcase selection against what the account actually owns.
 * The server re-validates on write and on read; this keeps the picker honest. */
export function validatedFeaturedBadges(value:unknown,owned:readonly EquippablePlayerBadgeId[]):EquippablePlayerBadgeId[]{
 if(!Array.isArray(value))return [];
 return [...new Set(value.filter(isEquippablePlayerBadgeId))]
  .filter(id=>owned.includes(id))
  .slice(0,MAX_FEATURED_PLAYER_BADGES);
}
