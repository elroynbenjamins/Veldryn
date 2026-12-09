import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Animated,Image,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,type LayoutChangeEvent} from 'react-native';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {CompanionDefinition} from '../core/combat-companion-types';
import type {CompanionMaterialSourceTarget} from '../core/companion-presentation';
import {companionUnlockGuidance} from '../core/companion-presentation';
import {visibleCombatCompanions,combatCompanionDef,COMPANION_BOND_ESSENCE_REWARDS,COMPANION_SANCTUARY_TRAINING_XP_PER_DAY,COMPANION_SANCTUARY_WEEKLY_ESSENCE,COMPANION_STAGE_CAPS} from '../content/combat-companions';
import {combatCompanionUiModels,companionCanRecruitFromRequirements} from '../core/combat-companions';
import {assertCompanionIdle,companionAvailability,companionEconomy,companionView} from '../core/companion-runtime';
import {sanctuaryClaimReceipt} from '../core/sanctuary-claim-receipt';
import {COMPANION_AFFINITIES,companionAffinity} from '../core/companion-affinities';
import {companionServerDefinition,companionMission} from '../../../../backend/src/server/companions/content';
import {individualCompanionPower} from '../../../../backend/src/server/companions/team';
import {companionArtSource} from '../theme/companion-art';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useAuthSession} from '../online/AuthSessionProvider';
import {companionSectionGuideForScouting,companionTutorialContext} from '../core/companion-tutorial';
import {companionTutorialText} from '../i18n/companion-tutorial';
import {SCOUTING_2_UI_CUTOVER_RELEASED} from '../core/exploration-scouting-cutover-ui-review';
import {SectionGuide} from './SectionGuide';
import {companionContent,companionError,companionLabel,companionTranslator} from '../i18n/companions';
import {companionCombatAbilityName,companionCombatBondName} from '../i18n/companion-combat-names-de';
import {companionHubText,type CompanionHubKey} from '../i18n/companion-hub-v2';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {GameButton} from './GameButton';
import {ResourceIcon} from './ResourceIcon';
import {companionRarityBorder,companionRoleTone} from './CompanionPresentation';
import {CompanionTrainingV50Panel} from './CompanionTrainingV50Panel';
import {CombatCompanionPanel,type CompanionNavigationState} from './CombatCompanionPanel';
import {CompanionCodexV2,CompanionSanctuaryV2} from './CompanionHubPagesV2';

type Role='tank'|'damage'|'support';
type Page='Codex'|'Sanctuary';
type ReadyItem={key:string;kind:'essence'|'training'|'bond'|'codex';command:GameCommand;value:number;timer:boolean};
type Collected={essence:number;bondstones:number;xp:number;levelUps:{id:string;name:string;level:number}[];timersOnly:boolean};
type Ascension={id:string;tier:number;fromCap:number;toCap:number};
type Cost={gold:number;companionEssence:number;bondstones?:number;materialId?:string;materialQuantity?:number};

const DAY=86_400_000,WEEK=7*DAY,ROLES:readonly Role[]=['tank','damage','support'],ROLE_GLYPH:Record<Role,string>={tank:'◆',damage:'⚔',support:'✦'};
/** Mirrors applyCompanionBondXp: the Bond trait unlocks at Bond 10. */
const BOND_TRAIT_LEVEL=10;
/** RN cannot dismiss one native modal and present another in the same frame on iOS. */
const MODAL_SWAP_MS=380;

function tierOf(state:GameState){
 const out:Record<string,number>={};
 for(const id of state.account.unlockedCombatCompanionIds??[]){const p=state.account.combatCompanionProgress?.[id];if(p)out[id]=p.ascensionTier;}
 return out;
}
function collectedBetween(before:GameState,after:GameState):Collected{
 const training=sanctuaryClaimReceipt(before,after,'companion_training'),essence=sanctuaryClaimReceipt(before,after,'companion_essence');
 const levelUps=(after.account.unlockedCombatCompanionIds??[]).flatMap(id=>{
  const from=before.account.combatCompanionProgress?.[id]?.level,to=after.account.combatCompanionProgress?.[id]?.level,def=combatCompanionDef(id);
  return def&&from!==undefined&&to!==undefined&&to>from?[{id,name:def.name,level:to}]:[];
 });
 const essenceGain=Math.max(0,(after.account.companionEssence??0)-(before.account.companionEssence??0)),bondstones=Math.max(0,(after.account.bondstones??0)-(before.account.bondstones??0)),xp=training?.status==='claimed'?training.companionXp:0;
 const timersOnly=!essenceGain&&!bondstones&&!xp&&(training?.status==='timer_started'||essence?.status==='timer_started');
 return {essence:essenceGain,bondstones,xp,levelUps,timersOnly};
}
function affordable(e:ReturnType<typeof companionEconomy>,cost:Cost|undefined){
 return !!cost&&e.gold>=cost.gold&&e.companionEssence>=cost.companionEssence&&e.bondstones>=(cost.bondstones??0)&&(!cost.materialId||(e.materials[cost.materialId]??0)>=(cost.materialQuantity??0));
}
function waitText(ms:number){const minutes=Math.max(1,Math.ceil(ms/60000));return minutes>=60?Math.floor(minutes/60)+'h '+(minutes%60)+'m':minutes+'m';}

