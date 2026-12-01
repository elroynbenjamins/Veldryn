import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {REMEMBRANCE_2026 as season} from '../../../apps/mobile/src/content/remembrance-policy';
import {REMEMBRANCE_CATALOG_2026 as catalog,remembranceCatalog} from '../../../apps/mobile/src/content/remembrance-catalog';
import {redeemRemembranceReward,remembranceOwned,type TrustedRemembranceContext} from '../remembrance-redemption';

function ok(value:unknown,label:string){if(!value)throw new Error(label);}
function rejects(fn:()=>unknown,code:string){try{fn();}catch(e){if(e instanceof Error&&e.message===code)return;throw e;}throw new Error('Expected '+code);}
const now=season.startsAtMs;
const context:TrustedRemembranceContext={serverNowMs:now,accountCreatedAtMs:now-86400000,
 liveEvent:{eventId:'EVT_ANNUAL_001_2026',enabled:true,startsAtMs:now,endsAtMs:season.endsAtMs,graceEndsAtMs:season.claimsEndAtMs},
 releasedSourceEventIds:season.sourceEventIds};
const initial=createCharacter(newGame(now),'IRONWARDEN','Chronicle Test');
ok(catalog.length===20&&new Set(catalog.map(x=>x.rewardId)).size===20,'20 unique canonical offers');
ok(catalog.filter(x=>x.kind==='pet').length===4,'four pets');
ok(catalog.filter(x=>x.kind==='companion').length===6,'six companions');
ok(catalog.filter(x=>x.kind==='emote').length===10,'ten emotes');
ok(remembranceCatalog(2027).length===0,'no automatic future-year release');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_016',context),'remembrance_ineligible_reward');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_001',context),'remembrance_ineligible_reward');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_015',{...context,releasedSourceEventIds:['EVT_ANNUAL_010_2026']}),'remembrance_ineligible_reward');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_013',{...context,liveEvent:undefined}),'remembrance_closed');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_013',{...context,serverNowMs:now-1}),'remembrance_closed');
rejects(()=>redeemRemembranceReward(initial,'EVT_PET_013',{...context,accountCreatedAtMs:Date.UTC(2027,0,1)}),'remembrance_ineligible');
const owned={...initial,character:initial.character?{...initial.character,ownedPetIds:['EVT_PET_013']}:null};
rejects(()=>redeemRemembranceReward(owned,'EVT_PET_013',context),'remembrance_owned');
const pet=redeemRemembranceReward(initial,'EVT_PET_017',context);
ok(remembranceOwned(pet,'pet','EVT_PET_017'),'pet account ownership');
ok(!remembranceOwned(initial,'pet','EVT_PET_017'),'original state untouched');
rejects(()=>redeemRemembranceReward(pet,'EVT_PET_017',context),'remembrance_owned');
rejects(()=>redeemRemembranceReward(pet,'EVT_PET_013',context),'remembrance_spent');
const companion=redeemRemembranceReward(pet,'EVT_UNIT_012',context);
ok(remembranceOwned(companion,'companion','EVT_UNIT_012'),'companion ownership');
ok(!!companion.account.combatCompanionProgress?.EVT_UNIT_012,'canonical companion progress');
ok(companion.account.companionMaterials?.EVENT_BONDBLOOM===pet.account.companionMaterials?.EVENT_BONDBLOOM,'no ordinary event bonus');
rejects(()=>redeemRemembranceReward(companion,'EVT_UNIT_007',context),'remembrance_spent');
const first=redeemRemembranceReward(companion,'emote_lantern_watch',context);
const second=redeemRemembranceReward(first,'emote_frostfall_wave',{...context,serverNowMs:season.endsAtMs});
ok(second.account.remembranceRedemptionsByYear?.['2026'].length===4,'four persisted receipts');
ok(remembranceOwned(second,'emote','emote_lantern_watch')&&remembranceOwned(second,'emote','emote_frostfall_wave'),'two distinct emotes');
rejects(()=>redeemRemembranceReward(second,'emote_aurora_chime',context),'remembrance_spent');
rejects(()=>redeemRemembranceReward(initial,'emote_aurora_chime',{...context,serverNowMs:season.claimsEndAtMs}),'remembrance_closed');
const bad={...initial,account:{...initial.account,remembranceRedemptionsByYear:{'2026':[{rewardId:'unknown',redeemedAtMs:now}]}}};
rejects(()=>redeemRemembranceReward(bad,'EVT_PET_013',context),'remembrance_invalid_ledger');
console.log('PASS: Remembrance catalog and candidate account transition');
