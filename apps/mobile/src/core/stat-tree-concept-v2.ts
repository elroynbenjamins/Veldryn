/** Stat tree concept for the 2.0 tester screens.
 *
 * Three class paths. Each path is a trunk with four side branches; every
 * branch forks into two notables and the trunk ends in a keystone, so going
 * deep into one path pays more than spreading thin.
 *
 * Design-time content only. It is not a gameplay source of truth: nothing
 * here is saved, sent to the server or applied to combat.
 */
import type {ClassId} from './types';

export type StatTreeKindV2='small'|'notable'|'keystone';
export type StatTreeNodeV2={
 id:string;path:number;kind:StatTreeKindV2;stat:string;amount:number;name:string;
 /** Position inside its own path: x across, y outward from the origin. */
 x:number;y:number;
 /** Position on the whole constellation. */
 mapX:number;mapY:number;
 neighbors:string[];root:boolean;
};
export type StatTreeV2={classId:ClassId;name:string;paths:readonly string[];nodes:readonly StatTreeNodeV2[];byId:ReadonlyMap<string,StatTreeNodeV2>};

type Theme=readonly [string,string,string,string];
const TREES:Readonly<Record<ClassId,{name:string;paths:readonly [string,string,string];themes:readonly [Theme,Theme,Theme]}>>={
 IRONWARDEN:{name:'Iron Bastion',paths:['Fortification','Retaliation','Shieldbreaker'],themes:[
  ['defenseFlat','maxHpFlat','damageReductionBps','shieldStrengthBps'],['retaliationBps','defenseFlat','attackFlat','maxHpFlat'],['attackFlat','physicalDamageBps','accuracyFlat','critChanceBps']]},
 BASTION:{name:'Citadel',paths:['Bulwark','Vitality','Guardian'],themes:[
  ['defenseFlat','shieldStrengthBps','damageReductionBps','wardBps'],['maxHpFlat','maxHpBps','healingPowerFlat','defenseFlat'],['wardBps','damageReductionBps','maxHpFlat','retaliationBps']]},
 DREADGUARD:{name:'Bloodbound Web',paths:['Bloodguard','Dread','Reprisal'],themes:[
  ['maxHpFlat','healingPowerFlat','defenseFlat','maxHpBps'],['shadowDamageBps','attackFlat','accuracyFlat','critChanceBps'],['retaliationBps','damageReductionBps','attackFlat','defenseFlat']]},
 WAYFINDER:{name:"Hunter's Web",paths:['Marksman','Skirmisher','Wild Arrow'],themes:[
  ['accuracyFlat','critChanceBps','attackFlat','physicalDamageBps'],['evasionFlat','hasteBps','attackFlat','maxHpFlat'],['natureDamageBps','attackFlat','hasteBps','accuracyFlat']]},
 RAVAGER:{name:'Warpath',paths:['Crushing Force','Fury','Survivor'],themes:[
  ['attackFlat','physicalDamageBps','critChanceBps','accuracyFlat'],['hasteBps','attackFlat','critChanceBps','fireDamageBps'],['maxHpFlat','defenseFlat','damageReductionBps','evasionFlat']]},
 HEXWEAVER:{name:'Runic Constellation',paths:['Arcane Force','Hexes','Spellguard'],themes:[
  ['arcaneDamageBps','attackFlat','critChanceBps','accuracyFlat'],['shadowDamageBps','hasteBps','accuracyFlat','attackFlat'],['wardBps','maxHpFlat','evasionFlat','arcaneResistanceBps']]},
 KNIFE_DANCER:{name:'Blade Spiral',paths:['Precision','Tempo','Shadowstep'],themes:[
  ['critChanceBps','accuracyFlat','attackFlat','physicalDamageBps'],['hasteBps','attackFlat','evasionFlat','critChanceBps'],['evasionFlat','shadowDamageBps','maxHpFlat','hasteBps']]},
 DAWNKEEPER:{name:'Solar Halo',paths:['Radiance','Renewal','Sunward'],themes:[
  ['fireDamageBps','attackFlat','accuracyFlat','critChanceBps'],['healingPowerFlat','healingPowerBps','hasteBps','maxHpFlat'],['shieldStrengthBps','wardBps','defenseFlat','maxHpFlat']]},
 STONECALLER:{name:'Rooted Constellation',paths:['Earthguard','Restoration','Stormcraft'],themes:[
  ['defenseFlat','shieldStrengthBps','maxHpFlat','damageReductionBps'],['healingPowerFlat','healingPowerBps','maxHpFlat','hasteBps'],['natureDamageBps','attackFlat','critChanceBps','hasteBps']]},
};