export function CompanionHubV2({state,now,onCommand,onOpenScouting,onNavigateSource,initialNavigation,onNavigationChange}:{state:GameState;now:number;onCommand:(command:GameCommand)=>Promise<void>;onOpenScouting?:()=>boolean;onNavigateSource?:(source:CompanionMaterialSourceTarget)=>void;initialNavigation?:CompanionNavigationState;onNavigationChange?:(navigation:CompanionNavigationState)=>void}){
 const language=useGameLanguage(),C=useGameTheme(),accent=gameplayAccentV2(C,'companions'),s=useMemo(()=>makeStyles(C,accent),[C,accent]);
 const h=(key:CompanionHubKey,values?:Record<string,string|number>)=>companionHubText(language,key,values),amount=(value:number)=>value.toLocaleString(language);
 const reduceMotion=!!state.settings.reduceMotion;
 const [page,setPage]=useState<Page|null>(()=>initialNavigation?.section==='Codex'||initialNavigation?.section==='Sanctuary'?initialNavigation.section:null);
 const {session}=useAuthSession();
 const guideScope=session?.user.id??state.character?.id??'';
 const guideSection=page??'Collection';
 const guide=companionSectionGuideForScouting(guideSection,SCOUTING_2_UI_CUTOVER_RELEASED);
 const guideContext=companionTutorialContext(state,guideSection);
 const sectionGuide=(header:ReactNode)=><SectionGuide scope={guideScope} area="companions" section={guideSection} guide={{title:guide.title,body:guide.body,detail:guide.hint}} context={companionTutorialText(language,guideContext.text).replace('{name}',()=>guideContext.name??'')} translate={text=>companionTutorialText(language,text)} header={header}/>;
 const [challenges,setChallenges]=useState(false);
 const [role,setRole]=useState<'all'|Role>('all');
 const [sheetId,setSheetId]=useState<string|null>(null),[trainId,setTrainId]=useState<string|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[collected,setCollected]=useState<Collected|null>(null),[ascension,setAscension]=useState<Ascension|null>(null);
 const [gridWidth,setGridWidth]=useState(0);
 const lock=useRef(false),pending=useRef<{before:GameState;finished:boolean}|null>(null),[finishTick,setFinishTick]=useState(0),swapTimer=useRef<ReturnType<typeof setTimeout>|null>(null);

 const roster=useMemo(()=>visibleCombatCompanions(state.account,now),[state.account,now]);
 const view=useMemo(()=>companionView(state,now),[state,now]);
 const economy=useMemo(()=>companionEconomy(state),[state]);
 // The original expedition screen is retired, but its outstanding receipts
 // must remain claimable before, during and after Scouting cutover.
 const legacyReports=view.assignments.filter(row=>row.status==='active'||row.status==='completed');
 const models=useMemo(()=>{const list=combatCompanionUiModels(state,roster.map(def=>def.id));return new Map(roster.map((def,index)=>[def.id,list[index]]));},[state,roster]);
 const equippedId=state.character?.equippedCombatCompanionId;
 const power=(id:string)=>{const owned=view.owned[id];if(!owned||!companionServerDefinition(id))return 0;try{return individualCompanionPower(owned);}catch{return 0;}};

 useEffect(()=>{onNavigationChange?.({section:page??'Collection',selection:sheetId??trainId??equippedId??''});},[page,sheetId,trainId,equippedId]);
 useEffect(()=>()=>{if(swapTimer.current)clearTimeout(swapTimer.current);},[]);
 useEffect(()=>{if(!collected)return;const timer=setTimeout(()=>setCollected(null),7000);return()=>clearTimeout(timer);},[collected]);

 // Celebrate a tier that went up while this screen is mounted; never on first render.
 const tiers=useRef<Record<string,number>|null>(null);
 useEffect(()=>{
  const next=tierOf(state),previous=tiers.current;tiers.current=next;
  if(!previous)return;
  const id=Object.keys(next).find(key=>previous[key]!==undefined&&next[key]>previous[key]);const def=id?combatCompanionDef(id):undefined;
  if(!id||!def)return;
  const tier=next[id],caps=COMPANION_STAGE_CAPS[def.rarity];
  const show=()=>setAscension({id,tier,fromCap:caps[Math.max(0,tier-1)],toCap:caps[Math.min(3,tier)]});
  if(trainId||sheetId){setTrainId(null);setSheetId(null);swapTimer.current=setTimeout(show,MODAL_SWAP_MS);}else show();
 },[state]);

 // Collect-all summary: compare the snapshot from before the first claim with the confirmed state.
 useEffect(()=>{
  const run=pending.current;if(!run?.finished||run.before===state)return;
  pending.current=null;setCollected(collectedBetween(run.before,state));
 },[state,finishTick]);

 const sanctuary=state.account.companionSanctuary;
 const ready=useMemo(()=>{
  const items:ReadyItem[]=[],next:number[]=[];
  const trainingLevel=Math.max(0,Math.min(3,sanctuary?.trainingGroundLevel??0)),essenceLevel=Math.max(0,Math.min(3,sanctuary?.essenceBasinLevel??0));
  if(essenceLevel){const last=sanctuary?.lastEssenceClaimAtMs,periods=last===undefined?0:Math.min(2,Math.floor(Math.max(0,now-last)/WEEK));
   if(last===undefined)items.push({key:'essence',kind:'essence',command:{type:'companion_essence'},value:0,timer:true});
   else if(periods>=1)items.push({key:'essence',kind:'essence',command:{type:'companion_essence'},value:COMPANION_SANCTUARY_WEEKLY_ESSENCE[essenceLevel]*periods,timer:false});
   else next.push(last+WEEK);}
  if(trainingLevel){const last=sanctuary?.lastTrainingClaimAtMs,days=last===undefined?0:Math.min(7,Math.floor(Math.max(0,now-last)/DAY));
   if(last===undefined)items.push({key:'training',kind:'training',command:{type:'companion_training'},value:0,timer:true});
   else if(days>=1)items.push({key:'training',kind:'training',command:{type:'companion_training'},value:COMPANION_SANCTUARY_TRAINING_XP_PER_DAY[trainingLevel]*days,timer:false});
   else next.push(last+DAY);}
  const claims=new Set(state.account.companionBondRewardClaims??[]);
  for(const id of state.account.unlockedCombatCompanionIds??[]){const p=state.account.combatCompanionProgress?.[id];if(!p)continue;
   for(const level of [2,4,6,8] as const)if(p.bondLevel>=level&&!claims.has(id+':'+level))items.push({key:'bond:'+id+':'+level,kind:'bond',command:{type:'companion_bond_reward',args:{id,level}},value:COMPANION_BOND_ESSENCE_REWARDS[level],timer:false});}
  for(const milestone of view.codex.milestones)if(milestone.complete&&!milestone.claimed)items.push({key:'codex:'+milestone.id,kind:'codex',command:{type:'companion_codex',args:{id:milestone.id}},value:milestone.reward.companionEssence,timer:false});
  return {items,nextAt:next.length?Math.min(...next):undefined};
 },[sanctuary,now,state.account.companionBondRewardClaims,state.account.unlockedCombatCompanionIds,state.account.combatCompanionProgress,view.codex.milestones]);
 const tiles=(['essence','training','bond','codex'] as const).flatMap(kind=>{
  const rows=ready.items.filter(item=>item.kind===kind);if(!rows.length)return [];
  const timer=rows.every(row=>row.timer),value=rows.reduce((sum,row)=>sum+row.value,0);
  const label=kind==='essence'?h('Essence Basin'):kind==='training'?h('Daily XP'):kind==='bond'?h('Bond reward'):h('Codex reward');
  const text=timer?h('Timer'):kind==='codex'&&!value?String(rows.length):'+'+amount(value);
  return [{kind,label:rows.length>1&&(kind==='bond'||kind==='codex')?label+' ×'+rows.length:label,text,tone:kind==='training'?C.warning:kind==='codex'?accent:C.special}];
 });

 const run=async(commands:readonly GameCommand[])=>{
  if(lock.current||!commands.length)return;lock.current=true;setBusy(true);setError('');setCollected(null);
  pending.current={before:state,finished:false};let applied=0;
  try{for(const command of commands){await onCommand(command);applied++;}}catch(e){setError(companionError(language,e));}
  finally{
   // Nothing confirmed: drop the snapshot so a later, unrelated change never reads as a claim.
   if(!applied)pending.current=null;else if(pending.current)pending.current.finished=true;
   setFinishTick(tick=>tick+1);lock.current=false;setBusy(false);
  }
 };
 const act=async(command:GameCommand,after?:()=>void)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError('');
  try{await onCommand(command);after?.();}catch(e){setError(companionError(language,e));}finally{lock.current=false;setBusy(false);}
 };
 const openSheet=(id:string)=>{setError('');setSheetId(id);};
 const swap=(close:()=>void,open:()=>void)=>{close();if(swapTimer.current)clearTimeout(swapTimer.current);swapTimer.current=setTimeout(open,MODAL_SWAP_MS);};

 const entries=useMemo(()=>roster.filter(def=>def.id!==equippedId).map((def):Entry=>{
  const model=models.get(def.id),progress=model?.owned?model.progress:undefined;
  if(model&&progress){const canTrain=progress.level<model.levelCap&&affordable(economy,model.nextLevelCost);return {def,owned:true,power:power(def.id),level:progress.level,canTrain,ready:false,ratio:1};}
  const guidance=companionUnlockGuidance(state,def),recruitable=guidance.ready&&companionCanRecruitFromRequirements(def);
  return {def,owned:false,power:0,level:0,canTrain:false,ready:recruitable,ratio:def.unlockRequirements.length?guidance.progress.ratio:-1};
 }).sort((a,b)=>Number(b.owned)-Number(a.owned)||b.power-a.power||Number(b.ready)-Number(a.ready)||b.ratio-a.ratio||a.def.name.localeCompare(b.def.name)),[roster,models,equippedId,economy,state]);
 const visible=entries.filter(entry=>role==='all'||entry.def.role===role);
 const ownedCount=roster.filter(def=>models.get(def.id)?.owned).length;
 const columns=gridWidth>=560?4:3,cardWidth=gridWidth?Math.floor((gridWidth-spacing.sm*(columns-1))/columns):0;
 const equipped=equippedId?models.get(equippedId):undefined;

 const wallet=<View style={s.wallet}>
   {[{id:'essence',value:economy.companionEssence,label:h('Essence'),tone:C.special},{id:'bondstones',value:economy.bondstones,label:h('Bondstones'),tone:C.info},{id:'gold',value:economy.gold,label:h('Gold'),tone:C.warning}].map(item=><View key={item.id} accessibilityLabel={item.label+' '+amount(item.value)} style={s.walletItem}><ResourceIcon resourceId={item.id} size={18}/><Text style={[s.walletValue,{color:item.tone}]} numberOfLines={1}>{amount(item.value)}</Text></View>)}
  </View>;
 const collectedCard=collected?<View accessibilityLiveRegion="polite" style={s.collected}>
   <View style={s.rowCenter}><Text style={s.collectedMark}>✓</Text><Text style={[s.strong,s.flex]}>{h('Collected')}</Text><Pressable accessibilityRole="button" accessibilityLabel={h('Dismiss')} onPress={()=>setCollected(null)} style={s.iconButton}><Text style={s.muted}>✕</Text></Pressable></View>
   {collected.timersOnly?<Text style={s.body}>{h('Timers started. Come back when they fill.')}</Text>:<View style={s.collectedRow}>
    {collected.essence?<Text style={s.body}><Text style={[s.strong,{color:C.special}]}>+{amount(collected.essence)}</Text> {h('Essence')}</Text>:null}
    {collected.xp?<Text style={s.body}><Text style={[s.strong,{color:C.warning}]}>+{amount(collected.xp)}</Text> {h('Companion XP')}</Text>:null}
    {collected.bondstones?<Text style={s.body}><Text style={[s.strong,{color:C.info}]}>+{amount(collected.bondstones)}</Text> {h('Bondstones')}</Text>:null}
   </View>}
   {collected.levelUps.slice(0,3).map(row=><Text key={row.id} style={[s.body,{color:C.good}]}>{h('{name} reached Lv {level}',{name:row.name,level:row.level})}</Text>)}
  </View>:null;
 const errorLine=error?<Text accessibilityLiveRegion="assertive" style={s.error}>{h('Action failed')} · {error}</Text>:null;

 return <View style={s.root}>
  {page?<>
   <Pressable accessibilityRole="button" accessibilityLabel={h('Back to companions')} onPress={()=>{setPage(null);setError('');}} style={({pressed})=>[s.backRow,pressed&&s.pressed]}><Text style={s.backText}>‹ {h('Back to companions')}</Text></Pressable>
   <View style={s.subHeader}>
    {sectionGuide(<Text accessibilityRole="header" style={s.title}>{page==='Codex'?h('Codex'):h('Sanctuary')}</Text>)}
    <View style={s.walletInline}>
     {[{id:'essence',value:economy.companionEssence,label:h('Essence'),tone:C.special},{id:'bondstones',value:economy.bondstones,label:h('Bondstones'),tone:C.info},{id:'gold',value:economy.gold,label:h('Gold'),tone:C.warning}].map(item=><View key={item.id} accessibilityLabel={item.label+' '+amount(item.value)} style={s.walletItem}><ResourceIcon resourceId={item.id} size={16}/><Text style={[s.walletValueSmall,{color:item.tone}]} numberOfLines={1}>{amount(item.value)}</Text></View>)}
    </View>
   </View>
   {page==='Sanctuary'?collectedCard:null}
   {errorLine}
   {page==='Sanctuary'?<CompanionSanctuaryV2 state={state} now={now} busy={busy} onAct={command=>act(command)} onClaim={command=>run([command])} onOpenChallenges={()=>setChallenges(true)} onNavigateSource={onNavigateSource}/>
    :<CompanionCodexV2 state={state} now={now} busy={busy} onAct={command=>act(command)} onOpenCompanion={openSheet}/>}
  </>:<>
  <View style={s.header}>
   {sectionGuide(<Text accessibilityRole="header" style={s.title}>{companionTranslator(language)('Companions')}</Text>)}
   <Pressable accessibilityRole="button" accessibilityLabel={h('Sanctuary')} onPress={()=>setPage('Sanctuary')} style={({pressed})=>[s.headerChip,pressed&&s.pressed]}><Text style={s.headerChipText}>{h('Sanctuary')}</Text></Pressable>
   <Pressable accessibilityRole="button" accessibilityLabel={h('Codex')+' · '+h('{owned} of {total}',{owned:ownedCount,total:roster.length})} onPress={()=>setPage('Codex')} style={({pressed})=>[s.headerChip,pressed&&s.pressed]}><Text style={s.headerChipText}>{h('Codex')} · {ownedCount}/{roster.length}</Text></Pressable>
  </View>
  {wallet}
  {legacyReports.length>0?<View style={s.ready}>
   <Text accessibilityRole="header" style={s.readyTitle}>{h('Outstanding expeditions')}</Text>
   <Text style={s.body}>{h('Collect existing expedition rewards here. No new expeditions can be started.')}</Text>
   {legacyReports.map(row=><View key={row.assignmentId} style={s.rowCenter}>
    <View style={s.flex}><Text style={s.strong}>{companionContent(language,companionMission(row.missionId)?.name??row.missionId)}</Text><Text style={s.muted}>{row.companionIds.map(id=>combatCompanionDef(id)?.name??id).join(' · ')}</Text></View>
    {row.status==='completed'?<GameButton compact title={h('Claim expedition')} disabled={busy} onPress={()=>act({type:'companion_assignment_claim',args:{id:row.assignmentId}})}/>:<Text style={s.muted}>{waitText(Date.parse(row.endsAt)-now)}</Text>}
   </View>)}
  </View>:null}

  {collected?collectedCard:ready.items.length?<View style={s.ready}>
   <View style={s.rowBetween}><Text style={s.readyTitle}>{h('Ready now')}</Text><Text style={s.readyKicker}>{h('Sanctuary')}</Text></View>
   <View style={s.tiles}>{tiles.map(tile=><View key={tile.kind} accessible accessibilityLabel={tile.label+' · '+tile.text} style={s.tile}><Text style={[s.tileValue,{color:tile.tone}]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7}>{tile.text}</Text><Text style={s.tileLabel} numberOfLines={2}>{tile.label}</Text></View>)}</View>
   <GameButton title={busy?h('Collecting…'):ready.items.every(item=>item.timer)?h('Start timers'):h('Collect all')} loading={busy} disabled={busy} onPress={()=>run(ready.items.map(item=>item.command))}/>
  </View>:<Pressable accessibilityRole="button" onPress={()=>setPage('Sanctuary')} style={({pressed})=>[s.quiet,pressed&&s.pressed]}>
   <View style={s.quietDot}/><Text style={[s.body,s.flex]}>{ready.nextAt?h('Nothing to collect. Next: {time}',{time:waitText(ready.nextAt-now)}):h('Nothing to collect right now.')}</Text><Text style={s.link}>{h('Sanctuary')} ›</Text>
  </Pressable>}
  {errorLine}

  {equipped?.progress?<Pressable accessibilityRole="button" accessibilityLabel={equipped.def.name+' · '+h('Assisting')} onPress={()=>openSheet(equipped.def.id)} style={({pressed})=>[s.assist,pressed&&s.pressed]}>
   <View style={[s.assistArt,{borderColor:companionRarityBorder(equipped.def.rarity,C.dark)}]}>{companionArtSource(equipped.def.id)?<Image source={companionArtSource(equipped.def.id)} resizeMode="contain" style={s.assistImage}/>:null}</View>
   <View style={s.flex}>
    <Text style={s.assistKicker}>{h('Assisting')}</Text>
    <Text style={s.assistName} numberOfLines={1}>{equipped.def.name}</Text>
    <Text style={s.muted} numberOfLines={1}>{h('Level')} {equipped.progress.level} · {h('Bond')} {equipped.progress.bondLevel} · {h('Power')} {amount(power(equipped.def.id))}</Text>
   </View>
   <GameButton compact title={h('Train')} onPress={()=>setTrainId(equipped.def.id)}/>
  </Pressable>:<View style={s.quiet}><View style={s.flex}><Text style={s.strong}>{h('No companion assisting')}</Text><Text style={s.muted}>{h('Pick one from your companions below.')}</Text></View></View>}

  <View style={s.rowBetween}>
   <Text accessibilityRole="header" style={s.sectionTitle}>{h('Your companions')} <Text style={s.mutedInline}>{h('{owned} of {total}',{owned:ownedCount,total:roster.length})}</Text></Text>
  </View>
  <View accessibilityRole="tablist" style={s.filters}>{(['all',...ROLES] as const).map(key=>{const selected=role===key,tone=key==='all'?C.text:companionRoleTone(key,C);return <Pressable key={key} accessibilityRole="tab" accessibilityState={{selected}} onPress={()=>setRole(key)} style={({pressed})=>[s.filter,selected&&s.filterSelected,pressed&&s.pressed]}><Text style={[s.filterText,{color:selected?C.bg:tone}]}>{key==='all'?h('All'):ROLE_GLYPH[key]+' '+companionLabel(language,key)}</Text></Pressable>;})}</View>
  <View onLayout={(event:LayoutChangeEvent)=>setGridWidth(event.nativeEvent.layout.width)} style={s.grid}>
   {cardWidth?visible.map(entry=><CompanionCard key={entry.def.id} entry={entry} width={cardWidth} C={C} s={s} h={h} language={language} onPress={()=>openSheet(entry.def.id)}/>):null}
   {!visible.length?<Text style={s.muted}>{h('No companions match this filter.')}</Text>:null}
  </View>

  {onOpenScouting?<View style={s.footer}>
   <Pressable accessibilityRole="button" onPress={()=>{onOpenScouting();}} style={({pressed})=>[s.footerLink,pressed&&s.pressed]}><Text style={s.footerMuted}>{h('Expeditions now live in Exploration')} →</Text></Pressable>
  </View>:null}
  </>}

  {challenges?<CombatCompanionPanel state={state} now={now} onCommand={onCommand} onNavigateSource={onNavigateSource} challengesOnly={{onClose:()=>setChallenges(false)}}/>:null}

  <CompanionSheet id={sheetId} state={state} models={models} power={power} busy={busy} error={error} s={s} C={C} h={h} language={language} reduceMotion={reduceMotion}
   onClose={()=>{setSheetId(null);setError('');}}
   onTrain={id=>swap(()=>setSheetId(null),()=>setTrainId(id))}
   onCommand={(command,after)=>act(command,after)}/>

  <GameModalSurface visible={trainId!==null} onClose={()=>{if(!busy)setTrainId(null)}} reduceMotion={reduceMotion} surfaceStyle={s.trainSurface}>
   <GameModalHeader domain="companions" title={trainId?combatCompanionDef(trainId)?.name??'':''} onClose={()=>setTrainId(null)}/>
   {trainId?<ScrollView contentContainerStyle={s.trainBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <CompanionTrainingV50Panel key={trainId} state={state} now={now} onCommand={onCommand} initialSelection={trainId} showPicker={false} onNavigateSource={source=>{setTrainId(null);if(source.kind==='companion'){if(source.section==='Sanctuary')setPage('Sanctuary');return;}onNavigateSource?.(source);}}/>
   </ScrollView>:null}
  </GameModalSurface>

  <AscensionMoment moment={ascension} s={s} C={C} h={h} reduceMotion={reduceMotion} onClose={()=>setAscension(null)} onTrain={id=>swap(()=>setAscension(null),()=>setTrainId(id))}/>
 </View>;
}

