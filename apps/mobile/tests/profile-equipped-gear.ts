import {hasGemArtworkV2,gemVisualIdentityV2} from '../src/theme/gem-assets-v2';
import {profileGearArtworkSize,PROFILE_WEAPON_ARTWORK_SCALE,profileWeaponArtworkScale} from '../src/core/equipment-artwork-layout';
import {enhancedGearStatsAtRank} from '../src/core/equipment-enhancement';
import {createCharacter,newGame} from '../src/core/game';
import {craftedGearInstances,draftCraftedGearInstance} from '../src/core/crafted-gear-instances';
import {isWeaponBonusRollVersion,WEAPON_BONUS_ROLL_VERSION} from '../src/core/weapon-bonus-rolls';
import {EQUIPMENT_BONUS_ROLL_VERSION,isEquipmentBonusRollVersion} from '../src/core/equipment-bonus-rolls';
import {localProfileGear,normalizeProfileGear,profileBonusRollDetails,PROFILE_GEAR_SLOTS,profileGearColumnCount,profileItemStats,profileItemSockets,profileBonusPercent} from '../src/core/profile-equipped-gear';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
function equal(actual:unknown,expected:unknown,message:string){
 if(actual!==expected)throw new Error(message+': expected '+String(expected)+', got '+String(actual));
}

equal(PROFILE_GEAR_SLOTS.length,10,'the profile has ten stable equipment slots');
equal(profileGearColumnCount(400,1),5,'normal mobile panel uses five columns');
equal(profileGearColumnCount(300,1),4,'narrow profile sheet uses four columns');
equal(profileGearColumnCount(240,1),3,'very narrow sheet uses three columns');
equal(profileGearColumnCount(400,1.5),3,'large accessibility text reduces columns');
equal(profileGearArtworkSize(60,true),50,'equipped icons use 84% of normal tile');
equal(profileGearArtworkSize(80,true),67,'equipped icons grow with larger tiles');
equal(profileGearArtworkSize(60,false),38,'empty icon retains prior maximum');
equal(profileGearArtworkSize(30,false),22,'empty icon retains narrow-tile sizing');
for(const tile of [24,40,60,80,120]){
 const size=profileGearArtworkSize(tile,true,true);
 ok(size<=tile-16,'rank/gem footer retains reserved space');
 ok(size<=tile*.84,'art stays within profile tile');
}
ok(140*PROFILE_WEAPON_ARTWORK_SCALE<192,'canonical alpha bounds stay inside the enlarged viewport');
equal(profileWeaponArtworkScale('STARTER_BASIC_CHAINED_WEAPON'),192/112,'starter chain uses tighter safe viewport');
equal(profileWeaponArtworkScale('STARTER_BASIC_SWORD'),PROFILE_WEAPON_ARTWORK_SCALE,'other weapons retain canonical viewport');
equal(profileWeaponArtworkScale('STARTER_BASIC_MACE'),192/128,'starter mace uses a tighter viewport');
equal(profileWeaponArtworkScale('STARTER_BASIC_MAIN_HAND_BLADE'),192/128,'starter blade uses measured safe viewport');
equal(profileWeaponArtworkScale('STARTER_BASIC_TWO_HANDED_WEAPON'),192/140,'starter two-handed weapon uses measured safe viewport');
equal(profileWeaponArtworkScale(undefined),PROFILE_WEAPON_ARTWORK_SCALE,'unknown art falls back safely');
const parsed=normalizeProfileGear([
 {slot:'weapon',itemId:'basic_sword',rarity:'epic',quality:88,rank:3,statGemId:'EMBER_SHARD',gemIds:['EMBER_SHARD','SWIFT_SIGIL','IGNORED']},
 {slot:'weapon',itemId:'forged_duplicate'},
 {slot:'unknown',itemId:'secret'},
 {slot:'ring',itemId:'basic_sword',rarity:'not_a_rarity',quality:101,rank:99},
 {slot:'helmet',itemId:''},
]);
ok(parsed,'array payload is accepted');
equal(parsed!.length,2,'invalid/duplicate slots are ignored');
equal(parsed![0].slot,'weapon','canonical order is retained');
equal(parsed![0].rarity,'epic','valid rarity is retained');
equal(parsed![0].quality,88,'valid quality is retained');
equal(parsed![0].gemIds?.join(','),'EMBER_SHARD,SWIFT_SIGIL','legacy gem arrays are bounded to two sockets');
equal(parsed![1].rarity,undefined,'invalid rarity is stripped');
equal(parsed![1].rank,undefined,'out-of-range rank is stripped');
equal(parsed![1].quality,undefined,'out-of-range quality is stripped');
equal(normalizeProfileGear({items:[]}),undefined,'malformed payload is rejected');

