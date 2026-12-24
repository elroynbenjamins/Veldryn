// Rolled role and affinity slots never shut out a roster that could play the mission without them.
// Every authored mission and every contract, for the rosters players really have, and a year of boards.
import assert from 'node:assert/strict';
import {COMPANION_MISSIONS,COMPANION_SERVER_DEFINITIONS} from '../../../backend/src/server/companions/content';
import {companionMissionForRoster,validateCompanionMissionDefinitionTeam} from '../../../backend/src/server/companions/assignments';
import type {CompanionMissionDefinition,OwnedCompanionSnapshot} from '../../../backend/src/server/companions/domain';
import {ROTATING_EXPEDITION_TEMPLATES,type ExpeditionTemplate} from '../../../backend/src/server/exploration/rotating-expedition-catalogue-review';
import {expeditionRequirementsForRoster,rolledExpeditionRequirements,rotatingExpeditionDefinition} from '../../../backend/src/server/exploration/rotating-expedition-definition';
import {eligibleRotatingExpeditionTemplates} from '../../../backend/src/server/exploration/rotating-expedition-reservation-review';
import {EXPEDITION_ROTATION_MS,generateExpeditionBoard} from '../../../backend/src/server/exploration/rotating-expedition-board-review';
import {recommendAdventureTeam} from '../src/core/scouting-adventure-setup';
import {expeditionSlots,slotFilledBy} from '../src/core/expedition-slots';

type Owned=Record<string,OwnedCompanionSnapshot>;
const all=COMPANION_SERVER_DEFINITIONS.filter(d=>!d.id.startsWith('PARTY_')).map(d=>d.id);
const roster=(ids:string[],level:number,bondLevel:number,ascensionTier:0|1|2|3):Owned=>Object.fromEntries(ids.map(id=>[id,{companionId:id,level,xp:0,ascensionTier,bondLevel,bondXp:0,bondTraitUnlocked:bondLevel>=10}]));
const rosters:{name:string;pens:number;explore:number;owned:Owned}[]=[
 ...['UNIT_001','UNIT_002','UNIT_003'].map(id=>({name:'starter '+id,pens:1,explore:10,owned:roster([id],5,2,0)})),
 {name:'two starters',pens:1,explore:20,owned:roster(['UNIT_001','UNIT_002'],10,3,0)},
 {name:'three starters',pens:2,explore:30,owned:roster(['UNIT_001','UNIT_002','UNIT_003'],20,5,1)},
 {name:'five, level 25',pens:2,explore:40,owned:roster(['UNIT_001','UNIT_002','UNIT_003','UNIT_004','UNIT_005'],25,6,2)},
 {name:'eight, level 30',pens:3,explore:55,owned:roster(all.slice(0,8),30,8,2)},
 {name:'fifteen, level 40',pens:3,explore:75,owned:roster(all.slice(0,15),40,10,3)},
 {name:'complete, level 60',pens:3,explore:100,owned:roster(all,60,10,3)},
];
const team=(m:CompanionMissionDefinition,owned:Owned,pens:number,free=Object.keys(owned))=>recommendAdventureTeam(m.id,false,free,owned,pens,m).length>0;
// The rule as first written: every rolled slot always counts.
const raw=(m:CompanionMissionDefinition,rolled:CompanionMissionDefinition['requirements'])=>({...m,generatedRequirements:undefined,requirements:[...(m.requirements??[]),...(rolled??[])]});
const contract=(t:ExpeditionTemplate,owned:Owned)=>rotatingExpeditionDefinition({...t,requirements:expeditionRequirementsForRoster(t,owned)});
const routes=[...new Set(ROTATING_EXPEDITION_TEMPLATES.map(t=>t.routeId))];

