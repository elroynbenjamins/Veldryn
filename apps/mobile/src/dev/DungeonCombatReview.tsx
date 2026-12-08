import {View} from 'react-native';
import {CoopRunOverview} from '../components/coop/CoopRunOverview';
import {DungeonCombatStage} from '../components/coop/DungeonCombatStage';
import type {CoopCombatReplayCueView,CoopRunView} from '../core/coop-presentation';
const roles:CoopRunView['roleSlots']=[
 {memberId:'p0',role:'tank',name:'Aster',echo:false,classId:'IRONWARDEN',companionId:'UNIT_001',currentHp:960,maximumHp:1200,ready:true},
 {memberId:'p1',role:'damage',name:'Elowen',echo:false,classId:'WAYFINDER',currentHp:760,maximumHp:900,ready:true},
 {memberId:'p2',role:'damage',name:'Brann',echo:false,classId:'RAVAGER',currentHp:780,maximumHp:920,ready:true},
 {memberId:'p3',role:'support',name:'Lyra',echo:false,classId:'DAWNKEEPER',currentHp:820,maximumHp:850,ready:true},
];
const combatants=[...roles.map(r=>({id:r.memberId!,name:r.name,team:'players' as const,maxHp:r.maximumHp!,startHp:r.currentHp!,startShield:0,boss:false})),{id:'boss',name:'The Hollow Regent',team:'enemies' as const,maxHp:5000,startHp:5000,startShield:0,boss:true}];
const liveCombatants=combatants.map(c=>c.boss?{...c,maxHp:24000,startHp:15000}:c);
const run:CoopRunView={runId:'visual-only',mode:'live',phase:'resolving_node',syncedLevel:25,roleSlots:roles,options:[],lastCombat:{nodeId:'boss',reason:'victory',durationMs:20000,combatants,cues:[{atMs:0,type:'cast',actorId:'boss',actorName:'The Hollow Regent',abilityName:'Gloam Burst',durationMs:2500,states:[{id:'boss',hp:3700,shield:0}]},{atMs:20000,type:'victory',abilityName:'Encounter cleared',states:[{id:'boss',hp:0,shield:0}]}]}};

// Store capture: fictional player names, each with a portrait and a companion of their own.
const liveRoles:CoopRunView['roleSlots']=[
 {...roles[0],name:'Thornwick',profileIconId:'cosmetic:frostbound:portrait-warden',companionId:'UNIT_001'},
 {...roles[1],name:'Elowyn',profileIconId:'cosmetic:briarbound:portrait-ranger',companionId:'UNIT_005',bodyPresentation:'female'},
 {...roles[2],name:'Brannoc',profileIconId:'cosmetic:amberglass:portrait-vanguard',companionId:'UNIT_007'},
 {...roles[3],name:'Lyrasol',profileIconId:'starter:dawn-priestess',companionId:'UNIT_008',bodyPresentation:'female'},
];
const status=(targetId:string,kind:'buff'|'debuff'|'dot'|'hot',tag:string,label:string)=>({targetId,kind,tag,label,startsAtMs:0,expiresAtMs:600000});
const liveStatuses=[
 status('p0','buff','bulwark','Bulwark'),status('p0','debuff','gloam_mark','Gloam Mark'),
 status('p1','buff','focus','Keen Focus'),status('p1','debuff','chill','Chilled'),
 status('p2','buff','frenzy','Frenzy'),status('p2','dot','bleed','Bleeding'),
 status('p3','hot','renew','Dawn Renewal'),status('p3','debuff','silence','Hushed'),
 status('boss','buff','ward','Gloam Ward'),status('boss','debuff','sunder','Sundered'),
];
/** A long, steady boss fight so a capture lands mid-combat (store screenshots). */
const hits:Array<[string,string,'damage'|'heal'|'shield',string,number,('critical')?]>=[
 ['p0','boss','damage','Shield Bash',96],['p1','boss','damage','Piercing Volley',184],['p2','boss','damage','Cleave',212,'critical'],
 ['p3','p0','heal','Dawn Mend',140],['p0','p0','shield','Bulwark',180],['p1','boss','damage','Twin Shot',152],['p2','boss','damage','Rending Blow',238],
];
const fightCues:CoopCombatReplayCueView[]=[];
let bossHp=15000,tankHp=1200,t=600;
for(let round=0;round<12;round++)for(const [actor,target,kind,ability,amount,outcome] of hits){
 t+=700;
 if(kind==='damage')bossHp=Math.max(400,bossHp-amount);
 if(kind==='heal')tankHp=Math.min(1200,tankHp+amount);
 const actorName=liveRoles.find(r=>r.memberId===actor)!.name,targetName=target==='boss'?'The Hollow Regent':liveRoles.find(r=>r.memberId===target)!.name;
 fightCues.push({atMs:t,type:'action',actorId:actor,actorName,targetId:target,targetName,abilityName:ability,actionKind:kind,amount,outcome,states:[{id:'boss',hp:bossHp,shield:0},{id:'p0',hp:tankHp,shield:kind==='shield'?amount:0}]});
 if(ability==='Dawn Mend'){t+=500;tankHp-=210;fightCues.push({atMs:t,type:'action',actorId:'boss',actorName:'The Hollow Regent',targetId:'p0',targetName:'Thornwick',abilityName:'Gloam Lash',actionKind:'damage',amount:210,states:[{id:'p0',hp:tankHp,shield:0}]});}
 if(ability==='Shield Bash')fightCues.push({atMs:t+200,type:'cast',actorId:'boss',actorName:'The Hollow Regent',abilityName:'Gloam Burst',durationMs:4200});
}
const fight:CoopRunView={...run,roleSlots:liveRoles,selectedNodeKind:'boss',lastCombat:undefined,pendingCombat:{nodeId:'boss',durationMs:t+2000,elapsedMs:0,wallDurationMs:t+2000,combatants:liveCombatants.map(c=>({...c,name:liveRoles.find(r=>r.memberId===c.id)?.name??c.name})),statuses:liveStatuses,cues:fightCues}};

/** Isolated visual data; production combat renderer, no network actions. */
export function DungeonCombatReview({live=false}:{live?:boolean}){
 if(live)return <View style={{padding:12}}><DungeonCombatStage run={fight} boss enemyLabel="The Hollow Regent"/></View>;
 return <CoopRunOverview language="en" run={run} onBack={()=>{}}/>;
}
