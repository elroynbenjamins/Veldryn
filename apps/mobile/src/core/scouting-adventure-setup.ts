import {scoutingTeamBreakdown} from '../../../../backend/src/server/exploration/scouting-team-policy-review';
import {explorationScoutingSpeedMultiplier} from '../content/exploration';
import {companionMission,companionServerDefinition,COMPANION_EXPEDITION_BOND_RATE,COMPANION_EXPEDITION_PEN_DURATION_REDUCTION} from '../../../../backend/src/server/companions/content';
import {companionMissionForRoster,validateCompanionMissionDefinitionTeam,companionMissionRequirementSatisfied} from '../../../../backend/src/server/companions/assignments';
import {companionTeamPower,individualCompanionPower} from '../../../../backend/src/server/companions/team';
import type {OwnedCompanionSnapshot,CompanionMissionDefinition} from '../../../../backend/src/server/companions/domain';
import {scoutingCompanionXp} from '../../../../backend/src/server/exploration/scouting-xp-policy';

export function adventureTeam(missionId:string,special:boolean,available:readonly string[],owned:Record<string,OwnedCompanionSnapshot>,pensLevel:number,team:readonly string[],definition?:CompanionMissionDefinition){
 if(!team.length||team.length>3||new Set(team).size!==team.length||team.some(id=>!available.includes(id)||!owned[id]||!companionServerDefinition(id)))return undefined;
 const power=companionTeamPower(team,owned);
 if(special)return {power,grade:undefined,valid:true as const};
 const mission=definition??companionMission(missionId);if(!mission||mission.id!==missionId)return undefined;
 const check=validateCompanionMissionDefinitionTeam(mission,{companionIds:[...team],owned,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:pensLevel});
 return check.ok?{power,grade:check.grade,valid:true as const}:undefined;
}
const rank={C:0,B:1,A:2,S:3};
/** Typing and region fit a companion brings to a zone: the affinity and origin bonuses the scouting speed policy grants there. */
export function companionZoneFit(zoneId:string|undefined,id:string,owned:Record<string,OwnedCompanionSnapshot>){
 if(!zoneId||!owned[id])return 0;
 const scout=scoutingTeamBreakdown({zoneId},[id],{owned}).scouts[0];
 return scout.affinityBonus+scout.originBonus;
}
/** Zone fit first, then raw power: a companion that suits the zone is suggested over the strongest one that does not. */
function byZoneFitThenPower(zoneId:string|undefined,ids:readonly string[],owned:Record<string,OwnedCompanionSnapshot>){
 const known=[...new Set(ids)].filter(id=>owned[id]&&companionServerDefinition(id)).map(id=>({id,fit:companionZoneFit(zoneId,id,owned),power:individualCompanionPower(owned[id])}));
 return known.sort((a,b)=>b.fit-a.fit||b.power-a.power||a.id.localeCompare(b.id)).map(row=>row.id);
}
/** Single companion to suggest for a route or a special (no-requirement) mission. */
export function recommendSingleCompanion(zoneId:string|undefined,available:readonly string[],owned:Record<string,OwnedCompanionSnapshot>):string[]{
 return byZoneFitThenPower(zoneId,available,owned).slice(0,1);
}
/** Roles a mission names in its requirements, so teams covering them win ties over equal-grade teams that do not. */
function missionRoleNames(mission:CompanionMissionDefinition){
 const roles=new Set<string>(Object.entries(mission.requiredRoles??{}).filter(([,count])=>count).map(([role])=>role));
 for(const r of [...(mission.requirements??[]),...(mission.bonusRequirements??[])])if(r.type==='role_count')roles.add(r.role);
 return roles;
}
export function recommendAdventureTeam(missionId:string,special:boolean,available:readonly string[],owned:Record<string,OwnedCompanionSnapshot>,pensLevel:number,definition?:CompanionMissionDefinition,zoneId?:string):string[]{
 const ids=byZoneFitThenPower(zoneId,available,owned);
 if(special)return ids.slice(0,1);
 const found=definition??companionMission(missionId);if(!found||found.id!==missionId)return [];
 const mission=companionMissionForRoster(found,owned),roles=missionRoleNames(mission);
 const fits=new Map(ids.map(id=>[id,companionZoneFit(zoneId,id,owned)])),zoneFit=(team:string[])=>team.reduce((sum,id)=>sum+fits.get(id)!,0);
 const roleFit=(team:string[])=>team.filter(id=>roles.has(companionServerDefinition(id)?.role??'')).length;
 let best:string[]=[],bestGrade=-1,bestPower=0,bestZone=0,bestRoles=0;
 const visit=(start:number,team:string[])=>{
  if(team.length>=mission.minCompanions){
   const valid=adventureTeam(missionId,false,ids,owned,pensLevel,team,mission);
   if(valid?.grade){
    const g=rank[valid.grade],z=zoneFit(team),r=roleFit(team);
    // Grade (and so reward) decides first; then team size; then zone typing, role coverage, and power last.
    const better=g>bestGrade||g===bestGrade&&(team.length<best.length||team.length===best.length&&(z>bestZone||z===bestZone&&(r>bestRoles||r===bestRoles&&valid.power>bestPower)));
    if(better){best=[...team];bestGrade=g;bestPower=valid.power;bestZone=z;bestRoles=r;}
   }
  }
  if(team.length>=Math.min(3,mission.maxCompanions))return;
  for(let i=start;i<ids.length;i++)visit(i+1,[...team,ids[i]]);
 };
 visit(0,[]);return best;
}
export function automaticAdventureFood(stock:readonly {id:string;heal:number;quantity:number}[],required:number,costs:Readonly<Record<string,number>>={}){
 let remaining=Math.max(0,Math.ceil(required));
 const available=stock.filter(i=>Number.isSafeInteger(i.heal)&&i.heal>0&&Number.isSafeInteger(i.quantity)&&i.quantity>(costs[i.id]??0)).map(i=>({...i,quantity:Math.min(9999,i.quantity-(costs[i.id]??0))})).sort((a,b)=>b.heal-a.heal||a.id.localeCompare(b.id));
 const food:{itemId:string;quantity:number}[]=[];
 while(remaining>0&&available.length&&food.length<16){
  const enough=available.filter(i=>i.heal>=remaining).sort((a,b)=>a.heal-b.heal||a.id.localeCompare(b.id))[0];
  const chosen=enough??available[0];
  const quantity=Math.min(chosen.quantity,Math.ceil(remaining/chosen.heal));
  if(quantity>0){food.push({itemId:chosen.id,quantity});remaining-=quantity*chosen.heal;}
  available.splice(available.indexOf(chosen),1);
 }
 return food;
}
/** Guaranteed grade-adjusted base only; never forecast the secret rare roll or future mastery/housing bonuses. */
export function adventureBaseRewards(missionId:string,team:readonly string[],owned:Record<string,OwnedCompanionSnapshot>,grade:'C'|'B'|'A'|'S',definition?:CompanionMissionDefinition){
 const m=definition??companionMission(missionId);if(!m||m.id!==missionId)return undefined;
 const bonus=m.bonusRequirements?.length?m.bonusRequirements.every(r=>companionMissionRequirementSatisfied(r,team,owned)):!!m.bonusOriginId&&team.some(id=>companionServerDefinition(id)?.originId===m.bonusOriginId);
 const specialty=bonus?m.specialtyBonus:undefined,mult=grade==='S'?1.5:grade==='A'?1.25:grade==='B'?1.1:1,base=m.baseRewards;
 return {gold:Math.round(base.gold*mult),essence:Math.round(base.companionEssence*mult*(bonus?1.1:1)*(specialty?.essenceMultiplier??1)),companionXp:scoutingCompanionXp(Math.round(base.companionXp*mult*(specialty?.companionXpMultiplier??1))),bondXp:Math.max(1,Math.round(base.bondXp*COMPANION_EXPEDITION_BOND_RATE*mult*(specialty?.bondXpMultiplier??1))),materials:Object.entries(base.materials??{}).map(([itemId,q])=>({itemId,quantity:Math.max(1,Math.round(q*mult*(specialty?.materialMultiplier??1)))}))};
}

export function adventureDurationMs(baseMs:number,zoneId:string,team:readonly string[],owned:Record<string,OwnedCompanionSnapshot>,level:number,pensLevel?:number){
 const speed=scoutingTeamBreakdown({zoneId},team,{owned}).total;
 return Math.max(pensLevel===undefined?30000:60000,Math.round(baseMs*(pensLevel===undefined?1:1-(COMPANION_EXPEDITION_PEN_DURATION_REDUCTION[pensLevel]??0))/(explorationScoutingSpeedMultiplier(level)*(1+speed))));
}
export function adventureDurationLabel(ms:number){
 if(ms<60000)return Math.max(1,Math.ceil(ms/1000))+'s';
 const minutes=Math.ceil(ms/60000),hours=Math.floor(minutes/60);
 return hours?hours+'h'+(minutes%60?' '+minutes%60+'m':''):minutes+'m';
}
