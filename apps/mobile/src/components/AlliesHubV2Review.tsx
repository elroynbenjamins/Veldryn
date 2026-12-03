/** Private UI 2.0 review. Local fixture only; no gameplay commands or account writes. */
import {useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SectionV2,TabsV2,StatStripV2,DisclosureV2} from './GameUiV2';
import {createCharacter,newGame} from '../core/game';
import {unlockCombatCompanion,equipCombatCompanion,companionCurrentLevelCap} from '../core/combat-companions';
import {companionAvailability,companionView} from '../core/companion-runtime';
import {visibleCombatCompanions} from '../content/combat-companions';
import {companionAffinity,COMPANION_AFFINITIES} from '../core/companion-affinities';
import {collectibleCatalogForState,collectibleJournal,collectionBonusBreakdown} from '../core/collectibles';
import {COLLECTIBLE_TARGET_LABELS} from '../content/collectibles';
import {earlyFeatureUnlockProgress} from '../core/feature-unlocks';
import {activeCompanionMissions,companionExpeditionPenCapacity} from '../../../../backend/src/server/companions/assignments';
import {companionArtSource} from '../theme/companion-art';
import {petArtSource} from '../theme/pet-art';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
import type {ImageSourcePropType} from 'react-native';

type Tab='roster'|'expeditions'|'pets';
type Filter='all'|'owned'|'locked';
const fmt=(n:number)=>n.toLocaleString('en-US');
const pct=(bps:number)=>(bps/100).toFixed(2)+'%';
const filters=[{id:'all',label:'All'},{id:'owned',label:'Owned'},{id:'locked',label:'Locked'}] as const;
const matches=(filter:Filter,owned:boolean)=>filter==='all'||(filter==='owned'?owned:!owned);
function fixture(now:number,empty:boolean){
 let state=createCharacter(newGame(now),'IRONWARDEN','Allies Review','female');
 if(empty)return state;
 state={...state,quests:state.quests.map(q=>({...q,status:'claimed' as const})),character:{...state.character!,level:25,gold:100000}};
 for(const id of ['UNIT_001','UNIT_002','UNIT_003'])state=unlockCombatCompanion(state,id,now);
 state.account={...state.account,combatCompanionProgress:Object.fromEntries(Object.entries(state.account.combatCompanionProgress??{}).map(([id,p])=>[id,{...p,level:8,bondLevel:4}])),companionSanctuary:{trainingGroundLevel:1,essenceBasinLevel:1,bondHallLevel:1,expeditionPensLevel:2,masteryChamberLevel:0}};
 state=equipCombatCompanion(state,'UNIT_001');
 const pets=collectibleCatalogForState(state,now).filter(p=>p.kind==='pet'&&p.collectionGroup==='core').slice(0,3);
 state={...state,account:{...state.account,unlockedCosmeticPetIds:pets.map(p=>p.id)},character:{...state.character!,selectedCosmeticPetId:pets[0]?.id}};
 return state;
}
export function AlliesHubV2Review({initialMode,onClose}:{initialMode:'companions'|'pets';onClose:()=>void}){
 const C=useGameTheme(),accent=gameplayAccentV2(C,'companions'),[now]=useState(()=>Date.now()),[empty,setEmpty]=useState(false);
 const [populated]=useState(()=>fixture(now,false)),[fresh]=useState(()=>fixture(now,true));
 const state=empty?fresh:populated;
 const [tab,setTab]=useState<Tab>(initialMode==='pets'?'pets':'roster'),[filter,setFilter]=useState<Filter>('owned'),[selected,setSelected]=useState<string|null>(null),[help,setHelp]=useState(false);
 const jump=(t:Tab)=>{setTab(t);setSelected(null);setFilter('owned');setHelp(false)};
 const view=companionView(state,now),catalog=visibleCombatCompanions(state.account,now);
 const owned=catalog.filter(d=>!!view.owned[d.id]),equipped=owned.find(d=>d.id===state.character?.equippedCombatCompanionId);
 const petCatalog=collectibleCatalogForState(state,now).filter(p=>p.kind==='pet'),pets=collectibleJournal(state,petCatalog),activePet=pets.find(p=>p.owned&&p.selected),bonuses=collectionBonusBreakdown(state,petCatalog);
 const missions=activeCompanionMissions(now).definitions,capacity=companionExpeditionPenCapacity(state.account.companionSanctuary?.expeditionPensLevel??0),active=view.assignments.filter(a=>a.status==='active'),ready=view.assignments.filter(a=>a.status==='completed');
 const unlock=earlyFeatureUnlockProgress(state,tab==='pets'?'pets':'companions');
 const portrait=(source:ImageSourcePropType|undefined)=><View style={[s.portrait,{backgroundColor:C.panel,borderColor:C.line}]}>{source?<Image source={source} resizeMode="contain" style={s.art}/>:<Text style={{color:C.muted}}>—</Text>}</View>;
 const row=(id:string,title:string,subtitle:string,status:string,source?:ImageSourcePropType)=><Pressable accessibilityRole="button" accessibilityState={{expanded:selected===id}} onPress={()=>setSelected(old=>old===id?null:id)} style={[s.row,{borderColor:C.line,backgroundColor:selected===id?C.selection:'transparent'}]}>{source?portrait(source):null}<View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{title}</Text><Text style={[typography.caption,{color:C.muted}]}>{subtitle}</Text></View><Text style={[typography.caption,{color:accent,flexShrink:1}]}>{status}</Text><Text accessible={false} style={{color:C.muted}}>{selected===id?'−':'+'}</Text></Pressable>;
 const body=(value:string)=><Text style={[typography.body,{color:C.text}]}>{value}</Text>;
 const note=(value:string)=><Text style={[typography.caption,{color:C.muted}]}>{value}</Text>;
 return <ScrollView contentContainerStyle={s.root}>
  <View style={s.heading}><Pressable accessibilityRole="button" accessibilityLabel="Back to Character allies" onPress={onClose} style={s.back}><Text style={{fontSize:24,color:C.text}}>‹</Text></Pressable><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:accent}]}>Companions & pets</Text></View>
  <View style={s.heading}>{note('Private fixture · no account actions')}<Pressable accessibilityRole="button" accessibilityLabel="Toggle empty account fixture" onPress={()=>{setEmpty(v=>!v);setSelected(null)}} style={[s.toggle,{borderColor:C.line}]}><Text style={{color:C.text}}>{empty?'Early game':'Unlocked'}</Text></Pressable></View>
  <TabsV2<Tab> domain="companions" active={tab} onChange={jump} options={[{id:'roster',label:'Companions'},{id:'expeditions',label:'Expeditions'},{id:'pets',label:'Pets'}]}/>
  {!unlock.unlocked?<SectionV2 title={unlock.title} domain="companions">{body(unlock.requirement)}{note(unlock.description)}</SectionV2>:tab==='roster'?<>
   <SectionV2 title="Active combat companion" domain="companions">{equipped?<View style={s.heading}>{portrait(companionArtSource(equipped.id))}<View style={s.flex}>{body(equipped.name)}{note(equipped.role+' · Lv '+view.owned[equipped.id].level+' · Bond '+view.owned[equipped.id].bondLevel)}</View></View>:body('No companion equipped.')}</SectionV2>
   <StatStripV2 domain="companions" items={[{label:'Collected',value:owned.length+'/'+catalog.length},{label:'Available',value:String(owned.filter(d=>companionAvailability(state,d.id).status==='available').length)}]}/>
   <SectionV2 title="Roster" domain="companions"><TabsV2<Filter> domain="companions" active={filter} onChange={v=>{setFilter(v);setSelected(null)}} options={filters}/>
    {catalog.filter(d=>matches(filter,!!view.owned[d.id])).map(d=>{const p=view.owned[d.id];return <View key={d.id}>{row(d.id,d.name,d.role+' · '+d.rarity,p?companionAvailability(state,d.id).label:'Locked',companionArtSource(d.id))}{selected===d.id?<View style={s.detail}>{p?<StatStripV2 domain="companions" items={[{label:'Level',value:p.level+'/'+companionCurrentLevelCap(d,p)},{label:'Bond',value:p.bondLevel+'/10'},{label:'Ascension',value:String(p.ascensionTier)}]}/>:note(d.unlockRequirements.map(r=>r.description).join(' · ')||'See acquisition source in codex.')}{body(d.activeAbility.name+' · '+d.activeAbility.description)}{note('Affinity: '+COMPANION_AFFINITIES[companionAffinity(d)].label+' · '+d.origin.name)}</View>:null}</View>})}
    {!catalog.some(d=>matches(filter,!!view.owned[d.id]))?note('No companions match this filter.'):null}
   </SectionV2>
   <SectionV2 title="Further progression" domain="companions"><DisclosureV2 title="Training, sanctuary & trials" summary="Existing systems" expanded={help} onToggle={()=>setHelp(v=>!v)}>{body('Training, ascension, sanctuary upgrades, codex rewards and seasonal trials remain separate progression actions. This review does not execute them.')}</DisclosureV2></SectionV2>
  </>:tab==='expeditions'?<>
   <StatStripV2 domain="companions" items={[{label:'Active slots',value:active.length+'/'+capacity},{label:'Ready to collect',value:String(ready.length)}]}/>
   <SectionV2 title="Assignments" domain="companions">{!active.length&&!ready.length?note('No current assignments in this fixture.'):null}{[...ready,...active].map(a=><View key={a.assignmentId}>{body(missions.find(m=>m.id===a.missionId)?.name??a.missionId)}{note(a.status==='completed'?'Completed · claim requires server':'In progress · '+new Date(a.endsAt).toLocaleString())}</View>)}</SectionV2>
   <SectionV2 title="Available routes" domain="companions" summary="Catalogue preview">{missions.map(m=><View key={m.id}>{row(m.id,m.name,(m.durationMs/3600000)+'h base · '+m.minCompanions+'–'+m.maxCompanions+' companions','Details')}{selected===m.id?<View style={s.detail}><StatStripV2 domain="companions" items={[{label:'Recommended power',value:fmt(m.recommendedPower)},{label:'Gold cost',value:fmt(m.costs.gold)}]}/>{body('Base rewards: '+fmt(m.baseRewards.companionEssence)+' Essence · '+fmt(m.baseRewards.companionXp)+' XP · '+fmt(m.baseRewards.bondXp)+' Bond XP')}{note('Pens level '+(m.minimumPenLevel??1)+'+ · team, affinity, stamina and costs require existing validation. No dispatch available in this review.')}</View>:null}</View>)}{!missions.length?note('No routes in this rotation.'):null}</SectionV2>
  </>:<>
   <SectionV2 title="Active pet" domain="companions">{activePet?<View style={s.heading}>{portrait(petArtSource(activePet.id))}<View style={s.flex}>{body(activePet.name)}{note('+'+pct(activePet.activeBps)+' authored active · '+COLLECTIBLE_TARGET_LABELS[activePet.target])}</View></View>:body('No active pet selected.')}</SectionV2>
   <SectionV2 title="Applied pet bonuses" domain="companions">{bonuses.map(b=><View key={b.target} style={[s.row,{borderColor:C.line}]}><View style={s.flex}>{body(COLLECTIBLE_TARGET_LABELS[b.target])}{note(pct(b.ownedAppliedBps)+' passive · '+pct(b.activeAppliedBps)+' active'+(b.suppressedBps?' · cap suppresses '+pct(b.suppressedBps):''))}</View><Text style={[typography.bodyStrong,{color:accent}]}>+{pct(b.appliedBps)}</Text></View>)}{!bonuses.length?note('Collect pets to gain passive bonuses.'):null}</SectionV2>
   <SectionV2 title="Collection" domain="companions" summary={pets.filter(p=>p.owned).length+'/'+pets.length}><TabsV2<Filter> domain="companions" active={filter} onChange={v=>{setFilter(v);setSelected(null)}} options={filters}/>{pets.filter(p=>matches(filter,p.owned)).map(p=><View key={p.id}>{row(p.id,p.name,COLLECTIBLE_TARGET_LABELS[p.target],p.selected?'Active':p.owned?'Owned':'Locked',petArtSource(p.id))}{selected===p.id?<View style={s.detail}>{body('Passive +'+pct(p.ownedBps)+' · active +'+pct(p.activeBps))}{note(p.source)}</View>:null}</View>)}{!pets.some(p=>matches(filter,p.owned))?note('No pets match this filter.'):null}</SectionV2>
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},heading:{flexDirection:'row',alignItems:'center',gap:spacing.sm,flexWrap:'wrap'},flex:{flex:1,minWidth:0},back:{width:touchTargetMin,height:touchTargetMin,alignItems:'center',justifyContent:'center'},toggle:{minHeight:touchTargetMin,borderWidth:1,borderRadius:6,paddingHorizontal:spacing.sm,justifyContent:'center'},row:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs,borderBottomWidth:1},portrait:{width:48,height:48,borderWidth:1,borderRadius:6,alignItems:'center',justifyContent:'center'},art:{width:44,height:44},detail:{padding:spacing.sm,gap:spacing.xs}});