for(const {name,pens,explore,owned} of rosters){
 const missions={before:0,raw:0,now:0,slots:0,awayBefore:0,awayNow:0};
 for(const m of COMPANION_MISSIONS){
  const open={...m,generatedRequirements:undefined};
  const before=team(open,owned,pens),now=team(m,owned,pens);
  missions.before+=Number(before);missions.now+=Number(now);missions.raw+=Number(team(raw(m,m.generatedRequirements),owned,pens));
  if(before)assert.ok(now,name+' lost mission '+m.id);
  if(before&&expeditionSlots(m,owned).length)missions.slots++;
 }
 // Contracts do not change over the year; which six are offered does.
 const can=new Map(ROTATING_EXPEDITION_TEMPLATES.map(t=>[t.id,{before:team(rotatingExpeditionDefinition(t),owned,pens),raw:team(raw(rotatingExpeditionDefinition(t),rolledExpeditionRequirements(t)),owned,pens),now:team(contract(t,owned),owned,pens),slots:contract(t,owned).requirements?.length??0}]));
 for(const [id,row] of can)if(row.before)assert.ok(row.now,name+' lost contract '+id);
 const frozen=new Map(ROTATING_EXPEDITION_TEMPLATES.map(t=>[t.id,expeditionRequirementsForRoster(t,owned)]));
 const eligible=eligibleRotatingExpeditionTemplates({owned,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:pens,releasedDiscoveredRoutes:routes,explorationLevel:explore});
 const year={offers:0,before:0,raw:0,now:0,slots:0,emptyRaw:0,emptyNow:0},from=Date.UTC(2027,0,1);
 let previous:ReturnType<typeof generateExpeditionBoard>|undefined;
 for(let i=0;i<1095;i++){
  previous=generateExpeditionBoard({accountId:'roster-'+name,now:from+i*EXPEDITION_ROTATION_MS,secret:'roster-fixture-secret-000000000000000001',unlockedRouteIds:routes,explorationLevel:explore,campLevel:pens,eligibleTemplateIds:eligible,requirementsFor:t=>frozen.get(t.id)!,previous});
  let rawOpen=0,nowOpen=0;
  for(const offer of previous.offers){
   const row=can.get(offer.template.id)!;
   assert.deepEqual(offer.template.requirements??[],frozen.get(offer.template.id),'the offer carries exactly what the server rolled');
   year.offers++;year.before+=Number(row.before);year.raw+=Number(row.raw);year.now+=Number(row.now);year.slots+=Number(row.slots>0);rawOpen+=Number(row.raw);nowOpen+=Number(row.now);
  }
  if(previous.offers.length){year.emptyRaw+=Number(!rawOpen);year.emptyNow+=Number(!nowOpen);}
 }
 assert.equal(year.now,year.before,name+' can start every offer it could start before');
 assert.equal(year.emptyNow,0,name+' never sees a board without a startable offer');
 const count=(pick:(row:{before:boolean;raw:boolean;now:boolean})=>boolean)=>[...can.values()].filter(pick).length;
 console.log(`${name}: missions before ${missions.before}/17, hard rule ${missions.raw}, now ${missions.now} (${missions.slots} with slots); contracts before ${count(r=>r.before)}/${can.size}, hard rule ${count(r=>r.raw)}, now ${count(r=>r.now)}; year ${year.offers} offers: hard rule ${year.raw}, now ${year.now} (${year.slots} with slots), boards with nothing to start: hard rule ${year.emptyRaw}, now ${year.emptyNow}`);
}
{// Any one companion away: a kept slot still leaves a companion that fits it.
 const owned=rosters.at(-1)!.owned;
 for(const m of COMPANION_MISSIONS)for(const slot of (companionMissionForRoster(m,owned).requirements??[]).slice(m.requirements?.length??0))assert.ok(Object.keys(owned).filter(id=>slotFilledBy({...slot,count:1} as never,[id],owned)).length>=2);
}
{// Same answer for any order of the roster, and the app's suggestion always passes the server's check.
 const {owned,pens}=rosters[7],shuffled=Object.fromEntries(Object.entries(owned).reverse());
 for(const m of [...COMPANION_MISSIONS,...ROTATING_EXPEDITION_TEMPLATES.map(t=>contract(t,owned))]){
  assert.deepEqual(companionMissionForRoster(m,shuffled),companionMissionForRoster(m,owned));
  const ids=recommendAdventureTeam(m.id,false,Object.keys(owned),owned,pens,m);
  if(ids.length)assert.equal(validateCompanionMissionDefinitionTeam(m,{companionIds:ids,owned,assignments:[],equippedCompanionIds:new Set(),expeditionPensLevel:pens}).ok,true,m.id);
 }
}
console.log('PASS expedition requirements: every roster keeps every mission and contract it could start before');
