import {COLLECTIBLES,PROFILE_COLLECTIBLES,validateCollectibleCatalog} from '../src/content/collectibles';
import {CORE_PET_COLLECTIBLES,validateCorePetCatalog} from '../src/content/core-pets';
import {EVENT_PET_COLLECTIBLES} from '../src/content/event-collectible-content-active';
import {GUILD_PET_COLLECTIBLES} from '../src/content/guild-pets-v1';
import {collectionBonusBreakdown,selectCollectible,unlockCollectible} from '../src/core/collectibles';
import {normalizeOwnedPetIds,normalizeSelectedPetId} from '../src/core/pet-collection';
import {createCharacter,newGame} from '../src/core/game';
import {migrateSave} from '../src/core/save-migrations';
import {reconcileAccountCollections} from '../src/core/account-collections';
import {createAccountCharacter,deleteAccountCharacter,switchAccountCharacter} from '../src/core/account-actions';
import {profileBackgroundUnlocked,profileTitleUnlocked} from '../src/core/profile-unlocks';
import {DUNGEON_SHOP_COLLECTIBLES_V1} from '../src/content/dungeon-shop-collectibles-v1';
import {WORLD_SIGIL_SHOP_COLLECTIBLES_V1} from '../src/content/world-sigil-shop-collectibles-v1';
import {PARTY_EVENT_COLLECTIBLES_V1} from '../src/content/party-event-collectibles-v1';
import {EVENTS_RELEASED,FROSTFALL_REWARDS_RELEASED,DUNGEON_MARKS_SHOP_RELEASED} from '../src/core/release-flags';

const fail=(message:string)=>{throw new Error(message)};
const equal=(actual:unknown,expected:unknown,message:string)=>{if(actual!==expected)fail(`${message}: expected ${String(expected)}, got ${String(actual)}`)};

validateCollectibleCatalog();
validateCorePetCatalog();

equal(CORE_PET_COLLECTIBLES.length,42,'canonical core pet count');
equal(EVENT_PET_COLLECTIBLES.length,FROSTFALL_REWARDS_RELEASED?4:2,'Frostfall pets join the released catalog only at launch');
equal(EVENT_PET_COLLECTIBLES.map(row=>row.id).sort().join(','),FROSTFALL_REWARDS_RELEASED?'EVT_PET_013,EVT_PET_014,EVT_PET_015,EVT_PET_017':'EVT_PET_013,EVT_PET_014','only released event pets enter the runtime collection catalog');
equal(
  COLLECTIBLES.length,
  CORE_PET_COLLECTIBLES.length+GUILD_PET_COLLECTIBLES.length+(DUNGEON_MARKS_SHOP_RELEASED?DUNGEON_SHOP_COLLECTIBLES_V1.length:0)+WORLD_SIGIL_SHOP_COLLECTIBLES_V1.length+PARTY_EVENT_COLLECTIBLES_V1.length+(EVENTS_RELEASED?EVENT_PET_COLLECTIBLES.length:0)+PROFILE_COLLECTIBLES.filter(row=>row.collectionGroup!=='event').length,
  'combined collectible catalog count',
);

const coreIds=CORE_PET_COLLECTIBLES.map(row=>row.id);
equal(coreIds[0],'PET_001','first core pet id');
equal(coreIds.includes('PET_042'),true,'last core pet id exists');
equal(new Set(coreIds).size,42,'core pet ids are unique');

let state=unlockCollectible(createCharacter(newGame(1),'IRONWARDEN','Mira'),'PET_001');
state.quests=state.quests.map(q=>q.questId==='QST_003'?{...q,status:'claimed'}:q);
if(collectionBonusBreakdown(state).find(row=>row.target==='gatheringYield')?.ownedAppliedBps!==50)fail('owned core pet bonus');
state=selectCollectible(state,'pet','PET_001');
equal(state.character?.selectedCosmeticPetId,'PET_001','canonical pet selection');

const normalized=normalizeOwnedPetIds([' PET_001 ','legacy_unknown_pet'],['PET_001','EVT_PET_001']);
equal(normalized.join(','),'PET_001,legacy_unknown_pet,EVT_PET_001','ownership normalizer preserves unknown legacy ids and deduplicates');
equal(normalizeSelectedPetId('legacy_unknown_pet',normalized),'legacy_unknown_pet','owned legacy selection is preserved');
equal(normalizeSelectedPetId('not_owned',normalized),undefined,'unowned selection is cleared');

const saveWithPets={...state,account:{...state.account,unlockedCosmeticPetIds:['PET_001','PET_018','EVT_PET_001','legacy_unknown_pet']},character:state.character?{...state.character,selectedCosmeticPetId:'PET_018',ownedPetIds:['PET_001','PET_018']}:null};
const migrated=migrateSave(JSON.parse(JSON.stringify(saveWithPets)));
equal(migrated.account.unlockedCosmeticPetIds?.join(','),'PET_001,PET_018,EVT_PET_001,legacy_unknown_pet','save migration preserves core, event and unknown legacy pet ownership');
equal(migrated.character?.selectedCosmeticPetId,'PET_018','save migration preserves an owned selected canonical pet');


