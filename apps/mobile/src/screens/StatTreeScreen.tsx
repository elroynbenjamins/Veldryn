/**
 * Stat tree screen (Stats 2.0): a character's stat growth, on its own screen.
 *
 * Split out of the combat build screen so Stats and Skills are two
 * destinations rather than two tabs of one: the Skills hub already offers them
 * as separate buttons, so a tab bar repeating that choice was a second set of
 * controls for a choice the player had already made.
 *
 * Stat growth has its own point pool, separate from talent points, and nothing
 * chosen here is saved to the character or sent to the server unless a server
 * tree is injected; the local board is a draft kept while the app is open.
 */
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textD} from '../i18n/screen-copy-d';
import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import type {ClassId,GameState} from '../core/types';
import {LoadoutTabStrip,type LoadoutTabSlot} from '../components/LoadoutTabStrip';
import {Panel} from '../components/Panel';
import {GameButton} from '../components/GameButton';
import type {PassiveTreeUiV2} from '../components/PassiveTreeV2Modal';
import type {ChoiceLoadoutRepositoryV2,LoadoutViewV2,LoadoutSlotV2,LoadoutActionV2} from '../core/choice-loadout-repository-v2';
import {CHOICE_LOADOUT_SLOT_COUNT,loadoutActivationBlockerV2,statTreeActivityMessageV2} from '../core/choice-loadout-repository-v2';
import {confirmedTreeDisplayTotalsV2} from '../core/stat-tree-display-v2';
import {CONSTELLATION_POLICY_VERSION_V2,statTreeV2,statTreeSanitizeV2} from '../core/stat-tree-concept-v2';
import {StatTreeLimitsV2} from '../components/StatTreeLimitsV2';
import {StatTreeBoardV2} from '../components/StatTreeBoardV2';
import {useLiveHuntProjection} from '../components/useLiveHuntProjection';
import {skillsV2PreviewFor} from '../content/skills-v2-preview';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,type ThemeColors} from '../theme/theme';

/** Local stat tree picks per character, kept while the app is open. */
const statPicks=new Map<string,readonly string[]>();
/** Dev and store-capture fixtures only: preload a character's local stat tree picks. */
export function seedStatTreePicksForReview(characterId:string|undefined,classId:ClassId,taken:readonly string[]){statPicks.set((characterId??'local')+':'+classId,taken);}

/** Subscribe only this small notice to the shared foreground hunt cursor.
 * Never issue a gameplay write or re-render the tree board on each hit tick. */
function PendingStatTreeNotice({state,styles}:{state:GameState;styles:ReturnType<typeof makeStyles>}){
 const language=useGameLanguage();
 const {fight,failure}=useLiveHuntProjection(state,true);
 const applied=!!fight&&!fight.cursor.projected.activity?.pendingSoloHuntTreeV2;
 const message=failure?'Saved. Live combat preview is unavailable; refresh or settle the activity to confirm when your updated stats apply.':fight?.stoppedReason?'Saved. Your next hunt uses your updated stats.':applied?'Your updated stats are now active in this hunt.':'Saved. Changes apply automatically after defeating the current enemy.';
 return <Panel style={styles.notice}><Text accessibilityLiveRegion="polite" style={styles.noticeText}>{textD(language,message)}</Text></Panel>;
}

