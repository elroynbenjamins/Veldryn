import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {useMemo,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import type {CompanionSanctuaryUpgrade} from '../core/combat-companion-types';
import type {CompanionMaterialSourceTarget} from '../core/companion-presentation';
import {companionHousingMaterialSource,companionMaterialName,companionMaterialSourceTargets,companionNextMasteryTargets,companionNextUnlockTargets,companionRewardLabel,companionUnlockGuidance} from '../core/companion-presentation';
import {combatCompanionDef,visibleCombatCompanions,COMPANION_SANCTUARY_CONFIG,COMPANION_SANCTUARY_TRAINING_XP_PER_DAY,COMPANION_SANCTUARY_WEEKLY_ESSENCE} from '../content/combat-companions';
import {companionSanctuaryUpgradeCost,sanitizeCombatCompanionState} from '../core/combat-companions';
import {companionEconomy,companionView} from '../core/companion-runtime';
import {companionHousingBonuses,companionHousingTier,companionHousingUpgradeAffordability,COMPANION_HOUSING_VISUALS} from '../core/companion-housing';
import {companionArtSource} from '../theme/companion-art';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {companionContent,companionLabel,companionTranslator} from '../i18n/companions';
import {companionHubText} from '../i18n/companion-hub-v2';
import {GameButton} from './GameButton';
import {ResourceIcon} from './ResourceIcon';
import {UiIcon} from './UiIcon';
import {CompanionCostBreakdown} from './CompanionUpgradePresentation';
import {companionRarityBorder} from './CompanionPresentation';
import type {UiIconName} from '../theme/ui-icons';

const DAY=86_400_000,WEEK=7*DAY;
const FACILITY_ICON:Record<CompanionSanctuaryUpgrade,UiIconName>={trainingGround:'training',essenceBasin:'sanctuary',bondHall:'companions',expeditionPens:'dungeon',masteryChamber:'rewards'};
const waitText=(ms:number)=>{const minutes=Math.max(1,Math.ceil(ms/60000));return minutes>=1440?Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h':minutes>=60?Math.floor(minutes/60)+'h '+(minutes%60)+'m':minutes+'m';};

type Shared={state:GameState;now:number;busy:boolean;onAct:(command:GameCommand)=>void};

/** Sanctuary 2.0: timers, Quarters and facilities, with the live game rules for every cost. */
export function CompanionSanctuaryV2({state,now,busy,onAct,onClaim,onOpenChallenges,onNavigateSource}:Shared&{onClaim:(command:GameCommand)=>void;onOpenChallenges:()=>void;onNavigateSource?:(source:CompanionMaterialSourceTarget)=>void}){
 const language=useGameLanguage(),t=companionTranslator(language),C=useGameTheme(),accent=gameplayAccentV2(C,'companions'),s=useMemo(()=>makeStyles(C,accent),[C,accent]);
 const amount=(value:number)=>value.toLocaleString(language),e=useMemo(()=>companionEconomy(state),[state]),clean=useMemo(()=>sanitizeCombatCompanionState(state),[state]);
 const ownedIds=(state.account.unlockedCombatCompanionIds??[]).filter(id=>!!combatCompanionDef(id));
 const [selected,setSelected]=useState(()=>state.character?.equippedCombatCompanionId&&ownedIds.includes(state.character.equippedCombatCompanionId)?state.character.equippedCombatCompanionId:ownedIds[0]);
 const [openFacility,setOpenFacility]=useState<CompanionSanctuaryUpgrade|null>(null);
 const goSource=(source:CompanionMaterialSourceTarget|undefined)=>{if(source&&source.kind!=='info'&&source.kind!=='companion')onNavigateSource?.(source);};
 const sanctuary=state.account.companionSanctuary;
 const timers=[
  {id:'training',command:{type:'companion_training'} as GameCommand,icon:'training' as UiIconName,title:t('Daily Companion XP'),level:Math.max(0,Math.min(3,sanctuary?.trainingGroundLevel??0)),last:sanctuary?.lastTrainingClaimAtMs,period:DAY,detail:(level:number)=>t('+{value0} XP / eligible companion / day',{value0:amount(COMPANION_SANCTUARY_TRAINING_XP_PER_DAY[level])}),unbuilt:t('Build Training Grounds first'),claim:t('Claim XP')},
  {id:'essence',command:{type:'companion_essence'} as GameCommand,icon:'sanctuary' as UiIconName,title:t('Weekly Companion Essence'),level:Math.max(0,Math.min(3,sanctuary?.essenceBasinLevel??0)),last:sanctuary?.lastEssenceClaimAtMs,period:WEEK,detail:(level:number)=>t('+{value0} Essence / week',{value0:amount(COMPANION_SANCTUARY_WEEKLY_ESSENCE[level])}),unbuilt:t('Build Essence Basin first'),claim:t('Claim Essence')},
 ];
 const selectedDef=selected?combatCompanionDef(selected):undefined,tier=selected?companionHousingTier(selected,clean.account.companionHousingTiers):0;
 const housing=COMPANION_HOUSING_VISUALS[tier],next=tier<3?COMPANION_HOUSING_VISUALS[tier+1]:undefined,upgrade=selected?companionHousingUpgradeAffordability(clean,selected):undefined;
 const bonusText=(value:number)=>{const b=companionHousingBonuses(value);return t('Training XP +{value0}% · Stats +{value1}% · Essence cost -{value2}%',{value0:b.trainingXpPct,value1:b.statPct,value2:b.essenceDiscountPct});};

 return <View style={s.root}>
  <View style={s.group}>
   {timers.map(row=>{const due=row.level>0&&(row.last===undefined||now-row.last>=row.period);return <View key={row.id} style={s.row}>
    <View style={s.rowIcon}><UiIcon name={row.icon} size={24}/></View>
    <View style={s.flex}><Text style={s.strong}>{row.title}</Text><Text style={s.muted}>{row.level?row.detail(row.level):row.unbuilt}</Text></View>
    {!row.level?<Text style={s.muted}>{t('Not built')}</Text>:due?<GameButton compact title={row.last===undefined?t('Start timer'):row.claim} disabled={busy} onPress={()=>onClaim(row.command)}/>
     :<View style={s.wait}><Text style={s.strong}>{timeUnits(language,waitText(row.period-(now-(row.last??now))))}</Text><Text style={s.muted}>{t('Until claim')}</Text></View>}
   </View>;})}
  </View>

  <Pressable accessibilityRole="button" accessibilityLabel={t('Weekly Proving Grounds')} onPress={onOpenChallenges} style={({pressed})=>[s.row,s.challenges,pressed&&s.pressed]}>
   <View style={s.rowIcon}><UiIcon name="quests" size={24}/></View>
   <View style={s.flex}><Text style={[s.strong,{color:C.special}]}>{t('Weekly Proving Grounds')}</Text></View>
   <Text style={s.chevron}>›</Text>
  </Pressable>

  <Text accessibilityRole="header" style={s.section}>{t('Companion Quarters')}</Text>
  {ownedIds.length?<View style={s.card}>
   <ScrollView horizontal showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.picker}>
    {ownedIds.map(id=>{const def=combatCompanionDef(id)!,art=companionArtSource(id),active=id===selected,level=companionHousingTier(id,clean.account.companionHousingTiers);
     return <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:active}} accessibilityLabel={contentText(language,def.name)+' · '+t('Housing Tier {value0}',{value0:level})} onPress={()=>setSelected(id)} style={({pressed})=>[s.pick,{borderColor:active?accent:C.line},active&&s.pickActive,pressed&&s.pressed]}>
      {art?<Image source={art} resizeMode="contain" style={s.pickArt}/>:null}
      <Text style={s.pickName} numberOfLines={1}>{contentText(language,def.name)}</Text>
      <View style={s.pips}>{[1,2,3].map(pip=><View key={pip} style={[s.pip,{backgroundColor:pip<=level?COMPANION_HOUSING_VISUALS[level].borderColor:C.line}]}/>)}</View>
     </Pressable>;})}
   </ScrollView>
   {selectedDef?<View style={s.housing}>
    <View style={s.rowTop}><View style={s.flex}><Text style={[s.strong,{color:housing.borderColor}]}>{companionContent(language,housing.label)}</Text><Text style={s.muted}>{bonusText(tier)}</Text></View><Text style={[s.tier,{color:housing.borderColor}]}>{t('Tier {value0}/3',{value0:tier})}</Text></View>
    {next&&upgrade?.cost?<View style={s.next}>
     <Text style={s.strong}>{t('Next: {value0}',{value0:companionContent(language,next.label)})}</Text>
     <Text style={s.muted}>{bonusText(tier+1)}</Text>
     <View style={s.costRow}><ResourceIcon resourceId="gold" size={24}/><Text style={[s.body,s.flex,e.gold>=upgrade.cost.gold?s.ok:s.short]}>{t('Gold')} · {amount(e.gold)}/{amount(upgrade.cost.gold)}</Text></View>
     {upgrade.materials.map(item=>{const enough=item.owned>=item.quantity,source=companionHousingMaterialSource(item.itemId);return <View key={item.itemId} style={s.costRow}>
      <ResourceIcon resourceId={item.itemId} size={24}/><Text style={[s.body,s.flex,enough?s.ok:s.short]}>{contentText(language,companionMaterialName(item.itemId))} · {amount(item.owned)}/{amount(item.quantity)}</Text>
      {!enough&&source&&source.kind!=='info'&&source.kind!=='companion'?<Pressable accessibilityRole="button" onPress={()=>goSource(source)} style={s.go}><Text style={s.link}>{t('Go')} ›</Text></Pressable>:null}
     </View>;})}
     <GameButton title={upgrade.ready?t('Upgrade Quarters'):t('Materials Required')} disabled={busy||!upgrade.ready} onPress={()=>onAct({type:'companion_housing_upgrade',args:{id:selectedDef.id}})}/>
    </View>:<Text style={[s.body,{color:C.good}]}>{t('Maximum Housing quality reached.')}</Text>}
   </View>:null}
  </View>:<Text style={s.muted}>{t('Recruit a companion to unlock Quarters upgrades.')}</Text>}

  <Text accessibilityRole="header" style={s.section}>{t('Facilities')}</Text>
  <View style={s.group}>
   {(Object.entries(COMPANION_SANCTUARY_CONFIG) as [CompanionSanctuaryUpgrade,typeof COMPANION_SANCTUARY_CONFIG[CompanionSanctuaryUpgrade]][]).map(([id,cfg])=>{
    const cost=companionSanctuaryUpgradeCost(state,id),level=Number(state.account.companionSanctuary?.[`${id}Level`]??0),open=openFacility===id;
    const ready=!!cost&&e.gold>=cost.gold&&e.companionEssence>=cost.companionEssence&&(!cost.materialId||(e.materials[cost.materialId]??0)>=(cost.materialQuantity??0));
    const short=!!cost?.materialId&&(e.materials[cost.materialId]??0)<(cost.materialQuantity??0),name=companionLabel(language,id.replace(/([A-Z])/g,' $1')).replace(/^./,char=>char.toUpperCase());
    return <View key={id} style={s.facility}>
     <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} accessibilityLabel={name+' · '+level+'/'+cfg.maxLevel} onPress={()=>setOpenFacility(open?null:id)} style={({pressed})=>[s.row,pressed&&s.pressed]}>
      <View style={s.rowIcon}><UiIcon name={FACILITY_ICON[id]} size={24} muted={!level}/></View>
      <View style={s.flex}><Text style={s.strong}>{name}</Text><View style={s.pips}>{Array.from({length:cfg.maxLevel},(_,index)=><View key={index} style={[s.pipWide,{backgroundColor:index<level?accent:C.line}]}/>)}</View></View>
      {ready?<View style={s.readyDot}/>:null}
      <Text style={s.chevron}>{open?'⌃':'⌄'}</Text>
     </Pressable>
     {open?<View style={s.facilityBody}>
      <Text style={s.muted}>{companionContent(language,cfg.description)}</Text>
      {cost?<CompanionCostBreakdown rows={[{resourceId:'gold',label:t('Gold'),owned:e.gold,required:cost.gold},{resourceId:'essence',label:t('Essence'),owned:e.companionEssence,required:cost.companionEssence},...(cost.materialId?[{resourceId:cost.materialId,label:contentText(language,companionMaterialName(cost.materialId)),owned:e.materials[cost.materialId]??0,required:cost.materialQuantity??0}]:[])]}/>:null}
      {short&&cost?.materialId?companionMaterialSourceTargets(cost.materialId).slice(0,2).map(source=><View key={source.id} style={s.costRow}>
       <View style={s.flex}><Text style={s.body}>{companionContent(language,source.label)}</Text><Text style={s.muted}>{companionContent(language,source.detail)}</Text></View>
       {source.kind!=='info'&&source.kind!=='companion'?<Pressable accessibilityRole="button" onPress={()=>goSource(source)} style={s.go}><Text style={s.link}>{t('Go')} ›</Text></Pressable>:null}
      </View>):null}
      <GameButton title={cost?t('Upgrade facility'):t('Maximum level')} disabled={busy||!ready} onPress={()=>onAct({type:'companion_upgrade',args:{id}})}/>
     </View>:null}
    </View>;
   })}
  </View>
 </View>;
}

