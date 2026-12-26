import {STAT_TREE_CAPS_V2,statTreeTotalsV2,statTreeValueV2,type StatTreeV2} from './stat-tree-concept-v2';
import {treeReceiptRawEffectsV2} from './stat-tree-display-v2';

export type TreeLimitReceiptV2=readonly {stat:string;value:number}[];
export type TreeLimitRowV2={stat:string;amount:number;cap:number;current:string;maximum:string;reached:boolean};

/** Only the raw allocation receipt or capped local allocation is authoritative
 * for these display rows. The merged character/display totals are not reusable:
 * healing/shield sources and flat/percentage stats have independent caps. */
export function treeLimitRowsV2(tree:StatTreeV2,taken:readonly string[],receipt?:TreeLimitReceiptV2):TreeLimitRowV2[]|undefined{
 let raw:Readonly<Record<string,number>>;
 try{raw=receipt===undefined?Object.fromEntries(statTreeTotalsV2(tree,taken).map(row=>[row.stat,row.amount])):treeReceiptRawEffectsV2(receipt);}
 catch{return undefined;}
 if(Object.entries(raw).some(([stat,amount])=>!Object.hasOwn(STAT_TREE_CAPS_V2,stat)||!Number.isSafeInteger(amount)||(receipt!==undefined&&amount>STAT_TREE_CAPS_V2[stat])))return undefined;
 // Show only caps for stats this class's nodes can award or trade, plus any
 // capped historical receipt keys. A policy ceiling is not a promise that
 // the class can reach it within the allocation budget.
 const applicable=new Set(tree.nodes.flatMap(node=>node.effects.map(effect=>effect.stat)));
 for(const stat of Object.keys(raw))applicable.add(stat);
 const format=(stat:string,amount:number)=>stat==='accuracyFlat'
  // Legacy rating is displayed as accuracy %, exactly as the board converts it.
  ?statTreeValueV2('accuracyBps',amount*10000/1400):statTreeValueV2(stat,amount);
 return Object.entries(STAT_TREE_CAPS_V2).filter(([stat])=>applicable.has(stat)).map(([stat,cap])=>{
  const amount=receipt===undefined?Math.min(cap,raw[stat]??0):raw[stat]??0;
  return {stat,amount,cap,current:format(stat,amount),maximum:format(stat,cap),reached:amount===cap};
 }).sort((a,b)=>Number(b.reached)-Number(a.reached)||Number(b.amount!==0)-Number(a.amount!==0)||a.stat.localeCompare(b.stat));
}
