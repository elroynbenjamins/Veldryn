import {readFileSync} from 'node:fs';
import {scoutingClaimLoot} from '../src/core/scouting-claim-loot';

const ok=(value:unknown,label:string)=>{if(!value)throw new Error(label);};
const same=(actual:unknown,expected:unknown,label:string)=>ok(JSON.stringify(actual)===JSON.stringify(expected),label+': '+JSON.stringify(actual));

const camp=scoutingClaimLoot({assignmentId:'a',explorationXpAwarded:40,reward:{grade:'A',companionMasteryXpAwarded:122,
 rareDiscovery:{itemId:'rare_gem',quantity:1},
 companionReward:{gold:50,companionEssence:3,bondstones:1,companionXp:200,bondXp:10,materials:{ore:4,rare_gem:1},companionXpById:{wolf:210},bondXpById:{wolf:12}}}},['wolf'])!;
same(camp.items,[{itemId:'ore',quantity:4}],'the rare find is not listed twice');
same(camp.rare,{itemId:'rare_gem',quantity:1},'rare find');
same([camp.gold,camp.essence,camp.bondstones,camp.explorationXp,camp.masteryXp,camp.grade],[50,3,1,40,122,'A'],'camp totals');
same(camp.companions,[{companionId:'wolf',companionXp:210,bondXp:12}],'per-companion XP wins over the shared figure');

const landmark=scoutingClaimLoot({assignmentId:'b',explorationXpAwarded:0,reward:{materials:[{itemId:'ore',quantity:2},{itemId:'ore',quantity:3},{itemId:'bad',quantity:-1}],landmark:{discovered:true,missionId:'m1'}}})!;
same(landmark.items,[{itemId:'ore',quantity:5}],'landmark material list is summed and invalid rows dropped');
same(landmark.landmarkMissionId,'m1','landmark');

same(scoutingClaimLoot({assignmentId:'c',explorationXpAwarded:0,reward:null}),null,'nothing paid, no popup');
same(scoutingClaimLoot({assignmentId:'d',explorationXpAwarded:25,reward:{discoveryId:'route_1'}})?.discoveredRouteId,'route_1','route discovery');

const screen=readFileSync('src/components/ScoutingActionsReview.tsx','utf8');
ok(screen.includes('announceLoot(result)')&&screen.includes('<ScoutingLootModal'),'a committed claim opens the loot popup');
console.log('PASS: scouting claim loot lists each payout once');
