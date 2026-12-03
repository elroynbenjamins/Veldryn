/** Private ID-only selection, never an ownership/progression or stat snapshot.
 * A future canonical resolver must establish unlocked faith choices, account
 * ownership and actual companion availability under the same character/account
 * locks. The list of categories is server-authored, not a client rule. */
export type LoadoutExtrasV2={readonly faith:Readonly<Record<string,string>>;readonly petId:string|null;readonly companionId:string|null};
export type LoadoutExtrasCatalogV2={
 readonly faith:readonly {id:string;category:string;label:string}[];
 readonly pets:readonly {id:string;label:string}[];
 readonly companions:readonly {id:string;label:string;available:boolean}[];
};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
export function parseLoadoutExtrasV2(x:unknown):LoadoutExtrasV2|null{
 if(!record(x)||Object.keys(x).length!==3||!Object.hasOwn(x,'faith')||!Object.hasOwn(x,'petId')||!Object.hasOwn(x,'companionId')||!record(x.faith)||Object.keys(x.faith).length>16||!(x.petId===null||id(x.petId))||!(x.companionId===null||id(x.companionId)))return null;
 const faith:Record<string,string>={};
 for(const [category,choice] of Object.entries(x.faith)){if(!id(category)||!id(choice))return null;faith[category]=choice;}
 return {faith,petId:x.petId,companionId:x.companionId};
}
export function checkLoadoutExtrasV2(x:LoadoutExtrasV2,catalog:LoadoutExtrasCatalogV2|undefined,activation:boolean){
 if(!parseLoadoutExtrasV2(x))return 'extras_invalid';
 if(!catalog)return 'extras_context_unavailable';
 const unique=(rows:readonly {id:string}[])=>rows.every(r=>id(r.id))&&new Set(rows.map(r=>r.id)).size===rows.length;
 if(!unique(catalog.faith)||!unique(catalog.pets)||!unique(catalog.companions)||catalog.faith.some(r=>!id(r.category))||catalog.companions.some(r=>typeof r.available!=='boolean'))return 'extras_context_unavailable';
 if(Object.entries(x.faith).some(([category,choice])=>!catalog.faith.some(r=>r.category===category&&r.id===choice)))return 'faith_not_unlocked';
 if(x.petId!==null&&!catalog.pets.some(r=>r.id===x.petId))return 'pet_not_owned';
 if(x.companionId!==null){const c=catalog.companions.find(r=>r.id===x.companionId);if(!c)return 'companion_not_owned';if(activation&&!c.available)return 'companion_busy';}
 return null;
}
