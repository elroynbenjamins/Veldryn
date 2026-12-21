export type CommerceOwnership={vip:boolean;vipPlus:boolean;supporter:boolean};

const COSMETIC_SET_SKUS=new Set([
  'profile_cosmetic_frostbound_set_v1',
  'profile_cosmetic_amberglass_set_v1',
  'profile_cosmetic_briarbound_set_v1',
  'profile_cosmetic_tideborne_set_v1',
  'profile_cosmetic_crimson_oath_set_v1',
  'profile_cosmetic_nightreaver_set_v1',
  'profile_cosmetic_amethyst_sanctum_set_v1',
  'profile_cosmetic_sunforged_crown_set_v1',
  'profile_cosmetic_sakura_luxe_set_v1',
  'profile_cosmetic_stormforged_luxe_set_v1',
]);
export function isCosmeticSetSku(productId:string){return COSMETIC_SET_SKUS.has(productId)}

export function purchaseEligibilityError(productId:string,owned:CommerceOwnership):string|null{
  switch(productId){
    case 'vip':return owned.vip?'VIP is already owned.':null;
    case 'vip_plus':return owned.vipPlus?'VIP+ is already owned.':null;
    case 'supporter_monthly':return owned.supporter?'Supporter is already active. Manage your subscription in Google Play.':null;
    default:
      if(isCosmeticSetSku(productId))return null;
      return 'Unknown Google Play product.';
  }
}

// All current products grant independently, so restore order has no prerequisites.
export function orderCommercePurchases<T extends {productId:string}>(rows:readonly T[]):T[]{
  return [...rows];
}
