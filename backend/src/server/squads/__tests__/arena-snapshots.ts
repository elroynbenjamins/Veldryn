import {freezeArenaSquad,arenaPowerBand} from '../arena-snapshots';
import type {AuthoritativeLoadoutRecord} from '../../coop/loadout-snapshots';
const ok=(value:unknown,message:string)=>{if(!value)throw new Error(message)};
const record=(accountId:string,characterId:string,classId:string,withCompanion=false):AuthoritativeLoadoutRecord=>({accountId,characterId,classId,loadoutId:'active',revision:1,characterLevel:25,dungeonUnlocked:true,legalEquipment:true,stats:{characterId,classId,level:25,displayName:characterId,maxHp:180,attackPower:70,healingPower:40,defense:55,accuracy:.9,evasion:.08,critChance:.1,haste:.05,...(withCompanion?{combatCompanion:{companionId:'UNIT_001',level:10,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}}:{})},abilities:[],capabilities:['damage','threat','defense','restore','mitigate','utility']});
const rows=[record('a','c1','IRONWARDEN',true),record('a','c2','WAYFINDER'),record('a','c3','DAWNKEEPER')];
const repo={getActiveArenaLoadout:(accountId:string,characterId:string)=>rows.find(row=>row.accountId===accountId&&row.characterId===characterId)};
const snapshot=freezeArenaSquad({accountId:'a',squadVersion:2,formationVersion:4,rating:1000,selections:[{characterId:'c1',position:'front'},{characterId:'c2',position:'middle'},{characterId:'c3',position:'back'}],repository:repo});
ok(snapshot.snapshotHash?.length===64,'snapshot hash missing');ok(snapshot.fighters.every(fighter=>fighter.role&&fighter.stats),'server snapshot fields missing');ok(arenaPowerBand(snapshot)>=1,'power band missing');
ok(snapshot.fighters[0].combatCompanion?.companionId==='UNIT_001','companion snapshot missing');ok((snapshot.fighters[0].companionNormalizedPower??0)>0,'companion Arena power missing');
// Every class may bring any unlocked companion; only an unknown one is refused.
const otherRows=[record('other','i1','WAYFINDER',true),record('other','i2','IRONWARDEN'),record('other','i3','DAWNKEEPER')];
const otherRepo={getActiveArenaLoadout:(accountId:string,characterId:string)=>otherRows.find(row=>row.accountId===accountId&&row.characterId===characterId)};
const freezeOther=()=>freezeArenaSquad({accountId:'other',squadVersion:2,formationVersion:4,rating:1000,selections:[{characterId:'i1',position:'front'},{characterId:'i2',position:'middle'},{characterId:'i3',position:'back'}],repository:otherRepo});
ok(freezeOther().fighters[0].combatCompanion?.companionId==='UNIT_001','a companion must follow a class of another role');
otherRows[0].stats.combatCompanion!.companionId='UNIT_UNKNOWN';
let unknownReason='';try{freezeOther();}catch(error){unknownReason=error instanceof Error?error.message:'';}ok(unknownReason==='arena_unknown_companion','an unknown companion was accepted by Arena snapshot validation');
let rejected=false;try{freezeArenaSquad({...({accountId:'a',squadVersion:2,formationVersion:4,rating:1000,selections:[{characterId:'c1',position:'front'},{characterId:'c1',position:'middle'},{characterId:'c3',position:'back'}],repository:repo})})}catch{rejected=true}ok(rejected,'duplicate Arena character was accepted');
console.log('arena snapshot tests passed');
