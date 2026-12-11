import assert from 'node:assert/strict';
import {EXPLORATION_2_RELEASED,SCOUT_ROUTES,reserveScout,scoutClaimPreview,scoutingMigrationPreview,scoutingAvailability,type ScoutAuthority,type ScoutState} from '../src/core/exploration-scouting-review';
const state:ScoutState={accountId:'account',characterId:'char',explorationLevel:1,explorationXp:123,discoveredRouteIds:[],visitedZoneIds:['GREENFIELDS']};
const authority:ScoutAuthority={owned:{UNIT_001:{companionId:'UNIT_001',level:10,xp:0,ascensionTier:0,bondLevel:1,bondXp:0,bondTraitUnlocked:false}},legacyAssignments:[],equipped:new Set(),trialLocked:new Set(),unavailable:new Set()};
const start={state,authority,receipts:[],routeId:'scout2:SCOUT_GREENFIELDS',kind:'route' as const,companionIds:[],requestId:'request_01',now:1000};
assert.equal(EXPLORATION_2_RELEASED,false);
assert.equal(SCOUT_ROUTES.length,14);
assert.equal(SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_ASHLANDS')?.released,false);
const a=reserveScout(start);
assert.equal(a.loanedGuide,true);assert.equal(a.xp,24);assert.equal(a.endsAt,38500);
assert.throws(()=>scoutClaimPreview(a,state,a.endsAt-1),/not_ready/);
const claim=scoutClaimPreview(a,state,a.endsAt);
assert.equal(claim.newDiscovery,'SCOUT_GREENFIELDS');assert.equal(claim.travelUnlocked,false);assert.equal(claim.rewardsGranted,false);
assert.throws(()=>scoutClaimPreview(claim.receipt,state,a.endsAt),/already_claimed/);
assert.throws(()=>scoutClaimPreview(a,{...state,characterId:'other'},a.endsAt),/owner_mismatch/);
assert.deepEqual(reserveScout({...start,receipts:[a],now:2000}),a);
assert.throws(()=>reserveScout({...start,receipts:[a],requestId:'request_02',state:{...state,characterId:'other'}}),/scout_slot_busy/);
assert.throws(()=>reserveScout({...start,receipts:[a],companionIds:['UNIT_001']}),/nonce_conflict/);
const b=reserveScout({...start,companionIds:['UNIT_001']});
assert.ok(b.endsAt<a.endsAt);
assert.throws(()=>reserveScout({...start,companionIds:['UNIT_001'],authority:{...authority,equipped:new Set(['UNIT_001'])}}),/companion_unavailable/);
assert.throws(()=>reserveScout({...start,companionIds:['UNIT_001','UNIT_001']}),/invalid_team/);
assert.throws(()=>reserveScout({...start,companionIds:['UNKNOWN']}),/not_owned/);
const known={...state,discoveredRouteIds:['SCOUT_GREENFIELDS']};
assert.throws(()=>reserveScout({...start,state:known}),/already_discovered/);
const survey=reserveScout({...start,state:known,kind:'survey',companionIds:['UNIT_001']});
assert.equal(survey.xp,3600);assert.ok(survey.endsAt>a.endsAt);
assert.equal(scoutClaimPreview(survey,known,survey.endsAt).newDiscovery,null);
const future=SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_ASHLANDS')!;
assert.equal(scoutingAvailability({...state,explorationLevel:100},future,'route'),'unreleased');
const next=SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_SUNSCAR')!;
assert.equal(scoutingAvailability({...state,explorationLevel:100},next,'route'),'prerequisite');
const migrated=scoutingMigrationPreview({...state,explorationLevel:50,discoveredRouteIds:['SCOUT_SUNSCAR','SCOUT_SUNSCAR']});
assert.equal(migrated.explorationXp,123);assert.equal(migrated.gatheringBonus,.05);assert.deepEqual(migrated.discoveredRouteIds,['SCOUT_SUNSCAR']);
console.log('PASS hidden scouting: legacy routes, ownership, shared account slot, guide, repeat surveys, migration, no grants');

assert.equal(scoutClaimPreview(a,known,a.endsAt).explorationXp,0);
const iron=SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_IRONWOOD')!;
assert.equal(scoutingAvailability({...state,explorationLevel:3},iron,'route'),'prerequisite');
assert.equal(scoutingAvailability({...state,explorationLevel:3,discoveredRouteIds:['SCOUT_SILVERBROOK']},iron,'route'),'available');

// The former areas are now distinct world regions. Preserve the legacy area
// aliases and canonical route IDs without treating Frostmarch as one zone.
const frostRegions=['THAWGATE','WHITEPINE_REACH','SHIVERLAKE','WYRMSPINE'];
const frostRoutes=SCOUT_ROUTES.filter(r=>frostRegions.includes(r.zoneId));
assert.deepEqual(frostRoutes.map(r=>r.zoneId),frostRegions);
assert.deepEqual(frostRoutes.map(r=>r.areaId),['ZONE_011','ZONE_012','ZONE_013','ZONE_015']);
assert.deepEqual(frostRoutes.map(r=>r.legacyId),['SCOUT_FROSTMARCH','SCOUT_FROSTMARCH_WHITEPINE','SCOUT_FROSTMARCH_SHIVERLAKE','SCOUT_FROSTMARCH_WYRMSPINE']);
assert.ok(frostRoutes.every(r=>r.released));
assert.equal(new Set(SCOUT_ROUTES.map(r=>r.id)).size,SCOUT_ROUTES.length);
for(const route of SCOUT_ROUTES.filter(r=>r.released)){if(route.prerequisite)assert.ok(SCOUT_ROUTES.some(r=>r.legacyId===route.prerequisite&&r.released));}

// Launch 2.0 region bands are shared with combat, not copied from legacy access.
const regionalRoutes=SCOUT_ROUTES.filter(r=>['SAFFRON_GATE','SCORCHWIND_FLATS','MIRAGE_BASIN','TYRANTS_CROWN',...frostRegions].includes(r.zoneId));
assert.deepEqual(regionalRoutes.map(r=>r.launchAreaLevel),[26,30,33,41,45,47,51,57]);
assert.equal(SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_FROSTMARCH')?.legacyCharacterLevel,51);
assert.equal(SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_ASHLANDS')?.released,false);
const thawgate=SCOUT_ROUTES.find(r=>r.legacyId==='SCOUT_FROSTMARCH')!;
assert.equal(scoutingAvailability({...state,explorationLevel:12,discoveredRouteIds:['SCOUT_SUNSCAR']},thawgate,'route'),'prerequisite');
assert.equal(scoutingAvailability({...state,explorationLevel:12,discoveredRouteIds:['SCOUT_SUNSCAR_CROWN']},thawgate,'route'),'available');
assert.equal(scoutingAvailability({...state,explorationLevel:12,retainedPrerequisiteRouteIds:['SCOUT_SUNSCAR_CROWN']},thawgate,'route'),'available');

// Repeat XP is independent of route discovery XP and frozen at dispatch.
import {SCOUT_REPEAT_XP_PER_HOUR,scoutingRepeatXp} from '../../../backend/src/server/exploration/scouting-xp-policy';
import {SPECIAL_SCOUTING_MISSIONS} from '../../../backend/src/server/exploration/scouting-special-missions-review';
assert.equal(Object.keys(SCOUT_REPEAT_XP_PER_HOUR).length,SCOUT_ROUTES.length);
for(const r of SCOUT_ROUTES){
 assert.ok(scoutingRepeatXp(r.legacyId,60,'survey')>0);
 assert.equal(scoutingRepeatXp(r.id,480,'practice'),scoutingRepeatXp(r.id,480,'survey'));
 assert.equal(scoutingRepeatXp(r.id,480,'camp'),scoutingRepeatXp(r.id,480,'survey')/2);
 assert.ok(scoutingRepeatXp(r.id,480,'survey')<=Math.ceil(r.xp*480*60/r.seconds));
}
assert.deepEqual(SPECIAL_SCOUTING_MISSIONS.map(m=>m.bonusExplorationXp),[900,2500,3000,4950,5400,8000]);
const wyrm=reserveScout({...start,state:{...state,explorationLevel:27,discoveredRouteIds:['SCOUT_FROSTMARCH_WYRMSPINE']},routeId:'scout2:SCOUT_FROSTMARCH_WYRMSPINE',kind:'survey',companionIds:['UNIT_001'],trainingMinutes:480});
assert.equal(wyrm.xp,32000);
const wyrmState={...state,explorationLevel:27,discoveredRouteIds:['SCOUT_FROSTMARCH_WYRMSPINE']};
const oldWyrm={...wyrm,xp:67826};
assert.equal(scoutClaimPreview(oldWyrm,wyrmState,oldWyrm.endsAt).explorationXp,67826);
assert.equal(scoutClaimPreview(wyrm,wyrmState,wyrm.endsAt).explorationXp,32000);
assert.deepEqual(reserveScout({...start,state:wyrmState,routeId:wyrm.routeId,kind:'survey',companionIds:['UNIT_001'],trainingMinutes:480,receipts:[oldWyrm]}),oldWyrm);
assert.throws(()=>scoutingRepeatXp('unknown',60,'survey'),/invalid_scout_xp_terms/);
console.log('PASS regional XP rates, landmark ratios, independent discovery XP, frozen legacy replay');
