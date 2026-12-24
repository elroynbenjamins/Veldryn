/**
 * Hidden developer preview: one whole World Boss event, playable end to end.
 * Fight (recorded Combat 2.0 fights) -> result -> Sigils -> chests -> World
 * Sigil shop -> rankings, all through the real V108 rules. Nothing is saved,
 * granted or sent; leaving the screen discards the run.
 */
import {contextText} from '../i18n/context-text';
import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {formatLocalizedNumber,type TranslationParams} from '../i18n/translator';
import {worldBossBattleText} from '../i18n/world-boss-battle';
import {worldBossEventText,type WorldBossEventKey} from '../i18n/world-boss-event';
import {WORLD_BOSS_PRESENTATION} from '../core/world-boss-presentation';
import {createWorldBossSeasonPreviewV108,previewWorldBossAttackV108,previewWorldBossDonateV108,previewWorldBossOpenChestV108,
 previewWorldBossRankingsV108,previewWorldSigilBuyV108,previewWorldSigilShopV108,worldBossPreviewCampBonusesV108,worldBossPreviewPhaseV108,
 worldBossPreviewSummaryV108,type WorldBossSeasonFixtureV108} from '../core/world-boss-season-preview-v108';
import {WorldBossBattleStage,type WorldBossBattleInput} from './WorldBossBattleStage';

// The recorded fights (about 75 KB) are loaded in debug builds only. In a release
// bundle `__DEV__` is false, so the bundler drops the branch and the file with it.
const recorded:unknown=__DEV__?require('../dev/world-boss-season-fixture-v108').WORLD_BOSS_SEASON_FIXTURE_V108:null;
const fixture=recorded as WorldBossSeasonFixtureV108;
type Section='battle'|'chests'|'shop'|'rankings';
const SECTIONS:readonly {id:Section;label:WorldBossEventKey}[]=[{id:'battle',label:'Battle'},{id:'chests',label:'Chests'},{id:'shop',label:'Sigil Shop'},{id:'rankings',label:'Rankings'}];
const PHASE={armored:'Armored',exposed:'Exposed',enraged:'Enraged'} as const;
const CHEST={donations_goal:'War Camp Chest',three_attempts:'Warrior Chest',community_damage_goal:'Realm Victory Chest',personal_damage:'Damage Chest'} as const satisfies Record<string,WorldBossEventKey>;
const CHEST_SOURCE={donations_goal:'Donated while two War Camp tracks reached Tier I',three_attempts:'Used all three attempts',
 community_damage_goal:'The realm brought the boss below 30%',personal_damage:'10% roll for every 0.35 World Impact'} as const satisfies Record<string,WorldBossEventKey>;
const ROLE:Record<string,WorldBossEventKey>={tank:'Tank',damage:'Damage',support:'Support'};
const OFFER:Record<string,WorldBossEventKey>={owned:'Owned',sold_out:'Limit reached',insufficient_sigils:'Not enough Sigils',preview_only:'Returns with its boss',closed:'Closed'};
const CAMP_TRACK={fortifications:'Fortifications',fieldProvisions:'Field Provisions',siegecraft:'Siegecraft'} as const satisfies Record<string,WorldBossEventKey>;
const CAMP_EFFECT={boss_damage:'the boss deals {percent}% less damage',starting_hp:'your party starts with 5% more HP',
 starting_hp_healing:'your party starts with 5% more HP and heals 5% more',guard:'the Guard breaks 5% faster',
 guard_weak_points:'the Guard breaks 5% faster and weak points take 5% more damage'} as const satisfies Record<string,WorldBossEventKey>;
const title=(text:string)=>text[0].toUpperCase()+text.slice(1);

