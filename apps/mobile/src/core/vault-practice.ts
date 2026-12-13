import type {ClassId} from './types';
import {simulateCombat} from '../../../../backend/src/server/combat/engine';
import {launchPlayer,rootboundHeartBoss} from '../../../../backend/src/server/combat/content/launch-combat';
import {applyRunBuild,buildFromIds} from '../../../../backend/src/server/combat/build-effects';
import type {CombatEvent,CombatantDefinition,PersistentActorState} from '../../../../backend/src/server/combat/types';

// A local, reward-free expedition. No account, storage, server commands or inventory.
export const vaultClasses:Record<ClassId,string>={IRONWARDEN:'Ironwarden',BASTION:'Bastion',DREADGUARD:'Dreadguard',WAYFINDER:'Wayfinder',RAVAGER:'Ravager',KNIFE_DANCER:'Knife Dancer',DAWNKEEPER:'Dawnkeeper',HEXWEAVER:'Hexweaver',STONECALLER:'Stonecaller'};
export const vaultRooms={
 battle:['Briar Hound','Defeat the pack leader to draft a boon.'],
 elite:['Rootbound Husk','Survive an elite guardian to claim a relic and a boon.'],
 shrine:['Shrine of Echoes','Choose a boon that lasts until the end of this run.'],
 camp:['Lantern Rest','Restore 35% of each ally’s health, including fallen allies.'],
 treasure:['Sealed Reliquary','Take a relic that adds 4% critical chance to your party.'],
 boss:['Rootbound Heart','Defeat the guardian before the party falls.'],
} as const;
export type VaultKind=keyof typeof vaultRooms;
export type VaultNode={id:string;kind:VaultKind;x:number;row:number;next:string[]};
export const gifts=[
 {id:'BOON_009',name:'Briar fang',effect:'+8% attack power',art:'boon_growth'},
 {id:'BOON_032',name:'Ironbark',effect:'+10% defense',art:'boon_rooted'},
 {id:'BOON_104',name:'Quickening',effect:'−8% skill cooldowns',art:'boon_resilience'},
 {id:'ART_001',name:'Amber eye',effect:'+4% critical chance',art:'node_treasure'},
] as const;
export type Gift=typeof gifts[number]['id'];
// Authored forks make route planning possible without exposing any network run seed.
export function vaultMap(seed:number):VaultNode[]{
 const rows:VaultKind[][]=[['battle','shrine'],['camp','battle','treasure'],['elite','battle'],['shrine','camp','elite'],['camp','treasure'],['boss']];
 let random=seed>>>0;
 return rows.flatMap((kinds,row)=>{
  random=(Math.imul(random,1664525)+1013904223)>>>0;
  if(random&0x80000000)kinds.reverse();
  const next=rows[row+1]??[];
  return kinds.map((kind,i)=>{
   const x=kinds.length===1?.5:kinds.length===2?[.31,.69][i]:[.16,.5,.84][i];
   const destinations=next.map((_,j)=>j).filter(j=>next.length===1||kinds.length===2&&next.length===2||
    (kinds.length===2?j===i||j===i+1:i===j||i===j+1));
   return {id:row+'-'+i,kind,row,x,next:destinations.map(j=>(row+1)+'-'+j)};
  });
 });
}
export type VaultRun={
 seed:number;party:CombatantDefinition[];actors:Record<string,PersistentActorState>;path:string[];gifts:Gift[];
 phase:'route'|'draft'|'won'|'lost';last?:{enemy:string;events:CombatEvent[];name:string;damage:number;healing:number;time:number;victory:boolean};
};
export function createVault(classId:ClassId,seed:number):VaultRun{
 const hero=launchPlayer(vaultClasses[classId]);
 const allies=['Ironwarden','Dawnkeeper','Wayfinder','Hexweaver'].map(id=>launchPlayer(id));
 const party=[hero];
 for(const role of ['tank','support','damage','damage']){
  const count=role==='damage'?2:1;
  if(party.filter(p=>p.role===role).length<count)party.push(allies.find(a=>a.role===role&&!party.some(p=>a.id===p.id))!);
 }
 const actors=Object.fromEntries(party.map(p=>[p.id,{hp:p.stats.maxHp,downed:false,cooldownRemainingMs:{},basicAttackRemainingMs:0}]));
 return {seed,party,actors,path:[],gifts:[],phase:'route'};
}
export function availableRooms(run:VaultRun,nodes=vaultMap(run.seed)){
 if(run.phase!=='route')return [];
 const at=nodes.find(n=>n.id===run.path[run.path.length-1]);
 return nodes.filter(n=>at?at.next.includes(n.id):n.row===0);
}
export function takeGift(run:VaultRun,gift:Gift):VaultRun{
 if(run.phase!=='draft'||!gifts.slice(0,3).some(g=>g.id===gift))return run;
 return {...run,gifts:[...run.gifts,gift],phase:'route'};
}
export function enterRoom(run:VaultRun,id:string):VaultRun{
 const node=availableRooms(run).find(n=>n.id===id);
 if(!node)return run;
 const kind=node.kind;
 const step:VaultRun={...run,path:[...run.path,id],last:undefined};
 if(kind==='camp'){
  const actors={...run.actors};
  for(const p of run.party)actors[p.id]={...actors[p.id],downed:false,hp:Math.min(p.stats.maxHp,actors[p.id].hp+Math.ceil(p.stats.maxHp*.35))};
  return {...step,actors};
 }
 if(kind==='shrine')return {...step,phase:'draft'};
 if(kind==='treasure')return {...step,gifts:[...run.gifts,'ART_001']};
 const build=buildFromIds(run.gifts.filter(g=>g!=='ART_001'),run.gifts.filter(g=>g==='ART_001'));
 const players=run.party.map(p=>applyRunBuild(p,build));
 const base=rootboundHeartBoss(),elite=kind==='elite';
 const enemy:CombatantDefinition=kind==='boss'?{...base,stats:{...base.stats,attackPower:1320}}:{
  ...base,boss:false,phases:undefined,id:kind,name:vaultRooms[kind][0],
  stats:{...base.stats,maxHp:elite?28500:17300,attackPower:elite?1700:1230,defense:elite?900:525},
  abilities:base.abilities.slice(0,elite?2:1),
 };
 const result=simulateCombat({seed:run.seed+'-'+id,players,enemies:[enemy],initialPlayerState:run.actors});
 const actors=Object.fromEntries(result.players.map(p=>[p.definition.id,{
  hp:p.hp,downed:p.downed||!p.alive,basicAttackRemainingMs:Math.max(0,p.nextBasicAt-result.durationMs),
  cooldownRemainingMs:Object.fromEntries(Object.entries(p.cooldownReadyAt).map(([k,v])=>[k,Math.max(0,v-result.durationMs)])),
 }]));
 const sum=(type:string)=>Math.round(result.events.reduce((n,e)=>n+(e.type===type&&e.actorId!==enemy.id?(e.amount??0):0),0));
 return {...step,actors,phase:!result.victory?'lost':kind==='boss'?'won':'draft',
  gifts:elite&&result.victory?[...run.gifts,'ART_001']:run.gifts,
  last:{enemy:enemy.id,events:result.events.filter(e=>['damage','heal','shield','dot_tick','hot_tick','down','death'].includes(e.type)),name:enemy.name,damage:sum('damage'),healing:sum('heal'),time:result.durationMs,victory:result.victory}};
}