export function StatTreeScreen({
 classId,level,characterLabel,characterId,onClose,passiveTree,loadoutRepository,authoritative,initialSlot,state,
}:{classId:ClassId;level:number;characterLabel?:string;characterId?:string;onClose?:()=>void;passiveTree?:PassiveTreeUiV2;loadoutRepository?:ChoiceLoadoutRepositoryV2;authoritative?:boolean;initialSlot?:LoadoutSlotV2;state?:GameState}){
 const [loadoutIndex,setLoadoutIndex]=useState<number>(initialSlot??0);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const data=skillsV2PreviewFor(classId);
 const language=useGameLanguage(),t=(source:string,params?:Record<string,string|number>)=>textD(language,source,params);

 // Self-loading: when a loadoutRepository is available but no passiveTree
 // was injected, load the tree from the repository directly.
 const [repoView,setRepoView]=useState<LoadoutViewV2|null>(null);
 const [repoError,setRepoError]=useState('');
 const [repoBusy,setRepoBusy]=useState(false);
 const pendingRef=useRef(false);
 const epochRef=useRef(0);
 const selfLoad=!passiveTree&&!!loadoutRepository;
 const repoRefresh=useCallback(async()=>{
  if(!loadoutRepository||pendingRef.current)return;
  const gen=epochRef.current;pendingRef.current=true;setRepoBusy(true);setRepoError('');
  try{const v=await loadoutRepository.refresh();if(epochRef.current===gen)setRepoView(v);}
  catch(e){if(epochRef.current===gen)setRepoError(gameErrorText(language,e,'Could not load stat tree.'));}
  finally{if(epochRef.current===gen){pendingRef.current=false;setRepoBusy(false);}}
 },[loadoutRepository]);
 useEffect(()=>{
  if(!selfLoad)return;
  epochRef.current++;pendingRef.current=false;setRepoView(null);
  void repoRefresh();
  return()=>{epochRef.current++;};
 },[selfLoad,repoRefresh]);
 // The tab strip picks which build's tree is being edited. Server builds are
 // slots 0 and 1; anything else falls back to the active slot.
 const repoSlot:LoadoutSlotV2=(loadoutIndex===1?1:0) as LoadoutSlotV2;
 const repoTabSlots:LoadoutTabSlot[]=selfLoad&&repoView?repoView.slots.map(x=>({
  name:x.name??t('Loadout {number}',{number:x.slot+1}),
  meta:!x.allowed?t('Locked'):repoView.activeSlot===x.slot?t('● Active'):x.tree?t('{count} nodes',{count:x.tree.nodes.filter(n=>n.allocated).length}):t('Empty'),
  locked:!x.allowed,
 })):Array.from({length:CHOICE_LOADOUT_SLOT_COUNT},(_,i)=>({name:t('Loadout {number}',{number:i+1})}));
 // Never leave the editor pointed at a slot this account cannot use.
 useEffect(()=>{
  if(repoTabSlots?.[loadoutIndex]?.locked)setLoadoutIndex(repoView?.activeSlot??0);
 },[repoTabSlots,loadoutIndex,repoView?.activeSlot]);
 // Open on the loadout the character is actually fighting with. The editor used
 // to start on slot 0 whatever was equipped, so points spent on opening the
 // screen went into an inactive build and never reached the character sheet.
 // Only the first load jumps: after that the player's own tab choice stands.
 const landedRef=useRef(false);
 useEffect(()=>{landedRef.current=false;},[characterId,classId]);
 useEffect(()=>{
  if(landedRef.current||!repoView)return;
  landedRef.current=true;
  // A caller that opened this screen from a specific loadout already chose the
  // tab; only an unaddressed open lands on whatever build is equipped.
  if(initialSlot!==undefined)return;
  if(repoView.activeSlot!==null&&repoView.activeSlot!==loadoutIndex)setLoadoutIndex(repoView.activeSlot);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[repoView]);
 const repoTree=selfLoad?repoView?.slots.find(x=>x.slot===repoSlot)?.tree??null:null;
 // The character sheet and the combat engine read the active build's tree
 // alone. Editing another build is allowed, but it must not look applied:
 // the editor used to save in silence whether or not the slot could go live.
 const editingInactive=!!repoView&&repoView.activeSlot!==repoSlot;
 const activationBlocker=repoView?loadoutActivationBlockerV2(repoView,repoSlot):null;
 const activeLoadoutName=repoView&&repoView.activeSlot!==null
  ?(repoView.slots.find(x=>x.slot===repoView.activeSlot)?.name??t('Loadout {number}',{number:repoView.activeSlot+1})):null;
 const repoExecute=useCallback(async(request:LoadoutActionV2)=>{
  if(!loadoutRepository||pendingRef.current)return;
  const gen=epochRef.current;pendingRef.current=true;setRepoBusy(true);setRepoError('');
  try{const v=await loadoutRepository.execute(request);if(epochRef.current===gen)setRepoView(v);
   // Select the edited slot only when the character has no active build at
   // all. Deliberately editing the other loadout must not silently switch
   // which build is live; the banner below offers that as a choice instead.
   if(v.activeSlot===null){const row=v.slots.find(x=>x.slot===repoSlot);
    if(row?.activationAllowed){const a=await loadoutRepository.execute({action:'activate',slot:repoSlot,expectedRevision:v.revision});if(epochRef.current===gen)setRepoView(a);}}
  }catch(e){if(epochRef.current===gen)setRepoError(gameErrorText(language,e,'Stat allocation not confirmed.'));void repoRefresh();}
  finally{if(epochRef.current===gen){pendingRef.current=false;setRepoBusy(false);}}
 },[loadoutRepository,repoSlot,repoRefresh]);

 // Resolve the effective tree: injected passiveTree, self-loaded repo tree, or none (local draft).
 const scopedTree=characterId?(
  (passiveTree?.classId===classId&&passiveTree.characterId===characterId?passiveTree:undefined)
  ??(repoTree?.classId===classId&&repoTree.characterId===characterId?repoTree:undefined)
 ):undefined;

 // Constellation auto-save: when the user changes stat picks with a repo-loaded tree,
 // save immediately through the repository (no manual save step).
 const constellation=repoTree?.version===CONSTELLATION_POLICY_VERSION_V2;
 const repoPicked=repoTree?.nodes.filter(n=>n.allocated).map(n=>n.id)??[];
 const localStatTree=statTreeV2(classId);
 /** The board's own sum is the raw authored total; the server clamps each stat
  * to its policy cap, so the two disagree once a stat reaches its ceiling —
  * Speed, Ward and the elemental channels all can. Hand the board the confirmed
  * totals whenever the server has them, or the screen promises a bonus the
  * character sheet will never show.
  *
  * The server view reports a Bps stat already divided by 100 and a flat stat
  * raw, while the board prints flat stats in the Character screen's display
  * units. Rebuild the capped raw amount and let the board's own formatter say
  * it, so +14 Attack keeps reading as +140 here and on the character sheet. */
 const confirmedTotals=useMemo(()=>repoTree?.effects?confirmedTreeDisplayTotalsV2(repoTree.effects):undefined,[repoTree]);
 const matching=constellation&&repoTree&&Object.hasOwn(localStatTree,'byId')&&repoTree.nodes.length===localStatTree.nodes.length&&new Set(repoTree.nodes.map(n=>n.id)).size===repoTree.nodes.length&&repoTree.nodes.every(n=>localStatTree.byId.has(n.id));
 const changeConstellation=useCallback((next:readonly string[])=>{
  if(!repoTree||!matching||!repoView||repoTree.busy||pendingRef.current||repoError)return;
  const added=next.filter(id=>!repoPicked.includes(id)),removed=repoPicked.filter(id=>!next.includes(id));
  const common={slot:repoSlot,expectedRevision:repoTree.revision};
  if(added.length&&!removed.length)void repoExecute({...common,action:'tree_route',nodeIds:added});
  else if(!added.length&&removed.length===1)void repoExecute({...common,action:'tree',operation:{kind:'refund',nodeId:removed[0]}});
  else if(!next.length&&repoPicked.length)void repoExecute({...common,action:'tree',operation:{kind:'reset'}});
 },[repoTree,matching,repoView,repoError,repoPicked,repoSlot,repoExecute]);

 // Local draft fallback (no repository available).
 const statKey=(characterId??'local')+':'+classId;
 const [statTaken,setStatTaken]=useState<readonly string[]>(()=>statTreeSanitizeV2(localStatTree,statPicks.get(statKey)??[],level));
 useEffect(()=>{
  setStatTaken(statTreeSanitizeV2(statTreeV2(classId),statPicks.get((characterId??'local')+':'+classId)??[],level));
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[classId,characterId,characterLabel,level]);
 const changeStats=(next:readonly string[])=>{statPicks.set(statKey,next);setStatTaken(next);};

 /** A repository was available but could not answer for this slot, so the board
  * below is the local draft: taps move points that are never sent anywhere.
  * Saying nothing here is what made the editor look like it simply did not
  * save, and made both loadout tabs show one tree, because the draft is keyed
  * by character and class with no slot in it. */
 const draftOnly=selfLoad&&!scopedTree&&!matching;

 /** The inline board is the primary editor whenever the client's own
  * constellation matches the saved one: it reads as a plain list of paths and
  * is far easier to spend points in than the pan-and-zoom map. The map stays
  * one tap away for planning routes and inspecting distant nodes. */
 const inlineBoard=selfLoad&&!!matching;
 const activityBlocked=!!scopedTree?.busy||(!scopedTree&&!!repoView?.busy&&repoView.busyReason!=='combat');

 // When repo is loading, show loading state.
 if(selfLoad&&!repoView&&!repoError)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><View style={s.topRow}><View style={s.flex}><Text accessibilityRole="header" style={s.title}>{t('Stats')}</Text><Text style={s.subtitle}>{t('Loading…')}</Text></View></View></ScrollView>;

 return <><ScrollView showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={s.root}
  showsVerticalScrollIndicator={false}>
  <View style={s.topRow}>
   <View style={s.flex}><Text accessibilityRole="header" style={s.title}>{t('Stats')}</Text>
    <Text style={s.subtitle}>{characterLabel&&characterLabel!==data.name?characterLabel+' · ':''}{contentText(language,data.name)} · {t(data.role)} · {t('Lv {level}',{level})}</Text></View>
   {onClose?<GameButton title={t('Close')} tone="secondary" compact onPress={onClose}/>:null}
  </View>
  <LoadoutTabStrip state={state} slots={repoTabSlots} selectedIndex={loadoutIndex} onSelect={setLoadoutIndex}/>
  {/* A server that has the build feature switched off is not an error the
      player can act on: fall back to the local board without a warning. */}
  {repoError&&repoError!=='feature_disabled'?<Text style={[s.previewText,{color:C.warning}]}>{t(repoError)}</Text>:null}
  {activityBlocked?<Panel style={s.notice}>
    <Text accessibilityRole="alert" style={s.noticeText}>{t(statTreeActivityMessageV2(scopedTree?.busyReason??repoView?.busyReason))}</Text>
    {selfLoad?<GameButton title={t('Refresh Stat Tree')} tone="secondary" compact loading={repoBusy} onPress={()=>{void repoRefresh();}}/>:null}
   </Panel>:null}
  {(!scopedTree||inlineBoard)&&!draftOnly&&!activityBlocked?<Text accessibilityRole="alert" style={s.previewText}>{t('Tap a node to assign a stat point. Reset is available above.')}</Text>:null}
  {draftOnly?<Panel style={s.notice}>
    <Text accessibilityRole="alert" style={s.noticeText}>
     {t('This loadout could not be loaded, so the board below is a preview only: points you spend here are not saved and do not change your character stats.')}</Text>
    <GameButton title={t('Try again')} tone="secondary" compact loading={repoBusy} onPress={()=>{void repoRefresh();}}/>
   </Panel>:null}
  {scopedTree&&!editingInactive&&state?.activity?.kind==='combat'&&state.activity.pendingSoloHuntTreeV2?<PendingStatTreeNotice state={state} styles={s}/>:null}
  {scopedTree&&editingInactive
   ?<Panel style={s.notice}>
     <Text accessibilityRole="alert" style={s.noticeText}>
      {activeLoadoutName?t('Not your equipped loadout — {name} is equipped. Points spent here do not change your character stats until this loadout is equipped.',{name:activeLoadoutName}):t('Not your equipped loadout. Points spent here do not change your character stats until this loadout is equipped.')}{activationBlocker?' '+t(activationBlocker):''}</Text>
     {activationBlocker?null:<GameButton title={t('Equip this loadout')} tone="secondary" compact loading={repoBusy}
       onPress={()=>{if(repoView)void repoExecute({action:'activate',slot:repoSlot,expectedRevision:repoView.revision});}}/>}
    </Panel>
   :null}
  <View style={s.section}>
   {scopedTree&&inlineBoard
   ?<StatTreeBoardV2 classId={classId} level={level} taken={repoPicked} blocked={repoBusy||!!repoError||activityBlocked}
      confirmedTotals={confirmedTotals} confirmedEffects={repoTree?.effects} pointsTotal={scopedTree.pointsTotal} onChange={changeConstellation}/>
   :scopedTree?<Panel style={s.panel}>
    {/* The saved tree is real but this build cannot draw it: its node set does
        not match the one shipped here. Show what the character actually has
        and say plainly why it cannot be edited, rather than offering a board
        that would describe a different tree. */}
    <View style={s.between}><Text style={s.sectionLabel}>{t('STAT TREE')}</Text><Text style={s.pointCount}>{t('{available} available / {earned} earned',{available:scopedTree.pointsAvailable,earned:scopedTree.pointsTotal})}</Text></View>
    {scopedTree.effects.length?confirmedTreeDisplayTotalsV2(scopedTree.effects).map(effect=><View key={effect.stat} style={s.between}><Text style={s.mutedSmall}>{t(effect.label)}</Text><Text style={s.statValue}>{contentText(language,effect.value)}</Text></View>)
      :<Text style={s.mutedSmall}>{t('No stat nodes allocated yet.')}</Text>}
    {scopedTree.version===CONSTELLATION_POLICY_VERSION_V2&&scopedTree.nodes.length===localStatTree.nodes.length&&new Set(scopedTree.nodes.map(n=>n.id)).size===localStatTree.nodes.length&&scopedTree.nodes.every(n=>localStatTree.byId.has(n.id))?<StatTreeLimitsV2 tree={localStatTree} taken={[]} confirmed confirmedEffects={scopedTree.effects}/>:null}
    <Text accessibilityRole="alert" style={s.helper}>{t('Your saved stat tree uses a newer layout than this version of the game can show. Your bonuses above are active. Update the app to spend points here.')}</Text>
   </Panel>:matching&&selfLoad?<StatTreeBoardV2 classId={classId} level={level} taken={repoPicked} blocked={repoBusy||!!repoError||activityBlocked} confirmedTotals={confirmedTotals} confirmedEffects={repoTree?.effects} onChange={changeConstellation}/>
   :<StatTreeBoardV2 classId={classId} level={level} taken={statTaken} blocked={activityBlocked} onChange={changeStats}/>}
  </View>
 </ScrollView></>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,paddingBottom:40,gap:spacing.md,maxWidth:720,width:'100%',alignSelf:'center'},
 flex:{flex:1,minWidth:0},topRow:{flexDirection:'row',alignItems:'center',gap:8},
 title:{...typography.hero,color:gameplayAccentV2(C,'magic')},subtitle:{...typography.caption,color:C.muted},
 previewText:{...typography.caption,color:C.muted,textAlign:'center'},
 notice:{gap:spacing.sm,borderColor:C.warning},
 noticeText:{...typography.caption,color:C.warning,lineHeight:16},
 section:{gap:spacing.md},panel:{gap:spacing.sm},
 sectionLabel:{...typography.bodyStrong,color:gameplayAccentV2(C,'magic')},
 statValue:{...typography.bodyStrong,color:C.text},
 mutedSmall:{...typography.caption,color:C.muted},
 helper:{...typography.body,color:C.muted},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'},
 pointCount:{...typography.bodyStrong,color:C.good},
});}
