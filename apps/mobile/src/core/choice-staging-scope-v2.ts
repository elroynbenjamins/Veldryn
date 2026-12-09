/** Test-build-only routing. Server allowlist is still authoritative. */
export const CHOICE_STAGING_URL_V2='https://iqfmmpvwanvvmxcftfxw.supabase.co';
export function stagingChoiceScopeV2(input:{enabled:boolean;url:string|undefined;accountId?:string;recovering:boolean;visibleCharacter?:{id:string;classId:string}|null;visibleAccountId?:string;confirmed?:{accountId:string;character?:{id:string;classId:string}|null}|null}){
 const c=input.visibleCharacter,s=input.confirmed;
 if(!input.enabled||input.url!==CHOICE_STAGING_URL_V2||input.recovering||!input.accountId||!c||!s||s.accountId!==input.accountId||input.visibleAccountId!==input.accountId||s.character?.id!==c.id||s.character?.classId!==c.classId)return null;
 return {accountId:input.accountId,characterId:c.id,classId:c.classId};
}