const STAT_LABELS:Readonly<Record<string,string>>={
 attackFlat:'Attack',defenseFlat:'Defense',maxHpFlat:'Max HP',healingPowerFlat:'Healing Power',accuracyFlat:'Accuracy',evasionFlat:'Evasion',
 hasteBps:'Haste',critChanceBps:'Critical Chance',damageReductionBps:'Damage Reduction',retaliationBps:'Damage Retaliation',wardBps:'Elemental Ward',
 shieldStrengthBps:'Shield Strength',maxHpBps:'Max HP',healingPowerBps:'Healing Power',physicalDamageBps:'Physical Damage',fireDamageBps:'Fire Damage',
 shadowDamageBps:'Shadow Damage',arcaneDamageBps:'Arcane Damage',natureDamageBps:'Nature Damage',arcaneResistanceBps:'Arcane Resistance',
};
const SMALL:Readonly<Record<string,number>>={attackFlat:1,defenseFlat:4,maxHpFlat:5,healingPowerFlat:1,accuracyFlat:7,evasionFlat:7,critChanceBps:25};
const smallAmount=(stat:string)=>SMALL[stat]??100;
export function statTreeLabelV2(stat:string){return STAT_LABELS[stat]??stat;}
/** "+12" for flat stats, "+1.5%" for basis-point stats. */
export function statTreeValueV2(stat:string,amount:number){
 const sign=amount>0?'+':amount<0?'−':'',size=Math.abs(amount);
 return stat.endsWith('Bps')?sign+String(Math.round(size)/100)+'%':sign+String(Math.round(size));
}

/** Trunk radius where each side branch leaves, which side it grows to, and how far it fans out. */
const BRANCHES:readonly {from:number;side:1|-1;fan:readonly [number,number,number]}[]=[
 {from:1,side:1,fan:[22,34,43]},{from:2,side:-1,fan:[15,25,33]},{from:4,side:1,fan:[9,16,22]},{from:5,side:-1,fan:[7,13,18]},
];
const TRUNK=6;
const rad=(deg:number)=>deg*Math.PI/180;
const round=(value:number)=>Math.round(value*1000)/1000;

function build(classId:ClassId):StatTreeV2{
 const def=TREES[classId],nodes:StatTreeNodeV2[]=[];
 const link=(a:StatTreeNodeV2,b:StatTreeNodeV2)=>{a.neighbors.push(b.id);b.neighbors.push(a.id);};
 def.paths.forEach((pathName,path)=>{
  const theme=def.themes[path],axis=-90+path*120;
  const add=(local:string,kind:StatTreeKindV2,stat:string,radius:number,angle:number,name?:string):StatTreeNodeV2=>{
   const amount=smallAmount(stat)*(kind==='keystone'?6:kind==='notable'?3:1);
   const node:StatTreeNodeV2={id:classId+':'+path+':'+local,path,kind,stat,amount,
    name:name??(kind==='notable'?'Greater '+statTreeLabelV2(stat):statTreeLabelV2(stat)),
    x:round(radius*Math.sin(rad(angle))),y:round(radius*Math.cos(rad(angle))),
    mapX:round(radius*Math.cos(rad(axis+angle))),mapY:round(radius*Math.sin(rad(axis+angle))),
    neighbors:[],root:false};
   nodes.push(node);return node;
  };
  const trunk:StatTreeNodeV2[]=[];
  for(let step=1;step<=TRUNK;step+=1){
   const node=add('t'+step,'small',theme[(step-1)%2],step,0);
   if(step===1)node.root=true;else link(trunk[trunk.length-1],node);
   trunk.push(node);
  }
  link(trunk[TRUNK-1],add('k','keystone',theme[0],TRUNK+1.1,0,pathName+' Mastery'));
  BRANCHES.forEach((branch,index)=>{
   const stat=theme[index],other=theme[(index+1)%4],at=(step:number)=>branch.side*branch.fan[step];
   const a=add('b'+index+'a','small',stat,branch.from+.55,at(0));
   const b=add('b'+index+'b','small',other,branch.from+1.1,at(1));
   const c=add('b'+index+'c','small',stat,branch.from+1.65,at(2));
   const major=add('b'+index+'n','notable',stat,branch.from+2.3,at(2)*1.04);
   const fork=add('b'+index+'f','small',other,branch.from+1.45,at(2)+branch.side*(branch.from<3?14:9));
   const minor=add('b'+index+'m','notable',other,branch.from+2.05,at(2)+branch.side*(branch.from<3?19:12));
   link(trunk[branch.from-1],a);link(a,b);link(b,c);link(c,major);link(b,fork);link(fork,minor);
  });
 });
 return {classId,name:def.name,paths:def.paths,nodes,byId:new Map(nodes.map(node=>[node.id,node]))};
}
const cache=new Map<ClassId,StatTreeV2>();
export function statTreeV2(classId:ClassId):StatTreeV2{
 let tree=cache.get(classId);
 if(!tree){tree=build(classId);cache.set(classId,tree);}
 return tree;
}
/** One point per level after the first. */
export function statTreePointsV2(level:number){return Math.max(0,Math.min(100,Math.floor(level))-1);}

