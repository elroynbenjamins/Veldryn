/** Save-only pilot routing. The server allowlist remains authoritative. */
export const CHOICE_STAGING_URL_V2='https://iqfmmpvwanvvmxcftfxw.supabase.co';
export const CHOICE_PRODUCTION_URL_V2='https://nyjwigipamnvpdvpauuv.supabase.co';
function choiceScopeV2(expectedUrl:string,input:{enabled:boolean;url:string|undefined;accountId?:string;recovering:boolean;visibleCharacter?:{id:string;classId:string}|null;visibleAccountId?:string;confirmed?:{accountId:string;character?:{id:string;classId:string}|null}|null}){
 const c=input.visibleCharacter,s=input.confirmed;
 // Legacy authenticated saves may not have received the account scope mirror
 // yet. The server resolver owns that backfill; only reject an explicit mismatch.
 if(!input.enabled||input.url!==expectedUrl||input.recovering||!input.accountId||!c||!s||s.accountId!==input.accountId||(input.visibleAccountId!==undefined&&input.visibleAccountId!==input.accountId)||s.character?.id!==c.id||s.character?.classId!==c.classId)return null;
 return {accountId:input.accountId,characterId:c.id,classId:c.classId};
}

export function stagingChoiceScopeV2(input:Parameters<typeof choiceScopeV2>[1]){return choiceScopeV2(CHOICE_STAGING_URL_V2,input);}
export function productionChoiceScopeV2(input:Parameters<typeof choiceScopeV2>[1]){return choiceScopeV2(CHOICE_PRODUCTION_URL_V2,input);}

/** Production is discovered by authenticated server preflight, including Expo Go
 * where EAS profile environment variables are not injected. An explicit false
 * (or malformed value) remains a client-side kill switch. */
export function productionChoiceClientEnabledV2(setting:string|undefined){return setting===undefined||setting==='true';}