type Styles=ReturnType<typeof makeStyles>;
type Hub=(key:CompanionHubKey,values?:Record<string,string|number>)=>string;
type Entry={def:CompanionDefinition;owned:boolean;power:number;level:number;canTrain:boolean;ready:boolean;ratio:number};

function CompanionCard({entry,width,C,s,h,language,onPress}:{entry:Entry;width:number;C:ThemeColors;s:Styles;h:Hub;language:ReturnType<typeof useGameLanguage>;onPress:()=>void}){
 const {def,owned}=entry,art=companionArtSource(def.id),rarity=companionRarityBorder(def.rarity,C.dark),roleTone=companionRoleTone(def.role,C);
 const sub=owned?h('Level')+' '+entry.level:entry.ready?h('Ready to recruit'):entry.ratio>=0?h('{pct}% found',{pct:Math.round(entry.ratio*100)}):companionContent(language,def.origin.name);
 const a11y=[def.name,companionLabel(language,def.role),sub,entry.canTrain?h('Can train'):''].filter(Boolean).join(' · ');
 return <Pressable accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={({pressed})=>[s.card,{width},entry.ready&&{borderColor:C.special},pressed&&s.pressed]}>
  <Text style={[s.cardRole,{color:roleTone}]}>{ROLE_GLYPH[def.role as Role]??'•'}</Text>
  {entry.canTrain||entry.ready?<View style={[s.cardDot,{backgroundColor:entry.ready?C.special:C.good}]}/>:null}
  <View style={!owned&&!entry.ready?s.cardLocked:null}>{art?<Image source={art} resizeMode="contain" style={s.cardArt}/>:<View style={s.cardArt}/>}</View>
  <Text style={s.cardName} numberOfLines={2}>{def.name}</Text>
  <Text style={[s.cardSub,entry.ready&&{color:C.special}]} numberOfLines={1}>{sub}</Text>
  <View style={[s.cardRarity,{backgroundColor:rarity}]}/>
 </Pressable>;
}

