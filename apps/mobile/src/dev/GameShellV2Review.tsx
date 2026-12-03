import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {GameThemeScope,useGameTheme} from '../theme/ThemeContext';
import {resolveVeldrynUiV2} from '../theme/veldryn-ui-v2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {GameShellV2} from '../components/GameShellV2';
import {GameModalSurface,GameModalHeader} from '../components/GameModalSurface';
import {OnboardingHubV2Review} from '../components/OnboardingHubV2Review';
import {PRIMARY_DESTINATIONS_V2,SHELL_CONTEXTS_V2,HUB_SECTIONS_V2,systemSectionV2,searchSystemsV2,shellContextForScreenV2,type PrimaryDestinationV2,type ShellContextV2} from '../ui/shell-directory-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import {SkillsV2PreviewScreen} from '../screens/SkillsV2PreviewScreen';
import {ClassSyncReferenceV2} from '../components/ClassSyncReferenceV2';
import {FaithLoadoutV2Review} from './FaithLoadoutV2Review';
import {GatheringCareerV2Review} from '../components/GatheringCareerV2Review';
import {CraftingSourcesV2Review} from '../components/CraftingSourcesV2Review';
import {TabsV2,ScreenHeadingV2} from '../components/GameUiV2';
import {CommerceHubV2Review} from '../components/CommerceHubV2Review';
import {GoalsHubV2Review} from '../components/GoalsHubV2Review';
import {ActivityLoadoutPreview} from '../components/ActivityLoadoutPreview';
import {InventoryMarketV2Review} from '../components/InventoryMarketV2Review';
import {CombatUiV2Review} from '../components/CombatUiV2Review';
import {WorldProgressionV2Review} from '../components/WorldProgressionV2Review';
import {WorldDungeonHubV2} from '../components/WorldDungeonHubV2';
import {WorldEncounterHubV2} from '../components/WorldEncounterHubV2';
import {AlliesHubV2Review} from '../components/AlliesHubV2Review';
import {SocialHubV2Review} from '../components/SocialHubV2Review';
import {EquipmentCraftingV2CataloguePreview} from '../components/EquipmentCraftingV2CataloguePreview';