function connected(tree:StatTreeV2,taken:ReadonlySet<string>){
 const seen=new Set<string>(),pending=tree.nodes.filter(node=>node.root&&taken.has(node.id)).map(node=>node.id);
 while(pending.length){const id=pending.pop()!;if(seen.has(id))continue;seen.add(id);for(const next of tree.byId.get(id)!.neighbors)if(taken.has(next)&&!seen.has(next))pending.push(next);}
 return seen.size===taken.size;
}
export type StatTreeNodeStateV2='taken'|'available'|'locked';
export function statTreeNodeStateV2(tree:StatTreeV2,taken:ReadonlySet<string>,id:string):StatTreeNodeStateV2{
 const node=tree.byId.get(id);
 if(!node)return 'locked';
 if(taken.has(id))return 'taken';
 return node.root||node.neighbors.some(next=>taken.has(next))?'available':'locked';
}
/** A taken node can be refunded when nothing further out depends on it. */
export function statTreeCanRefundV2(tree:StatTreeV2,taken:ReadonlySet<string>,id:string){
 if(!taken.has(id))return false;
 const rest=new Set(taken);rest.delete(id);
 return connected(tree,rest);
}
/** Returns the new allocation, or the same one when the move is not allowed. */
export function statTreeApplyV2(tree:StatTreeV2,taken:readonly string[],level:number,move:{kind:'take'|'refund';id:string}|{kind:'reset'}):readonly string[]{
 if(move.kind==='reset')return taken.length?[]:taken;
 const set=new Set(taken);
 if(move.kind==='take'){
  if(set.size>=statTreePointsV2(level)||statTreeNodeStateV2(tree,set,move.id)!=='available')return taken;
  return [...taken,move.id];
 }
 return statTreeCanRefundV2(tree,set,move.id)?taken.filter(id=>id!==move.id):taken;
}
export function statTreeTotalsV2(tree:StatTreeV2,taken:readonly string[]){
 const totals=new Map<string,number>();
 for(const id of taken){const node=tree.byId.get(id);if(node)totals.set(node.stat,(totals.get(node.stat)??0)+node.amount);}
 return [...totals].map(([stat,amount])=>({stat,amount,label:statTreeLabelV2(stat),value:statTreeValueV2(stat,amount)})).sort((a,b)=>a.label.localeCompare(b.label));
}
export function statTreePathSpentV2(tree:StatTreeV2,taken:readonly string[]){
 const spent=[0,0,0];
 for(const id of taken){const node=tree.byId.get(id);if(node)spent[node.path]+=1;}
 return spent;
}
/** Drops picks that no longer fit, for example after the level was lowered. */
export function statTreeSanitizeV2(tree:StatTreeV2,taken:readonly string[],level:number):readonly string[]{
 const known=taken.filter(id=>tree.byId.has(id));
 return known.length<=statTreePointsV2(level)&&connected(tree,new Set(known))?known:[];
}
/** Untaken nodes, nearest first, that lead from what is already taken (or the
 * path origin) to this node. Empty when the node is already taken. */
export function statTreeRouteV2(tree:StatTreeV2,taken:ReadonlySet<string>,id:string):readonly string[]{
 if(!tree.byId.has(id)||taken.has(id))return [];
 const parent=new Map<string,string|null>([[id,null]]),queue=[id];
 while(queue.length){
  const at=queue.shift()!,node=tree.byId.get(at)!;
  const anchored=node.root||node.neighbors.some(next=>taken.has(next));
  if(anchored){const route:string[]=[];for(let step:string|null=at;step;step=parent.get(step)??null)route.push(step);return route;}
  for(const next of node.neighbors)if(!parent.has(next)&&!taken.has(next)){parent.set(next,at);queue.push(next);}
 }
 return [];
}
/** Takes every node on the route when the points allow it; otherwise changes nothing. */
export function statTreeTakeRouteV2(tree:StatTreeV2,taken:readonly string[],level:number,id:string):readonly string[]{
 const route=statTreeRouteV2(tree,new Set(taken),id);
 if(!route.length||taken.length+route.length>statTreePointsV2(level))return taken;
 return [...taken,...route];
}
