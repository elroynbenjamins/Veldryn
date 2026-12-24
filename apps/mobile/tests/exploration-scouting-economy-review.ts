import assert from 'node:assert/strict';
import {scoutingSpendableProvisionCounts} from '../src/core/companion-provisions';
import {scoutingMissionQuote} from '../src/core/exploration-scouting-missions-review';
import {scoutingCampOverview,scoutingProvisionQuote} from '../src/core/exploration-scouting-economy-review';
import {reserveScout,scoutingReservedCompanionIds,type ScoutAuthority,type ScoutState,type ScoutCampAssignment} from '../src/core/exploration-scouting-review';
const state:ScoutState={accountId:'a',characterId:'c',explorationLevel:5,explorationXp:1000,discoveredRouteIds:['SCOUT_GREENFIELDS'],visitedZoneIds:['GREENFIELDS']};
const owned={UNIT_001:{companionId:'UNIT_001',level:10,xp:0,ascensionTier:0 as const,bondLevel:1,bondXp:0,bondTraitUnlocked:false},UNIT_002:{companionId:'UNIT_002',level:10,xp:0,ascensionTier:0 as const,bondLevel:1,bondXp:0,bondTraitUnlocked:false}};
const authority:ScoutAuthority={owned,legacyAssignments:[],equipped:new Set(),trialLocked:new Set(),unavailable:new Set()};
const input={state,authority,receipts:[],missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_001'],pensLevel:1,now:1000};
const q=scoutingMissionQuote(input);assert.ok(q.ok);
assert.equal(q.explorationXp,1800);assert.equal(q.stamina,50);assert.equal(q.healingHpRequired,500);
const balances={gold:300,materials:{TRAVEL_RATION:40}};
assert.ok(scoutingProvisionQuote(q,balances,[{itemId:'TRAVEL_RATION',quantity:34}]).ok);
assert.equal(scoutingProvisionQuote(q,balances,[{itemId:'TRAVEL_RATION',quantity:33}]).ok,false);
assert.equal(scoutingProvisionQuote(q,balances,[{itemId:'TRAVEL_RATION',quantity:41}]).ok,false);
assert.equal(scoutingProvisionQuote(q,balances,[{itemId:'TRAVEL_RATION',quantity:34},{itemId:'TRAVEL_RATION',quantity:1}]).ok,false);
const faster=scoutingMissionQuote({...input,pensLevel:3});assert.ok(faster.ok&&faster.durationMs<q.durationMs);
const camp:ScoutCampAssignment={accountId:'a',characterId:'c',assignmentId:'camp1',missionId:input.missionId,companionIds:['UNIT_002'],endsAt:50000,status:'active',explorationXp:100};
const busy={...authority,campAssignments:[camp]};
assert.equal(scoutingMissionQuote({...input,authority:busy,pensLevel:2}).ok,false);
const other=scoutingMissionQuote({...input,authority:busy,pensLevel:2,earnExplorationXp:false});assert.ok(other.ok&&other.explorationXp===0);
assert.equal(scoutingMissionQuote({...input,authority:busy,pensLevel:2,earnExplorationXp:false,companionIds:['UNIT_002']}).ok,false);
assert.equal(scoutingMissionQuote({...input,authority:busy,pensLevel:1,earnExplorationXp:false}).ok,false);
assert.throws(()=>reserveScout({state,authority:busy,receipts:[],routeId:'scout2:SCOUT_GREENFIELDS',kind:'practice',companionIds:[],requestId:'training_01',now:1000}),/scout_slot_busy/);
assert.equal(scoutingCampOverview(state,busy,[],3,1000).free,2);
assert.equal(scoutingCampOverview(state,busy,[],3,50000).campClaims.length,1);
const old={...authority,legacyAssignments:[{assignmentId:'legacy',missionId:'MISSION_ASH_12H',companionIds:['UNIT_002'],startedAt:new Date(0).toISOString(),endsAt:new Date(500).toISOString(),missionVersion:2,seed:'legacy-seed',status:'active' as const}]};
assert.equal(scoutingCampOverview(state,old,[],1,1000).legacyClaims[0].id,'legacy');
console.log('PASS scouting camps, legacy claims, shared XP slot, custody and exact stamina quotes');

// Completed but unclaimed teams are reserved even when camp capacity is free.
assert.equal(scoutingMissionQuote({...input,authority:busy,now:50000,pensLevel:2,earnExplorationXp:false,companionIds:['UNIT_002']}).ok,false);
assert.ok(scoutingMissionQuote({...input,authority:busy,now:50000,pensLevel:2,earnExplorationXp:false}).ok);
assert.equal(scoutingMissionQuote({...input,authority:old,companionIds:['UNIT_002'],earnExplorationXp:false}).ok,false);
assert.ok(scoutingReservedCompanionIds('a',old,[]).has('UNIT_002'));
const claimedOld={...old,legacyAssignments:old.legacyAssignments.map(a=>({...a,status:'claimed' as const}))};
assert.ok(!scoutingReservedCompanionIds('a',claimedOld,[]).has('UNIT_002'));
const foreign={...authority,campAssignments:[{...camp,accountId:'other'}]};
assert.ok(!scoutingReservedCompanionIds('a',foreign,[]).has('UNIT_002'));
const finished={...authority,campAssignments:[{...camp,status:'claimed' as const}]};
assert.ok(!scoutingReservedCompanionIds('a',finished,[]).has('UNIT_002'));

import {adventureDurationMs,adventureDurationLabel,adventureTeam,recommendAdventureTeam,recommendSingleCompanion,teamZoneSpeed,automaticAdventureFood,adventureBaseRewards} from '../src/core/scouting-adventure-setup';
import {scoutingAdventureText} from '../src/i18n/scouting-adventure-copy';
const recommended=recommendAdventureTeam('MISSION_SCOUT_2H',false,['UNIT_001','UNIT_002'],owned,1);
assert.ok(recommended.length>0&&adventureTeam('MISSION_SCOUT_2H',false,['UNIT_001','UNIT_002'],owned,1,recommended));
assert.deepEqual(recommendAdventureTeam('MISSION_SCOUT_2H',false,[],owned,1),[]);
// An unlocked route does not imply a dispatchable team: Sunscar requires level 15 plus its authored roles/origin.
assert.deepEqual(recommendAdventureTeam('MISSION_SUNSCAR_4H',false,['UNIT_001','UNIT_002'],owned,1),[]);
assert.equal(adventureTeam('MISSION_SUNSCAR_4H',false,['UNIT_001','UNIT_002'],owned,1,['UNIT_001','UNIT_002']),undefined);
assert.equal(adventureTeam('MISSION_SCOUT_2H',false,['UNIT_001'],owned,1,['UNIT_002']),undefined);
assert.equal(adventureTeam('MISSION_SCOUT_2H',false,['UNIT_001'],owned,1,['UNIT_001','UNIT_001']),undefined);
assert.equal(recommendAdventureTeam('SCOUT_SPECIAL_GREENFIELDS',true,['UNIT_001','UNIT_002'],owned,1).length,1);
// Suggestions follow the real trip speed in the zone, not raw power alone: the weaker companion wins when its fit makes the trip faster.
const mixedPower={UNIT_001:{...owned.UNIT_001,level:1},UNIT_002:{...owned.UNIT_002,level:20}};
const expectedSingle='UNIT_001';
assert.ok(teamZoneSpeed('GREENFIELDS',['UNIT_001'],mixedPower)>teamZoneSpeed('GREENFIELDS',['UNIT_002'],mixedPower));
assert.deepEqual(recommendSingleCompanion('GREENFIELDS',['UNIT_001','UNIT_002'],mixedPower),[expectedSingle]);
assert.deepEqual(recommendAdventureTeam('SCOUT_SPECIAL_GREENFIELDS',true,['UNIT_001','UNIT_002'],mixedPower,1,undefined,'GREENFIELDS'),[expectedSingle]);
// But fit never outweighs level and bond when that would make the trip slower.
const veteran={UNIT_001:{...owned.UNIT_001,level:50,bondLevel:8,ascensionTier:2 as const},UNIT_003:{...owned.UNIT_001,companionId:'UNIT_003',level:5}};
const tripMs=(id:string)=>adventureDurationMs(8*3600000,'SILVERBROOK',[id],veteran,30);
assert.ok(tripMs('UNIT_001')<tripMs('UNIT_003'));
assert.deepEqual(recommendSingleCompanion('SILVERBROOK',['UNIT_003','UNIT_001'],veteran),['UNIT_001']);
assert.deepEqual(recommendAdventureTeam('SCOUT_SPECIAL_SILVERBROOK',true,['UNIT_003','UNIT_001'],veteran,1,undefined,'SILVERBROOK'),['UNIT_001']);
// Full teams: no other team of the same size and grade is faster than the suggested one.
{
 const levels=[50,5,20,1,35,12],ids=['UNIT_001','UNIT_002','UNIT_003','UNIT_004','UNIT_005','UNIT_006'],roster=Object.fromEntries(ids.map((id,i)=>[id,{...owned.UNIT_001,companionId:id,level:levels[i],bondLevel:1+i}]));
 const teams=ids.flatMap((a,i)=>[[a],...ids.slice(i+1).flatMap((b,j)=>[[a,b],...ids.slice(i+j+2).map(c=>[a,b,c])])]);
 let compared=0;
 for(const zone of ['GREENFIELDS','SILVERBROOK','OLD_MINES','KINGS_ROAD'])for(const missionId of ['MISSION_SCOUT_2H','MISSION_ASH_12H']){
  const pick=recommendAdventureTeam(missionId,false,ids,roster,1,undefined,zone);if(!pick.length)continue;
  const grade=adventureTeam(missionId,false,ids,roster,1,pick)!.grade;
  for(const team of teams)if(team.length===pick.length&&[...team].sort().join()!==[...pick].sort().join()&&adventureTeam(missionId,false,ids,roster,1,team)?.grade===grade){compared++;assert.ok(teamZoneSpeed(zone,pick,roster)>=teamZoneSpeed(zone,team,roster),`${missionId} ${zone}: ${team} is faster than ${pick}`);}
 }
 assert.ok(compared>=4,`only ${compared} alternatives compared`);
}
// Without a zone there is no typing to match, so the strongest companion is still the fallback.
assert.deepEqual(recommendSingleCompanion(undefined,['UNIT_001','UNIT_002'],mixedPower),['UNIT_002']);
assert.deepEqual(automaticAdventureFood([{id:'TRAVEL_RATION',heal:15,quantity:40}],500),[{itemId:'TRAVEL_RATION',quantity:34}]);
assert.deepEqual(automaticAdventureFood([{id:'TRAVEL_RATION',heal:15,quantity:40}],500,{TRAVEL_RATION:10}),[{itemId:'TRAVEL_RATION',quantity:30}]);
assert.deepEqual(automaticAdventureFood([],500),[]);
assert.ok(scoutingProvisionQuote(q,balances,automaticAdventureFood([{id:'TRAVEL_RATION',heal:15,quantity:40}],500)).ok);
assert.equal(adventureBaseRewards('MISSION_SCOUT_2H',['UNIT_001'],owned,'C')?.companionXp,90);
assert.equal(adventureBaseRewards('MISSION_SCOUT_2H',['UNIT_001'],owned,'S')?.companionXp,134);
assert.equal(scoutingAdventureText('en','rewards'),'Expected rewards');
assert.equal(scoutingAdventureText('en','train'),'Training');
assert.equal(scoutingAdventureText('en','discover'),'Discover');
assert.equal(scoutingAdventureText('en','survey'),'Survey');
assert.equal(scoutingAdventureText('en','expedition'),'Expedition');
for(const language of ['en','nl','de','es','it','fr','ru','tr'] as const){
 for(const key of ['expedition','unlockLocation'] as const)assert.ok(scoutingAdventureText(language,key).length>0);
}
console.log('PASS recommended valid team, auto provision constraints and reduced companion XP preview');

import {SCOUT_ROUTES} from '../src/core/exploration-scouting-review';
import {companionMission} from '../../../backend/src/server/companions/content';
import {claimCompanionAssignment} from '../../../backend/src/server/companions/assignments';
import type {CompanionAssignment} from '../../../backend/src/server/companions/domain';
const patrol=companionMission('MISSION_SCOUT_2H')!;
const green=SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_GREENFIELDS')!;
assert.equal(adventureDurationMs(patrol.durationMs,green.zoneId,['UNIT_001'],owned,state.explorationLevel,1),q.durationMs);
assert.equal(adventureDurationLabel(45000),'45s');assert.equal(adventureDurationLabel(3600000),'1h');assert.equal(adventureDurationLabel(3660000),'1h 1m');
for(const team of [['UNIT_001'],['UNIT_001','UNIT_002']]){
 const a:CompanionAssignment={assignmentId:'preview_parity',missionId:patrol.id,missionVersion:patrol.missionVersion,companionIds:team,startedAt:new Date(0).toISOString(),endsAt:new Date(7200000).toISOString(),seed:'preview-parity',status:'active'};
 const result=claimCompanionAssignment({assignment:a,owned,serverNowMs:7200000,bondstonesClaimedThisWeek:0});
 const preview=adventureBaseRewards(patrol.id,team,owned,result.assignment.performanceGrade!)!;
 assert.equal(preview.companionXp,Math.round(result.reward.companionXp*.7));assert.equal(preview.bondXp,result.reward.bondXp);
 assert.ok(preview.gold<=result.reward.gold&&preview.essence<=result.reward.companionEssence);
 for(const row of preview.materials)assert.ok(row.quantity<=result.reward.materials[row.itemId]);
}
console.log('PASS duration parity and deterministic reward preview parity');

// Regression: intentional expedition food consumption ignores item protections,
// but protected non-food resources, unique instances and companion-only food remain excluded.
const protectedStock=[
 {itemId:'SEARED_RIVER_EEL',quantity:1441},
 {itemId:'ROASTED_OATHSCALE',quantity:3},
 {itemId:'TRAVEL_RATION',quantity:40},
 {itemId:'TRAVEL_RATION',quantity:10,locked:true},
 {itemId:'TRAVEL_RATION',quantity:5,instanceId:'not-stackable'},
 {itemId:'COOKED_SILVERFIN',quantity:20},
 {itemId:'MOSS_FIBER',quantity:30},
 {itemId:'COPPER_ORE',quantity:12,locked:true},
 {itemId:'GREENWOOD_LOG',quantity:6},
];
const provisionCounts=scoutingSpendableProvisionCounts(protectedStock,{lockedItemIds:['SEARED_RIVER_EEL','MOSS_FIBER'],favoriteItemIds:['ROASTED_OATHSCALE','COOKED_SILVERFIN','GREENWOOD_LOG']},{TRAVEL_RATION:100,MOSS_FIBER:12});
assert.deepEqual(provisionCounts,{SEARED_RIVER_EEL:1441,ROASTED_OATHSCALE:3,TRAVEL_RATION:50,COOKED_SILVERFIN:20});
assert.ok(scoutingProvisionQuote(q,{gold:300,materials:provisionCounts},[{itemId:'ROASTED_OATHSCALE',quantity:3},{itemId:'SEARED_RIVER_EEL',quantity:6}]).ok);
assert.ok(scoutingProvisionQuote(q,{gold:300,materials:provisionCounts},[{itemId:'TRAVEL_RATION',quantity:34}]).ok);
assert.equal(scoutingProvisionQuote(q,{gold:300,materials:provisionCounts},[{itemId:'TRAVEL_RATION',quantity:51}]).ok,false);
assert.deepEqual(scoutingSpendableProvisionCounts(protectedStock.slice(0,2),{lockedItemIds:['SEARED_RIVER_EEL','ROASTED_OATHSCALE']}),{SEARED_RIVER_EEL:1441,ROASTED_OATHSCALE:3});
console.log('PASS intentional protected food consumption without weakening non-food safeguards');
