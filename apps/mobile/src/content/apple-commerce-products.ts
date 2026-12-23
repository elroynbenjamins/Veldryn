import type {CommerceProductId,SupporterPlanId} from './commerce-products';

export type AppleProductId='vip'|'vipplus'|'Supporter'|'SupporterQuarterly'|'SupporterSemiAnnual';
export type AppleSupporterProductId='Supporter'|'SupporterQuarterly'|'SupporterSemiAnnual';
export type AppleProductType='in-app'|'subs';

// App Store IDs are case-sensitive and deliberately independent of Google Play.
// ASC screenshot confirmed 2026-12-02: exact case-sensitive Supporter, 1 month.
export const APPLE_COMMERCE_PRODUCTS={
 vip:{productId:'vip',productType:'in-app'},
 vip_plus:{productId:'vipplus',productType:'in-app'},
 supporter_monthly:{productId:'Supporter',productType:'subs'},
} as const satisfies Record<CommerceProductId,{productId:AppleProductId;productType:AppleProductType}>;

export const APPLE_SUPPORTER_PLAN_PRODUCTS:Record<SupporterPlanId,AppleSupporterProductId>={
 monthly:'Supporter',
 quarterly:'SupporterQuarterly',
 semi_annual:'SupporterSemiAnnual',
};

export const APPLE_ONE_TIME_PRODUCT_IDS=Object.values(APPLE_COMMERCE_PRODUCTS).filter(p=>p.productType==='in-app').map(p=>p.productId);
export const APPLE_SUBSCRIPTION_PRODUCT_IDS:AppleProductId[]=['Supporter','SupporterQuarterly','SupporterSemiAnnual'];

export function appleCommerceProduct(id:CommerceProductId){return APPLE_COMMERCE_PRODUCTS[id];}
export function canonicalAppleProductId(productId:string):CommerceProductId|undefined{
 if(productId==='Supporter'||productId==='SupporterQuarterly'||productId==='SupporterSemiAnnual')return 'supporter_monthly';
 return (Object.keys(APPLE_COMMERCE_PRODUCTS) as CommerceProductId[]).find(id=>APPLE_COMMERCE_PRODUCTS[id].productId===productId);
}
export function isAppleSupporterProduct(productId:string):productId is AppleSupporterProductId{
 return productId==='Supporter'||productId==='SupporterQuarterly'||productId==='SupporterSemiAnnual';
}
// No native checkout or restore is enabled by defining this catalog.