type CodexTab='progress'|'showcase'|'rewards';

/** Codex 2.0: collection summary, nearest goals, showcase and milestone rewards. */
export function CompanionCodexV2({state,now,busy,onAct,onOpenCompanion}:Shared&{onOpenCompanion:(id:string)=>void}){
 const language=useGameLanguage(),t=companionTranslator(language),h=(key:Parameters<typeof companionHubText>[1],values?:Record<string,string|number>)=>companionHubText(language,key,values);
 const C=useGameTheme(),accent=gameplayAccentV2(C,'companions'),s=useMemo(()=>makeStyles(C,accent),[C,accent]);
 const view=useMemo(()=>companionView(state,now),[state,now]),codex=view.codex,roster=useMemo(()=>visibleCombatCompanions(state.account,now),[state.account,now]);
 const claimable=codex.milestones.filter(m=>m.complete&&!m.claimed).length;
 const [tab,setTab]=useState<CodexTab>(()=>claimable?'rewards':'progress');
 const unlocks=useMemo(()=>companionNextUnlockTargets(state,4),[state]),mastery=useMemo(()=>companionNextMasteryTargets(state,3),[state]);
 const ownedIds=Object.keys(view.owned),unknown=codex.entries.filter(entry=>entry.state==='unknown').length,discovered=codex.entries.filter(entry=>entry.state==='discovered');
 const name=(id:string)=>combatCompanionDef(id)?.name??id,earned=codex.profile.codexRewardIds??[];
 const showcase=codex.showcaseCompanionIds,slots=codex.showcaseSlotsUnlocked,favorite=codex.favoriteCompanionId;

 return <View style={s.root}>
  <View style={s.stats}>{[{label:t('OWNED'),value:codex.summary.totalOwned+'/'+roster.length},{label:t('BOND 10'),value:String(codex.summary.bond10Count)},{label:t('MASTERED'),value:String(codex.summary.masteredCount)},{label:t('EVENT'),value:String(codex.summary.eventCompanionCount)}].map(stat=><View key={stat.label} style={s.stat}><Text style={s.statValue}>{stat.value}</Text><Text style={s.statLabel} numberOfLines={1}>{stat.label.charAt(0)+stat.label.slice(1).toLocaleLowerCase(language)}</Text></View>)}</View>
  <View accessibilityRole="tablist" style={s.tabs}>{([{id:'progress',label:t('Progress')},{id:'showcase',label:t('Showcase')},{id:'rewards',label:t('Rewards')+(claimable?' · '+claimable:'')}] as const).map(item=>{const active=tab===item.id;return <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{selected:active}} onPress={()=>setTab(item.id)} style={({pressed})=>[s.tab,active&&s.tabActive,pressed&&s.pressed]}><Text style={[s.tabText,{color:active?C.text:C.muted}]}>{item.label}</Text></Pressable>;})}</View>

  {tab==='progress'?<>
   {unlocks.length?<><Text accessibilityRole="header" style={s.section}>{t('Closest permanent unlocks')}</Text><View style={s.group}>{unlocks.map(({def,progress})=>{const guidance=companionUnlockGuidance(state,def),art=companionArtSource(def.id);return <Pressable key={def.id} accessibilityRole="button" onPress={()=>onOpenCompanion(def.id)} style={({pressed})=>[s.row,pressed&&s.pressed]}>
    <View style={[s.thumb,{borderColor:companionRarityBorder(def.rarity,C.dark)}]}>{art?<Image source={art} resizeMode="contain" style={[s.thumbArt,!guidance.ready&&s.locked]}/>:null}</View>
    <View style={[s.flex,s.gapXs]}><Text style={s.strong}>{contentText(language,def.name)}</Text><View style={s.bar}><View style={[s.barFill,{width:Math.round(progress.ratio*100)+'%'}]}/></View><Text style={s.muted} numberOfLines={2}>{guidance.ready?h('Ready to recruit'):companionContent(language,guidance.label)}</Text></View>
    <Text style={s.chevron}>›</Text>
   </Pressable>;})}</View></>:null}
   {mastery.length?<><Text accessibilityRole="header" style={s.section}>{t('Closest mastery targets')}</Text><View style={s.group}>{mastery.map(target=><Pressable key={target.def.id} accessibilityRole="button" onPress={()=>onOpenCompanion(target.def.id)} style={({pressed})=>[s.row,pressed&&s.pressed]}>
    <View style={[s.thumb,{borderColor:companionRarityBorder(target.def.rarity,C.dark)}]}>{companionArtSource(target.def.id)?<Image source={companionArtSource(target.def.id)} resizeMode="contain" style={s.thumbArt}/>:null}</View>
    <View style={[s.flex,s.gapXs]}><Text style={s.strong}>{contentText(language,target.def.name)}</Text><Text style={s.muted}>{t('Lv. {value0}/{value1} · Bond {value2}/10 · Ascension {value3}/{value4}',{value0:target.progress.level,value1:target.maxLevel,value2:target.progress.bondLevel,value3:target.progress.ascensionTier,value4:target.requiredAscension})}</Text><Text style={s.muted}>{t('Next: {value0}',{value0:companionContent(language,target.nextStep)})}</Text></View>
    <Text style={s.chevron}>›</Text>
   </Pressable>)}</View></>:null}
   {unknown||discovered.length?<><Text accessibilityRole="header" style={s.section}>{t('Discoveries')}</Text><View style={s.card}>
    {unknown?<Text style={s.body}>{t('Unknown Prestige companion identities: {value0}.',{value0:unknown})}</Text>:null}
    {discovered.map(entry=><Text key={entry.companionId} style={s.body}>✦ {contentText(language,entry.name)}</Text>)}
   </View></>:null}
  </>:null}

  {tab==='showcase'?<>
   <Text style={s.muted}>{t('Showcase {value0}/{value1}: {value2}',{value0:showcase.length,value1:slots,value2:showcase.length?showcase.map(name).join(' · '):t('No companions selected')})}</Text>
   <View style={s.group}>{ownedIds.map(id=>{const def=combatCompanionDef(id);if(!def)return null;const inShowcase=showcase.includes(id),isFavorite=favorite===id,full=!inShowcase&&showcase.length>=slots;
    return <View key={id} style={s.row}>
     <View style={[s.thumb,{borderColor:companionRarityBorder(def.rarity,C.dark)}]}>{companionArtSource(id)?<Image source={companionArtSource(id)} resizeMode="contain" style={s.thumbArt}/>:null}</View>
     <View style={s.flex}><Text style={s.strong} numberOfLines={1}>{contentText(language,def.name)}</Text>{isFavorite?<Text style={[s.muted,{color:accent}]}>★ {t('Favorite')}</Text>:null}</View>
     <Pressable accessibilityRole="button" accessibilityLabel={isFavorite?t('Favorite'):t('Make favorite')} accessibilityState={{selected:isFavorite,disabled:busy||isFavorite}} disabled={busy||isFavorite} onPress={()=>onAct({type:'companion_showcase',args:{id,ids:showcase}})} style={({pressed})=>[s.toggle,isFavorite&&{borderColor:accent},pressed&&s.pressed]}><Text style={[s.toggleText,{color:isFavorite?accent:C.muted}]}>★</Text></Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={inShowcase?t('Remove from showcase'):t('Add to showcase')} accessibilityState={{selected:inShowcase,disabled:busy||full}} disabled={busy||full} onPress={()=>onAct({type:'companion_showcase',args:{id:favorite,ids:inShowcase?showcase.filter(x=>x!==id):[...showcase,id]}})} style={({pressed})=>[s.toggleWide,inShowcase&&{borderColor:accent,backgroundColor:C.panel2},full&&s.dim,pressed&&s.pressed]}><Text style={[s.toggleText,{color:inShowcase?accent:C.muted}]}>{inShowcase?'✓ '+t('Showcase'):'+ '+t('Showcase')}</Text></Pressable>
    </View>;})}</View>
  </>:null}

  {tab==='rewards'?<>
   <View style={s.group}>{codex.milestones.map(m=><View key={m.id} style={[s.milestone,m.complete&&!m.claimed&&{borderColor:C.good}]}>
    <View style={s.rowTop}><View style={s.flex}><Text style={s.strong}>{contentText(language,m.name)}</Text><Text style={s.muted}>{companionContent(language,m.description)}</Text></View><Text style={[s.status,{color:m.claimed?C.muted:m.complete?C.good:C.warning}]}>{m.claimed?t('Reward claimed'):m.complete?t('Ready to claim'):t('In progress')}</Text></View>
    <View style={s.costRow}><ResourceIcon resourceId="essence" size={20}/><Text style={[s.muted,s.flex]}>+{m.reward.companionEssence.toLocaleString(language)} {h('Essence')}{m.reward.rewardIds.length?' · '+m.reward.rewardIds.map(id=>companionContent(language,companionRewardLabel(id))).join(' · '):''}</Text></View>
    {m.complete&&!m.claimed?<GameButton compact title={t('Claim milestone')} disabled={busy} onPress={()=>onAct({type:'companion_codex',args:{id:m.id}})}/>:null}
   </View>)}</View>
   {earned.length?<><Text accessibilityRole="header" style={s.section}>{t('Unlocked collection rewards')}</Text><View style={s.card}>{earned.slice(-6).map(id=><Text key={id} style={s.body}>✦ {companionContent(language,companionRewardLabel(id))}</Text>)}</View></>:null}
  </>:null}
 </View>;
}

