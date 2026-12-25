import {countText} from '../i18n/context-text';
import {levelBadge,levelLabel,unitLabel} from '../i18n/unit-labels';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useGameplayText} from '../i18n/gameplay';
import React,{useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {FAITH_TIERS,FAITH_BLESSINGS,FAITH_BLESSING_GROUPS,faithBlessingDef,faithBlessingEffectLabel} from '../content/faith';
import {affordableFaithPracticeCount,blessingRows,faithLevel,faithPracticeAvailability,faithPracticeRefund,MAX_FAITH_PRACTICES,holyWaterAvailable,activeFaithPreferences} from '../core/faith';
import {progressWithinLevel} from '../core/progression';
import {formatGameNumber} from '../core/number-format';
import {progressAnticipation} from '../core/progress-anticipation';
import {SectionGuide} from './SectionGuide';
import {upgradeGuideText} from '../i18n/upgrade-guide';
import {ActivityArtwork} from './ActivityArtwork';
import {Panel} from './Panel';
import {GameButton} from './GameButton';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {textC} from '../i18n/screen-copy-c';

export function FaithPanel({state,onCommand,blessingsOnly=false}:{state:GameState;onCommand:(c:GameCommand)=>Promise<void>;blessingsOnly?:boolean}){
 const {gt,gl,language}=useGameplayText();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions();
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const [expandedGroups,setExpandedGroups]=useState<Record<string,boolean>>({});
 const pending=useRef(false);
 const c=state.character;if(!c)return null;
 const faith=activeFaithPreferences(state),level=faithLevel(state),water=holyWaterAvailable(state),totalXp=Math.max(faith.xp,state.skills.find(row=>row.skillId==='faith')?.xp??0),progress=progressWithinLevel(totalXp,level);
 const fmt=(value:number)=>formatGameNumber(value,state.settings.numberMode,state.settings.language);
 const anticipation=level>=100?{band:'none' as const,remaining:0}:progressAnticipation(progress.current,progress.need,{nearAt:.88,urgentAt:.97});
 const progressRatio=level>=100?1:Math.min(1,progress.current/Math.max(1,progress.need));
 const reservation=state.activity?.kind==='faith'?state.activity.faithPractice:undefined;
 const activeTierId=faith.practice?.tierId??reservation?.tierId,activeRemaining=faith.practice?.remaining??reservation?.remainingPractices??0;
 // Releasing an active session returns its unused Holy Water before validation.
 const switchWater=water+(reservation?faithPracticeRefund(reservation):0);
 const activeTier=FAITH_TIERS.find(row=>row.id===activeTierId),active=!!activeTier&&activeRemaining>0;
 const selectedCount=Object.keys(faith.selectedBlessingIds).length;
 const guideContext=upgradeGuideText(language,'Faith Lv. {level} · {water} Holy Water · {selected}/{total} blessings equipped',{level,water,selected:selectedCount,total:FAITH_BLESSING_GROUPS.length})+(active?'\n'+upgradeGuideText(language,'Practice is already active. Review its remaining rounds before switching.'):water===0&&level<100?'\n'+upgradeGuideText(language,'No Holy Water available. Collect more before starting a practice.'):'');
 const faithGuide=<SectionGuide scope={c.id} area="faith" section={blessingsOnly?'blessings':'practice'} placement="header" guide={{title:'Faith & Blessings',body:'Recover Holy Water, train Faith and choose one active blessing per category.',detail:'Holy Water is reserved when a practice starts. Unused Water is refunded when you stop or mastery ends the session.',topics:[{id:'blessings',title:'ACTIVE BLESSINGS',body:"Train Faith, then select one unlocked blessing per category. Changing a blessing replaces only that category's choice."}]}} context={guideContext} translate={value=>{const translated=upgradeGuideText(language,value);return translated===value?gl(value):translated;}}/>;
 const visibleBlessings=blessingRows(state),stackActions=width<(blessingsOnly?390:370)||Math.max(fontScale,state.settings.textScale)>=1.2;
 const run=async(command:GameCommand)=>{if(pending.current)return;pending.current=true;setBusy(true);setError('');try{await onCommand(command);}catch(e){setError(gameErrorText(language,e,"Action failed."));}finally{pending.current=false;setBusy(false);}};
 return <>
  {!blessingsOnly?<><Panel accentColor={C.special}>
   <View style={[s.heroRow,stackActions&&s.sectionHeadingStack]}><ActivityArtwork id="faith" size={40}/><View style={s.flex}><Text accessibilityRole="header" style={s.title}>{gt("Faith")} · {gt("Devotion")}</Text><Text style={s.progressText}>{fmt(totalXp)} {unitLabel(language,'XP')}</Text></View><View style={s.waterBadge}><Text style={s.waterValue}>{water.toLocaleString()}</Text><Text style={s.waterLabel}>{gt("HOLY WATER")}</Text></View>{faithGuide}</View><Text style={s.practiceNote}>{gt("Holy Water is reserved when a practice starts. Unused Water is refunded when you stop or mastery ends the session.")}</Text>
   <View style={s.progressMeta}><Text style={s.progressText}>{level>=100?gt("Faith mastered"):`${fmt(progress.current)} / ${fmt(progress.need)} ${unitLabel(language,'XP')} · ${Math.min(99,Math.floor(progressRatio*100))}%`}</Text><Text style={s.level}>{levelLabel(language,level)}</Text></View>
   <View style={s.track}><View style={[s.fill,{width:`${Math.max(level>=100?100:3,progressRatio*100)}%`}]}/></View>
   {anticipation.band!=='none'?<Text accessibilityLiveRegion="polite" style={s.progressText}>{gt('{xp} XP to Level {level}',{xp:fmt(Math.ceil(anticipation.remaining)),level:level+1})}</Text>:null}
   {active&&activeTier?<View style={s.activeCard}><View style={s.between}><View style={s.flex}><Text style={s.activeLabel}>{gt("Practice in progress").toLocaleUpperCase(language)}</Text><Text style={s.activeName}>{contentText(language,activeTier.name)}</Text><Text style={s.body}>{textC(language,'{count} remaining · {water} Holy Water each · {seconds}s each',{count:activeRemaining,water:activeTier.water,seconds:activeTier.seconds})}</Text></View><Text style={s.activeCount}>{activeRemaining}</Text></View><GameButton compact title={gt("Stop & refund unused")} tone="secondary" disabled={busy} onPress={()=>run({type:'stop'})}/></View>:null}
  </Panel>
  <View style={s.practiceList}>
   <Text style={s.practiceInstruction}>{gt("Tap a resource to begin practicing.")}</Text>
   {FAITH_TIERS.map(tier=>{const locked=tier.level>level,availability=faithPracticeAvailability(state,tier.id,1),selectedTier=activeTierId===tier.id,planned=active&&!selectedTier?Math.min(MAX_FAITH_PRACTICES,Math.floor(switchWater/tier.water)):affordableFaithPracticeCount(state,tier.id),canStart=availability.ready||(active&&!selectedTier&&switchWater>=tier.water),disabled=busy||(active&&selectedTier)||locked||!canStart||level>=100;return <Pressable key={tier.id} accessibilityRole="button" accessibilityLabel={textC(language,active&&selectedTier?'{name} practice in progress':locked?'{name} requires Faith level {level}':canStart?'Practice {name} for up to {count} rounds':'Need {water} Holy Water for {name}',{name:contentText(language,tier.name),level:tier.level,count:planned,water:tier.water})} accessibilityState={{disabled,selected:selectedTier}} disabled={disabled} onPress={()=>void run({type:'faith_practice',args:{tierId:tier.id,count:1}})} style={({pressed})=>[s.practiceCard,selectedTier&&s.practiceCardActive,(locked||!canStart)&&s.practiceCardLocked,pressed&&!disabled&&s.pressed]}>
    <View style={s.flex}><View style={s.inline}><Text style={s.practiceName}>{contentText(language,tier.name)}</Text>{selectedTier?<Text style={s.activeTag}>{gt("ACTIVE")}</Text>:locked?<Text style={s.lockTag}>{levelBadge(language,tier.level)}</Text>:null}</View><Text style={selectedTier?s.practiceActiveMeta:s.practiceMeta}>{selectedTier?gt("Practice in progress"):locked?textC(language,'Unlocks at Faith level {level}',{level:tier.level}):textC(language,'{count} practices · {water} Holy Water each · {seconds}s each',{count:planned.toLocaleString(),water:tier.water,seconds:tier.seconds})}</Text></View><Text style={s.practiceXp}>+{tier.xp.toLocaleString(language)} {unitLabel(language,'XP')}</Text>
   </Pressable>})}
  </View></>:null}
  <Panel>
   {error?<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{error}</Text>:null}
   {busy?<ActivityIndicator accessibilityLabel={gt("Saving...")} color={C.accent} size="small"/>:null}
   <View style={[s.sectionHeading,stackActions&&s.sectionHeadingStack]}><View style={s.flex}>{!blessingsOnly?<Text style={s.title}>{gt("ACTIVE BLESSINGS")}</Text>:null}<Text style={s.selectedBlessing}>{`${selectedCount}/${FAITH_BLESSING_GROUPS.length}`}</Text></View>{blessingsOnly?faithGuide:null}<View style={s.hideButton}><GameButton compact title={faith.hideWeakerBlessings?gt("Show all"):gt("Hide weaker")} tone="secondary" disabled={busy} onPress={()=>{if(faith.hideWeakerBlessings)setExpandedGroups(Object.fromEntries(FAITH_BLESSING_GROUPS.map(group=>[group.id,true])));else setExpandedGroups({});void run({type:'faith_hide',args:{enabled:!faith.hideWeakerBlessings}});}}/></View></View>
   <Text style={s.practiceNote}>{gt("Equip one blessing per category. Star useful alternatives to keep them visible.")}</Text>
   {FAITH_BLESSING_GROUPS.map(group=>{
    // Keep the equipped choice at the top, followed by available alternatives and locked goals.
    const equippedId=faith.selectedBlessingIds[group.id],equippedBlessing=faithBlessingDef(equippedId);
    const blessings=visibleBlessings.filter(row=>group.families.includes(row.family)).sort((a,b)=>
     Number(b.id===equippedId)-Number(a.id===equippedId)||Number(a.level>level)-Number(b.level>level)||b.level-a.level);
    if(!blessings.length)return null;
    const expanded=expandedGroups[group.id]??!equippedId;
    const shown=expanded?blessings:blessings.filter(row=>row.id===equippedId||faith.favoriteBlessingIds.includes(row.id));
    const hasAlternatives=blessings.length>0&&blessings.some(row=>row.id!==equippedId&&!faith.favoriteBlessingIds.includes(row.id));
    return <View key={group.id} style={s.blessingGroup}>
     <Pressable accessibilityRole="button" accessibilityState={{expanded,disabled:!hasAlternatives}} disabled={!hasAlternatives} onPress={()=>setExpandedGroups(previous=>({...previous,[group.id]:!expanded}))} style={s.blessingGroupHeader}>
      <View style={s.flex}><Text style={s.blessingGroupTitle}>{gt(group.id==='combat'?'Combat':group.id==='gathering'?'Gathering':group.id==='production'?'Production':'Experience')}</Text><Text style={s.blessingGroupMeta}>{equippedBlessing?gl(faithBlessingEffectLabel(equippedBlessing)):gt("No blessing selected")}</Text></View>
      <Text style={[s.blessingGroupMeta,equippedBlessing&&s.blessingGroupSelected]}>{equippedBlessing?'1/1':'0/1'} · {countText(language,FAITH_BLESSINGS.filter(row=>group.families.includes(row.family)&&row.level<=level).length,gt("unlocked"))}</Text>{hasAlternatives?<Text style={s.blessingGroupTitle}>{expanded?'⌃':'⌄'}</Text>:null}
     </Pressable>
     {shown.map(blessing=>{const locked=blessing.level>level,favorite=faith.favoriteBlessingIds.includes(blessing.id),equipped=faith.selectedBlessingIds[group.id]===blessing.id;return <View key={blessing.id} style={[s.blessingRow,stackActions&&s.blessingRowStack,equipped&&s.blessingEquipped,locked&&s.blessingLocked]}>
      <Pressable accessibilityRole="button" accessibilityLabel={gt(favorite?'Remove {name} from favorites':'Favorite {name}',{name:gl(blessing.name)})} accessibilityState={{selected:favorite,disabled:busy}} disabled={busy} onPress={()=>void run({type:'faith_favorite',args:{id:blessing.id,enabled:!favorite}})} style={({pressed})=>[s.starButton,pressed&&s.pressed]}><Text style={[s.star,favorite&&s.starActive]}>{favorite?'★':'☆'}</Text></Pressable>
      <View style={s.flex}><View style={s.inline}><Text style={s.blessingName}>{gl(blessing.name)}</Text>{equipped?<Text style={s.activeTag}>{gt("Equipped").toLocaleUpperCase(language)}</Text>:locked?<Text style={s.lockTag}>{levelBadge(language,blessing.level)}</Text>:null}</View><Text style={s.blessingMeta}>{gl(faithBlessingEffectLabel(blessing))} · {gt("Faith")} {blessing.level}</Text></View>
      <View style={[s.blessingAction,stackActions&&s.blessingActionStack]}><GameButton compact title={equipped?gt("Equipped"):locked?levelLabel(language,blessing.level):gt("Equip")} selected={equipped} disabled={busy||locked||equipped} tone={equipped?'primary':'secondary'} onPress={()=>run({type:'faith_blessing',args:{id:blessing.id}})}/></View>
     </View>})}
    </View>;
   })}
  </Panel>
 </>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 flex:{flex:1,minWidth:0},heroRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm},eyebrow:{...typography.caption,color:C.special,fontWeight:'900',letterSpacing:1},title:{...typography.title,color:C.text},body:{...typography.body,color:C.muted},waterBadge:{minWidth:74,flexShrink:1,alignItems:'center',paddingHorizontal:8,paddingVertical:6,borderWidth:1,borderColor:C.special,borderRadius:10,backgroundColor:C.specialSurface},waterValue:{...typography.title,color:C.special},waterLabel:{fontSize:11,lineHeight:16,color:C.muted,fontWeight:'700',textAlign:'center'},
 progressMeta:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:6},progressText:{...typography.caption,color:C.muted},level:{...typography.bodyStrong,color:C.accent},track:{height:8,borderRadius:5,backgroundColor:C.bg,overflow:'hidden'},fill:{height:'100%',borderRadius:5,backgroundColor:C.special},
 activeCard:{gap:6,padding:spacing.sm,borderWidth:1,borderColor:C.special,borderRadius:10,backgroundColor:C.specialSurface},activeLabel:{...typography.caption,color:C.special,fontWeight:'900',letterSpacing:.8},activeName:{...typography.bodyStrong,color:C.text},activeCount:{...typography.title,color:C.special},
 sectionHeading:{flexDirection:'row',alignItems:'center',gap:spacing.sm},sectionHeadingStack:{flexWrap:'wrap'},sectionLabel:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:.9},pressed:{opacity:.72},
 practiceNote:{...typography.caption,color:C.muted,lineHeight:17},practiceList:{gap:6},practiceInstruction:{fontSize:13,lineHeight:19,color:C.muted,textAlign:'center',fontWeight:'600',paddingBottom:2},practiceCard:{minHeight:64,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,paddingHorizontal:12,paddingVertical:10,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},practiceCardActive:{borderColor:C.good,backgroundColor:C.goodSurface},practiceCardLocked:{opacity:.78},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},inline:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6},practiceName:{...typography.bodyStrong,color:C.text},practiceMeta:{...typography.caption,color:C.muted},practiceActiveMeta:{...typography.caption,color:C.good,fontWeight:'800'},practiceXp:{...typography.caption,color:C.accentSoft,fontWeight:'900'},lockTag:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:.7},activeTag:{fontSize:9,color:C.good,fontWeight:'900',letterSpacing:.7},
 blessingGroup:{gap:2,marginTop:8},blessingGroupHeader:{minHeight:44,flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',alignItems:'center',gap:6,borderBottomWidth:1,borderBottomColor:C.line,paddingBottom:6},blessingGroupTitle:{...typography.bodyStrong,color:C.special},blessingGroupMeta:{...typography.caption,color:C.muted,flexShrink:1},blessingGroupSelected:{color:C.good},selectedBlessing:{...typography.bodyStrong,color:C.text},hideButton:{maxWidth:132},blessingRow:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:4,borderTopWidth:1,borderTopColor:C.line},blessingRowStack:{flexWrap:'wrap'},blessingEquipped:{paddingHorizontal:8,borderWidth:1,borderColor:C.special,borderRadius:10,backgroundColor:C.specialSurface},blessingLocked:{opacity:.72},starButton:{width:44,height:44,alignItems:'center',justifyContent:'center'},star:{fontSize:24,color:C.muted},starActive:{color:C.accent},blessingName:{...typography.bodyStrong,color:C.text},blessingMeta:{...typography.caption,color:C.muted},blessingAction:{width:94},blessingActionStack:{width:'100%',flexShrink:0,alignSelf:'flex-end'},error:{...typography.body,color:C.bad}
});}
