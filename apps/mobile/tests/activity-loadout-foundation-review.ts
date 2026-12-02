import assert from 'node:assert/strict';
import {createCharacter,newGame} from '../src/core/game';
import {normalizeActivityLoadoutPresetsReview,reviewResaveActivityLoadout,reviewRenameActivityLoadout,reviewDeleteActivityLoadout} from '../src/core/activity-loadout-preset-storage-review';
import {reviewSaveInactiveLoadout,ACTIVITY_LOADOUT_EDITOR_LIVE} from '../src/core/activity-loadout-editor-review';
import {validateActivityLoadoutSelectionsReview} from '../src/core/activity-loadout-selections-review';
import {savedLoadoutProtection} from '../src/core/activity-loadout-protection';
import {reviewActivityLoadoutRoute} from '../src/core/activity-loadout-routing-review';
import {reviewActivityLoadoutUnlocks} from '../src/core/activity-loadout-unlocks-review';
import {buildGatheringBonusDisplayReview} from '../src/core/gathering-bonus-display-review';
import {GATHERING_SPEED_V2_LIVE} from '../src/core/gathering-speed-v2-review';

const now=Date.UTC(2026,11,2,20);
let state=createCharacter(newGame(now),'IRONWARDEN','Loadout Review');
const weapon=state.character!.equipment.weapon!;
const draft={
 name:'Combat Review',
 equipment:{weapon},
 equipmentInstanceIds:{},
 petId:null,
 faithSelections:{combat:'EMBER_VOW'} as const,
};

const reviewed=reviewSaveInactiveLoadout(state,0,draft,now);
assert.equal(reviewed.applied,false);
assert.equal(reviewed.persisted,false);
assert.equal(reviewed.releaseReady,false);
assert.equal(reviewed.preset.petId,null);
assert.equal(reviewed.preset.faithSelections?.combat,'EMBER_VOW');
assert.equal(state.character!.savedLoadouts,undefined,'review save must not mutate input');

state=reviewed.state;
let normalized=normalizeActivityLoadoutPresetsReview(state.character!.savedLoadouts,state.character!.classId,5);
assert.equal(normalized[0].faithSelections?.combat,'EMBER_VOW','normalization preserves hidden Faith metadata');
assert.equal(normalized[0].petId,null,'normalization preserves explicit no-pet selection');

state=reviewResaveActivityLoadout(state,0,'Resaved',now+1).state;
normalized=normalizeActivityLoadoutPresetsReview(state.character!.savedLoadouts,state.character!.classId,5);
assert.equal(normalized[0].faithSelections?.combat,'EMBER_VOW','review resave must not erase hidden Faith metadata');
assert.equal(normalized[0].petId,null,'review resave must not erase hidden pet metadata');

const hidden={...normalized[0],id:'loadout-5',slotIndex:4,name:'Future slot',faithSelections:{combat:'EMBER_VOW'} as const};
state={...state,character:{...state.character!,savedLoadouts:[normalized[0],hidden]}};
state=reviewResaveActivityLoadout(state,0,'Visible slot',now+2).state;
normalized=normalizeActivityLoadoutPresetsReview(state.character!.savedLoadouts,state.character!.classId,5);
assert.equal(normalized.some(row=>row.id==='loadout-5'),true,'saving an unlocked slot preserves a locked future slot');
state=reviewRenameActivityLoadout(state,'loadout-1','Renamed',now+3).state;
normalized=normalizeActivityLoadoutPresetsReview(state.character!.savedLoadouts,state.character!.classId,5);
assert.equal(normalized.some(row=>row.id==='loadout-5'),true,'rename preserves locked future slots');
state=reviewDeleteActivityLoadout(state,'loadout-1').state;
normalized=normalizeActivityLoadoutPresetsReview(state.character!.savedLoadouts,state.character!.classId,5);
assert.equal(normalized.length,1);
assert.equal(normalized[0].id,'loadout-5');

assert.deepEqual(validateActivityLoadoutSelectionsReview(state,{petId:null,faithSelections:{combat:'EMBER_VOW'}},now),{petId:null,faithSelections:{combat:'EMBER_VOW'}});
assert.throws(()=>validateActivityLoadoutSelectionsReview(state,{faithSelections:{combat:'VERDANT_WHISPER'} as any},now),/loadout_locked_faith|loadout_invalid_faith_group/);

const protectedState={...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,{itemId:weapon,quantity:1}]}};
const protection=savedLoadoutProtection(protectedState,weapon);
assert.equal(protection.protected,true);
assert.equal(protection.references.some(row=>row.loadoutId==='loadout-5'&&row.kind==='legacy'),true);
assert.equal(protection.protected,true,'foundation identifies the protected legacy reference; live disposal integration stays deferred to the core integration branch');

assert.deepEqual(
 reviewActivityLoadoutRoute({slotCount:1,autoSwitch:true,activity:'combat',bindings:[{slotIndex:0,presetId:'loadout-1',category:'combat'}],availablePresets:[{id:'loadout-1',slotIndex:0}]}),
 {decision:'candidate',presetId:'loadout-1',mayEquip:false,releaseReady:false},
);
assert.equal(reviewActivityLoadoutRoute({slotCount:1,autoSwitch:true,activity:'mining',bindings:[],availablePresets:[]}).decision,'unassigned');
assert.equal(reviewActivityLoadoutRoute({slotCount:1,autoSwitch:true,activity:'combat',bindings:[{slotIndex:2,presetId:'loadout-3',category:'combat'}],availablePresets:[{id:'loadout-3',slotIndex:2}]}).decision,'locked');

const proof={accountId:'account-review',characterId:'hero-review',region:'sunscar' as const,encounterId:'SUNSCAR_FINAL',settlementId:'settlement-1',outcome:'victory' as const,encounterKind:'regional_final_boss' as const,status:'committed' as const};
const unlocks=reviewActivityLoadoutUnlocks({accountId:'account-review',premiumSlots:0,finalBossIds:{sunscar:'SUNSCAR_FINAL',frostmarch:'FROSTMARCH_FINAL'},proofs:[proof],verifyPersisted:p=>p.settlementId==='settlement-1'});
assert.equal(unlocks.slotCount,2);
assert.deepEqual(unlocks.earnedRegions,['sunscar']);
assert.equal(unlocks.canGrantSlots,false);
assert.equal(unlocks.releaseReady,false);

const display=buildGatheringBonusDisplayReview({skill:'mining',matchingSetPieces:8,gearRatingBps:8000,skillXpAffixBps:800,rareChanceAffixBps:1200});
assert.equal(display.skill,'mining');
assert.equal(display.nextThreshold,10);
assert.equal(display.releaseReady,false);
assert.equal(display.rareConsumerAvailable,true);
assert.ok(display.effectiveSpeedPercent>0);

assert.equal(ACTIVITY_LOADOUT_EDITOR_LIVE,false);
assert.equal(GATHERING_SPEED_V2_LIVE,false);
console.log('PASS Activity Loadouts 2.0 current-main foundation: metadata, protection, routing, unlocks and gathering display remain hidden and non-authorizing');