function CompanionSheet({id,state,models,power,busy,error,s,C,h,language,reduceMotion,onClose,onTrain,onCommand}:{id:string|null;state:GameState;models:Map<string,ReturnType<typeof combatCompanionUiModels>[number]>;power:(id:string)=>number;busy:boolean;error:string;s:Styles;C:ThemeColors;h:Hub;language:ReturnType<typeof useGameLanguage>;reduceMotion:boolean;onClose:()=>void;onTrain:(id:string)=>void;onCommand:(command:GameCommand,after?:()=>void)=>void}){
 const {height}=useWindowDimensions(),model=id?models.get(id):undefined;
 const amount=(value:number)=>value.toLocaleString(language);
 const body=(()=>{
  if(!model)return null;
  const {def,progress}=model,art=companionArtSource(def.id),affinity=companionAffinity(def),rarity=companionRarityBorder(def.rarity,C.dark);
  const status=companionAvailability(state,def.id),idle=(()=>{try{assertCompanionIdle(state,def.id);return true;}catch{return false;}})();
  const guidance=progress?undefined:companionUnlockGuidance(state,def),recruitable=!!guidance?.ready&&companionCanRecruitFromRequirements(def);
  const bondUnlocked=!!progress?.bondTraitUnlocked;
  return <>
   <ScrollView contentContainerStyle={s.sheetBody} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.sheetHero}>
     <View style={[s.sheetArt,{borderColor:rarity}]}>{art?<Image source={art} resizeMode="contain" style={s.sheetImage}/>:null}</View>
     <View style={[s.flex,s.gapXs]}>
      <View style={s.chips}>
       <Text style={[s.chip,{color:companionRoleTone(def.role,C)}]}>{ROLE_GLYPH[def.role as Role]} {companionLabel(language,def.role)}</Text>
       <Text style={s.chip}>{COMPANION_AFFINITIES[affinity].glyph} {companionContent(language,COMPANION_AFFINITIES[affinity].label)}</Text>
       <Text style={[s.chip,{color:rarity}]}>{companionLabel(language,def.rarity)}</Text>
      </View>
      <Text style={s.body}>{companionContent(language,def.description)}</Text>
     </View>
    </View>
    {progress?<View style={s.stats}>
     {[{label:h('Level'),value:progress.level+'/'+model.levelCap},{label:h('Power'),value:amount(power(def.id))},{label:h('Bond'),value:String(progress.bondLevel)},{label:h('Tier'),value:progress.ascensionTier+'/3'}].map(stat=><View key={stat.label} style={s.stat}><Text style={s.statLabel}>{stat.label}</Text><Text style={s.statValue}>{stat.value}</Text></View>)}
    </View>:null}
    {progress&&status.status!=='available'&&status.status!=='equipped'?<Text style={[s.body,{color:C.warning}]}>{companionContent(language,status.label)}</Text>:null}
    <Text accessibilityRole="header" style={s.sheetSection}>{h('Abilities')}</Text>
    <View style={s.ability}><Text style={[s.abilityIcon,{color:companionRoleTone(def.role,C)}]}>{ROLE_GLYPH[def.role as Role]}</Text><View style={s.flex}><Text style={s.strong}>{companionCombatAbilityName(language,def.id,def.activeAbility.name)} <Text style={s.mutedInline}>· {h('Active · {seconds}s',{seconds:def.activeAbility.cooldownSeconds})}</Text></Text><Text style={s.muted}>{companionContent(language,def.activeAbility.description)}</Text></View></View>
    <View style={s.ability}><Text style={s.abilityIcon}>{COMPANION_AFFINITIES[affinity].glyph}</Text><View style={s.flex}><Text style={s.strong}>{h('Passive')}</Text><Text style={s.muted}>{companionContent(language,def.passiveAbility.description)}</Text></View></View>
    <View style={[s.ability,!bondUnlocked&&s.dim]}><Text style={s.abilityIcon}>♥</Text><View style={s.flex}><Text style={s.strong}>{companionCombatBondName(language,def.id,def.bondTrait.name)} <Text style={s.mutedInline}>· {bondUnlocked?h('Bond trait'):h('Unlocks at Bond {level}',{level:BOND_TRAIT_LEVEL})}</Text></Text><Text style={s.muted}>{companionContent(language,def.bondTrait.description)}</Text></View></View>
    {guidance?<>
     <Text accessibilityRole="header" style={s.sheetSection}>{recruitable?h('Ready to recruit'):h('How to recruit')}</Text>
     {!def.unlockRequirements.length?<Text style={s.body}>{companionContent(language,def.origin.name)}</Text>:null}
     {def.unlockRequirements.map((req,index)=>{const p=guidance.progress.requirements[index];return <View key={index} style={s.requirement}><Text style={[s.requirementMark,{color:p?.complete?C.good:C.muted}]}>{p?.complete?'✓':'○'}</Text><Text style={[s.body,s.flex]}>{companionContent(language,req.description)}</Text>{p&&!p.complete?<Text style={s.muted}>{amount(p.current)}/{amount(p.total)}</Text>:null}</View>;})}
    </>:null}
    {error?<Text accessibilityLiveRegion="assertive" style={s.error}>{h('Action failed')} · {error}</Text>:null}
   </ScrollView>
   <View style={s.sheetActions}>
    {progress?<>
     <GameButton compact tone="secondary" title={h('Train')} disabled={busy} onPress={()=>onTrain(def.id)} style={s.sheetSecondary}/>
     {model.equipped?<GameButton tone="secondary" title={h('Stop assisting')} disabled={busy} onPress={()=>onCommand({type:'companion_unequip'})} style={s.flex}/>
      :<GameButton title={h('Make assisting')} disabled={busy||!idle} loading={busy} onPress={()=>onCommand({type:'companion_equip',args:{id:def.id}},onClose)} style={s.flex}/>}
    </>:recruitable?<GameButton title={h('Recruit')} loading={busy} disabled={busy} onPress={()=>onCommand({type:'companion_recruit',args:{id:def.id}})} style={s.flex}/>:null}
   </View>
  </>;
 })();
 return <GameModalSurface visible={!!model} onClose={onClose} reduceMotion={reduceMotion} surfaceStyle={{maxHeight:height*.9}}>
  <GameModalHeader domain="companions" title={model?.def.name??''} onClose={onClose}/>
  {body}
 </GameModalSurface>;
}

