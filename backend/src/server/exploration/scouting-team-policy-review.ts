/** Shared deterministic scouting team speed policy; no dispatch or wallet changes. */
import {companionServerDefinition} from '../companions/content';
import type {OwnedCompanionSnapshot} from '../companions/domain';
const fail=(why:string):never=>{throw Error(why)};
const sunscarZones=new Set(['SUNSCAR','SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN']);
const frostmarchZones=new Set(['FROSTMARCH','THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE']);
const regionOrigin=(zone:string)=>sunscarZones.has(zone)?'REG_SUNSCAR':frostmarchZones.has(zone)?'REG_FROSTMARCH':'REG_001';
export function scoutingPreferredAffinities(route:{zoneId:string}):readonly string[]{
 if(sunscarZones.has(route.zoneId))return ['primal','radiant'];
 if(frostmarchZones.has(route.zoneId))return ['arcane','construct'];
 if(route.zoneId==='OLD_MINES')return ['construct','umbral'];
 if(route.zoneId==='KINGS_ROAD')return ['radiant','umbral'];
 if(route.zoneId==='SILVERBROOK')return ['arcane','primal'];
 return ['wild','primal'];
}
export function scoutingTeamBreakdown(route:{zoneId:string},ids:readonly string[],authority:{owned:Readonly<Record<string,Pick<OwnedCompanionSnapshot,'level'|'bondLevel'>>>}){
 if(ids.length>3||new Set(ids).size!==ids.length)return fail('invalid_team');
 const affinityList=scoutingPreferredAffinities(route);
 const scouts=ids.map(id=>{const owned=authority.owned[id],d=companionServerDefinition(id);if(!owned||!d)return fail('not_owned');
  return {id,levelBonus:Math.min(.04,Math.max(0,owned.level)*.001),bondBonus:Math.min(.02,Math.max(0,owned.bondLevel)*.002),originBonus:d.originId===regionOrigin(route.zoneId)?.04:0,affinityBonus:affinityList.includes(d.affinity)?.03:0};});
 const raw=scouts.reduce((sum,s)=>sum+s.levelBonus+s.bondBonus+s.originBonus+s.affinityBonus,0);
 return {scouts,raw,total:Math.min(.20,raw),cap:.20,preferredAffinities:affinityList};
}
