/**
 * Hidden developer preview: one whole World Boss event, playable end to end.
 * Fight (recorded Combat 2.0 fights) -> result -> Sigils -> chests -> World
 * Sigil shop -> rankings, all through the real V108 rules. Nothing is saved,
 * granted or sent; leaving the screen discards the run.
 */
import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {WORLD_BOSS_PRESENTATION} from '../core/world-boss-presentation';
import {WORLD_BOSS_SEASON_FIXTURE_V108} from '../dev/world-boss-season-fixture-v108';
import {createWorldBossSeasonPreviewV108,previewWorldBossAttackV108,previewWorldBossDonateV108,previewWorldBossOpenChestV108,
 previewWorldBossRankingsV108,previewWorldSigilBuyV108,previewWorldSigilShopV108,worldBossPreviewPhaseV108,worldBossPreviewSummaryV108,
 type WorldBossSeasonFixtureV108} from '../core/world-boss-season-preview-v108';
import {WorldBossBattleStage,type WorldBossBattleInput} from './WorldBossBattleStage';

const fixture=WORLD_BOSS_SEASON_FIXTURE_V108 as unknown as WorldBossSeasonFixtureV108;
type Section='battle'|'chests'|'shop'|'rankings';
const SECTIONS:readonly {id:Section;label:string}[]=[{id:'battle',label:'Battle'},{id:'chests',label:'Chests'},{id:'shop',label:'Sigil Shop'},{id:'rankings',label:'Rankings'}];
const PHASE={armored:'Armored',exposed:'Exposed',enraged:'Enraged'} as const;
const CHEST={donations_goal:'War Camp Chest',three_attempts:'Warrior Chest',community_damage_goal:'Realm Victory Chest',personal_damage:'Damage Chest'} as const;
const CHEST_SOURCE={donations_goal:'Donated while two War Camp tracks reached Tier I',three_attempts:'Used all three attempts',
 community_damage_goal:'The realm brought the boss below 30%',personal_damage:'10% roll for every 0.35 World Impact'} as const;
const ROLE:Record<string,string>={tank:'Tank',damage:'Damage',support:'Support'};
const OFFER:Record<string,string>={owned:'Owned',sold_out:'Limit reached',insufficient_sigils:'Not enough Sigils',preview_only:'Returns with its boss',closed:'Closed'};
const n=(value:number)=>Math.round(value).toLocaleString('en-US');
const title=(text:string)=>text[0].toUpperCase()+text.slice(1);
function sigilLabel(key:string){
 const [kind,value]=key.split('_');
 return kind==='attack'?'Attack '+value:kind==='impact'?'Impact milestone '+value:kind==='donation'?'War Supplies '+value:
  value==='0'?'World Boss defeated':'World HP reached '+Number(value)/100+'%';
}