/** A second character inherits ownership/progression, never the first character's selection. */
const now=1700000000000;
let primary=createCharacter(newGame(now),'IRONWARDEN','Collection Main');
primary={...primary,
 account:{...primary.account,unlockedCharacterSlots:2,unlockedCosmeticPetIds:['PET_001']},
 character:{...primary.character!,level:25,ownedPetIds:['PET_018'],selectedCosmeticPetId:'PET_001'},
};
primary=reconcileAccountCollections(primary);
if(!primary.account.unlockedTitleIds?.includes('oathbound'))fail('earned titles persist as account unlocks');
if(!primary.account.unlockedProfileBackgroundIds?.includes('oathglass-hall'))fail('earned backgrounds persist as account unlocks');
if(!primary.account.unlockedCosmeticPetIds?.includes('PET_018'))fail('legacy character pet becomes account owned');
let alternate=createAccountCharacter(primary,'DAWNKEEPER','Collection Alt','male',now+1);
equal(alternate.character?.selectedCosmeticPetId,undefined,'new character has independent pet selection');
if(!alternate.account.unlockedCosmeticPetIds?.includes('PET_018'))fail('account pet collection shared across characters');
if(!profileTitleUnlocked(alternate,'oathbound'))fail('account-earned title available to low-level alt');
if(!profileBackgroundUnlocked(alternate,'oathglass-hall'))fail('account-earned background available to low-level alt');
const originalPassiveYield=collectionBonusBreakdown(primary).find(row=>row.target==='gatheringYield')?.ownedAppliedBps??0;
if(originalPassiveYield<50)fail('owned gathering pet preserves its base passive benefit');
if(collectionBonusBreakdown(alternate).find(row=>row.target==='gatheringYield')?.ownedAppliedBps!==originalPassiveYield)fail('alt receives the same passive pet and earned-background bonuses as the original character');
alternate=switchAccountCharacter(alternate,primary.character!.id,now+4);
equal(alternate.character?.selectedCosmeticPetId,'PET_001','original character retains its own pet selection');
alternate=switchAccountCharacter(alternate,'LOCAL_CHAR_2',now+5);
equal(alternate.character?.selectedCosmeticPetId,undefined,'alt does not copy first character pet selection');
alternate=deleteAccountCharacter(alternate,primary.character!.id,'DELETE Collection Main',now+6);
if(!alternate.account.unlockedCosmeticPetIds?.includes('PET_018'))fail('deleting original owner must preserve pet');
if(!alternate.account.unlockedTitleIds?.includes('oathbound'))fail('deleting original owner must preserve earned title');
if(!alternate.account.unlockedProfileBackgroundIds?.includes('oathglass-hall'))fail('deleting original owner must preserve earned background');

const legacyAltOnly=JSON.parse(JSON.stringify(createAccountCharacter(primary,'DAWNKEEPER','Legacy Alt','male',now+7)));
legacyAltOnly.account.unlockedCosmeticPetIds=[];
legacyAltOnly.otherCharacters[0].character.ownedPetIds=['PET_018'];
legacyAltOnly.character.selectedCosmeticPetId='PET_018';
const migratedAltOnly=migrateSave(legacyAltOnly);
if(!migratedAltOnly.account.unlockedCosmeticPetIds?.includes('PET_018'))fail('legacy pet owned only by inactive character must migrate to account');
equal(migratedAltOnly.character?.selectedCosmeticPetId,'PET_018','old selected pet survives account-wide migration');

// Reproduce a server-purchased pet arriving in an existing account save, without granting it again.
equal(DUNGEON_MARKS_SHOP_RELEASED,true,'released dungeon rewards are registered');
equal(DUNGEON_SHOP_COLLECTIBLES_V1.length,9,'three pets, three borders and three backgrounds');
for(const row of DUNGEON_SHOP_COLLECTIBLES_V1){
 equal(COLLECTIBLES.some(item=>item.id===row.id),true,'registered dungeon collectible '+row.id);
}
for(const pet of DUNGEON_SHOP_COLLECTIBLES_V1.filter(row=>row.kind==='pet')){
 let owned=createCharacter(newGame(now),'IRONWARDEN','Collection Main');
 owned.quests=owned.quests.map(q=>q.questId==='QST_003'?{...q,status:'claimed'}:q);
 owned={...owned,account:{...owned.account,unlockedCosmeticPetIds:[pet.id]}};
 owned=migrateSave(JSON.parse(JSON.stringify(owned)));
 equal(owned.account.unlockedCosmeticPetIds?.includes(pet.id),true,'purchase survives save migration '+pet.id);
 equal(collectionBonusBreakdown(owned).find(row=>row.target===pet.target)?.ownedRawBps,50,'owned dungeon pet bonus '+pet.id);
 owned=selectCollectible(owned,'pet',pet.id);
 equal(owned.character?.selectedCosmeticPetId,pet.id,'equip purchased dungeon pet '+pet.id);
 equal(collectionBonusBreakdown(owned).find(row=>row.target===pet.target)?.activeRawBps,300,'active dungeon pet bonus '+pet.id);
 let rejected=false;
 try{selectCollectible({...owned,account:{...owned.account,unlockedCosmeticPetIds:[]}},'pet',pet.id)}catch{rejected=true}
 equal(rejected,true,'unowned dungeon pet cannot be equipped '+pet.id);
}
console.log('account collectibles PASS');