function AscensionMoment({moment,s,C,h,reduceMotion,onClose,onTrain}:{moment:Ascension|null;s:Styles;C:ThemeColors;h:Hub;reduceMotion:boolean;onClose:()=>void;onTrain:(id:string)=>void}){
 const scale=useRef(new Animated.Value(1)).current,def=moment?combatCompanionDef(moment.id):undefined,art=moment?companionArtSource(moment.id):undefined;
 useEffect(()=>{
  if(!moment||reduceMotion){scale.setValue(1);return;}
  scale.setValue(.82);Animated.spring(scale,{toValue:1,friction:6,tension:70,useNativeDriver:true}).start();
 },[moment?.id,moment?.tier,reduceMotion]);
 return <GameModalSurface visible={!!moment} onClose={onClose} presentation="fullscreen" reduceMotion={reduceMotion} surfaceStyle={s.momentSurface}>
  {moment&&def?<View style={s.moment}>
   <View pointerEvents="none" style={s.momentStage}>
    {[0,36,72,108,144].map(angle=><View key={angle} style={[s.ray,{transform:[{rotate:angle+'deg'}]}]}/>)}
    <View style={s.glowOuter}/><View style={s.glowInner}/>
   </View>
   <Text style={s.momentKicker}>{h('Ascension complete')}</Text>
   <Text accessibilityRole="header" style={s.momentTitle}>{h('Tier {tier}',{tier:moment.tier})}</Text>
   <Animated.View style={[s.momentArtWrap,{transform:[{scale}]}]}>{art?<Image source={art} resizeMode="contain" style={s.momentArt}/>:null}</Animated.View>
   <Text style={s.momentName}>{def.name}</Text>
   <View style={s.momentStats}>
    <View style={s.momentStat}><Text style={s.statLabel}>{h('Level cap')}</Text><Text style={s.statValue}>{moment.fromCap} → <Text style={{color:C.good}}>{moment.toCap}</Text></Text></View>
    <View style={s.momentStat}><Text style={s.statLabel}>{h('Tier')}</Text><Text style={s.statValue}>{moment.tier}/3</Text></View>
   </View>
   <View style={s.momentActions}>
    <GameButton tone="secondary" title={h('Open training')} onPress={()=>onTrain(moment.id)} style={s.flex}/>
    <GameButton title={h('Continue')} onPress={onClose} style={s.flex}/>
   </View>
  </View>:null}
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors,accent:string){return StyleSheet.create({
 root:{gap:spacing.md},flex:{flex:1,minWidth:0},gapXs:{gap:spacing.xs},pressed:{opacity:.78},dim:{opacity:.62},
 rowCenter:{flexDirection:'row',alignItems:'center',gap:spacing.sm},rowBetween:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:spacing.sm},
 header:{flexDirection:'row',alignItems:'center',gap:spacing.sm,flexWrap:'wrap'},
 subHeader:{flexDirection:'row',alignItems:'baseline',justifyContent:'space-between',gap:spacing.sm,paddingBottom:spacing.sm,borderBottomWidth:1,borderBottomColor:C.line},
 walletInline:{flexDirection:'row',gap:spacing.md,alignItems:'center'},walletValueSmall:{...typography.caption,fontWeight:'700'},
 title:{...typography.hero,color:C.text,flex:1,minWidth:160},
 headerChip:{minHeight:44,justifyContent:'center',paddingHorizontal:spacing.md,borderRadius:22,borderWidth:1,borderColor:C.line},
 headerChipText:{...typography.caption,color:accent,fontWeight:'700'},
 wallet:{flexDirection:'row',flexWrap:'wrap',gap:spacing.lg,paddingBottom:spacing.sm,borderBottomWidth:1,borderBottomColor:C.line,marginTop:-spacing.xs},
 walletItem:{flexDirection:'row',alignItems:'center',gap:6},walletValue:{...typography.bodyStrong},
 ready:{gap:spacing.md,padding:spacing.md,borderRadius:radii.lg+4,borderWidth:1,borderColor:C.good,backgroundColor:C.goodSurface},
 readyTitle:{...typography.bodyStrong,color:C.text,fontSize:15},readyKicker:{...typography.caption,color:C.good,fontWeight:'700'},
 tiles:{flexDirection:'row',gap:spacing.sm},
 tile:{flex:1,minWidth:0,padding:spacing.sm,borderRadius:radii.md+2,backgroundColor:C.panel},
 tileValue:{fontSize:18,lineHeight:23,fontWeight:'800'},tileLabel:{...typography.caption,color:C.muted},
 collected:{gap:spacing.sm,padding:spacing.md,borderRadius:radii.lg+4,borderWidth:1,borderColor:C.good,backgroundColor:C.goodSurface},
 collectedMark:{width:24,height:24,borderRadius:12,overflow:'hidden',textAlign:'center',lineHeight:24,backgroundColor:C.good,color:C.bg,fontWeight:'800'},
 collectedRow:{flexDirection:'row',flexWrap:'wrap',columnGap:spacing.lg,rowGap:spacing.xs},
 iconButton:{width:44,height:44,alignItems:'center',justifyContent:'center',marginVertical:-spacing.sm,marginRight:-spacing.sm},
 quiet:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:52,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 quietDot:{width:8,height:8,borderRadius:4,backgroundColor:C.lineStrong},
 error:{...typography.caption,color:C.bad},
 assist:{flexDirection:'row',alignItems:'center',gap:spacing.md,padding:spacing.sm+2,borderRadius:radii.lg+2,borderWidth:1,borderColor:accent,backgroundColor:C.panel},
 assistArt:{width:64,height:64,borderRadius:radii.lg,borderWidth:1,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 assistImage:{width:58,height:58},
 assistKicker:{...typography.caption,color:C.good,fontWeight:'700'},assistName:{...typography.bodyStrong,color:C.text,fontSize:16},
 sectionTitle:{...typography.bodyStrong,color:C.text,fontSize:15,marginTop:spacing.xs},
 filters:{flexDirection:'row',flexWrap:'wrap',gap:6},
 filter:{minHeight:40,justifyContent:'center',paddingHorizontal:spacing.md,borderRadius:20,borderWidth:1,borderColor:C.line},
 filterSelected:{backgroundColor:C.text,borderColor:C.text},filterText:{...typography.caption,fontWeight:'700'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},
 card:{alignItems:'center',paddingTop:spacing.sm,paddingHorizontal:6,paddingBottom:0,borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,overflow:'hidden'},
 cardRole:{position:'absolute',top:6,left:8,fontSize:12,fontWeight:'700'},
 cardDot:{position:'absolute',top:9,right:9,width:8,height:8,borderRadius:4},
 cardLocked:{opacity:.4},cardArt:{width:64,height:64},
 cardName:{...typography.caption,color:C.text,fontWeight:'700',textAlign:'center',minHeight:32,marginTop:2},
 cardSub:{fontSize:11,lineHeight:15,color:C.muted,marginBottom:spacing.sm},
 cardRarity:{alignSelf:'stretch',height:3,marginHorizontal:-6},
 footer:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:spacing.sm},
 footerLink:{minHeight:44,justifyContent:'center'},footerEnd:{flexShrink:1},
 footerMuted:{...typography.caption,color:C.muted,fontWeight:'600'},
 link:{...typography.caption,color:accent,fontWeight:'700'},
 backRow:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},backText:{...typography.bodyStrong,color:accent},
 strong:{...typography.bodyStrong,color:C.text},body:{...typography.body,color:C.text},muted:{...typography.caption,color:C.muted},mutedInline:{...typography.caption,color:C.muted,fontWeight:'400'},
 sheetBody:{gap:spacing.md,paddingBottom:spacing.md},
 sheetHero:{flexDirection:'row',gap:spacing.md,alignItems:'center'},
 sheetArt:{width:104,height:104,borderRadius:radii.lg+4,borderWidth:1,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 sheetImage:{width:96,height:96},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:4},
 chip:{...typography.caption,fontWeight:'700',color:C.muted,paddingHorizontal:8,paddingVertical:3,borderRadius:10,overflow:'hidden',backgroundColor:C.panel2},
 stats:{flexDirection:'row',borderTopWidth:1,borderBottomWidth:1,borderColor:C.line},
 stat:{flex:1,paddingVertical:spacing.sm},statLabel:{...typography.caption,color:C.muted},statValue:{fontSize:17,lineHeight:22,fontWeight:'800',color:C.text},
 sheetSection:{...typography.caption,color:C.muted,fontWeight:'700',marginTop:spacing.xs},
 ability:{flexDirection:'row',gap:spacing.md,alignItems:'flex-start'},
 abilityIcon:{width:40,height:40,borderRadius:radii.md,overflow:'hidden',textAlign:'center',lineHeight:40,fontSize:17,color:C.muted,backgroundColor:C.panel2},
 requirement:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:36},requirementMark:{width:18,fontWeight:'800'},
 sheetActions:{flexDirection:'row',gap:spacing.sm,paddingTop:spacing.sm},sheetSecondary:{minWidth:104},
 trainSurface:{maxHeight:'92%'},trainBody:{paddingBottom:spacing.lg},
 momentSurface:{backgroundColor:C.bg},
 moment:{flex:1,alignItems:'center',justifyContent:'center',gap:spacing.sm,paddingHorizontal:spacing.lg},
 momentStage:{position:'absolute',top:0,right:0,bottom:0,left:0,alignItems:'center',justifyContent:'center',overflow:'hidden'},
 ray:{position:'absolute',width:14,height:900,borderRadius:7,backgroundColor:accent,opacity:.08},
 glowOuter:{position:'absolute',width:360,height:360,borderRadius:180,backgroundColor:accent,opacity:.1},
 glowInner:{position:'absolute',width:240,height:240,borderRadius:120,borderWidth:1.5,borderColor:accent,opacity:.45},
 momentKicker:{...typography.caption,color:accent,fontWeight:'700'},
 momentTitle:{...typography.hero,fontSize:32,lineHeight:40,color:C.text},
 momentArtWrap:{width:240,height:240,alignItems:'center',justifyContent:'center'},momentArt:{width:232,height:232},
 momentName:{...typography.title,color:C.text},
 momentStats:{flexDirection:'row',gap:spacing.sm,alignSelf:'stretch',maxWidth:420},
 momentStat:{flex:1,padding:spacing.sm,borderRadius:radii.md,backgroundColor:C.panel,alignItems:'center'},
 momentActions:{flexDirection:'row',gap:spacing.sm,alignSelf:'stretch',maxWidth:420,marginTop:spacing.md},
});}