export function WorldBossSeasonPreview({reduceMotion=false}:{reduceMotion?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const [state,setState]=useState(()=>createWorldBossSeasonPreviewV108(fixture));
 const [section,setSection]=useState<Section>('battle');
 const [partySize,setPartySize]=useState(3);
 const [replay,setReplay]=useState<WorldBossBattleInput|null>(null);
 const [showResult,setShowResult]=useState(false);
 const [board,setBoard]=useState<'damage'|'impact'>('damage');
 const [options,setOptions]=useState<Record<string,string>>({});
 const [notice,setNotice]=useState<string|null>(null);
 const boss=WORLD_BOSS_PRESENTATION[state.event.bossId];
 const summary=worldBossPreviewSummaryV108(state),phase=worldBossPreviewPhaseV108(state);
 const receipt=state.receipts[state.receipts.length-1];
 // Everything paid at the moment of the last attack, including what the realm's progress unlocked right after it.
 const settledAt=receipt?state.account.attempts[receipt.ordinal-1].settledAtMs:-1;
 const paidSigils=state.account.sigils.filter(entry=>entry.atMs===settledAt&&!entry.key.startsWith('donation'));
 const paidChests=state.account.chests.filter(chest=>chest.earnedAtMs===settledAt);
 const nextFight=fixture.attempts[partySize-1][state.account.attempts.length];

 const attack=()=>{
  const result=previewWorldBossAttackV108(state,fixture,partySize,reduceMotion);
  setState(result.state);setShowResult(false);setNotice(null);setReplay(result.replay);
 };
 const act=(run:()=>void)=>{try{run();}catch(error){setNotice(error instanceof Error?error.message:'Unavailable');}};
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
  <View style={s.track} accessibilityRole="progressbar" accessibilityLabel="World Boss health" accessibilityValue={{min:0,max:100,now:Math.round(summary.worldHpFraction*100)}}>
   <View style={[s.fill,{width:`${summary.worldHpFraction*100}%`}]}/>
  </View>
  <View style={s.row}><Text style={s.body}>{summary.defeated?'Defeated by the realm':n(state.world.remainingHp)+' / '+n(state.event.worldMaxHp)+' world HP'}</Text><Text style={s.value}>{summary.defeated?'Residual Echo':PHASE[phase]}</Text></View>
  <View style={s.stats}>
   <View style={s.stat}><Text style={s.statLabel}>ATTEMPTS</Text><Text style={s.statValue}>{summary.attemptsLeft} / 3</Text></View>
   <View style={s.stat}><Text style={s.statLabel}>SIGILS THIS EVENT</Text><Text style={s.statValue}>{summary.sigilsThisEvent} / {summary.sigilCap}</Text></View>
   <View style={s.stat}><Text style={s.statLabel}>WALLET</Text><Text style={s.statValue}>{n(state.wallet.balance)}</Text></View>
  </View>
  <View style={s.tabs} accessibilityRole="tablist">
   {SECTIONS.map(item=><Pressable key={item.id} accessibilityRole="tab" accessibilityState={{selected:section===item.id}} onPress={()=>{setSection(item.id);setNotice(null);}}
    style={[s.tab,section===item.id&&s.tabActive]}><Text style={[s.tabText,section===item.id&&s.tabTextActive]}>{item.label}{item.id==='chests'&&summary.unopenedChests?' · '+summary.unopenedChests:''}</Text></Pressable>)}
  </View>
  {notice?<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>:null}

  {section==='battle'?<>
   {nextFight?<>
    <Text style={s.label}>CHOOSE YOUR PARTY · ATTEMPT {state.account.attempts.length+1} OF 3</Text>
    <View style={s.choices} accessibilityRole="radiogroup">
     {[1,2,3].map(size=>{
      const party=fixture.attempts[size-1][state.account.attempts.length].replay.party,roles=fixture.attempts[size-1][state.account.attempts.length].result.roles;
      return <Pressable key={size} accessibilityRole="radio" accessibilityState={{selected:partySize===size}} onPress={()=>setPartySize(size)} style={[s.choice,partySize===size&&s.choiceActive]}>
       <Text style={s.value}>{size===1?'1 hero':size+' heroes'}</Text>
       {party.map((member,i)=><Text key={member.characterId} style={s.small}>{member.name} · {ROLE[roles[i]]??roles[i]}</Text>)}
      </Pressable>;
     })}
    </View>
    <Text style={s.small}>The boss hits a smaller party less hard, and World Impact is measured against a party of the same size, so one, two or three heroes earn rewards at the same pace.</Text>
    {button('Attack '+boss.name+' · '+PHASE[phase],attack)}
   </>:<Text style={s.body}>All three attempts are used. {summary.defeated?'The realm brought '+boss.name+' down after your last attack.':''}</Text>}
   {receipt&&showResult?<View style={s.panel}>
    <Text style={s.label}>ATTEMPT {receipt.ordinal} · {receipt.victory?'VICTORY':'DEFEAT'}{receipt.survived?'':' · PARTY FELL'}</Text>
    {row('Damage credited',n(receipt.creditedDamage),true)}
    {row('World HP',n(receipt.worldHpBefore)+' → '+n(receipt.worldHpAfter))}
    {row('World Impact','+'+receipt.impact.toFixed(2)+'  (total '+receipt.impactTotal.toFixed(2)+')')}
    {paidSigils.map(entry=>row(sigilLabel(entry.key),'+'+entry.sigils+' Sigils',true))}
    {paidChests.map(chest=><View style={s.row} key={chest.sourceKey}><Text style={[s.body,s.flex]}>{CHEST[chest.kind]}</Text><Text style={s.value}>Chest earned</Text></View>)}
    {receipt.damageRolls.length?<Text style={s.small}>{receipt.damageRolls.length} damage chest {receipt.damageRolls.length===1?'roll':'rolls'} · {receipt.damageRolls.filter(r=>r.hit).length} hit</Text>:null}
   </View>:null}
   {button(summary.donationsLeft?'Donate War Supplies · +5 Sigils ('+summary.donationsLeft+' left)':'War Supplies donated twice',
    summary.donationsLeft?()=>act(()=>setState(previewWorldBossDonateV108(state,fixture))):undefined,true)}
   {button('Start the event again',()=>{setState(createWorldBossSeasonPreviewV108(fixture));setShowResult(false);setNotice(null);},true)}
  </>:null}

  {section==='chests'?<>
   {state.account.chests.length===0?<Text style={s.body}>No chest yet. Use your attempts, donate War Supplies and help the realm bring the boss below 30%.</Text>:null}
   {state.account.chests.map(chest=>{
    const opened=state.openedChests.find(r=>r.sourceKey===chest.sourceKey.toLowerCase());
    return <View key={chest.sourceKey} style={s.panel}>
     <View style={s.row}><View style={s.flex}><Text style={s.value}>{CHEST[chest.kind]}</Text><Text style={s.small}>{CHEST_SOURCE[chest.kind]}</Text></View>
      {opened?<Text style={s.small}>Opened</Text>:null}</View>
     {opened?<>
      <Text style={s.body}>{opened.resources.map(r=>n(r.quantity)+' '+r.name).join(' · ')}</Text>
      {opened.gear?<View style={s.gear}><Text style={s.value}>{opened.gear.name}</Text>
       <Text style={s.small}>{title(opened.gear.rarity)} · Quality {opened.gear.quality} · +{(opened.gear.gatheringSpeedBasisPoints/100).toFixed(1)}% {title(opened.gear.skill)} speed</Text>
       {opened.gear.bonusStats.map(stat=><Text key={stat.stat} style={s.small}>+{(stat.bonusBasisPoints/100).toFixed(1)}% {stat.stat.replace(/_/g,' ')}</Text>)}
      </View>:<Text style={s.small}>No equipment this time (10% chance per chest).</Text>}
     </>:button('Open chest',()=>act(()=>setState(previewWorldBossOpenChestV108(state,fixture,chest.sourceKey).state)))}
    </View>;
   })}
   <Text style={s.small}>Up to six chests per event: three milestone chests and up to three damage chests. Equipment is gathering-only and prefers a slot you do not own yet.</Text>
  </>:null}

  {section==='shop'?(()=>{
   const shop=previewWorldSigilShopV108(state);
   const offer=(o:(typeof shop.featured)[number])=>{
    const utility=o.item.shelf==='utility'?o.item:null;
    const chosen=utility?(options[o.item.itemId]??utility.options[0].optionId):null;
    return <View key={o.item.itemId} style={s.panel}>
     <View style={s.row}><View style={s.flex}><Text style={s.value}>{o.item.name}</Text><Text style={s.small}>{o.item.description}</Text>
      {o.item.shelf==='featured'&&o.item.activeBonus?<Text style={s.small}>Epic · {o.item.activeBonus} when equipped</Text>:null}
      {o.item.shelf==='featured'&&!o.item.activeBonus?<Text style={s.small}>Epic · cosmetic only</Text>:null}
      {utility?<Text style={s.small}>{o.bought} / {o.limit} bought this event</Text>:null}</View>
      <Text style={s.value}>{o.item.price} Sigils</Text></View>
     {utility&&utility.options.length>1?<View style={s.choices} accessibilityRole="radiogroup">
      {utility.options.map(option=><Pressable key={option.optionId} accessibilityRole="radio" accessibilityState={{selected:chosen===option.optionId}}
       onPress={()=>setOptions({...options,[o.item.itemId]:option.optionId})} style={[s.chip,chosen===option.optionId&&s.choiceActive]}>
       <Text style={s.small}>{option.quantity} {option.name}</Text></Pressable>)}
     </View>:null}
     {o.state==='available'?button('Buy · '+o.item.price+' Sigils',()=>act(()=>{
       const bought=previewWorldSigilBuyV108(state,o.item.itemId,chosen);
       setState(bought.state);setNotice('Bought '+bought.receipt.grant.quantity+' × '+bought.receipt.grant.name+' · '+bought.receipt.balanceAfter+' Sigils left');
      })):<Text style={s.small}>{OFFER[o.state]}{o.state==='insufficient_sigils'?' · '+o.missingSigils+' more needed':''}</Text>}
    </View>;
   };
   return <>
    <Text style={s.label}>FEATURED · {boss.name.toUpperCase()} COLLECTION · ROTATES IN {Math.ceil(shop.rotatesInMs/86_400_000)} DAYS</Text>
    {shop.featured.map(offer)}
    <Text style={s.label}>ALWAYS AVAILABLE</Text>
    {shop.utility.map(offer)}
    <Text style={s.label}>OTHER COLLECTIONS</Text>
    {shop.archive.map(o=>row(o.item.name+' · '+WORLD_BOSS_PRESENTATION[(o.item as {bossId:keyof typeof WORLD_BOSS_PRESENTATION}).bossId].name,o.state==='owned'?'Owned':o.item.price+' Sigils'))}
    <Text style={s.small}>Sigils are account-wide, never traded or sold. Collectibles are bought once and kept forever; other collections return with their boss.</Text>
   </>;
  })():null}

  {section==='rankings'?(()=>{
   const boards=previewWorldBossRankingsV108(state,fixture),view=boards[board];
   const line=(r:(typeof view.top)[number])=><View key={r.accountId} style={[s.row,r.isViewer&&s.viewerRow]}>
    <Text style={[s.rank,r.rank<=3&&s.value]}>{r.rank}</Text><Text style={[r.isViewer?s.value:s.body,s.flex]} numberOfLines={1}>{r.displayName}</Text>
    <Text style={s.body}>{board==='damage'?n(r.creditedDamage):r.impact.toFixed(2)}</Text></View>;
   return <>
    <View style={s.tabs} accessibilityRole="tablist">
     {(['damage','impact'] as const).map(id=><Pressable key={id} accessibilityRole="tab" accessibilityState={{selected:board===id}} onPress={()=>setBoard(id)} style={[s.tab,board===id&&s.tabActive]}>
      <Text style={[s.tabText,board===id&&s.tabTextActive]}>{id==='damage'?'Damage':'World Impact'}</Text></Pressable>)}
    </View>
    <Text style={s.small}>{board==='damage'?'Total damage credited across your attempts.':'Damage measured against a party of the same size and roles, so every party size competes fairly.'} Sample accounts. Rankings are for prestige; they pay no rewards.</Text>
    {view.top.map(line)}
    {view.aroundViewer.length?<><Text style={s.small}>···</Text>{view.aroundViewer.map(line)}</>:null}
    <Text style={s.body}>{view.viewer?'Your rank: '+view.viewer.rank+' of '+view.totalRanked+' · top '+view.viewerTopPercent+'%':'Attack once to enter the rankings.'}</Text>
    <Text style={s.label}>PAST EVENTS</Text>
    {boards.pastEvents.map(past=><View key={past.eventId} style={s.panel}>
     <Text style={s.value}>{WORLD_BOSS_PRESENTATION[past.bossId].name} · {past.defeated?'Defeated':'Survived'}</Text>
     <Text style={s.small}>{past.participants} accounts · {n(past.communityDamage)} damage · podium: {past.podium[board].map(r=>r.displayName).join(', ')}</Text>
     <Text style={s.small}>{past.viewer[board]?'You finished rank '+past.viewer[board]!.rank:'You did not take part'}</Text>
    </View>)}
   </>;
  })():null}

  {replay?<WorldBossBattleStage input={replay} language="en" reduceMotion={reduceMotion} onClose={()=>{setReplay(null);setShowResult(true);}}/>:null}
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
