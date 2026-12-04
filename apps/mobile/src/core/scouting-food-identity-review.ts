/** Compare provision identities after a JSONB round-trip.
 * Quantities are exact and row order is irrelevant; duplicate IDs are invalid. */
type Provision={itemId:string;quantity:number};
export function sameScoutingFood(a:readonly Provision[],b:readonly Provision[]):boolean{
 if(a.length!==b.length)return false;
 const valid=(rows:readonly Provision[])=>rows.every(r=>typeof r.itemId==='string'&&r.itemId.length>0&&Number.isSafeInteger(r.quantity)&&r.quantity>0)&&new Set(rows.map(r=>r.itemId)).size===rows.length;
 if(!valid(a)||!valid(b))return false;
 const quantities=new Map(b.map(r=>[r.itemId,r.quantity]));
 return a.every(r=>quantities.get(r.itemId)===r.quantity);
}