/** Debug builds only. A release build has no recorded fights and shows nothing. */
export function WorldBossSeasonPreview({reduceMotion=false}:{reduceMotion?:boolean}){
 return recorded?<SeasonPreview reduceMotion={reduceMotion}/>:null;
}
function SeasonPreview({reduceMotion}:{reduceMotion:boolean}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=useGameLanguage();
 const t=(key:WorldBossEventKey,params?:TranslationParams)=>worldBossEventText(language,key,params);
 const n=(value:number)=>formatLocalizedNumber(language,Math.round(value));
 const fixed=(value:number,digits=2)=>formatLocalizedNumber(language,value,{minimumFractionDigits:digits,maximumFractionDigits:digits});
 const [state,setState]=useState(()=>createWorldBossSeasonPreviewV108(fixture));
 const [section,setSection]=useState<Section>('battle');
 const [partySize,setPartySize]=useState(3);
 const [replay,setReplay]=useState<WorldBossBattleInput|null>(null);
 const [showResult,setShowResult]=useState(false);
 const [board,setBoard]=useState<'damage'|'season'>('damage');
 const [options,setOptions]=useState<Record<string,string>>({});
 const [notice,setNotice]=useState<string|null>(null);
 const boss=WORLD_BOSS_PRESENTATION[state.event.bossId];
 const summary=worldBossPreviewSummaryV108(state),phase=worldBossPreviewPhaseV108(state);
 const phaseName=worldBossBattleText(language,PHASE[phase]);
 const camp=worldBossPreviewCampBonusesV108(fixture.campLevels);
 const receipt=state.receipts[state.receipts.length-1];
 // Everything paid at the moment of the last attack, including what the realm's progress unlocked right after it.
 const settledAt=receipt?state.account.attempts[receipt.ordinal-1].settledAtMs:-1;
 const paidSigils=state.account.sigils.filter(entry=>entry.atMs===settledAt&&!entry.key.startsWith('donation'));
 const paidChests=state.account.chests.filter(chest=>chest.earnedAtMs===settledAt);
 const nextFight=fixture.attempts[partySize-1][state.account.attempts.length];
 const sigilLabel=(key:string)=>{
  const [kind,value]=key.split('_');
  return kind==='attack'?t('Attack {ordinal}',{ordinal:value}):kind==='impact'?t('Impact milestone {impact}',{impact:fixed(Number(value),1)}):
   kind==='donation'?t('War Supplies {ordinal}',{ordinal:value}):value==='0'?t('World Boss defeated'):t('World HP reached {percent}%',{percent:Number(value)/100});
 };

 const attack=()=>{
  const result=previewWorldBossAttackV108(state,fixture,partySize,reduceMotion);
  setState(result.state);setShowResult(false);setNotice(null);setReplay(result.replay);
 };
 // Every button is offered only while its action is allowed, so a refusal here is unexpected.
 const act=(run:()=>void)=>{try{run();}catch{setNotice(t('Unavailable'));}};
 const button=(label:string,onPress:(()=>void)|undefined,secondary=false)=>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:!onPress}} disabled={!onPress} onPress={onPress}
   style={[s.button,secondary&&s.buttonSecondary,!onPress&&s.buttonDisabled]}>
   <Text style={[s.buttonText,!onPress&&s.muted]}>{label}</Text>
  </Pressable>;
 const row=(left:string,right:string,strong=false)=><View style={s.row} key={left+right}><Text style={[s.body,s.flex]}>{left}</Text><Text style={strong?s.value:s.body}>{right}</Text></View>;

 return <View style={s.card}>
  <Text style={s.kicker}>PLAYABLE PREVIEW · NOT LIVE · NOTHING IS SAVED</Text>
  <Text accessibilityRole="header" style={s.title}>{boss.name} · one whole event</Text>
  <Text style={s.sub}>Recorded Combat 2.0 fights of sample heroes, settled by the real event, chest, shop and ranking rules.</Text>
  <View style={s.track} accessibilityRole="progressbar" accessibilityLabel={t('World Boss health')} accessibilityValue={{min:0,max:100,now:Math.round(summary.worldHpFraction*100)}}>
   <View style={[s.fill,{width:`${summary.worldHpFraction*100}%`}]}/>
  </View>
  <View style={s.row}><Text style={[s.body,s.flex]}>{summary.defeated?t('Defeated by the realm'):t('{current} / {max} world HP',{current:n(state.world.remainingHp),max:n(state.event.worldMaxHp)})}</Text>
   <Text style={s.value}>{summary.defeated?t('Residual Echo'):phaseName}</Text></View>
  <View style={s.stats}>
   <View style={s.stat}><Text style={s.statLabel}>{t('ATTEMPTS')}</Text><Text style={s.statValue}>{summary.attemptsLeft} / 3</Text></View>
   <View style={s.stat}><Text style={s.statLabel}>{t('SIGILS THIS EVENT')}</Text><Text style={s.statValue}>{summary.sigilsThisEvent} / {summary.sigilCap}</Text></View>
   <View style={s.stat}><Text style={s.statLabel}>{t('WALLET')}</Text><Text style={s.statValue}>{n(state.wallet.balance)}</Text></View>
  </View>
  <View style={s.tabs} accessibilityRole="tablist">
   {SECTIONS.map(item=><Pressable key={item.id} accessibilityRole="tab" accessibilityState={{selected:section===item.id}} onPress={()=>{setSection(item.id);setNotice(null);}}
    style={[s.tab,section===item.id&&s.tabActive]}><Text style={[s.tabText,section===item.id&&s.tabTextActive]}>{t(item.label)}{item.id==='chests'&&summary.unopenedChests?' · '+summary.unopenedChests:''}</Text></Pressable>)}
  </View>
  {notice?<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>:null}

  {section==='battle'?<>
   <View style={s.panel}>
    <Text style={s.label}>{t('WAR CAMP')}</Text>
    {camp.length?camp.map(bonus=><Text key={bonus.track} style={s.small}>{t('{track} {tier}: {effect}',{track:t(CAMP_TRACK[bonus.track]),tier:bonus.tier===2?'II':'I',
      effect:t(CAMP_EFFECT[bonus.effect],{percent:bonus.percent})})}</Text>):
     <Text style={s.small}>{t('The War Camp has no bonus yet. Donated War Supplies raise it for everyone.')}</Text>}
   </View>
   {nextFight?<>
    <Text style={s.label}>{t('CHOOSE YOUR PARTY · ATTEMPT {ordinal} OF 3',{ordinal:state.account.attempts.length+1})}</Text>
    <View style={s.choices} accessibilityRole="radiogroup">
     {[1,2,3].map(size=>{
      const party=fixture.attempts[size-1][state.account.attempts.length].replay.party,roles=fixture.attempts[size-1][state.account.attempts.length].result.roles;
      return <Pressable key={size} accessibilityRole="radio" accessibilityState={{selected:partySize===size}} onPress={()=>setPartySize(size)} style={[s.choice,partySize===size&&s.choiceActive]}>
       <Text style={s.value}>{size===1?t('1 hero'):t('{count} heroes',{count:size})}</Text>
       {party.map((member,i)=><Text key={member.characterId} style={s.small}>{member.name} · {ROLE[roles[i]]?t(ROLE[roles[i]]):roles[i]}</Text>)}
      </Pressable>;
     })}
    </View>
    <Text style={s.small}>{t('The boss hits a smaller party less hard, and World Impact is measured against a party of the same size, so one, two or three heroes earn rewards at the same pace.')}</Text>
    {button(t('Attack {boss} · {phase}',{boss:boss.name,phase:phaseName}),attack)}
   </>:<Text style={s.body}>{t('All three attempts are used.')} {summary.defeated?t('The realm brought {boss} down after your last attack.',{boss:boss.name}):''}</Text>}
   {receipt&&showResult?<View style={s.panel}>
    <Text style={s.label}>{t(receipt.victory?'ATTEMPT {ordinal} · VICTORY':'ATTEMPT {ordinal} · DEFEAT',{ordinal:receipt.ordinal})}{receipt.survived?'':' · '+t('PARTY FELL')}</Text>
    {row(t('Damage credited'),n(receipt.creditedDamage),true)}
    {row(t('World HP'),n(receipt.worldHpBefore)+' → '+n(receipt.worldHpAfter))}
    {row(t('World Impact'),t('+{impact}  (total {total})',{impact:fixed(receipt.impact),total:fixed(receipt.impactTotal)}))}
    {paidSigils.map(entry=>row(sigilLabel(entry.key),t('+{count} Sigils',{count:entry.sigils}),true))}
    {paidChests.map(chest=><View style={s.row} key={chest.sourceKey}><Text style={[s.body,s.flex]}>{t(CHEST[chest.kind])}</Text><Text style={s.value}>{t('Chest earned')}</Text></View>)}
    {receipt.damageRolls.length?<Text style={s.small}>{t('Damage Chest rolls: {rolls} · hits: {hits}',{rolls:receipt.damageRolls.length,hits:receipt.damageRolls.filter(r=>r.hit).length})}</Text>:null}
   </View>:null}
   {button(summary.donationsLeft?t('Donate War Supplies · +5 Sigils ({left} left)',{left:summary.donationsLeft}):t('War Supplies donated twice'),
    summary.donationsLeft?()=>act(()=>setState(previewWorldBossDonateV108(state,fixture))):undefined,true)}
   {button(t('Start the event again'),()=>{setState(createWorldBossSeasonPreviewV108(fixture));setShowResult(false);setNotice(null);},true)}
  </>:null}

  {section==='chests'?<>
   {state.account.chests.length===0?<Text style={s.body}>{t('No chest yet. Use your attempts, donate War Supplies and help the realm bring the boss below 30%.')}</Text>:null}
   {state.account.chests.map(chest=>{
    const opened=state.openedChests.find(r=>r.sourceKey===chest.sourceKey.toLowerCase());
    return <View key={chest.sourceKey} style={s.panel}>
     <View style={s.row}><View style={s.flex}><Text style={s.value}>{t(CHEST[chest.kind])}</Text><Text style={s.small}>{t(CHEST_SOURCE[chest.kind])}</Text></View>
      {opened?<Text style={s.small}>{t('Opened')}</Text>:null}</View>
     {opened?<>
      <Text style={s.body}>{opened.resources.map(r=>n(r.quantity)+' '+r.name).join(' · ')}</Text>
      {opened.gear?<View style={s.gear}><Text style={s.value}>{opened.gear.name}</Text>
       <Text style={s.small}>{title(opened.gear.rarity)} · {t('Quality {quality} · +{percent}% gathering speed',{quality:opened.gear.quality,percent:fixed(opened.gear.gatheringSpeedBasisPoints/100,1)})} · {title(opened.gear.skill)}</Text>
       {opened.gear.bonusStats.map(stat=><Text key={stat.stat} style={s.small}>+{fixed(stat.bonusBasisPoints/100,1)}% {stat.stat.replace(/_/g,' ')}</Text>)}
      </View>:<Text style={s.small}>{t('No equipment this time (10% chance per chest).')}</Text>}
     </>:button(t('Open chest'),()=>act(()=>setState(previewWorldBossOpenChestV108(state,fixture,chest.sourceKey).state)))}
    </View>;
   })}
   <Text style={s.small}>{t('Up to six chests per event: three milestone chests and up to three damage chests. Equipment is gathering-only and prefers a slot you do not own yet.')}</Text>
  </>:null}

  {section==='shop'?(()=>{
   const shop=previewWorldSigilShopV108(state);
   const offer=(o:(typeof shop.featured)[number])=>{
    const utility=o.item.shelf==='utility'?o.item:null;
    const chosen=utility?(options[o.item.itemId]??utility.options[0].optionId):null;
    return <View key={o.item.itemId} style={s.panel}>
     <View style={s.row}><View style={s.flex}><Text style={s.value}>{o.item.name}</Text><Text style={s.small}>{o.item.description}</Text>
      {o.item.shelf==='featured'&&o.item.activeBonus?<Text style={s.small}>{t('Epic · {bonus} when equipped',{bonus:o.item.activeBonus})}</Text>:null}
      {o.item.shelf==='featured'&&!o.item.activeBonus?<Text style={s.small}>{t('Epic · cosmetic only')}</Text>:null}
      {utility?<Text style={s.small}>{t('{bought} / {limit} bought this event',{bought:o.bought,limit:o.limit??0})}</Text>:null}</View>
      <Text style={s.value}>{t('{count} Sigils',{count:o.item.price})}</Text></View>
     {utility&&utility.options.length>1?<View style={s.choices} accessibilityRole="radiogroup">
      {utility.options.map(option=><Pressable key={option.optionId} accessibilityRole="radio" accessibilityState={{selected:chosen===option.optionId}}
       onPress={()=>setOptions({...options,[o.item.itemId]:option.optionId})} style={[s.chip,chosen===option.optionId&&s.choiceActive]}>
       <Text style={s.small}>{option.quantity} {option.name}</Text></Pressable>)}
     </View>:null}
     {o.state==='available'?button(t('Buy · {price} Sigils',{price:o.item.price}),()=>act(()=>{
       const bought=previewWorldSigilBuyV108(state,o.item.itemId,chosen);
       setState(bought.state);setNotice(t('Bought {quantity} × {name} · {left} Sigils left',{quantity:bought.receipt.grant.quantity,name:bought.receipt.grant.name,left:bought.receipt.balanceAfter}));
      })):<Text style={s.small}>{OFFER[o.state]?t(OFFER[o.state]):o.state}{o.state==='insufficient_sigils'?' · '+t('{count} more needed',{count:o.missingSigils}):''}</Text>}
    </View>;
   };
   return <>
    <Text style={s.label}>{t('FEATURED · {boss} COLLECTION · ROTATES IN {days} DAYS',{boss:boss.name.toUpperCase(),days:Math.ceil(shop.rotatesInMs/86_400_000)})}</Text>
    {shop.featured.map(offer)}
    <Text style={s.label}>{t('ALWAYS AVAILABLE')}</Text>
    {shop.utility.map(offer)}
    <Text style={s.label}>{t('OTHER COLLECTIONS')}</Text>
    {shop.archive.map(o=>row(o.item.name+' · '+WORLD_BOSS_PRESENTATION[(o.item as {bossId:keyof typeof WORLD_BOSS_PRESENTATION}).bossId].name,o.state==='owned'?t('Owned'):t('{count} Sigils',{count:o.item.price})))}
    <Text style={s.small}>{t('Sigils are account-wide, never traded or sold. Collectibles are bought once and kept forever; other collections return with their boss.')}</Text>
   </>;
  })():null}

  {section==='rankings'?(()=>{
   const boards=previewWorldBossRankingsV108(state,fixture),view=boards[board];
   const line=(r:(typeof view.top)[number])=><View key={r.accountId} style={[s.row,r.isViewer&&s.viewerRow]}>
    <Text style={[s.rank,r.rank<=3&&s.value]}>{r.rank}</Text><Text style={[r.isViewer?s.value:s.body,s.flex]} numberOfLines={1}>{r.displayName}</Text>
    <Text style={s.body}>{n(r.creditedDamage)}</Text></View>;
   return <>
    <View style={s.tabs} accessibilityRole="tablist">
     {(['damage','season'] as const).map(id=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:board===id}} onPress={()=>setBoard(id)} style={[s.tab,board===id&&s.tabActive]}>
      <Text style={[s.tabText,board===id&&s.tabTextActive]}>{id==='damage'?contextText(language,'damageDealt',t('Damage')):t('Season damage')}</Text></Pressable>)}
    </View>
    <Text style={s.small}>{board==='damage'?t('Total damage credited across your attempts.'):t('Damage added up over one rotation of the three bosses. It starts again with each rotation.')} {t('Leaderboards are for prestige; they pay no rewards.')}</Text>
    {view.top.map(line)}
    {view.aroundViewer.length?<><Text style={s.small}>···</Text>{view.aroundViewer.map(line)}</>:null}
    <Text style={s.body}>{view.viewer?t('Your rank: {rank} of {total} · top {percent}%',{rank:view.viewer.rank,total:view.totalRanked,percent:view.viewerTopPercent??100}):t('Attack once to enter the rankings.')}</Text>
    <Text style={s.label}>{t('PAST EVENTS')}</Text>
    {boards.pastEvents.map(past=><View key={past.eventId} style={s.panel}>
     <Text style={s.value}>{WORLD_BOSS_PRESENTATION[past.bossId].name} · {past.defeated?t('Defeated'):t('Survived')}</Text>
     <Text style={s.small}>{t('{accounts} accounts · {damage} damage · podium: {names}',{accounts:past.participants,damage:n(past.communityDamage),names:past.podium.damage.map(r=>r.displayName).join(', ')})}</Text>
     <Text style={s.small}>{past.viewer.damage?t('You finished rank {rank}',{rank:past.viewer.damage.rank}):t('You did not take part')}</Text>
    </View>)}
   </>;
  })():null}

  {replay?<WorldBossBattleStage input={replay} language={language} reduceMotion={reduceMotion} onClose={()=>{setReplay(null);setShowResult(true);}}/>:null}
 </View>;
}

