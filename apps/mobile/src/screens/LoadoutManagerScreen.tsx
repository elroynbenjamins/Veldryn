import {contentText} from '../i18n/content-text';
import {localizedItemName} from '../i18n/starter-item-names';
import {gameErrorText} from '../i18n/game-error-text';
import React,{useMemo,useState,useCallback,useEffect,useRef} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View,Modal,TextInput,useWindowDimensions,type ImageSourcePropType} from 'react-native';
import type {GameState,ActivityLoadoutCategory,ClassId} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {normalizeCharacterLoadouts,characterLoadoutSlotCount,characterLoadoutPreviewState,saveCharacterLoadout,renameCharacterLoadout,deleteCharacterLoadout,setActivityLoadoutBinding,clearActivityLoadoutBinding,setCharacterLoadoutCompanion,setCharacterLoadoutPet,setCharacterLoadoutFaith,applyCharacterLoadoutFullWithReport} from '../core/character-loadouts';
import type {ChoiceLoadoutRepositoryV2,LoadoutViewV2,LoadoutSlotV2} from '../core/choice-loadout-repository-v2';
import {CHOICE_LOADOUT_SLOT_COUNT,loadoutActivationBlockerV2} from '../core/choice-loadout-repository-v2';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {companionArtSource} from '../theme/companion-art';
import {petArtSource} from '../theme/pet-art';
import {FAITH_BLESSINGS,FAITH_BLESSING_GROUPS,faithBlessingGroup,faithBlessingEffectLabel} from '../content/faith';
import {faithLevel} from '../core/faith';
import {collectibleJournal} from '../core/collectibles';
import {COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import {SkillIconV2} from '../components/SkillIconV2';
import {EquipmentArtwork} from '../components/EquipmentArtwork';
import {itemDef} from '../content/items';
import {GEAR_RARITIES} from '../core/item-rarity';
import {craftedGearStackRarity} from '../core/crafted-gear-instances';
import {EQUIPMENT_SLOT_ORDER,EQUIPMENT_SLOT_LABELS} from '../core/equipment-screen';
import {treeReceiptRawEffectsV2} from '../core/stat-tree-display-v2';
import {effectiveStats} from '../core/game';
import {projectSavedLoadoutNativeStatGemsV2} from '../core/native-gem-stat-preview-v2';
import {NATIVE_STAT_GEMS_ENABLED_V2} from '../content/gem-transition-v2';
import {displayStat,displayPercent,displayAbilityPowerV2} from '../core/stat-display';
import {combatPowerRating} from '../core/combat-power';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {GameButton} from '../components/GameButton';
import {Panel} from '../components/Panel';
import {LineworkIcon} from '../components/LineworkIcon';
import {StatIcon,type StatIconKind} from '../components/StatIcon';
import {statIdentityColor} from '../theme/content-identity';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {profileText} from '../i18n/profile';
import {textB} from '../i18n/screen-copy-b';
import {useGameplayText} from '../i18n/gameplay';
import {battleText} from '../i18n/battle';
import {companionLabel} from '../i18n/companions';
import {worldBossLoadoutOffered} from '../core/world-boss-live';

const MODE_LABELS:Record<ActivityLoadoutCategory,string>={combat:'Combat',dungeon:'Dungeons',region_boss:'Region boss',
 guild_boss:'Guild boss',world_boss:'World Bosses',mining:'Mining',woodcutting:'Woodcutting',fishing:'Fishing',herbalism:'Herbalism'};
/** Combat first, then the set-piece fights that want a build of their own,
 * then the gathering skills. */
const MODE_ORDER:ActivityLoadoutCategory[]=['combat','dungeon','region_boss','guild_boss','world_boss','mining','woodcutting','fishing','herbalism'];
const CLASS_LABELS:Record<ClassId,string>={
 IRONWARDEN:'Ironwarden',BASTION:'Bastion',DREADGUARD:'Dreadguard',WAYFINDER:'Wayfinder',
 RAVAGER:'Ravager',HEXWEAVER:'Hexweaver',KNIFE_DANCER:'Knife Dancer',DAWNKEEPER:'Dawnkeeper',
 STONECALLER:'Stonecaller',
};

/** Design guidance only. Server-authoritative class/role eligibility is
 * checked again against the actual item instance when activating a build. */
const GEAR_GUIDANCE_V2:Record<ClassId,{weapon:string;sets:string;stats:string}>={
 IRONWARDEN:{weapon:'Sword',sets:'Oathplate · Citadel · Bloodsteel · Vigilhide',stats:'Defense · HP · Ward'},
 BASTION:{weapon:'Tower shield',sets:'Oathplate · Citadel · Bloodsteel · Vigilhide',stats:'Ability Power · HP · Defense'},
 DREADGUARD:{weapon:'Chained weapon',sets:'Oathplate · Citadel · Bloodsteel · Vigilhide',stats:'Ability Power · HP · Defense'},
 WAYFINDER:{weapon:'Bow',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Accuracy · Crit Rate · Speed'},
 RAVAGER:{weapon:'Two-handed weapon',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Attack · Penetration · Speed'},
 HEXWEAVER:{weapon:'Wand + focus',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Ability Power · Attack · Speed'},
 KNIFE_DANCER:{weapon:'Blades',sets:'Quickstep · Horizon · Blackscript · Breakerforge',stats:'Speed · Crit Rate · Attack'},
 DAWNKEEPER:{weapon:'Mace',sets:'Brightweave · Stormthread · Rootshield · Echohide',stats:'Ability Power · Ward · Speed'},
 STONECALLER:{weapon:'Staff',sets:'Brightweave · Stormthread · Rootshield · Echohide',stats:'Ability Power · Defense · Speed'},
};

/** Flat stats are stored raw and shown ten times larger everywhere else in the
 * game (see DISPLAY_STAT_MULTIPLIER). This screen printed the raw number, so the
 * same build read Attack 8 here and Attack 80 on the character sheet. */
const num=(value:number)=>displayStat(value).toLocaleString('en-US');

export function LoadoutManagerScreen({state,onClose,onEditStats,onEditSkills,onEditGear,onChange,onCommand,loadoutRepository}:{
 state:GameState;
 onClose:()=>void;
 onEditStats:(slot?:LoadoutSlotV2)=>void;
 onEditSkills:(slot?:LoadoutSlotV2)=>void;
 onEditGear?:()=>void;
 onChange:(next:GameState)=>Promise<void>|void;
 /** Online, every change to a saved loadout belongs to the server: committing a
  * locally mutated GameState is refused as server-owned progress, so this
  * screen's buttons did nothing but raise an alert. Present means online. */
 onCommand?:(command:GameCommand)=>Promise<unknown>|unknown;
 loadoutRepository?:ChoiceLoadoutRepositoryV2;
}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {height:windowHeight}=useWindowDimensions();
 const language=useGameLanguage();
 const tx=useCallback((source:string,params?:Record<string,string|number>)=>textB(language,source,params),[language]);
 const {gl}=useGameplayText();
 const loadoutLabel=(index:number)=>tx('Loadout {number}',{number:index+1});
 const character=state.character!;
 const capacity=characterLoadoutSlotCount(state);
 const presets=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,capacity);
 const [selectedIndex,setSelectedIndex]=useState(0);
 const [menuOpen,setMenuOpen]=useState(false);
 const [dialog,setDialog]=useState<'rename'|'reset'|'mapping'|'stats'|'help'|'capture'|null>(null);
 const [picker,setPicker]=useState<{kind:'companion'|'pet'|'faith';group?:string;label:string}|null>(null);
 const [renameValue,setRenameValue]=useState('');
 const selected=presets[selectedIndex]??null;
 /** A build tab exists for every server build slot, saved or not. A slot with
  * no saved preset owns no gear and equips none, so it has no stats and no
  * Combat Power of its own: the worn character's numbers are not this build's
  * and are never printed here as though they were. */
 const unsavedSlot=!selected;
 const bindings=character.activityLoadoutBindings??[];
 const modes=MODE_ORDER.filter(cat=>cat!=='world_boss'||worldBossLoadoutOffered(state));

 // Equipment, food and faith live on the character's saved slots; the stat tree
 // and skills live on the server build slots. Show a tab per available build.
 const [repoView,setRepoView]=useState<LoadoutViewV2|null>(null);
 const [repoBusy,setRepoBusy]=useState(false);
 const [repoError,setRepoError]=useState('');
 const repoEpoch=useRef(0),repoPending=useRef(false);
 /** The server command is the authority when one is wired; the local mutation
  * remains the offline path. Mirrors SavedLoadoutsPanel, which has always done
  * this and is why the Character tab's quick switch worked when this did not. */
 const runLoadout=useCallback(async(local:()=>GameState,command:GameCommand)=>{
  try{
   if(onCommand)await onCommand(command);
   else await onChange(local());
   return true;
  }catch(error){
   setRepoError(gameErrorText(language,error,'That loadout change was not saved.'));
   return false;
  }
 },[onCommand,onChange,tx]);
 const repoLoad=useCallback(async()=>{
  if(!loadoutRepository||repoPending.current)return;
  const gen=repoEpoch.current;repoPending.current=true;
  try{const v=await loadoutRepository.refresh();if(repoEpoch.current===gen)setRepoView(v);}
  catch{/* an unavailable build service leaves the client preset usable */}
  finally{if(repoEpoch.current===gen)repoPending.current=false;}
 },[loadoutRepository]);
 useEffect(()=>{
  if(!loadoutRepository)return;
  repoEpoch.current++;repoPending.current=false;setRepoView(null);
  void repoLoad();
  return()=>{repoEpoch.current++;};
 },[loadoutRepository,repoLoad]);

 // Open on the loadout the character is actually fighting with, not always the
 // first tab. Only the first server view moves the selection; after that the
 // player's own choice of tab stands.
 const landedRef=useRef(false);
 useEffect(()=>{landedRef.current=false;},[character.id]);
 useEffect(()=>{
  if(landedRef.current||!repoView)return;
  landedRef.current=true;
  if(repoView.activeSlot!==null)setSelectedIndex(repoView.activeSlot);
 },[repoView]);

 const repoSlotCount=repoView?repoView.slots.filter(x=>x.allowed).length:0;
 // At least the two server build slots, so the stat tree and skills a player
 // edited under Stats and Skills always have a build tab to appear under here.
 const slots=Array.from({length:Math.max(capacity,presets.length,repoSlotCount,CHOICE_LOADOUT_SLOT_COUNT)},(_,i)=>presets[i]??null);
 const repoSlot=(selectedIndex===0||selectedIndex===1)?selectedIndex as LoadoutSlotV2:undefined;
 const repoSlotView=repoSlot!==undefined?repoView?.slots.find(x=>x.slot===repoSlot):undefined;
 const serverActive=repoView?.activeSlot!==null&&repoView?.activeSlot===repoSlot;
 /** The stat tree and skills of a build only reach the character sheet and the
  * combat engine while that build is the active one: the server reads the
  * selected slot alone. Say so here rather than let the numbers look applied. */
 const activationBlocker=repoSlot!==undefined?loadoutActivationBlockerV2(repoView,repoSlot):null;
 const activeLoadoutName=repoView?.activeSlot!==null&&repoView?.activeSlot!==undefined
  ?(presets[repoView.activeSlot]?.name??repoView.slots.find(x=>x.slot===repoView.activeSlot)?.name??loadoutLabel(repoView.activeSlot))
  :null;
 const treeEffects=repoSlotView?.tree?.effects??[];
 const content=skillsV2PreviewFor(character.classId);

 /** Server skill ids resolve to the authored name so the icon and its one-line
  * description match what the Skills screen shows. Unknown ids fall back to text. */
 const loadoutSkills=(repoSlotView?.skills?.activeSkills??[]).map(entry=>{
  const option=repoView?.skillOptions?.skills.find(s=>s.id===entry.skillId);
  const authored=option?content.skills.find(s=>s.name===option.label):undefined;
  const variantLabel=option?.variants.find(v=>v.id===entry.variantId)?.label;
  return {id:entry.skillId,name:contentText(language,option?.label??entry.skillId),variant:variantLabel&&contentText(language,variantLabel),
   description:authored&&contentText(language,authored.description),known:!!authored};
 });
 const activeSlotTotal=repoView?.skillOptions?.activeSlots??loadoutSkills.length;
 const talentPoints=Object.values(repoSlotView?.skills?.talentRanks??{}).reduce((sum,v)=>sum+v,0);

 // Stats and combat power for the *selected* build: that build's own gear
 // copies, companion, food, pet and blessings, not whatever the character
 // happens to be wearing and using.
 const previewState=useMemo(()=>characterLoadoutPreviewState(state,selected),[state,selected]);
 /** Sockets are read from the copies this build names. The worn-gear projection
  * requires equipped custody, which a build sitting in the Bank cannot satisfy. */
 const nativeGems=useMemo(()=>NATIVE_STAT_GEMS_ENABLED_V2
  ?projectSavedLoadoutNativeStatGemsV2(state,character.classId,previewState.character?.equipment??{},previewState.character?.equipmentInstanceIds)
  :undefined,[state,character.classId,previewState]);
 /** The server tree belongs to this slot, so it only applies to this slot's
  * numbers. A projection the client cannot read is skipped rather than guessed. */
 const confirmedTree=useMemo(()=>{
  if(!treeEffects.length)return undefined;
  try{
   const record=treeReceiptRawEffectsV2(treeEffects);
   effectiveStats(previewState,record,undefined,nativeGems);
   return record as Readonly<Record<string,number>>;
  }catch{return undefined;}
 },[treeEffects,previewState,nativeGems]);
 const stats=useMemo(()=>{try{return effectiveStats(previewState,confirmedTree,undefined,nativeGems)}catch{return effectiveStats({...previewState,character:{...previewState.character!,equipment:{}}},undefined,undefined,nativeGems)}},[previewState,confirmedTree,nativeGems]);
 const power=useMemo(()=>{try{return combatPowerRating(previewState,confirmedTree,nativeGems)}catch{return combatPowerRating({...previewState,character:{...previewState.character!,equipment:{}}},undefined,nativeGems)}},[previewState,confirmedTree,nativeGems]);

 const abilityPowerValue=displayAbilityPowerV2(stats);
 const armorPercent=stats.armor+stats.tenacity;
 const statTiles=[
  {label:'Attack',value:num(stats.attack),domain:'combat' as const},
  {label:'Max HP',value:num(stats.hp),domain:'companions' as const},
  {label:'Armor',value:num(stats.defense),domain:'dungeons' as const},
  {label:'Ability Power',value:abilityPowerValue,domain:'quests' as const},
 ];
 /** Grouped so the numbers read as three short lists rather than one long one.
  * Each row carries its stat's own icon and identity colour, so a stat looks the
  * same here as everywhere else in the game. */
 const detailGroups:{title:string;rows:{kind:StatIconKind;label:string;value:string}[]}[]=[
  // The simplified 2.0 vocabulary, as equipment-v2-sets.ts defines it: Power and
  // Potency fold into Ability Power, Haste and Evasion into Speed, Tenacity and
  // Defense into Armor. The retired names here contradicted every set bonus and
  // the character sheet, which already speak the merged set. Armor and Speed each
  // read as one row, but the two numbers behind them are not added: mitigation is
  // flat and its set bonus a percentage, and dodge is not attack speed. The
  // character sheet shows both figures side by side, so this does too.
  {title:'Offense',rows:[
   {kind:'attack',label:'Attack',value:num(stats.attack)},
   {kind:'potency',label:'Ability Power',value:abilityPowerValue},
   {kind:'penetration',label:'Penetration',value:displayPercent(stats.penetration)},
  ]},
  {title:'Survival',rows:[
   {kind:'health',label:'Max HP',value:num(stats.hp)},
   {kind:'armor',label:'Armor',value:num(stats.defense)+(armorPercent>0?' · +'+displayPercent(armorPercent):'')},
   {kind:'ward',label:'Ward',value:displayPercent(stats.ward)},
   ...(stats.potency>0?[{kind:'currentHealth' as const,label:'Recovery bonus',value:displayPercent(stats.potency)}]:[]),
  ]},
  {title:'Precision',rows:[
   {kind:'critChance',label:'Crit Rate',value:displayPercent(stats.critChance)},
   {kind:'critDamage',label:'Crit Damage',value:displayPercent(stats.critMultiplier)},
   {kind:'accuracy',label:'Accuracy',value:displayPercent(stats.accuracy)},
   {kind:'haste',label:'Speed',value:displayPercent(stats.haste)+' · '+textB(language,'{value} dodge',{value:displayPercent(stats.evasion)})},
  ]},
 ];

 /** Colour each tile by the rolled rarity of the copy this loadout saved, not
  * by the base item definition. A preset stores the instance id beside the item
  * id, and the rolled rarity lives on the instance; reading the definition made
  * every tile the same colour — uncommon green for most launch gear — while the
  * character sheet, which reads the instance, showed the real one. */
 const equippedSlots=EQUIPMENT_SLOT_ORDER.map(slot=>{
  const id=(selected?.equipment as Record<string,string|undefined>|undefined)?.[slot];
  const instanceId=(selected?.equipmentInstanceIds as Record<string,string|undefined>|undefined)?.[slot];
  let def=null,rarity=null,tier:number|undefined;
  if(id){try{def=itemDef(id);rarity=craftedGearStackRarity(state,{itemId:id,instanceId});tier=def.equipmentTier;}catch{/* unknown id shows as empty */}}
  return {slot,itemId:id,label:EQUIPMENT_SLOT_LABELS[slot],def,rarity,tier};
 });
 const filledCount=equippedSlots.filter(e=>e.def).length;
 const guidance=GEAR_GUIDANCE_V2[character.classId];
 // An empty saved companion slot means none; only an unsaved slot previews the current companion.
 const companionId=selected?selected.companionId:character.equippedCombatCompanionId;
 const loadoutCompanion=COMBAT_COMPANIONS.find(c=>c.id===companionId);
 const faithSelections=selected?.faithSelections;
 const pets=useMemo(()=>collectibleJournal(state).filter(row=>row.kind==='pet'),[state]);
 // Legacy presets without a pet field retain the current pet; explicit null means none.
 const petId=selected?.petId===undefined?character.selectedCosmeticPetId:selected.petId;
 const loadoutPet=pets.find(row=>row.id===petId);
 const level=faithLevel(state);
 /** One list for the editable per-loadout selections below the build's gear. */
 const bondRows:{key:string;kind:'companion'|'pet'|'faith';group?:string;label:string;name:string;info?:string;art?:ImageSourcePropType}[]=[
  {key:'companion',kind:'companion',label:tx('Companion'),name:loadoutCompanion?.name??tx('None'),
   art:companionId?companionArtSource(companionId):undefined,
   info:loadoutCompanion?tx('Lv {level}',{level:state.account.combatCompanionProgress?.[loadoutCompanion.id]?.level??1}):undefined},
  {key:'pet',kind:'pet',label:tx('Pet'),name:loadoutPet?.name??tx('None'),art:petId?petArtSource(petId):undefined},
  ...FAITH_BLESSING_GROUPS.map(group=>{
   const id=faithSelections?.[group.id as keyof typeof faithSelections];
   const blessing=id?FAITH_BLESSINGS.find(b=>b.id===id):undefined;
   return {key:'faith:'+group.id,kind:'faith' as const,group:group.id,label:tx('{group} blessing',{group:tx(group.label)}),
    name:contentText(language,blessing?.name)||tx('None'),info:blessing?gl(faithBlessingEffectLabel(blessing)):undefined};
  }),
 ];

 const storedName=selected?.name??repoSlotView?.name??`Loadout ${selectedIndex+1}`;
 const loadoutName=selected?.name??repoSlotView?.name??loadoutLabel(selectedIndex);

 /** Only what the account actually owns is offered; a blessing above the current
  * faith level is shown but not selectable, so the ladder stays visible. */
 const pickerOptions=useMemo<{id:string|null;name:string;info?:string;locked?:boolean;art?:ImageSourcePropType}[]>(()=>{
  if(!picker)return [];
  if(picker.kind==='companion'){
   const owned=new Set(state.account.unlockedCombatCompanionIds??[]);
   return [{id:null,name:tx('None')},...COMBAT_COMPANIONS.filter(c=>owned.has(c.id)).map(c=>{
    const role=c.role.charAt(0).toUpperCase()+c.role.slice(1);
    return {id:c.id as string|null,name:contentText(language,c.name),info:tx('Lv {level}',{level:state.account.combatCompanionProgress?.[c.id]?.level??1})+' · '+tx(role),art:companionArtSource(c.id)};
   })];
  }
  if(picker.kind==='pet')
   return [{id:null,name:tx('None')},...pets.filter(p=>p.owned).map(p=>({id:p.id as string|null,name:contentText(language,p.name),info:'+'+(p.activeBps/100).toFixed(1)+'% '+companionLabel(language,COLLECTIBLE_TARGET_LABELS[p.target]),art:petArtSource(p.id)}))];
  return [{id:null,name:tx('None')},...FAITH_BLESSINGS.filter(b=>faithBlessingGroup(b)===picker.group).map(b=>
   ({id:b.id as string|null,name:contentText(language,b.name),
     info:gl(faithBlessingEffectLabel(b))+(b.level>level?' · '+tx('Faith Lv {level}',{level:b.level}):''),
     locked:b.level>level}))];
 },[picker,pets,level,state.account,language,tx,gl]);

 const chooseSelection=useCallback(async(value:string|null)=>{
  if(!selected||!picker)return;
  try{
   if(picker.kind==='companion')await runLoadout(()=>setCharacterLoadoutCompanion(state,selected.id,value??undefined),
    {type:'loadout_selection',args:{id:selected.id,kind:'companion',value}});
   else if(picker.kind==='pet')await runLoadout(()=>setCharacterLoadoutPet(state,selected.id,value),
    {type:'loadout_selection',args:{id:selected.id,kind:'pet',value}});
   else if(picker.group)await runLoadout(()=>setCharacterLoadoutFaith(state,selected.id,picker.group!,value),
    {type:'loadout_selection',args:{id:selected.id,kind:'faith',group:picker.group,value}});
  }catch(e){setRepoError(gameErrorText(language,e,'Could not save that selection.'));}
  setPicker(null);
 },[selected,picker,state,runLoadout,tx]);

 const handleSave=useCallback(async(index:number)=>{
  const name=presets[index]?.name??`Loadout ${index+1}`;
  // loadout_save stores the current pet and blessings alongside gear and food,
  // which the local-only call here used to drop.
  await runLoadout(()=>saveCharacterLoadout(state,index,name),{type:'loadout_save',args:{index,name}});
 },[state,presets,runLoadout]);
 /** Overwrite this slot's gear, food, pet, blessings and companion with what the
  * character is wearing right now. The same loadout_save the empty-slot card
  * uses: building a loadout by equipping what you want and then capturing it is
  * far less work than filling ten slots by hand, and a saved slot had no way to
  * be brought up to date at all. The stat tree and skills live on the server
  * build and are deliberately untouched. */
 const handleCaptureConfirm=useCallback(async()=>{
  setDialog(null);
  await handleSave(selectedIndex);
 },[handleSave,selectedIndex]);
 const handleRenameStart=useCallback(()=>{
  setRenameValue(storedName);setDialog('rename');setMenuOpen(false);
 },[storedName]);
 const handleRenameConfirm=useCallback(async()=>{
  if(selected&&renameValue.trim())await runLoadout(()=>renameCharacterLoadout(state,selected.id,renameValue.trim()),
   {type:'loadout_rename',args:{id:selected.id,name:renameValue.trim()}});
  setDialog(null);
 },[selected,renameValue,state,runLoadout]);
 const handleResetConfirm=useCallback(async()=>{
  if(selected)await runLoadout(()=>deleteCharacterLoadout(state,selected.id),{type:'loadout_delete',args:{id:selected.id}});
  setDialog(null);
 },[selected,state,runLoadout]);
 /** Equipping dresses the character in the whole build and activates the server
  * build, so the combat engine uses this slot's stat tree and skills. An item the
  * build names but no copy can supply is reported rather than refused: that slot
  * keeps what is on it and the rest of the build is still applied. */
 const handleEquip=useCallback(async()=>{
  if(repoBusy)return;
  setMenuOpen(false);setRepoBusy(true);setRepoError('');
  const gen=repoEpoch.current;
  try{
   if(selected){
    // The report is a pure projection of the same apply, so the missing-copy
    // note is still shown when the server performs the change.
    const report=applyCharacterLoadoutFullWithReport(state,selected.id);
    if(!await runLoadout(()=>report.state,{type:'loadout_apply',args:{id:selected.id}}))return;
    if(report.skipped.length)setRepoError(tx('Not available, so left as it is: {items}',
     {items:report.skipped.map(id=>{try{return localizedItemName(language,itemDef(id).id)}catch{return id}}).join(', ')}));
   }
   if(loadoutRepository&&repoView&&repoSlot!==undefined){
    const v=await loadoutRepository.execute({action:'activate',slot:repoSlot,expectedRevision:repoView.revision});
    if(repoEpoch.current===gen)setRepoView(v);
   }
  }catch(e){if(repoEpoch.current===gen)setRepoError(gameErrorText(language,e,'Could not equip this build.'));}
  finally{if(repoEpoch.current===gen)setRepoBusy(false);}
 },[loadoutRepository,repoView,repoSlot,repoBusy,selected,state,runLoadout,tx]);
 const toggleMode=useCallback(async(category:ActivityLoadoutCategory)=>{
  if(!selected)return;
  const bound=bindings.find(b=>b.category===category);
  if(bound&&bound.slotIndex===selectedIndex)
   await runLoadout(()=>clearActivityLoadoutBinding(state,category),{type:'loadout_unbind',args:{category}});
  else await runLoadout(()=>setActivityLoadoutBinding(state,category,selectedIndex),{type:'loadout_bind',args:{category,slotIndex:selectedIndex}});
 },[selected,bindings,selectedIndex,state,runLoadout]);
 useEffect(()=>{setMenuOpen(false);setRepoError('');},[selectedIndex]);

 const sectionHead=(title:string,icon:React.ReactNode,action?:{label:string;onPress:()=>void},count?:string)=>
  <View style={s.sectionTitle}>
   <View style={s.sectionHeading}>{icon}<Text style={s.sectionHeadingText}>{title}</Text>
    {count?<Text style={s.count}>{count}</Text>:null}</View>
   {action?<Pressable accessibilityRole="button" onPress={action.onPress} style={s.textBtn}>
    <Text style={s.textBtnLabel}>{action.label} ›</Text></Pressable>:null}
  </View>;

 return <View style={s.screen}>
  <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.header}>
    <Pressable accessibilityRole="button" accessibilityLabel={profileText(language,'Back')} onPress={onClose} style={s.back}>
     <Text style={s.backText}>‹</Text></Pressable>
    <View style={s.flex}>
     <Text style={s.title}>{tx('Loadouts')}</Text>
     <Text style={s.sub}>{tx('Manage your combat builds.')}</Text>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={tx('How loadouts work')} onPress={()=>setDialog('help')} style={s.back}>
     <Text style={s.backText}>i</Text></Pressable>
   </View>

   {/* Build switcher */}
   <View style={s.switcher} accessibilityRole="tablist">
    {slots.map((preset,index)=>{
     const on=index===selectedIndex;
     const name=preset?.name??repoView?.slots.find(x=>x.slot===index)?.name??loadoutLabel(index);
     const isActive=repoView?.activeSlot===index;
     const locked=repoView?.slots.find(x=>x.slot===index)?.allowed===false;
     return <Pressable key={index} accessibilityRole="tab"
      accessibilityState={{selected:on,disabled:locked}} disabled={locked}
      accessibilityLabel={tx(isActive?'Loadout {number}: {name}, equipped':'Loadout {number}: {name}',{number:index+1,name})}
      onPress={()=>setSelectedIndex(index)} style={[s.loadoutTab,on&&s.loadoutTabOn,locked&&s.loadoutTabLocked]}>
      <View style={s.tabTop}>
       <Text style={s.tabIndex}>{'0'+String(index+1)}</Text>
       {isActive?<Text style={s.activeDot}>{tx('● Active')}</Text>:locked?<Text style={s.tabIndex}>{tx('Locked')}</Text>:null}
      </View>
      <Text numberOfLines={1} style={[s.tabName,on&&s.tabNameOn]}>{name}</Text>
     </Pressable>;
    })}
   </View>

   {/* Hero */}
   <Panel style={s.hero}>
    <View style={s.heroMain}>
     <View style={s.crest}><LineworkIcon name="training" size={30} tint={gameplayAccentV2(C,'quests')}/></View>
     <View style={s.flex}>
      <Text style={s.eyebrow}>{tx('COMBAT LOADOUT')}</Text>
      <Text numberOfLines={1} style={s.heroName}>{loadoutName}</Text>
      <Text style={s.heroSub}>{tx('Lv {level}',{level:character.level})} · {CLASS_LABELS[character.classId]}</Text>
     </View>
     <Pressable accessibilityRole="button" accessibilityLabel={tx('Loadout options')}
      accessibilityState={{expanded:menuOpen}} onPress={()=>setMenuOpen(v=>!v)} style={s.more}>
      <Text style={s.moreText}>⋯</Text></Pressable>
    </View>
    <View style={s.heroFoot}>
     <View style={s.cp}>
      {/* A derived score, not a flat stat: it carries no display multiplier,
          and the character screen prints the same raw total. A slot with no
          gear saved holds no build to score: the worn character's rating
          belongs to whatever IS worn, and is not printed here as if it were
          this build's. */}
      {unsavedSlot
       ?<Text style={s.cpEmpty}>{tx('No gear saved')}</Text>
       :<Text style={s.cpValue}>{Math.round(power.total).toLocaleString('en-US')}</Text>}
      <Text style={s.cpLabel}>{tx('Combat Power')}</Text>
     </View>
     {serverActive
      ?<Text style={s.badge}>{tx('✓ Equipped')}</Text>
      :selected||repoSlotView?.activationAllowed
       ?<Pressable accessibilityRole="button" disabled={repoBusy} onPress={handleEquip} style={[s.equip,repoBusy&&s.equipBusy]}>
         <Text style={s.equipText}>{tx(repoBusy?'Equipping…':'Equip loadout ›')}</Text></Pressable>
       :<Text style={s.notReady}>{tx('Not equipped')}</Text>}
    </View>
    {!serverActive&&activationBlocker
     ?<Text accessibilityRole="alert" style={s.notice}>{tx(activationBlocker)}</Text>
     :null}
    {repoError?<Text style={s.error}>{repoError}</Text>:null}
    {menuOpen?<View style={s.menu}>
     <Pressable onPress={handleRenameStart} style={s.menuItem}><Text style={s.menuText}>{tx('Rename loadout')}</Text></Pressable>
     <Pressable onPress={()=>{setMenuOpen(false);setDialog('capture');}} style={s.menuItem}><Text style={s.menuText}>{tx('Save worn gear here')}</Text></Pressable>
     <Pressable onPress={()=>{setMenuOpen(false);setDialog('mapping');}} style={s.menuItem}><Text style={s.menuText}>{tx('Activity mapping')}</Text></Pressable>
     <Pressable onPress={()=>{setMenuOpen(false);setDialog('reset');}} style={s.menuItem}><Text style={[s.menuText,s.danger]}>{tx('Reset Stats & Skills')}</Text></Pressable>
    </View>:null}
   </Panel>

   {/* Stats */}
   <View style={s.section}>
    {sectionHead(tx('Stats'),<LineworkIcon name="character" size={16} tint={gameplayAccentV2(C,'quests')}/>,
      unsavedSlot?undefined:{label:tx('View all'),onPress:()=>setDialog('stats')})}
    {unsavedSlot
     ?<Panel style={s.flatPanel}>
       <Text style={s.emptyTitle}>{tx('This build has no gear saved')}</Text>
       <Text style={s.emptyBody}>{tx('Save worn gear here, from the ⋯ menu, to give it equipment and see its own stats and Combat Power.')}</Text>
      </Panel>
     :<><View style={s.statGrid}>{statTiles.map(tile=>
       <View key={tile.label} style={s.statTile}>
        <Text style={[s.statValue,{color:gameplayAccentV2(C,tile.domain)}]} numberOfLines={1}>{tile.value}</Text>
        <Text style={s.statLabel}>{tx(tile.label)}</Text>
       </View>)}</View>
      {confirmedTree?null:<Text style={s.footnote}>{tx('Stat tree bonuses for this build are listed below.')}</Text>}</>}
   </View>

   {/* Equipment */}
   <View style={s.section}>
    {sectionHead(tx('Equipment'),<LineworkIcon name="inventory" size={16} tint={gameplayAccentV2(C,'quests')}/>,
      onEditGear?{label:tx('Manage'),onPress:onEditGear}:undefined)}
    <Panel style={s.flatPanel}>
     <View style={s.gearGrid}>{equippedSlots.map(entry=>
      <View key={entry.slot} style={s.gearSlot}>
       <View style={[s.gearTile,{borderColor:entry.rarity?GEAR_RARITIES.find(r=>r.id===entry.rarity)?.color??C.lineStrong:C.line},!entry.def&&s.gearTileEmpty]}>
        {entry.def
         ?<EquipmentArtwork item={entry.def} rarity={entry.rarity??undefined} size={38} framed={false}/>
         :<Text style={s.gearEmptyMark}>—</Text>}
        {entry.tier?<Text style={s.tier}>T{entry.tier}</Text>:null}
       </View>
       <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={s.gearSlotName}>{profileText(language,entry.label)}</Text>
      </View>)}</View>
     <View style={s.gearFooter}>
      <Text numberOfLines={1} style={s.gearSet}>{tx(guidance.weapon)} · {guidance.stats.split(' · ').map(stat=>tx(stat)).join(' · ')}</Text>
      <Text style={s.muted}>{tx('{filled}/{total} equipped',{filled:filledCount,total:EQUIPMENT_SLOT_ORDER.length})}</Text>
     </View>
     {unsavedSlot?<Text style={s.footnote}>{tx("No gear is saved here, so this build has no stats of its own. Equipping it keeps what you are wearing and applies only this build's Stat Tree and Skills.")}</Text>:null}
    </Panel>
    <Text style={s.footnote}>{tx('Role-set families: {sets}. Suggestions, not mandatory builds. Actual gear eligibility and owned item instances are checked by the server. Existing items are never rerolled here.',{sets:guidance.sets.split(' · ').map(name=>contentText(language,name)).join(' · ')})}</Text>
   </View>

   {/* Active skills */}
   <View style={s.section}>
    {sectionHead(tx('Active skills'),<LineworkIcon name="skills" size={16} tint={gameplayAccentV2(C,'quests')}/>,
      {label:tx('Edit'),onPress:()=>onEditSkills(repoSlot)},loadoutSkills.length+' / '+activeSlotTotal)}
    {loadoutSkills.length
     ?<View style={s.skillGrid}>{loadoutSkills.map((skill,i)=>
       <View key={skill.id} style={s.skillCard}>
        <Text style={s.skillNum}>{'0'+String(i+1)}</Text>
        <View style={s.skillGlyph}>
         {skill.known
          ?<SkillIconV2 classId={character.classId} name={skill.name} variant={skill.variant} size={30}/>
          :<Text style={s.skillFallbackText}>{skill.name.slice(0,2).toUpperCase()}</Text>}
        </View>
        <Text numberOfLines={2} style={s.skillName}>{battleText(language,skill.name)}</Text>
        {skill.variant?<Text numberOfLines={1} style={s.skillRole}>{skill.variant}</Text>:null}
       </View>)}</View>
     :<Panel style={s.flatPanel}><Text style={s.cardValue}>{tx('No skills chosen for this build yet.')}</Text>
       <GameButton title={tx('Choose skills')} tone="secondary" compact onPress={()=>onEditSkills(repoSlot)}/></Panel>}
   </View>

   {/* Stat tree */}
   <View style={s.section}>
    {sectionHead(tx('Stat tree'),<LineworkIcon name="world" size={16} tint={gameplayAccentV2(C,'quests')}/>,
      {label:tx('Edit'),onPress:()=>onEditStats(repoSlot)},
      repoSlotView?.tree?tx('{count} left',{count:repoSlotView.tree.pointsAvailable}):undefined)}
    <Panel style={s.flatPanel}>
     {treeEffects.length
      ?<View style={s.chipGrid}>{treeEffects.slice(0,9).map(effect=>
        <View key={effect.stat} style={s.chip}>
         <Text numberOfLines={1} style={s.chipLabel}>{tx(effect.label)}</Text>
         <Text style={[s.chipValue,{color:effect.value<0?C.bad:C.good}]}>
          {(effect.value>0?'+':'')+String(Math.round(effect.value*100)/100)+(effect.unit==='flat'?'':'%')}</Text>
        </View>)}</View>
      :<Text style={s.cardValue}>{tx('No stat points assigned to this build yet.')}</Text>}
     {treeEffects.length&&!serverActive
      ?<Text accessibilityRole="alert" style={s.notice}>
        {tx("These bonuses are not live. Only the equipped loadout's stat tree counts towards your character stats")}{activeLoadoutName?tx(', and {name} is equipped',{name:activeLoadoutName}):''}.{' '+tx(activationBlocker??'Equip this loadout to use them.')}</Text>
      :null}
     {talentPoints?<Text style={s.footnote}>{tx('{count} talent points invested.',{count:talentPoints})}</Text>:null}
    </Panel>
   </View>

   {/* Allies & Faith */}
   <View style={s.section}>
    {sectionHead(tx('Allies & Faith'),<LineworkIcon name="companions" size={16} tint={gameplayAccentV2(C,'quests')}/>)}
    <Panel style={s.flatPanel}>
     {bondRows.map((row,i)=><Pressable key={row.key} accessibilityRole="button"
      accessibilityLabel={tx('{label}: {name}. Change.',{label:row.label,name:contentText(language,row.name)})}
      disabled={!selected}
      onPress={()=>setPicker({kind:row.kind,group:row.group,label:row.label})}
      style={({pressed})=>[s.bondRow,i>0&&s.bondRowDivided,pressed&&{opacity:.74},!selected&&{opacity:.5}]}>
      <View style={s.bondIcon}>
       {row.art?<Image source={row.art} resizeMode="contain" style={s.bondArt} accessible={false}/>
        :<LineworkIcon name={row.kind==='faith'?'sanctuary':'companions'} size={22}
         tint={gameplayAccentV2(C,row.kind==='faith'?'magic':'companions')}/>}
      </View>
      <View style={s.flex}><Text style={s.bondKind}>{row.label}</Text>
       <Text numberOfLines={1} style={s.bondName}>{contentText(language,row.name)}</Text></View>
      {row.info?<Text style={s.bondInfo}>{row.info}</Text>:null}
      <Text style={s.chevron}>›</Text>
     </Pressable>)}
    </Panel>
    {selected?<Text style={s.footnote}>{tx('Saved with this loadout. Equipping the loadout applies them.')}</Text>:null}
   </View>

   {/* Used for */}
   {selected?<View style={s.section}>
    {sectionHead(tx('Used for'),<LineworkIcon name="events" size={16} tint={gameplayAccentV2(C,'quests')}/>,undefined,tx('Multiple allowed'))}
    <Panel style={s.flatPanel}>
     {modes.map(cat=>{
      const bound=bindings.find(b=>b.category===cat);
      const on=bound?.slotIndex===selectedIndex;
      const boundName=bound?presets[bound.slotIndex]?.name??loadoutLabel(bound.slotIndex):undefined;
      return <View key={cat} style={s.assignRow}>
       <Text style={s.assignLabel}>{tx(MODE_LABELS[cat])}</Text>
       <Pressable accessibilityRole="button" accessibilityState={{selected:on}}
        onPress={()=>toggleMode(cat)} style={[s.assignBtn,on&&s.assignBtnOn]}>
        <Text style={[s.assignBtnText,on&&s.assignBtnTextOn]}>{on?'✓ '+loadoutName:boundName??tx('Assign')}</Text>
       </Pressable>
      </View>;
     })}
    </Panel>
   </View>:null}

   {!selected?<Panel style={s.flatPanel}>
    <Text style={s.cardValue}>{tx('Save your current equipment, food and companion into this slot to finish the build.')}</Text>
    <GameButton title={tx('Save current build')} onPress={()=>handleSave(selectedIndex)}/>
   </Panel>:null}

   <View style={s.usage}>
    <Text style={s.usageMark}>✓</Text>
    <View style={s.flex}>
     <Text style={s.usageTitle}>{tx(serverActive?'Equipped combat loadout':'Saved combat loadout')}</Text>
     <Text style={s.usageText}>{tx(serverActive?'Used when starting combat activities.':'Equip this loadout to use it in combat.')}</Text>
    </View>
   </View>
  </ScrollView>

  <Modal transparent visible={dialog==='rename'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>{tx('Rename loadout')}</Text>
    <Text style={s.dialogSub}>{tx('Give this loadout a name that is easy to recognize.')}</Text>
    <TextInput style={s.input} value={renameValue} onChangeText={setRenameValue} maxLength={24} autoFocus selectTextOnFocus/>
    <View style={s.dialogRow}>
     <View style={s.flex}><GameButton title={tx('Cancel')} tone="secondary" onPress={()=>setDialog(null)}/></View>
     <View style={s.flex}><GameButton title={tx('Save name')} onPress={handleRenameConfirm}/></View>
    </View>
   </View></View>
  </Modal>

  <Modal transparent visible={dialog==='capture'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>{tx('Save worn gear to {name}?',{name:loadoutName})}</Text>
    <Text style={s.dialogSub}>{filledCount>0
     ?tx(filledCount===1?'This replaces the {saved} item saved here with the {worn} you are wearing now, along with your food, pet, blessings and companion. Its stat tree and skills stay as they are.'
       :'This replaces the {saved} items saved here with the {worn} you are wearing now, along with your food, pet, blessings and companion. Its stat tree and skills stay as they are.',
      {saved:filledCount,worn:character.equipment?Object.values(character.equipment).filter(Boolean).length:0})
     :tx('This stores the equipment you are wearing now, along with your food, pet, blessings and companion. Its stat tree and skills stay as they are.')}</Text>
    <View style={s.dialogRow}>
     <View style={s.flex}><GameButton title={tx('Cancel')} tone="secondary" onPress={()=>setDialog(null)}/></View>
     <View style={s.flex}><GameButton title={tx('Save worn gear')} onPress={handleCaptureConfirm}/></View>
    </View>
   </View></View>
  </Modal>

  <Modal transparent visible={dialog==='reset'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>{tx('Reset {name}?',{name:loadoutName})}</Text>
    <Text style={s.dialogSub}>{tx('This clears its stat tree and skill choices. Equipment and activity assignments stay.')}</Text>
    <View style={s.dialogRow}>
     <View style={s.flex}><GameButton title={tx('Cancel')} tone="secondary" onPress={()=>setDialog(null)}/></View>
     <View style={s.flex}><GameButton title={tx('Reset')} onPress={handleResetConfirm}/></View>
    </View>
   </View></View>
  </Modal>

  <Modal transparent visible={dialog==='mapping'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>{tx('Activity mapping')}</Text>
    <Text style={s.dialogSub}>{tx('The equipped build is used for combat activities. Viewing another build does not equip it.')}</Text>
    {modes.map(cat=>{
     const bound=bindings.find(b=>b.category===cat);
     return <View key={cat} style={s.statLine}>
      <Text style={s.assignLabel}>{tx(MODE_LABELS[cat])}</Text>
      <Text style={s.statLineValue}>{bound?presets[bound.slotIndex]?.name??loadoutLabel(bound.slotIndex):tx('Not assigned')}</Text>
     </View>;
    })}
    <GameButton title={tx('Done')} onPress={()=>setDialog(null)}/>
   </View></View>
  </Modal>

  <Modal transparent visible={dialog==='stats'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>{tx('Combat stats')}</Text>
    <Text style={s.dialogSub}>{unsavedSlot
     ?tx('No gear is saved in {name}, so it has no stats of its own yet.',{name:loadoutName})
     :tx('The combined stats for {name}.',{name:loadoutName})}</Text>
    {/* All twelve stats deserve the room; 260pt showed seven and hid the rest
        behind a scroll with no hint there was more. */}
    <ScrollView style={{maxHeight:Math.round(windowHeight*0.56)}} contentContainerStyle={{paddingBottom:4}} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     {(unsavedSlot?[]:detailGroups).map(group=><View key={group.title} style={s.statGroup}>
      <Text style={s.statGroupTitle}>{tx(group.title).toLocaleUpperCase(language)}</Text>
      {group.rows.map(row=><View key={row.label} style={s.statLine}>
       <StatIcon kind={row.kind} size={18}/>
       <Text style={[s.assignLabel,{flex:1}]}>{tx(row.label)}</Text>
       <Text style={[s.statLineValue,{color:statIdentityColor(C,row.kind)}]}>{row.value}</Text>
      </View>)}
     </View>)}
    </ScrollView>
    <GameButton title={tx('Close')} onPress={()=>setDialog(null)}/>
   </View></View>
  </Modal>

  <Modal transparent visible={picker!==null} animationType="fade" onRequestClose={()=>setPicker(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>{picker?.label??''}</Text>
    <Text style={s.dialogSub}>{tx('Assigned to {name}.',{name:loadoutName})}</Text>
    <ScrollView style={s.dialogScroll} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     {pickerOptions.map(option=>{
      const on=picker?.kind==='companion'?(selected?.companionId??null)===option.id
       :picker?.kind==='pet'?(selected?.petId??null)===option.id
       :(faithSelections?.[picker?.group as keyof typeof faithSelections]??null)===option.id;
      return <Pressable key={option.id??'none'} accessibilityRole="radio"
       accessibilityState={{selected:on,disabled:option.locked}} disabled={option.locked}
       accessibilityLabel={option.name+(option.info?', '+option.info:'')}
       onPress={()=>void chooseSelection(option.id)}
       style={({pressed})=>[s.option,on&&s.optionOn,option.locked&&{opacity:.45},pressed&&!option.locked&&{opacity:.74}]}>
       {option.art?<Image source={option.art} style={{width:36,height:36,borderRadius:6,marginRight:8}}/>:null}
       <View style={s.flex}><Text style={[s.bondName,on&&{color:gameplayAccentV2(C,'quests')}]}>{option.name}</Text>
        {option.info?<Text style={s.bondKind}>{option.info}</Text>:null}</View>
       {on?<Text style={s.badge}>✓</Text>:null}
      </Pressable>;
     })}
     {pickerOptions.length<=1?<Text style={s.cardValue}>{tx('Nothing available to assign yet.')}</Text>:null}
    </ScrollView>
    <GameButton title={tx('Close')} tone="secondary" onPress={()=>setPicker(null)}/>
   </View></View>
  </Modal>

  <Modal transparent visible={dialog==='help'} animationType="fade" onRequestClose={()=>setDialog(null)}>
   <View style={s.overlay}><View style={s.dialog}>
    <Text style={s.dialogTitle}>{tx('About loadouts')}</Text>
    <Text style={s.dialogSub}>{tx('Tap a build at the top to view or edit it. Equip loadout makes that build active for combat, so its stat tree and skills are the ones the combat engine uses.')}</Text>
    <Text style={s.dialogSub}>{tx('Each build has its own stat tree and skills. Equipment, food, companion and faith are saved with the loadout slot.')}</Text>
    <GameButton title={tx('Understood')} onPress={()=>setDialog(null)}/>
   </View></View>
  </Modal>
 </View>;
}

function makeStyles(C:ThemeColors){
 const gold=gameplayAccentV2(C,'quests'),teal=gameplayAccentV2(C,'companions');
 return StyleSheet.create({
  screen:{flex:1,backgroundColor:C.bg},
  root:{padding:spacing.md,paddingBottom:60,gap:spacing.md,maxWidth:720,width:'100%',alignSelf:'center'},
  flex:{flex:1,minWidth:0},
  header:{flexDirection:'row',alignItems:'center',gap:10},
  back:{minWidth:37,minHeight:44,borderWidth:1,borderColor:C.lineStrong,borderRadius:9,backgroundColor:C.panel,alignItems:'center',justifyContent:'center'},
  backText:{...typography.title,color:gold},
  title:{fontSize:26,fontWeight:'500',color:C.text,lineHeight:29},
  sub:{fontSize:11,color:C.muted,lineHeight:16},

  switcher:{flexDirection:'row',gap:6},
  loadoutTab:{flex:1,minWidth:0,minHeight:60,gap:4,padding:8,borderWidth:1,borderColor:C.lineStrong,borderRadius:9,backgroundColor:C.panel,justifyContent:'space-between'},
  loadoutTabOn:{borderColor:gold,backgroundColor:C.selection},
  loadoutTabLocked:{opacity:.5},
  tabTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:3},
  tabIndex:{fontSize:10,color:C.muted},
  activeDot:{fontSize:9,color:teal,fontWeight:'700'},
  tabName:{...typography.caption,fontWeight:'700',color:C.text},
  tabNameOn:{color:gold},

  hero:{gap:spacing.sm},
  heroMain:{flexDirection:'row',alignItems:'center',gap:11},
  crest:{width:57,height:57,borderRadius:12,borderWidth:1,borderColor:gold,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
  eyebrow:{fontSize:10,letterSpacing:1.2,color:gold,fontWeight:'800'},
  heroName:{fontSize:21,fontWeight:'600',color:C.text,marginVertical:2},
  heroSub:{fontSize:11,color:C.muted},
  more:{width:32,height:33,borderWidth:1,borderColor:C.lineStrong,borderRadius:7,alignItems:'center',justifyContent:'center',alignSelf:'flex-start'},
  moreText:{fontSize:17,color:gold,lineHeight:19},
  heroFoot:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,borderTopWidth:1,borderTopColor:C.line,paddingTop:10},
  cp:{flexDirection:'row',alignItems:'baseline',gap:7,flexShrink:1},
  cpValue:{fontSize:20,fontWeight:'800',color:C.text},
  cpEmpty:{fontSize:15,fontWeight:'700',color:C.muted},
  emptyTitle:{fontSize:13,fontWeight:'700',color:C.text},
  emptyBody:{fontSize:11,color:C.muted,lineHeight:16,marginTop:4},
  cpLabel:{fontSize:11,color:C.muted},
  badge:{fontSize:10,color:teal,fontWeight:'700'},
  equip:{borderWidth:1,borderColor:gold,borderRadius:6,backgroundColor:C.selection,paddingVertical:7,paddingHorizontal:10,minHeight:44,justifyContent:'center'},
  equipBusy:{opacity:.6},
  equipText:{fontSize:11,fontWeight:'800',color:gold},
  error:{fontSize:11,color:C.warning,lineHeight:16},
  notReady:{fontSize:10,color:C.muted,fontWeight:'700'},
  notice:{fontSize:11,color:C.warning,lineHeight:16,marginTop:6},
  menu:{borderWidth:1,borderColor:gold,borderRadius:10,backgroundColor:C.panel2,padding:4},
  menuItem:{padding:11,borderRadius:6,minHeight:44,justifyContent:'center'},
  menuText:{fontSize:12,color:C.text},
  danger:{color:C.bad},

  section:{gap:8},
  sectionTitle:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
  sectionHeading:{flexDirection:'row',alignItems:'center',gap:7,flexShrink:1},
  sectionHeadingText:{fontSize:17,fontWeight:'600',color:C.text},
  count:{fontSize:11,color:C.muted},
  textBtn:{minHeight:44,justifyContent:'center',paddingLeft:8},
  textBtnLabel:{fontSize:11,color:teal},
  flatPanel:{gap:spacing.sm},
  muted:{fontSize:11,color:C.muted},
  cardValue:{fontSize:11,color:C.muted,lineHeight:17},
  footnote:{fontSize:10,color:C.muted,lineHeight:15},

  statGrid:{flexDirection:'row',gap:6},
  statTile:{flex:1,minWidth:0,borderWidth:1,borderColor:C.lineStrong,borderRadius:9,backgroundColor:C.panel,paddingVertical:9,paddingHorizontal:5,alignItems:'center'},
  statValue:{fontSize:17,fontWeight:'700'},
  statLabel:{fontSize:10,color:C.muted,marginTop:3},

  // Ten slots in two rows of five, the same shape the character screen uses, so a
  // build looks the same wherever it is read. The basis leaves room for the four
  // gaps; flexGrow then shares out the rounding remainder.
  gearGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:7},
  gearSlot:{flexBasis:'18%',maxWidth:'18%',minWidth:0,alignItems:'center',gap:5},
  gearTile:{width:'100%',aspectRatio:1.22,borderWidth:1,borderRadius:8,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center',overflow:'hidden'},
  gearTileEmpty:{borderStyle:'dashed',backgroundColor:'transparent'},
  gearEmptyMark:{fontSize:15,color:C.disabled},
  tier:{position:'absolute',left:4,bottom:2,fontSize:9,fontWeight:'700',color:C.text},
  gearSlotName:{fontSize:10,color:C.muted},
  gearFooter:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,borderTopWidth:1,borderTopColor:C.line,paddingTop:8},
  gearSet:{fontSize:11,color:gold,flexShrink:1},

  skillGrid:{flexDirection:'row',flexWrap:'wrap',gap:7},
  skillCard:{flexBasis:'31%',flexGrow:1,minWidth:0,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,backgroundColor:C.panel,padding:9,gap:6},
  skillNum:{position:'absolute',top:8,right:8,fontSize:10,color:C.muted},
  skillGlyph:{width:39,height:39,borderRadius:7,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
  skillFallbackText:{fontSize:13,fontWeight:'800',color:C.muted},
  skillName:{fontSize:11,fontWeight:'700',color:C.text,lineHeight:14},
  skillRole:{fontSize:10,color:C.muted},

  chipGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},
  chip:{flexBasis:'31%',flexGrow:1,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.panel,paddingVertical:6,paddingHorizontal:8},
  chipLabel:{fontSize:10,color:C.muted},
  chipValue:{fontSize:13,fontWeight:'800',marginTop:1},

  bondRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:4},
  bondRowDivided:{borderTopWidth:1,borderTopColor:C.line,paddingTop:10},
  bondIcon:{width:43,height:43,borderRadius:9,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
  bondArt:{width:39,height:39},
  bondKind:{fontSize:10,color:C.muted},
  bondName:{fontSize:13,fontWeight:'600',color:C.text},
  bondInfo:{fontSize:10,color:C.muted,textAlign:'right',flexShrink:1},
  chevron:{fontSize:15,color:C.muted},
  option:{flexDirection:'row',alignItems:'center',gap:10,padding:11,borderWidth:1,borderColor:C.lineStrong,borderRadius:9,backgroundColor:C.panel,marginVertical:4,minHeight:44},
  optionOn:{borderColor:gold,backgroundColor:C.selection},

  assignRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,paddingVertical:5},
  assignLabel:{fontSize:12,color:C.text},
  assignBtn:{minWidth:92,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2,borderRadius:8,paddingVertical:7,paddingHorizontal:10,minHeight:44,alignItems:'center',justifyContent:'center'},
  assignBtnOn:{borderColor:gold,backgroundColor:C.selection},
  assignBtnText:{fontSize:11,color:C.muted},
  assignBtnTextOn:{color:gold,fontWeight:'700'},

  usage:{flexDirection:'row',alignItems:'center',gap:9,padding:11,borderWidth:1,borderStyle:'dashed',borderColor:C.lineStrong,borderRadius:9},
  usageMark:{fontSize:15,color:teal},
  usageTitle:{fontSize:11,fontWeight:'700',color:C.text},
  usageText:{fontSize:11,color:C.muted,lineHeight:16},

  overlay:{flex:1,backgroundColor:'rgba(7,17,27,.79)',justifyContent:'center',alignItems:'center',padding:26},
  dialog:{width:'100%',maxWidth:360,backgroundColor:C.panel2,borderWidth:1,borderColor:gold,borderRadius:13,padding:17,gap:spacing.sm},
  dialogTitle:{...typography.title,color:C.text},
  dialogSub:{fontSize:12,color:C.muted,lineHeight:18},
  dialogRow:{flexDirection:'row',gap:8,marginTop:8},
  dialogScroll:{maxHeight:260},
  statGroup:{marginBottom:spacing.sm},
  statGroupTitle:{fontSize:10,fontWeight:'700',letterSpacing:1.1,color:C.muted,marginBottom:2},
  statLine:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,paddingVertical:10,borderBottomWidth:1,borderBottomColor:C.line},
  statLineValue:{fontSize:12,fontWeight:'700',color:C.text},
  input:{width:'100%',padding:11,borderWidth:1,borderColor:C.lineStrong,borderRadius:8,backgroundColor:C.bg,color:C.text,...typography.body},
 });
}