const active=createCharacter(newGame(1),'IRONWARDEN','Gear Active');
const other=createCharacter(newGame(2),'WAYFINDER','Gear Other');
const activeId=active.character!.id;
const otherId='profile-gear-second-character';
const state={
 ...active,
 character:{...active.character!,equipment:{weapon:'basic_sword'},equipmentInstanceIds:{weapon:'copy-active'}},
 otherCharacters:[{character:{...other.character!,id:otherId,equipment:{ring:'basic_sword'}},inventory:other.inventory,overflow:other.overflow,activity:other.activity,skills:other.skills,quests:other.quests,currentRegionId:other.currentRegionId}],
 account:{...active.account,craftedGearInstances:[{
  id:'copy-active',itemId:'basic_sword',ownerCharacterId:activeId,rarity:'rare' as const,quality:75,
  acquireSource:'craft' as const,sourceReceiptKey:'profile-test',createdAtMs:1,
  enhancement:{rank:2,failures:0,statGemId:'EMBER_SHARD',gemIds:['EMBER_SHARD']},
 }]},
};
const activeGear=localProfileGear(state);
equal(activeGear.length,1,'active loadout has one item');
equal(activeGear[0].slot,'weapon','active weapon shown');
equal(activeGear[0].rarity,'rare','exact crafted copy rarity shown');
equal(activeGear[0].quality,75,'exact crafted copy quality shown');
equal(activeGear[0].rank,2,'exact crafted copy upgrade shown');
equal(activeGear[0].gemIds?.join(','),'EMBER_SHARD','local legacy sockets remain visible');
const effective=profileItemStats(activeGear[0]);
ok(effective&&effective.attack>0,'known exact copy gets modified item stats');
equal(profileItemStats({...activeGear[0],inspectionKnown:false}),undefined,'old or unresolved payload never invents stats');
equal(profileItemSockets(activeGear[0])[0].id,'EMBER_SHARD','actual socket is shown');
equal(profileItemSockets({...activeGear[0],inspectionKnown:false})[0].detail,undefined,'old payload cannot invent gem effect');
equal(effective!.attack,enhancedGearStatsAtRank(state,'basic_sword',2,'copy-active').attack,'public stats equal exact inventory item stats');
const stale=localProfileGear({...state,character:{...state.character,equipmentInstanceIds:{weapon:'missing-copy'},gearEnhancements:{basic_sword:{rank:4,failures:0,gemIds:['EMBER_SHARD']}}}})[0];
equal(stale.inspectionKnown,false,'stale copy fails closed');
equal(stale.rank,undefined,'stale copy never borrows legacy upgrade');
equal(stale.gemIds?.length,0,'stale copy never borrows legacy sockets');
const duplicate=localProfileGear({...state,account:{...state.account,craftedGearInstances:[...state.account.craftedGearInstances,...state.account.craftedGearInstances]}})[0];
equal(duplicate.inspectionKnown,false,'ambiguous exact ID fails closed');
const malformed=normalizeProfileGear([{slot:'weapon',itemId:'basic_sword',inspectionKnown:true,rarity:'mythic',quality:200}])![0];
equal(profileItemStats(malformed),undefined,'invalid quality does not become neutral quality');
equal(profileBonusPercent(1.25),'+1.25%','two decimal precision preserved');
const old=normalizeProfileGear([{slot:'weapon',itemId:'basic_sword',rarity:'rare',quality:75,rank:2,statGemId:'EMBER_SHARD'}])![0];
equal(profileItemStats(old)?.attack,effective!.attack,'old RPC can retain exact-copy item-only stats');
equal(profileItemSockets(old)[0].detail,undefined,'old RPC cannot invent gem effects');
equal(profileItemStats(normalizeProfileGear([{slot:'weapon',itemId:'basic_sword',rarity:'rare',quality:75,rank:2,inspectionKnown:false}])![0]),undefined,'explicit unresolved status never falls back');
const otherGear=localProfileGear(state,otherId);
equal(otherGear.length,1,'selected inactive character gets own loadout');
equal(otherGear[0].slot,'ring','selected inactive character does not leak active gear');
equal(otherGear[0].rarity,undefined,'no other character instance rarity inherited');
equal(localProfileGear(state,'unknown-character').length,0,'unknown selected character cannot fall back to active one');