function makeStyles(C:ThemeColors,accent:string){return StyleSheet.create({
 root:{gap:spacing.md},flex:{flex:1,minWidth:0},gapXs:{gap:spacing.xs},pressed:{opacity:.78},dim:{opacity:.45},locked:{opacity:.45},
 group:{borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,overflow:'hidden'},
 card:{gap:spacing.sm,padding:spacing.md,borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.md,minHeight:60,paddingHorizontal:spacing.md,paddingVertical:spacing.sm,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 rowTop:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm},
 rowIcon:{width:40,height:40,borderRadius:radii.md,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2},
 challenges:{borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,borderBottomWidth:1},
 wait:{alignItems:'flex-end'},chevron:{fontSize:18,color:accent,fontWeight:'700',minWidth:14,textAlign:'center'},
 section:{...typography.bodyStrong,color:C.text,fontSize:15,marginTop:spacing.xs},
 strong:{...typography.bodyStrong,color:C.text},body:{...typography.body,color:C.text},muted:{...typography.caption,color:C.muted},
 link:{...typography.caption,color:accent,fontWeight:'700'},go:{minHeight:44,minWidth:44,alignItems:'flex-end',justifyContent:'center'},
 ok:{color:C.good},short:{color:C.warning},
 picker:{gap:spacing.sm,paddingBottom:spacing.xs},
 pick:{width:88,alignItems:'center',gap:3,padding:6,borderRadius:radii.md+2,borderWidth:1,backgroundColor:C.panel2},pickActive:{borderWidth:2},
 pickArt:{width:48,height:48},pickName:{fontSize:11,lineHeight:15,fontWeight:'700',color:C.text,textAlign:'center',alignSelf:'stretch'},
 pips:{flexDirection:'row',gap:3,marginTop:3},pip:{width:14,height:4,borderRadius:2},pipWide:{width:22,height:5,borderRadius:3},
 housing:{gap:spacing.sm,paddingTop:spacing.sm,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 tier:{...typography.caption,fontWeight:'800'},
 next:{gap:spacing.xs},costRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,minHeight:28},
 facility:{borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 facilityBody:{gap:spacing.sm,paddingHorizontal:spacing.md,paddingBottom:spacing.md},
 readyDot:{width:8,height:8,borderRadius:4,backgroundColor:C.good},
 stats:{flexDirection:'row',borderTopWidth:1,borderBottomWidth:1,borderColor:C.line},
 stat:{flex:1,paddingVertical:spacing.sm},statValue:{fontSize:18,lineHeight:23,fontWeight:'800',color:C.text},statLabel:{...typography.caption,color:C.muted},
 tabs:{flexDirection:'row',gap:4,padding:4,borderRadius:radii.lg,backgroundColor:C.panel,borderWidth:1,borderColor:C.line},
 tab:{flex:1,minHeight:40,alignItems:'center',justifyContent:'center',borderRadius:radii.md},tabActive:{backgroundColor:C.panel2,borderWidth:1,borderColor:accent},
 tabText:{...typography.caption,fontWeight:'700'},
 thumb:{width:48,height:48,borderRadius:radii.md+2,borderWidth:1,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},thumbArt:{width:44,height:44},
 bar:{height:5,borderRadius:3,backgroundColor:C.line,overflow:'hidden'},barFill:{height:5,borderRadius:3,backgroundColor:accent},
 toggle:{width:44,height:44,borderRadius:22,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 toggleWide:{minHeight:44,paddingHorizontal:spacing.sm,borderRadius:22,borderWidth:1,borderColor:C.line,alignItems:'center',justifyContent:'center'},
 toggleText:{...typography.caption,fontWeight:'700'},
 milestone:{gap:spacing.xs,padding:spacing.md,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line,borderLeftWidth:0},
 status:{...typography.caption,fontWeight:'700'},
});}
