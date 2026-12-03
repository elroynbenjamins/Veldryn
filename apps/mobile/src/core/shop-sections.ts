/** Presentation-only grouping. Preserve catalogue order within each nonempty section. */
export function groupShopOffers<T,K extends string>(rows:readonly T[],category:(row:T)=>K,order:readonly K[]){
 const groups=new Map<K,T[]>();
 for(const row of rows){const key=category(row),group=groups.get(key);if(group)group.push(row);else groups.set(key,[row]);}
 const keys=[...new Set([...order,...groups.keys()])];
 return keys.flatMap(key=>{const items=groups.get(key);return items?.length?[{key,items}]:[];});
}
