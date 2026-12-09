/** Save-only pilot routing. The server allowlist remains authoritative. */
export const CHOICE_STAGING_URL_V2='https://iqfmmpvwanvvmxcftfxw.supabase.co';
export const CHOICE_PRODUCTION_URL_V2='https://nyjwigipamnvpdvpauuv.supabase.co';
function choiceScopeV2(expectedUrl:string,input:{enabled:boolean;url:string|undefined;accountId?:string;recovering:boolean;visibleCharacter?:{id:string;classId:string}|null;visibleAccountId?:string;confirmed?:{accountId:string;character?:{id:string;classId:string}|null}|null}){
 const c=input.visibleCharacter,s=input.confirmed;
 if(!input.enabled||input.url!==expectedUrl||input.recovering||!input.accountId||!c||!s||s.accountId!==input.accountId||input.visibleAccountId!==input.accountId||s.character?.id!==c.id||s.character?.classId!==c.classId)return null;
 return {accountId:input.accountId,characterId:c.id,classId:c.classId};
}

export function stagingChoiceScopeV2(input:Parameters<typeof choiceScopeV2>[1]){return choiceScopeV2(CHOICE_STAGING_URL_V2,input);}
export function productionChoiceScopeV2(input:Parameters<typeof choiceScopeV2>[1]){return choiceScopeV2(CHOICE_PRODUCTION_URL_V2,input);}
