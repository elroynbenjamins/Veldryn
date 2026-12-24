import {CharacterReview} from './CharacterReview';
import {ForgeV2Screen} from '../screens/ForgeV2Screen';
import {claimAllReadyEquipmentCrafts,claimForgeJob,startEquipmentCraft} from '../core/equipment-crafting-queue';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {QuestRefinedScreen as QuestScreen} from '../screens/QuestRefinedScreen';
import {SettingsScreen} from '../screens/SettingsScreen';
import {executeGameCommand} from '../core/game-commands';
import {EventScreen} from '../screens/EventScreen';
import {setLocalEventEnabled} from '../core/live-events';
import {ProfileEditor} from '../components/ProfileEditor';
import {CollectionsScreen} from '../screens/CollectionsScreen';
import {InventoryReview} from './InventoryReview';
import {ItemCard} from '../components/ItemCard';
import {itemDef} from '../content/items';
import {IngredientList} from '../components/IngredientList';
import {ingredientIcons} from '../theme/ingredient-assets';
import {reviewLanguage} from './review-language';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {contentText} from '../i18n/content-text';
declare const process:{env:Record<string,string|undefined>};
/** Opt-in native visual QA. Fixtures live only in memory; never mounts auth or save providers. */
import React,{useMemo,useState} from 'react';
import {SafeAreaView,ScrollView,StyleSheet,Text,View,Pressable,StatusBar,Platform} from 'react-native';
import {newGame,createCharacter,startCombat,previewActivityReward,craftRecipe,claimActivity,stopActivity} from '../core/game';
import type {GameState} from '../core/types';
import {HomeScreen} from '../screens/HomeScreen';
import {SkillsScreen} from '../screens/SkillsScreen';
import {SkillDashboard} from '../components/SkillDashboard';
import {BattleStage} from '../components/BattleStage';
import {BossEncounterIntro} from '../components/BossEncounterIntro';
import {PartyHubPanel} from '../components/PartyHubPanel';
import {RecruitmentListing} from '../components/RecruitmentListing';
import {PrimaryNavigation} from '../components/PrimaryNavigation';
import {GameTopBar} from '../components/GameTopBar';
import {OnlineAccountPanel} from '../components/OnlineAccountPanel';
import {AccountWelcomeScreen} from '../components/AccountWelcomeScreen';
import {GENERAL_STARTUP_SCENE} from '../theme/startup-art';
import {MONSTERS} from '../content/monsters';
import {ITEMS} from '../content/items';
import {RecruitmentCardView,PersistentPartySummary} from '../core/party-social';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
const now=Date.now();
function fixture():GameState{
 const state=createCharacter(newGame(now),'IRONWARDEN','Aster Nightfall','female');
 state.character!.gold=4500;state.character!.level=25;
 state.inventory.stacks=ITEMS.filter(i=>i.type==='material').slice(0,100).map(i=>({itemId:i.id,quantity:100}));
 state.inventory.capacity=120;
 state.skills=state.skills.map(s=>({...s,level:25,xp:4000}));
 state.settings.reduceMotion=true;state.settings.language=reviewLanguage();
 const review=startCombat(state,'MOSS_RAT',now-600000);
 if(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='home')review.scoutingCustody={reservedCompanionIds:[],reports:[{characterId:review.character!.id,endsAtMs:now-60_000}]};
 if(!process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN||process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='home')review.character!.activityQueue=[{kind:'gathering',targetId:'GREENWOOD_TREE',goal:{kind:'duration_seconds',value:360}},{kind:'gathering',targetId:'MEADOW_PERCH_POOL',goal:{kind:'duration_seconds',value:480}}];
 // Forge 2.0 review: every 2.0 material on hand so the Workshop's Craft → queue → claim path can be exercised.
 if(['forge2','smithing','tailoring','forgeskill'].includes(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN??''))return {...review,activity:null,character:{...review.character!,gold:250000},inventory:{...review.inventory,capacity:400,stacks:[...review.inventory.stacks,...ITEMS.filter(i=>i.type==='material'&&i.id.startsWith('EQ2_')).map(i=>({itemId:i.id,quantity:60})),{itemId:'COPPER_INGOT',quantity:60}]}};
 if(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='topbar-idle')return {...review,activity:null};
 if(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='topbar-skill')return {...review,activity:{kind:'mining',targetId:'COPPER_VEIN',startedAtMs:now-147000,lastClaimAtMs:now-147000}};
 if(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='journal')review.quests=review.quests.map((q,index)=>index===0?{...q,status:'complete',progress:5}:q);
 if(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='events')return setLocalEventEnabled(review,true,now);
 if(process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN==='profile')return {...review,character:{...review.character!,profileBackgroundId:'bg_veilbreak',profileBorderId:'frame_gloamward',selectedCosmeticPetId:'EVT_PET_013',profileTitle:'Gloam-Touched'},account:{...review.account,unlockedProfileBackgroundIds:['bg_veilbreak'],unlockedProfileBorderIds:['frame_gloamward'],unlockedCosmeticPetIds:['EVT_PET_013']}};
 return review;
}
const party:PersistentPartySummary={id:'qa-party',maxMembers:4,focus:'mixed',members:[
 {accountId:'qa',characterId:'qa1',characterName:'Aster Nightfall',className:'Ironwarden',role:'tank',isLeader:true},
 {accountId:'qa2',characterId:'qa2',characterName:'Longname Dawnkeeper',className:'Dawnkeeper',role:'support',isLeader:false},
 {accountId:'qa3',characterId:'qa3',characterName:'Wandering Wayfinder',className:'Wayfinder',role:'damage',isLeader:false}
]};
const post:RecruitmentCardView={id:'qa-post',postType:'party_recruiting',ownerName:'Aster Nightfall',title:'Preparing for the Fallen Knight',body:'A relaxed party for hunting, gathering, and the next Asterfall challenge.',roles:['damage','support'],focus:'mixed',activityTags:['Bosses'],playstyleTags:['Relaxed'],availabilityTags:[],guildInterestTags:[],currentObjective:'The Fallen Knight',openSpots:1,expiresAtMs:now+3600000};
const sections=['Home','Skills','Crafting','Combat','Social','Guild','Login','Ingredients','Settings','Journal','Contracts','Challenges','Events','EventsLive','Profile','Collections','Inventory','Character','Forge2','Smithing','Tailoring','ForgeSkill'] as const;
export type Section=typeof sections[number];
const destinations=['Character','Skills','World','Inventory','More'] as const;
export default function NativeVisualReview({initialSection}:{initialSection?:Section}={}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [section,setSection]=useState<Section>(initialSection??sections.find(name=>name.toLowerCase()===process.env.EXPO_PUBLIC_VISUAL_QA_SCREEN)??'Home'),[state,setState]=useState(fixture),[active,setActive]=useState<typeof destinations[number]>('Character');
 const noop=()=>{};
 const label=(name:string)=>contentText(state.settings.language,name);
 return <GameLanguageProvider language={state.settings.language}><SafeAreaProvider><SafeAreaView style={s.root}><View style={s.qa}><Text style={s.qaLabel}>NATIVE QA · MEMORY FIXTURES</Text><ScrollView horizontal contentContainerStyle={s.selector} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{sections.map(name=><Pressable key={name} accessibilityRole="button" accessibilityLabel={'QA '+name} onPress={()=>{if(name==='EventsLive')setState(s=>setLocalEventEnabled(s,true,Date.now()));setSection(name)}} style={s.pick}><Text style={{color:section===name?C.accent:C.text}}>{name}</Text></Pressable>)}</ScrollView></View>
 <View style={s.flex}>
 {section==='Login'?<AccountWelcomeScreen scene={GENERAL_STARTUP_SCENE}><OnlineAccountPanel state={{...newGame(now),settings:state.settings}}/></AccountWelcomeScreen>:<>
 <GameTopBar state={state} nowMs={now} labelForDestination={label} onNavigate={noop} onChangeDestinations={async()=>false} onOpenActivity={()=>setSection(state.activity?.kind==='combat'?'Combat':'Skills')}/>
 {section==='Home'&&<HomeScreen state={state} forgeReadyCount={0} preview={previewActivityReward(state,now)} nowMs={now} onClaim={()=>setState(s=>claimActivity(s,now).state)} onStop={()=>setState(stopActivity)} onQueueRemove={noop} onQueueMove={noop} onQueueClear={noop} onQueueStart={noop} onQueueAdd={async()=>false} onSetCurrentHandoff={async()=>false} onNavigate={noop} onOpenContracts={noop} onNavigateGoal={noop} onOpenCombat={()=>setSection('Combat')} onOpenSkill={()=>setSection('Skills')}/>} 
 {(section==='Journal'||section==='Contracts'||section==='Challenges')&&<QuestScreen state={state} surface={section==='Journal'?'journal':'quests'} nowMs={now} onClaimMilestone={async()=>true} mode={section==='Contracts'?'contracts':section==='Challenges'?'challenges':'story'} onModeChange={noop} onClaim={noop} onClaimContract={noop} onNavigate={noop} onOpenWeeklyBoss={noop} onOpenWeeklyOrder={noop} onQueueWeeklyOrder={noop} onStopWeeklyOrder={noop}/>} 
 {(section==='Events'||section==='EventsLive')&&<EventScreen state={state} onChange={setState}/>} 
 {section==='Profile'&&<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><ProfileEditor state={state} onChange={setState} showLoadouts={false}/></ScrollView>}
 {section==='Settings'&&<SettingsScreen state={state} onLanguage={language=>setState(s=>({...s,settings:{...s.settings,language}}))} onReset={noop} onChange={setState} onStopActivity={async()=>{setState(current=>executeGameCommand(current,{type:'stop'},Date.now()).state)}} onExport={async()=>{}} onImport={async()=>{}}/>}
 {section==='Ingredients'&&<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={{color:C.text,fontSize:22}}>Crafting ingredient artwork</Text><IngredientList inputs={Object.keys(ingredientIcons).map((itemId,index)=>({itemId,quantity:5,inventory:index%3===0?2:12,bank:1}))} showStorage/><Text style={{color:C.text,fontSize:22}}>Inventory card preview</Text><ItemCard item={itemDef('ASTRAL_SCRIPT')} quantity={12} onSell={noop}/></ScrollView>}
 {section==='Skills'&&<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><SkillDashboard state={state} onCombat={()=>setSection('Combat')} onSkill={noop}/></ScrollView>}
 {section==='Crafting'&&<SkillsScreen state={state} initialMode="crafting" onCraft={id=>setState(s=>craftRecipe(s,id,now))} onClaimCraft={noop} onClaimAllCrafts={noop} onCancelCraft={noop} onMoveCraftWaiting={noop} onCraftPrerequisites={noop} onGather={noop} onQueueGather={noop} onQueueRemove={noop} onQueueMove={noop} onQueueClear={noop} onQueueStart={noop} onEquipTool={noop} onCharacter={noop} onInventory={noop} onViewToolRecipes={noop}/>} 
 {section==='Combat'&&<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><BattleStage state={state} monster={MONSTERS.find(m=>m.id==='MOSS_RAT')!} elapsedSeconds={7} cycleSeconds={12}/><BossEncounterIntro monster={MONSTERS.find(m=>m.id==='FALLEN_KNIGHT')!}/></ScrollView>}
 {section==='Social'&&<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><PartyHubPanel accountId="qa" party={party} contracts={[]} recruitment={[post]} nowMs={now} onLeaveParty={noop} onCreateRecruitmentPost={noop}/></ScrollView>}
 {section==='Guild'&&<ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><RecruitmentListing card={{...post,postType:'guild_recruiting',guildName:'The Lanterns of Asterfall',title:'A home for wandering adventurers',guildInterestTags:['Weekly contracts']}} nowMs={now} onPress={noop}/></ScrollView>}
 {section==='Collections'&&<CollectionsScreen state={state} onChange={setState}/>}
 {section==='Inventory'&&<InventoryReview/>}
 {section==='Character'&&<CharacterReview/>}
 {section==='Forge2'&&<ForgeV2Screen state={state} now={Date.now()} onBack={()=>setSection('Home')}
  onCraft={async id=>{setState(startEquipmentCraft(state,id,Date.now()).state);}}
  onClaimCraft={id=>setState(s=>claimForgeJob(s,id,Date.now(),Math.random()).state)}
  onClaimAllCrafts={()=>setState(s=>claimAllReadyEquipmentCrafts(s,Date.now(),Math.random()).state)}/>}
 {(section==='Smithing'||section==='Tailoring'||section==='ForgeSkill')&&<SkillsScreen key={section} state={state} now={Date.now()} initialMode="crafting" initialSkill={section==='ForgeSkill'?'forge':section.toLowerCase()} onSelectSkill={id=>setSection(id==='smithing'?'Smithing':id==='tailoring'?'Tailoring':'ForgeSkill')}
  onCraft={async id=>{setState(startEquipmentCraft(state,id,Date.now()).state);}} onClaimCraft={id=>setState(s=>claimForgeJob(s,id,Date.now(),Math.random()).state)} onClaimAllCrafts={()=>setState(s=>claimAllReadyEquipmentCrafts(s,Date.now(),Math.random()).state)}
  onCancelCraft={noop} onMoveCraftWaiting={noop} onCraftPrerequisites={noop} onGather={noop} onQueueGather={noop} onQueueRemove={noop} onQueueMove={noop} onQueueClear={noop} onQueueStart={noop} onEquipTool={noop} onCharacter={noop} onInventory={noop} onViewToolRecipes={noop}/>}
 <PrimaryNavigation destinations={destinations} active={active} labelFor={label} onNavigate={setActive}/>
 </>}
 </View></SafeAreaView></SafeAreaProvider></GameLanguageProvider>;
}
const makeStyles=(C:ThemeColors)=>StyleSheet.create({root:{flex:1,backgroundColor:C.bg,paddingTop:Platform.OS==='android'?StatusBar.currentHeight??24:0},flex:{flex:1},qa:{backgroundColor:'#26334a'},qaLabel:{color:'#fff',fontSize:10,paddingHorizontal:10},selector:{gap:4,padding:4},pick:{minHeight:36,paddingHorizontal:12,justifyContent:'center'},content:{padding:16,gap:16}});