export default function GameShellV2Review(){
 return <SafeAreaProvider><GameThemeScope colors={resolveVeldrynUiV2()}><Review/></GameThemeScope></SafeAreaProvider>;
}
function Review(){
 const C=useGameTheme(),[active,setActive]=useState<PrimaryDestinationV2>('Character'),[context,setContext]=useState<ShellContextV2>('standard'),[query,setQuery]=useState(''),[detail,setDetail]=useState<string|null>(null),[notice,setNotice]=useState('');
 const [controls,setControls]=useState(false),[activityOpen,setActivityOpen]=useState(false),[chatOpen,setChatOpen]=useState(false);
 const [shopPhase,setShopPhase]=useState<'active'|'claiming'>('active');
 const [dungeonMode,setDungeonMode]=useState<'solo'|'seasonal'>('solo');
 const [section,setSection]=useState<string>('stats');
 const [lastSections,setLastSections]=useState<Partial<Record<PrimaryDestinationV2,string>>>({});
 const navigate=(id:PrimaryDestinationV2)=>{setDungeonMode('solo');setShopPhase('active');setActive(id);setSection(lastSections[id]??HUB_SECTIONS_V2[id][0].id);setQuery('');setDetail(null);setNotice('');};
 const open=(owner:PrimaryDestinationV2,id:string)=>{navigate(owner);const next=systemSectionV2(owner,id)??HUB_SECTIONS_V2[owner][0].id;setSection(next);setLastSections(old=>({...old,[owner]:next}));setDetail(owner==='World'&&id==='dungeons'?null:id);};
 const rows=searchSystemsV2(query,active).filter(({owner,entry})=>query.trim()||systemSectionV2(owner,entry[0])===section);
 const displayContext=context==='standard'?shellContextForScreenV2(active,section,detail,!!query.trim()):context;
 const selected=detail?searchSystemsV2(detail,active).find(row=>row.entry[0]===detail):undefined;
 const control=(label:string,selected:boolean,onPress:()=>void)=><Pressable key={label} accessibilityRole="button" accessibilityState={{selected}} onPress={onPress} style={[s.control,{borderColor:selected?C.selectionLine:C.line,backgroundColor:selected?C.selection:C.panel}]}><Text style={{color:C.text}}>{label}</Text></Pressable>;
 return <SafeAreaView edges={['top','left','right']} style={{flex:1,backgroundColor:C.bg}}>
  <Pressable accessibilityRole="button" accessibilityState={{expanded:controls}} onPress={()=>setControls(v=>!v)} style={s.control}><Text style={[typography.bodyStrong,{color:C.text}]}>Private UI 2.0 review · {controls?'Hide':'Show'} QA controls</Text></Pressable>
  {controls?<View style={{maxHeight:180}}><ScrollView contentContainerStyle={s.controls}><Text style={[typography.caption,{color:C.muted}]}>Fixed Veldryn 2.0 palette · theme selection retired in this preview.</Text><View style={s.wrap}>{(Object.keys(SHELL_CONTEXTS_V2) as ShellContextV2[]).map(id=>control(id,context===id,()=>{setContext(id);setDetail(null);setQuery('');}))}</View></ScrollView></View>:null}
  <GameShellV2 context={displayContext} active={active} labelFor={id=>id} onNavigate={navigate} environment={{label:'Asterfall · Snow',onPress:()=>setNotice('Environment details · fixture only')}} goldLabel="4,500 Gold" shortcuts={[
   {id:'Guild',label:'Guild',domain:'social',onPress:()=>open('World','guild')},
   {id:'Dungeon',label:'Dungeon',domain:'dungeons',onPress:()=>open('World','dungeons')},
   {id:'Quests',label:'Quests',domain:'quests',onPress:()=>open('World','quests')},
   {id:'Activity',label:'Activity',domain:'gathering',onPress:()=>setActivityOpen(true)},
   {id:'Settings',label:'Settings',onPress:()=>open('Account','settings')}
  ]} activity={{label:'Woodcutting',detail:'Greenwood · gathering fixture',domain:'gathering',onPress:()=>setActivityOpen(true)}} onOpenHiddenChat={displayContext==='event'||displayContext==='dungeonSetup'?undefined:()=>setChatOpen(true)} chat={{label:SHELL_CONTEXTS_V2[displayContext].chat==='party'?'Party chat':'World chat',detail:'Local review · no network feed',onPress:()=>setChatOpen(true)}}>
   {notice?<Text accessibilityLiveRegion="polite" style={[typography.body,{color:C.text,padding:spacing.sm}]}>{notice}</Text>:null}
   {context==='dungeonOffline'||context==='dungeonLive'?<ScrollView contentContainerStyle={s.content}><Text accessibilityRole="header" style={[typography.hero,{color:gameplayAccentV2(C,'dungeons')}]}>{context==='dungeonLive'?'Live dungeon':'Offline dungeon'}</Text><Text style={{color:C.text}}>Immersive shell fixture. Gameplay and rewards are not connected.</Text>{control('Exit review encounter',false,()=>setContext('standard'))}</ScrollView>:detail==='builds'?<SkillsV2PreviewScreen classId="IRONWARDEN" level={25} onClose={()=>setDetail(null)}/>:detail==='class-sync'?<ClassSyncReferenceV2 onClose={()=>setDetail(null)}/>:detail==='faith'?<FaithLoadoutV2Review onClose={()=>setDetail(null)}/>:detail==='gathering'||detail==='tools'||detail==='profession-mastery'?<GatheringCareerV2Review key={detail} initialMode={detail==='tools'?'tools':detail==='profession-mastery'?'progression':'resources'} onClose={()=>setDetail(null)}/>:detail==='crafting'||detail==='codex'?<CraftingSourcesV2Review key={detail} initialMode={detail==='codex'?'codex':'recipes'} onClose={()=>setDetail(null)}/>:detail==='regions'||detail==='scouting'||detail==='enemy-mastery'?<WorldProgressionV2Review key={detail} initialMode={detail==='scouting'?'scouting':detail==='enemy-mastery'?'mastery':'regions'} onClose={()=>setDetail(null)}/>:detail==='guide'?<OnboardingHubV2Review onClose={()=>setDetail(null)} onOpenTarget={target=>{if(target==='activity')setActivityOpen(true);else if(target==='combat')open('World','combat');else if(target==='quests')open('World','quests');else if(target==='skills')open('Skills','gathering');else if(target==='inventory')open('Inventory','bag');else navigate('World')}}/>:detail==='shops'||detail==='collections'?<CommerceHubV2Review key={detail+':'+shopPhase} mode={detail} eventPhase={shopPhase} onClose={()=>setDetail(null)} onOpenSource={target=>open(target==='shops'||target==='collections'?'Account':target==='companions'?'Character':'World',target)}/>:detail==='quests'||detail==='journal'||detail==='events'?<GoalsHubV2Review key={detail} mode={detail} onClose={()=>setDetail(null)} onOpenDungeon={()=>{open('World','dungeons');setDungeonMode('seasonal')}} onOpenShop={phase=>{open('Account','shops');setShopPhase(phase)}}/>:detail==='companions'||detail==='pets'?<AlliesHubV2Review key={detail} initialMode={detail==='pets'?'pets':'companions'} onClose={()=>setDetail(null)}/>:detail==='guild'||detail==='party'?<SocialHubV2Review key={detail} mode={detail==='guild'?'guild':'party'} onClose={()=>setDetail(null)} onOpenPartyEvents={()=>open('World','party-events')}/>:detail==='world-bosses'||detail==='party-events'?<WorldEncounterHubV2 key={detail} initialMode={detail==='world-bosses'?'boss':'party'} onClose={()=>setDetail(null)}/>:detail==='combat'?<CombatUiV2Review onClose={()=>setDetail(null)}/>:detail==='bag'||detail==='market'?<InventoryMarketV2Review key={detail} initialMode={detail==='market'?'market':'storage'} onClose={()=>setDetail(null)}/>:detail==='activity-loadouts'?<ScrollView contentContainerStyle={s.content}><ScreenHeadingV2 title="Activity loadouts" domain="inventory" onBack={()=>setDetail(null)} backLabel="Back to Character"/><ActivityLoadoutPreview hideHeading/></ScrollView>:detail==='recipes'?<View style={{flex:1}}><ScreenHeadingV2 title="Equipment recipes" domain="crafting" onBack={()=>setDetail(null)} backLabel="Back to Skills"/><EquipmentCraftingV2CataloguePreview activeClass="IRONWARDEN" hideHeading/></View>:selected?<ScrollView contentContainerStyle={s.content}><ScreenHeadingV2 title={selected.entry[1]} domain={selected.entry[3]} onBack={()=>setDetail(null)} backLabel={"Back to "+active}/><Text style={[typography.body,{color:C.text}]}>{selected.entry[2]}</Text><Text style={[typography.caption,{color:C.muted}]}>Proposed navigation destination. Screen integration pending; no live action is available here.</Text></ScrollView>:<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
    <Text accessibilityRole="header" style={[typography.hero,{color:gameplayAccentV2(C,HUB_SECTIONS_V2[active].find(s=>s.id===section)?.domain??'social')}]}>{active}</Text>
    <TabsV2<string> domain={active==='Character'?'combat':active==='World'?'dungeons':active==='Skills'?'crafting':active==='Inventory'?'inventory':'social'} active={section} options={HUB_SECTIONS_V2[active].map(x=>({id:x.id,label:x.label,domain:x.domain}))} onChange={id=>{setSection(id);setLastSections(old=>({...old,[active]:id}));setQuery('')}}/>
    <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Find a system" placeholder="Find a system…" placeholderTextColor={C.muted} style={[s.search,{color:C.text,borderColor:C.line,backgroundColor:C.panel}]}/>
    {active==='World'&&section==='dungeons'&&!query.trim()?<WorldDungeonHubV2 key={dungeonMode} initialMode={dungeonMode}/>:rows.map(({owner,entry})=><Pressable key={entry[0]} accessibilityRole="button" onPress={()=>open(owner,entry[0])} style={({pressed})=>[s.row,{borderColor:C.line,borderLeftColor:gameplayAccentV2(C,entry[3])},pressed&&{opacity:.72}]}><View style={{flex:1,minWidth:0}}><Text style={[typography.bodyStrong,{color:gameplayAccentV2(C,entry[3])}]}>{entry[1]}</Text><Text style={[typography.caption,{color:C.muted}]}>{query.trim()?owner+' · ':''}{entry[2]}</Text></View><Text style={{color:C.text,fontSize:20}}>›</Text></Pressable>)}
    {!rows.length?<Text style={{color:C.text}}>No matching systems. Try another search.</Text>:null}
   </ScrollView>}
  </GameShellV2>
  <GameModalSurface visible={activityOpen} onClose={()=>setActivityOpen(false)}><GameModalHeader title="Current activity" onClose={()=>setActivityOpen(false)}/><View style={s.content}><Text style={[typography.title,{color:C.text}]}>Woodcutting · Greenwood</Text><Text style={[typography.body,{color:C.muted}]}>Running activity fixture. Hiding the bar does not stop or change an activity. No collection or stop command is connected.</Text>{control('Return to activity selection',false,()=>{setActivityOpen(false);open('Skills','gathering')})}</View></GameModalSurface>
  <GameModalSurface visible={chatOpen} onClose={()=>setChatOpen(false)}><GameModalHeader title={SHELL_CONTEXTS_V2[displayContext].chat==='party'?'Party chat':'Chat'} onClose={()=>setChatOpen(false)}/><View style={s.content}><Text style={[typography.body,{color:C.muted}]}>Private chat fixture. No network feed, unread state or message actions.</Text></View></GameModalSurface>
 </SafeAreaView>;
}
const s=StyleSheet.create({controls:{padding:spacing.sm,gap:spacing.sm},wrap:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},control:{minHeight:touchTargetMin,justifyContent:'center',paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,borderWidth:1,borderRadius:6},content:{padding:spacing.md,gap:spacing.sm},search:{minHeight:touchTargetMin,borderWidth:1,borderRadius:8,padding:spacing.sm,fontSize:14},row:{minHeight:touchTargetMin,paddingVertical:spacing.sm,paddingLeft:spacing.sm,borderLeftWidth:3,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:spacing.sm}});