// A freshly forged copy must show its rolled bonuses on the own profile and on another player's.
for(const [slot,itemId] of [['weapon','EQ2_WEAPON_T1_IRONWARDEN'],['weapon','EQ2_WEAPON_T3_IRONWARDEN'],['chest','EQ2_FIELDBORN_GUARD_CHEST']] as const)
 for(const roll of [.5,.1,.004]){
  const copy=draftCraftedGearInstance({itemId,ownerCharacterId:activeId,jobId:'profile-'+roll,createdAtMs:1,roll});
  const minted=slot==='weapon'?copy.weaponBonuses:copy.equipmentBonuses;
  ok(minted?.length,itemId+' must mint a rolled bonus for this check to mean anything');
  const saved=craftedGearInstances({...state,account:{...state.account,craftedGearInstances:[copy]}})[0];
  equal(JSON.stringify(slot==='weapon'?saved.weaponBonuses:saved.equipmentBonuses),JSON.stringify(minted),itemId+' rolls survive loading the save');
  const local=localProfileGear({...state,character:{...state.character,equipment:{[slot]:itemId},equipmentInstanceIds:{[slot]:copy.id}},account:{...state.account,craftedGearInstances:[copy]}})[0];
  const server=normalizeProfileGear([{slot,itemId,rarity:copy.rarity,quality:copy.quality,rank:0,inspectionKnown:true,
   weaponBonuses:copy.weaponBonuses??null,weaponBonusRollVersion:copy.weaponBonusRollVersion??null,
   equipmentBonuses:copy.equipmentBonuses??null,equipmentBonusRollVersion:copy.equipmentBonusRollVersion??null}])![0];
  for(const [view,gear] of [['own profile',local],['other profile',server]] as const){
   equal(JSON.stringify(gear?.bonuses),JSON.stringify(minted),itemId+' on the '+view+' shows exactly the minted bonuses');
   ok(profileBonusRollDetails(gear).every(row=>row.range&&row.rollQuality),itemId+' on the '+view+' grades each bonus in its range');
  }
 }
for(const [accepts,current] of [[isWeaponBonusRollVersion,WEAPON_BONUS_ROLL_VERSION],[isEquipmentBonusRollVersion,EQUIPMENT_BONUS_ROLL_VERSION]] as const){
 for(let version=1;version<=current;version++)ok(accepts(version),'stored version '+version+' stays readable');
 for(const bad of [0,-1,1.5,current+1,NaN,'11',null,undefined])ok(!accepts(bad),'unknown version '+String(bad)+' fails closed');
}

// Native gems do not expose legacy gemStat/gemPercent fields.
const nativeSocket=(statGemId:string,statGemRollPercent?:number,effectGemId?:string,effectGemRollPercent?:number)=>
 normalizeProfileGear([{slot:'cape',itemId:'EQ2_LAUNCH_T2_CITADEL_CAPE',inspectionKnown:true,
  statGemId,statGemRollPercent,effectGemId,effectGemRollPercent}])![0];
equal(profileItemSockets(nativeSocket('gem:stat2_might:g2',100))[0].detail,'+1.5% Attack','polished Might displays its native value');
equal(profileItemSockets(nativeSocket('gem:stat2_might:g2',80))[0].detail,'+1.2% Attack','socket roll is applied once');
equal(profileItemSockets(nativeSocket('gem:stat2_fortitude:g2',120))[0].detail,'+1.32% Defense · +0.6 pp Ward','both native stat channels use the roll');
equal(profileItemSockets(nativeSocket('gem:stat2_might:g2'))[0].detail,undefined,'missing native roll is not invented');
ok(profileItemSockets(nativeSocket('gem:stat2_might:g2',100,'gem:effect2_retaliation:g2',100))[1].detail?.includes('1.9% effect value'),'native effect strength is displayed');
ok(hasGemArtworkV2('gem:stat2_might:g2')&&hasGemArtworkV2('gem:effect2_retaliation:g2'),'native socket artwork resolves');
equal(gemVisualIdentityV2('raw_gem:stat2_might:g2')?.grade,2,'native raw artwork retains grade');
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const weaponRegistry=fs.readFileSync('src/theme/equipment-v2-weapon-art.generated.ts','utf8');
ok(/basic_chained_weapon:\s*"STARTER_BASIC_CHAINED_WEAPON"/.test(weaponRegistry)&&/EQ2_WEAPON_T1_DREADGUARD:\s*"STARTER_BASIC_CHAINED_WEAPON"/.test(weaponRegistry),'chain aliases share the same art identity');
for(const file of ['src/screens/ProfileScreen.tsx','src/components/ChatPlayerSheet.tsx']){
 const source=fs.readFileSync(file,'utf8');
 const gearIndex=source.indexOf('<ProfileEquippedGearShowcase');
 const achievementIndex=source.indexOf('<ProfileShowcaseSection title={');
 ok(gearIndex>=0&&achievementIndex>gearIndex,file+' shows equipped gear before achievement cards');
}
ok(fs.readFileSync('src/components/ProfileAudiencePreviewModal.tsx','utf8').includes('gear={localProfileGear(state,character.id)}'),
 'audience preview shows the selected character loadout');
console.log('PASS: profile equipped gear parsing, character selection and showcase placement');
