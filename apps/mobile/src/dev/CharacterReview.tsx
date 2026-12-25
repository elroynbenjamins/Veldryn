import {useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {CharacterScreen} from '../screens/CharacterScreen';
import {SavedLoadoutsPanel} from '../components/SavedLoadoutsPanel';
import {reviewLanguage} from './review-language';
import {ITEMS} from '../content/items';
import {newGame,createCharacter,equipItem,unequipItem,equipNoviceSet,equipItemFromEquipmentPouch} from '../core/game';
import {attemptEquipmentUpgrade,socketGem,replaceGem} from '../core/equipment-enhancement';
import {draftCraftedGearInstance} from '../core/crafted-gear-instances';
import {equipCraftedGearInstance,unequipCraftedGearInstance} from '../core/crafted-gear-ownership';
import {GameThemeProvider,useGameTheme} from '../theme/ThemeContext';
import {UI_THEMES,type UiThemeId} from '../theme/theme';
import type {GameState} from '../core/types';

/** `?gear=party` swaps the fixture's gear for the Party Event pieces an Ironwarden can wear. */
const partyGear=()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('gear')==='party';
const PARTY_GEAR=()=>ITEMS.filter(i=>i.id.startsWith('EQ2_PARTY_')&&(!i.id.includes('_WEAPON_')||i.id.endsWith('_IRONWARDEN')));
const PARTY_WORN=['EQ2_PARTY_WEAPON_T5_IRONWARDEN','EQ2_PARTY_T4_WAYFARERS_PACT_BOOTS','EQ2_PARTY_T4_WAYFARERS_PACT_GLOVES','EQ2_PARTY_T4_WAYFARERS_PACT_CAPE','EQ2_PARTY_T4_SMUGGLERS_GUILE_RING','EQ2_PARTY_T4_SMUGGLERS_GUILE_AMULET'];
/** Memory-only review fixture: never writes account data or connects to gameplay services. */
function fixture():GameState{
 const now=Date.now();
 let s=createCharacter(newGame(now),'IRONWARDEN','Aster Nightfall');
 s.settings.language=reviewLanguage();
 s.character!.level=25;s.character!.gold=4500;s.character!.profileIconId='starter:armored-sentinel';
 s.inventory.capacity=120;
 if(partyGear()){
  s.character!.level=60;
  s.inventory.stacks=PARTY_GEAR().map(i=>({itemId:i.id,quantity:1}));
  for(const id of PARTY_WORN)s=equipItem(s,id);
  return s;
 }
 const gear=ITEMS.filter(i=>i.equipmentSetId==='T1_001');
 s.inventory.stacks=[...gear.map(i=>({itemId:i.id,quantity:1})),{itemId:'TEMPERING_DUST',quantity:100},{itemId:'TEMPERING_CORE',quantity:100},...ITEMS.filter(i=>i.type==='gem').slice(0,12).map(i=>({itemId:i.id,quantity:3}))];
 for(const item of gear)s=equipItem(s,item.id);
 const weapon=s.character!.equipment.weapon;
 if(weapon){
   // Deterministic synthetic copies of one item exercise exact identity, not best-owned rarity.
   const copies=([0,100,undefined] as const).map((quality,index)=>({
     ...draftCraftedGearInstance({itemId:weapon,ownerCharacterId:s.character!.id,jobId:'character-qa-'+index,createdAtMs:now,roll:[.004,.0005,.8][index]}),
     quality,locked:index===1,
   }));
   s={...s,account:{...s.account,craftedGearInstances:[...(s.account.craftedGearInstances??[]),...copies]},inventory:{...s.inventory,stacks:[...s.inventory.stacks,...copies.map(copy=>({itemId:copy.itemId,instanceId:copy.id,quantity:1}))]}};
   s=equipCraftedGearInstance(s,copies[0].id);
 }
 return s;
}

function ReviewBody({theme,onTheme}:{theme:UiThemeId;onTheme:(value:UiThemeId)=>void}){
 const C=useGameTheme(),[state,setState]=useState(fixture);
 const noop=()=>{};
 return <View style={{flex:1,backgroundColor:C.bg}}>
  <View style={{padding:8,gap:5,backgroundColor:C.panel,borderBottomWidth:1,borderBottomColor:C.line}}>
   <Text style={{color:C.muted,fontSize:12}}>QA ONLY · select weapon and swap Q0 / Q100 / legacy copies</Text>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
    {(Object.keys(UI_THEMES) as UiThemeId[]).map(id=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:theme===id}} onPress={()=>onTheme(id)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:10,borderWidth:1,borderColor:theme===id?C.selectionLine:C.line,borderRadius:8,backgroundColor:theme===id?C.selection:C.panel2}}><Text style={{color:C.text}}>{UI_THEMES[id].name}</Text></Pressable>)}
    <Pressable accessibilityRole="button" onPress={()=>setState(fixture())} style={{minHeight:44,justifyContent:'center',paddingHorizontal:10}}><Text style={{color:C.accent}}>Reset fixture</Text></Pressable>
   </View>
  </View>
  <CharacterScreen state={state} onEquip={id=>setState(s=>equipItem(s,id))} onEquipInstance={id=>setState(s=>equipCraftedGearInstance(s,id))} onEquipPouch={id=>setState(s=>equipItemFromEquipmentPouch(s,id))} onProfile={noop} onCompanions={noop} onInventory={noop} onSave={noop} onEquipSet={()=>setState(s=>equipNoviceSet(s))} onUnequip={slot=>setState(s=>{const instanceId=s.character?.equipmentInstanceIds?.[slot];return instanceId?unequipCraftedGearInstance(s,instanceId):unequipItem(s,slot)})} onUpgrade={id=>setState(s=>attemptEquipmentUpgrade(s,id,0).state)} onSocket={(id,gem)=>setState(s=>socketGem(s,id,gem))} onReplaceGem={(id,gem)=>setState(s=>replaceGem(s,id,gem))} onGemRefine={noop} onGemCombine={noop} onGemDismantle={noop} onGemCacheClaim={noop} loadouts={<SavedLoadoutsPanel state={state} onChange={setState}/>}/>
 </View>;
}
export function CharacterReview(){
 const [theme,setTheme]=useState<UiThemeId>('obsidian');
 return <GameThemeProvider themeId={theme}><ReviewBody theme={theme} onTheme={setTheme}/></GameThemeProvider>;
}