const styles=(C:ThemeColors)=>StyleSheet.create({
 card:{backgroundColor:C.panel,borderColor:C.line,borderWidth:1,borderRadius:14,padding:14,gap:10},
 kicker:{color:C.accent,fontSize:11,fontWeight:'800',letterSpacing:1},
 title:{color:C.text,fontSize:19,fontWeight:'800'},
 sub:{color:C.muted,fontSize:13,lineHeight:18},
 track:{height:10,borderRadius:5,backgroundColor:C.stage,overflow:'hidden'},
 fill:{height:10,backgroundColor:C.bad},
 row:{flexDirection:'row',alignItems:'center',gap:10,minHeight:24},
 flex:{flex:1},
 body:{color:C.text,fontSize:14,lineHeight:20},
 small:{color:C.muted,fontSize:12,lineHeight:17},
 muted:{color:C.disabled},
 value:{color:C.text,fontSize:14,fontWeight:'800'},
 label:{color:C.muted,fontSize:11,fontWeight:'800',letterSpacing:.8,marginTop:4},
 stats:{flexDirection:'row',gap:8},
 stat:{flex:1,backgroundColor:C.panel2,borderRadius:10,padding:10,gap:2},
 statLabel:{color:C.muted,fontSize:10,fontWeight:'800',letterSpacing:.6},
 statValue:{color:C.text,fontSize:16,fontWeight:'800',fontVariant:['tabular-nums']},
 tabs:{flexDirection:'row',flexWrap:'wrap',gap:6},
 tab:{minHeight:44,paddingHorizontal:12,justifyContent:'center',borderRadius:10,borderWidth:1,borderColor:C.line},
 tabActive:{backgroundColor:C.panelRaised,borderColor:C.accent},
 tabText:{color:C.muted,fontSize:13,fontWeight:'700'},
 tabTextActive:{color:C.text},
 notice:{color:C.warning,fontSize:13},
 choices:{flexDirection:'row',flexWrap:'wrap',gap:8},
 choice:{flexGrow:1,flexBasis:92,minHeight:64,padding:10,borderRadius:10,borderWidth:1,borderColor:C.line,gap:2},
 chip:{minHeight:44,paddingHorizontal:12,justifyContent:'center',borderRadius:10,borderWidth:1,borderColor:C.line},
 choiceActive:{backgroundColor:C.selection,borderColor:C.selectionLine},
 panel:{backgroundColor:C.panel2,borderRadius:10,padding:12,gap:6},
 gear:{borderLeftWidth:3,borderLeftColor:C.special,paddingLeft:10,gap:2},
 button:{minHeight:48,borderRadius:10,alignItems:'center',justifyContent:'center',paddingHorizontal:14,backgroundColor:C.primaryButton},
 buttonSecondary:{backgroundColor:C.secondaryButton,borderWidth:1,borderColor:C.line},
 buttonDisabled:{opacity:.6},
 buttonText:{color:C.text,fontSize:15,fontWeight:'800'},
 rank:{color:C.muted,width:28,fontSize:14,fontVariant:['tabular-nums']},
 viewerRow:{backgroundColor:C.selection,borderRadius:8,paddingHorizontal:6},
});
