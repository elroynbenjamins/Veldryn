import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {AppState,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {guildBankResourceName} from '../i18n/guild-bank-ui';
import {guildUpgradeComponentName} from '../theme/guild-upgrade-component-art';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,type ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {ResourceArtwork} from './ResourceArtwork';
import {GoldIcon} from './GoldIcon';
import {progressRingRotations} from '../core/progress-ring';
import {useGuildBankUiText} from '../i18n/guild-bank-ui';
import {guildRedesignText} from '../i18n/guild-redesign';
import {guildFocusProgress,guildFocusTargets,type GuildFocusState,type GuildFocusTarget} from '../core/guild-focus';
import {clearGuildFocus,loadGuildFocus,setGuildFocus} from '../online/guild-focus';
import {loadOnlineGuildTokenShop,type GuildTokenShopSnapshot} from '../online/guild-token-shop';
import {loadOnlineGuildSkills,type GuildSkillsSnapshot} from '../online/guild-skills';
import {depositOnlineGuildBank} from '../online/guild-bank';
import type {GameState} from '../core/types';

const LIVE_REFRESH_MS=20_000;

function ProgressRing({percent,size=36,strokeWidth=3,color,trackColor}:{percent:number;size?:number;strokeWidth?:number;color:string;trackColor:string}){
 const half=size/2,{rightDeg,leftDeg,showRight,showLeft}=progressRingRotations(percent);
 return <View style={{width:size,height:size}}>
  <View style={{position:'absolute',width:size,height:size,borderRadius:half,borderWidth:strokeWidth,borderColor:trackColor}}/>
  {showRight&&<View style={{position:'absolute',width:half,height:size,left:half,overflow:'hidden'}}>
   <View style={{width:size,height:size,left:-half,borderRadius:half,borderWidth:strokeWidth,borderColor:color,borderLeftColor:'transparent',borderBottomColor:'transparent',transform:[{rotate:`${rightDeg}deg`}]}}/>
  </View>}
  {showLeft&&<View style={{position:'absolute',width:half,height:size,overflow:'hidden'}}>
   <View style={{width:size,height:size,borderRadius:half,borderWidth:strokeWidth,borderColor:color,borderRightColor:'transparent',borderTopColor:'transparent',transform:[{rotate:`${leftDeg}deg`}]}}/>
  </View>}
 </View>;
}

/**
 * Officer-pinned guild focus at the top of Guild Chat. The server stores only which
 * Skill rank or Construction is pinned; counters come from the Guild Bank reads, so
 * the card shows exactly what the Bank and Construction screens would.
 */
export function GuildFocusPanel({scope,active,playerState,reduceMotion=false,preview,onRefreshInventory,onOpenFocus}:{scope:string;active:boolean;playerState?:GameState;reduceMotion?:boolean;
 onRefreshInventory?:()=>void|Promise<unknown>;onOpenFocus?:(kind:'skill'|'construction',targetId:string)=>void;
 /** Browser review only: fixed data, no network. */
 preview?:{state:GuildFocusState;shop:GuildTokenShopSnapshot|null;skills:GuildSkillsSnapshot|null}}){
 const st=useSocialText(),bankUi=useGuildBankUiText(),language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{height}=useWindowDimensions();
 const failure=(reason:unknown,fallback:string)=>{const raw=reason instanceof Error?reason.message:String(reason??'');
  return raw.includes('guild_focus_officer_required')?st('Only leaders and officers can change the guild focus.'):raw.includes('guild_focus_target_unknown')?st('That upgrade is no longer available. Refresh and try again.'):gameErrorText(language,reason,fallback);};
 const [focusState,setFocusState]=useState<GuildFocusState|null>(preview?.state??null);
 const [shop,setShop]=useState<GuildTokenShopSnapshot|null>(preview?.shop??null),[skills,setSkills]=useState<GuildSkillsSnapshot|null>(preview?.skills??null);
 const [expanded,setExpanded]=useState(()=>height>=720),[donateOpen,setDonateOpen]=useState(false),[pickerOpen,setPickerOpen]=useState(false);
 const [selected,setSelected]=useState<string|null>(null),[amountIndex,setAmountIndex]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [given,setGiven]=useState<Record<string,number>>({});
 const scopeRef=useRef(scope);scopeRef.current=scope;
 const pinEpoch=useRef(0);
 useEffect(()=>{if(preview)return;setFocusState(null);setShop(null);setSkills(null);setGiven({});setError('');setNotice('');// eslint-disable-next-line react-hooks/exhaustive-deps
 },[scope]);
 useEffect(()=>{setGiven({});},[playerState?.inventory.stacks,playerState?.character?.gold]);

 const refresh=useCallback(async(withSources:boolean)=>{
  const requested=scopeRef.current,epoch=pinEpoch.current;
  const next=await loadGuildFocus();
  if(scopeRef.current!==requested||pinEpoch.current!==epoch)return;
  setFocusState(next);
  if(!next||(!next.focus&&!withSources))return;
  const kind=withSources?null:next.focus?.kind;
  const [shopResult,skillResult]=await Promise.allSettled([kind==='skill'?Promise.resolve(undefined):loadOnlineGuildTokenShop(),kind==='construction'?Promise.resolve(undefined):loadOnlineGuildSkills()]);
  if(scopeRef.current!==requested)return;
  if(shopResult.status==='fulfilled'&&shopResult.value!==undefined)setShop(shopResult.value);
  if(skillResult.status==='fulfilled'&&skillResult.value!==undefined)setSkills(skillResult.value);
 },[]);
 useEffect(()=>{
  if(!active||preview)return;
  let alive=true;
  const tick=()=>{if(alive&&AppState.currentState==='active')void refresh(false).catch(()=>{/* the card keeps its last confirmed counters */});};
  tick();
  const timer=setInterval(tick,LIVE_REFRESH_MS);
  const sub=AppState.addEventListener('change',next=>{if(next==='active')tick();});
  return()=>{alive=false;clearInterval(timer);sub.remove();};
 },[active,scope,refresh]);

 const resourceTitle=(id:string)=>guildBankResourceName(language,id,id==='gold'?'Gold':guildUpgradeComponentName(id)??id.toLowerCase().replace(/_/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase()));
 const lockedIds=new Set((playerState as unknown as {settings?:{lockedItemIds?:string[]}}|undefined)?.settings?.lockedItemIds??[]);
 const owned=(id:string)=>{
  if(!playerState)return 0;
  const raw=id==='gold'?Math.floor(playerState.character?.gold??0):lockedIds.has(id)?0:
   playerState.inventory.stacks.filter(row=>row.itemId===id&&!(row as typeof row&{locked?:boolean}).locked).reduce((sum,row)=>sum+Math.max(0,Math.floor(row.quantity)),0);
  return Math.max(0,raw-(given[id]??0));
 };

 const focus=focusState?.focus??null,canManage=!!focusState?.canManage;
 const collapseKey=focus?'guild-focus-collapsed:'+scope+':'+focus.kind+':'+focus.targetId+':'+focus.setAt:null;
 useEffect(()=>{
  if(!collapseKey||preview)return;
  let alive=true;
  void AsyncStorage.getItem(collapseKey).then(value=>{if(alive)setExpanded(value!==null?value!=='1':height>=720);}).catch(()=>{});
  return()=>{alive=false;};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[collapseKey]);
 const toggleExpanded=()=>{const next=!expanded;setExpanded(next);if(collapseKey&&!preview)void AsyncStorage.setItem(collapseKey,next?'0':'1').catch(()=>{});};
 const progress=focus?guildFocusProgress(focus,shop,skills):null;
 const targets=pickerOpen?guildFocusTargets(shop,skills):[];
 const open=progress?.rows.filter(row=>row.have<row.need)??[];
 const current=open.find(row=>row.resourceId===selected)??open[0];
 const maxGive=current?Math.max(0,Math.min(owned(current.resourceId),current.need-current.have,1_000_000)):0;
 const steps=current?.resourceId==='gold'?[500,2500]:[5,25];
 const amounts=[...steps.map(value=>Math.min(value,maxGive)),maxGive];
 const give=amounts[amountIndex]??0;
 const rankText=(row:{rank?:number})=>row.rank?st('Rank {rank}',{rank:row.rank}):null;
 const title=(row:{title:string;rank?:number})=>row.rank?`${row.title} · ${st('Rank {rank}',{rank:row.rank})}`:row.title;
 const kindLabel=(kind:'construction'|'skill')=>st(kind==='construction'?'CONSTRUCTION':'GUILD SKILL');
 const fundedCount=progress?progress.rows.filter(row=>row.have>=row.need).length:0;
 const totalCount=progress?progress.rows.length:0;

 if(!focusState||(!focus&&!canManage))return null;

 const donate=async()=>{
  if(!current||give<=0||busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   if(preview)setShop(value=>value&&{...value,bank:{activity:value.bank?.activity??[],balances:[...(value.bank?.balances??[]).filter(row=>row.resourceId!==current.resourceId),{resourceId:current.resourceId,amount:(value.bank?.balances.find(row=>row.resourceId===current.resourceId)?.amount??0)+give}]}});
   const receipt=preview?null:await depositOnlineGuildBank({resourceId:current.resourceId,amount:give});
   setGiven(previous=>({...previous,[current.resourceId]:(previous[current.resourceId]??0)+give}));
   setNotice(receipt?.alreadyProcessed?st('Saved donation confirmed. Nothing extra was taken.'):st('You donated {amount} {resource}',{amount:give.toLocaleString(language),resource:resourceTitle(current.resourceId)}));
   setDonateOpen(false);setAmountIndex(0);
   if(!preview){const updated=await Promise.allSettled([refresh(false),Promise.resolve().then(()=>onRefreshInventory?.())]);if(updated.some(result=>result.status==='rejected'))setError(bankUi('Deposit confirmed. Bank refresh is unavailable; reopen the Bank to update balances.'));}
  }catch(reason){setError(failure(reason,'Donation failed. Try again.'));}
  finally{setBusy(false);}
 };
 const pick=async(target:GuildFocusTarget)=>{
  if(busy)return;setBusy(true);setError('');
  try{const next=preview?{canManage:true,focus:{kind:target.kind,targetId:target.targetId,setAt:new Date().toISOString(),setByName:'Aria',setByRole:'officer'}}:await setGuildFocus(target.kind,target.targetId);pinEpoch.current++;setFocusState(next);setPickerOpen(false);setExpanded(true);setSelected(null);}
  catch(reason){setError(failure(reason,'Could not set the guild focus.'));}
  finally{setBusy(false);}
 };
 const unpin=async()=>{
  if(busy)return;setBusy(true);setError('');
  try{const next=preview?{canManage:true,focus:null}:await clearGuildFocus();pinEpoch.current++;setFocusState(next);}catch(reason){setError(failure(reason,'Could not set the guild focus.'));}
  finally{setBusy(false);}
 };
 const openPicker=()=>{setPickerOpen(true);if(!preview)void refresh(true).catch(()=>{});};

 return <View style={s.root}>
  {focus?<View style={s.card}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded}} accessibilityLabel={progress?`${st('Guild focus')}: ${title(progress)}, ${progress.finished?st('Done'):progress.percent+'%'}`:st('Guild focus')} onPress={toggleExpanded} style={({pressed})=>[s.head,pressed&&s.pressed]}>
    <View style={s.headIcon}><Text style={s.headIconText}>{focus.kind==='construction'?'🏗':'⚔'}</Text></View>
    <View style={s.flex}>
     <Text style={s.eyebrow}>{kindLabel(focus.kind)}</Text>
     <View style={s.headTitle}>
      <Text style={s.title} numberOfLines={1}>{progress?contentText(language,progress.title):st('Loading…')}</Text>
      {progress&&rankText(progress)?<Text style={s.rank}>{rankText(progress)}</Text>:null}
     </View>
    </View>
    {progress?<View style={s.ringWrap}>
     <ProgressRing percent={progress.percent} size={36} strokeWidth={3} color={progress.funded?C.good:C.accent} trackColor={C.panel2}/>
     <View style={s.ringLabelWrap}><Text style={[s.ringLabel,progress.funded&&{color:C.good}]}>{progress.finished?'✓':`${progress.percent}%`}</Text></View>
    </View>:null}
    <View style={[s.chevron,expanded&&s.chevronOpen]}><View style={[s.chevronMark,{borderColor:C.muted}]}/></View>
   </Pressable>
   {expanded&&progress?<View style={s.body}>
    {progress.benefit?<Text style={s.benefit}>{contentText(language,progress.benefit)}</Text>:null}
    <View style={s.metaRow}>
     {focus.setByName?<Text style={s.meta}>{st('Pinned by {name}',{name:focus.setByName})}</Text>:null}
     {focus.setByName&&totalCount>0?<View style={s.metaDot}/>:null}
     {totalCount>0?<Text style={s.meta}>{st('{funded} of {total} funded',{funded:fundedCount,total:totalCount})}</Text>:null}
    </View>
    <View style={s.resourceGrid}>
     {progress.rows.map((row,index)=>{const done=row.have>=row.need;const isLast=index===progress.rows.length-1;const isOddLast=isLast&&progress.rows.length%2===1;
      return <View key={row.resourceId} accessible accessibilityLabel={`${resourceTitle(row.resourceId)} ${row.have} / ${row.need}`} style={[s.resCell,done?s.resCellDone:s.resCellNeeded,isOddLast&&s.resCellFull]}>
      <View style={s.resIcon}>{row.resourceId==='gold'?<GoldIcon size={20}/>:<ResourceArtwork itemId={row.resourceId} size={20} framed={false}/>}</View>
      <View style={s.resCellInfo}>
       <Text style={[s.resName,done&&{color:C.good}]} numberOfLines={1}>{resourceTitle(row.resourceId)}</Text>
       <View style={s.resBar}><View style={[s.fill,{width:`${Math.min(100,row.have/row.need*100)}%` as `${number}%`,backgroundColor:done?C.good:C.accent}]}/></View>
      </View>
      <Text style={[s.resCount,done&&{color:C.good}]}>{done?'✓':`${row.have.toLocaleString(language)}/${row.need.toLocaleString(language)}`}</Text>
     </View>;})}
    </View>
    {notice?<Text accessibilityLiveRegion="polite" style={[s.meta,{color:C.good}]}>{notice}</Text>:null}
    {!progress.funded?<GameButton title={st('Donate materials')} disabled={busy||!open.length} onPress={()=>{setSelected(open[0]?.resourceId??null);setAmountIndex(0);setDonateOpen(true);}}/>
     :<Text style={[s.meta,{color:C.good}]}>{progress.finished?st('Completed. An officer can pin the next focus.'):guildRedesignText(language,'Bank ready')}</Text>}
    {onOpenFocus&&!progress.finished?<GameButton compact tone="secondary" title={guildRedesignText(language,'View requirements')} onPress={()=>onOpenFocus(focus.kind,focus.targetId)}/>:null}
    <Text style={s.meta}>{guildRedesignText(language,'Bank supplies are shared, not reserved.')}</Text>
    {canManage?<View style={s.manage}>
     <GameButton compact tone="secondary" title={st(focus?'Change focus':'Post a guild focus')} disabled={busy} onPress={openPicker} style={s.manageBtn}/>
     {focus?<GameButton compact tone="secondary" title={st('Unpin')} loading={busy} disabled={busy} onPress={()=>void unpin()} style={s.manageBtn}/>:null}
    </View>:null}
   </View>:null}
  </View>:null}
  {!focus&&canManage?<View style={s.manage}>
   <GameButton compact tone="secondary" title={st('Post a guild focus')} disabled={busy} onPress={openPicker} style={s.manageBtn}/>
  </View>:null}
  {error&&!donateOpen&&!pickerOpen?<Text accessibilityRole="alert" style={[s.meta,{color:C.bad}]}>{error}</Text>:null}

  <GameModalSurface visible={donateOpen} presentation="sheet" reduceMotion={reduceMotion} surfaceStyle={{maxHeight:height*.86}} dismissOnBackdrop={!busy} onClose={()=>{if(!busy)setDonateOpen(false);}}>
   <GameModalHeader domain="social" eyebrow={st('GUILD BANK · DONATE')} title={progress?title(progress):st('Guild focus')} closeDisabled={busy} onClose={()=>setDonateOpen(false)}/>
   <ScrollView contentContainerStyle={s.sheet} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <Text style={s.meta}>{st('Only what is still needed is shown.')}</Text>
    <Text style={s.meta}>{bankUi('This donation is permanent and cannot be withdrawn. Guild Construction or Guild Skills can spend it separately.')}</Text>
    {open.map(row=>{const on=row.resourceId===current?.resourceId;return <Pressable key={row.resourceId} accessibilityRole="radio" accessibilityState={{checked:on}} onPress={()=>{setSelected(row.resourceId);setAmountIndex(0);}} style={[s.option,on&&{borderColor:C.accent}]}>
     <View style={s.art}>{row.resourceId==='gold'?<GoldIcon size={28}/>:<ResourceArtwork itemId={row.resourceId} size={28} framed={false}/>}</View>
     <View style={s.flex}><Text style={s.rowName}>{resourceTitle(row.resourceId)}</Text><Text style={s.meta}>{st('You own {owned} · {needed} still needed',{owned:owned(row.resourceId).toLocaleString(language),needed:(row.need-row.have).toLocaleString(language)})}</Text></View>
    </Pressable>;})}
    <View style={s.amounts}>{amounts.map((value,index)=><Pressable key={index} accessibilityRole="radio" accessibilityState={{checked:amountIndex===index,disabled:value<=0}} disabled={value<=0} onPress={()=>setAmountIndex(index)} style={[s.amount,amountIndex===index&&{borderColor:C.accent},value<=0&&s.disabled]}>
     <Text style={s.amountText}>{index===2?st('Max {amount}',{amount:value.toLocaleString(language)}):value.toLocaleString(language)}</Text>
    </Pressable>)}</View>
    {error?<Text accessibilityRole="alert" style={[s.meta,{color:C.bad}]}>{error}</Text>:null}
    <GameButton title={give>0&&current?st('Donate {amount} {resource}',{amount:give.toLocaleString(language),resource:resourceTitle(current.resourceId)}):st('Nothing to donate')} loading={busy} disabled={busy||give<=0} onPress={()=>void donate()}/>
   </ScrollView>
  </GameModalSurface>

  <GameModalSurface visible={pickerOpen} presentation="sheet" reduceMotion={reduceMotion} surfaceStyle={{maxHeight:height*.86}} dismissOnBackdrop={!busy} onClose={()=>{if(!busy)setPickerOpen(false);}}>
   <GameModalHeader domain="social" eyebrow={st('OFFICER')} title={st('Post a guild focus')} closeDisabled={busy} onClose={()=>setPickerOpen(false)}/>
   <ScrollView contentContainerStyle={s.sheet} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <Text style={s.meta}>{st('Pins to the top of Guild Chat. Counters update as members donate to the Guild Bank.')}</Text>
    {targets.length?targets.map(target=><Pressable key={target.kind+':'+target.targetId} accessibilityRole="button" disabled={busy} onPress={()=>void pick(target)} style={({pressed})=>[s.option,focus?.kind===target.kind&&focus.targetId===target.targetId&&{borderColor:C.accent},pressed&&s.pressed]}>
     <View style={s.flex}>
      <Text style={s.eyebrow}>{kindLabel(target.kind)}</Text>
      <Text style={s.rowName}>{title(target)}</Text>
      <Text style={s.meta} numberOfLines={2}>{target.rows.map(row=>`${row.need.toLocaleString(language)} ${resourceTitle(row.resourceId)}`).join(' · ')}</Text>
     </View>
    </Pressable>):<Text style={s.meta}>{shop||skills?st('Nothing to fund right now.'):st('Loading…')}</Text>}
    {error?<Text accessibilityRole="alert" style={[s.meta,{color:C.bad}]}>{error}</Text>:null}
   </ScrollView>
  </GameModalSurface>
 </View>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:6},
 card:{borderWidth:1,borderColor:C.accent,borderRadius:radii.md+2,backgroundColor:C.accentSurface,overflow:'hidden'},
 head:{flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:12,paddingVertical:10,minHeight:52},
 pressed:{opacity:.75},flex:{flex:1,minWidth:0},
 headIcon:{width:40,height:40,borderRadius:10,backgroundColor:`${C.accent}18`,borderWidth:1,borderColor:C.accent,alignItems:'center',justifyContent:'center'},
 headIconText:{fontSize:18},
 eyebrow:{fontSize:9,lineHeight:13,fontWeight:'900',letterSpacing:1,color:C.muted},
 headTitle:{flexDirection:'row',alignItems:'baseline',gap:6},
 title:{fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 rank:{fontSize:11,fontWeight:'700',color:C.muted,flexShrink:0},
 ringWrap:{width:36,height:36,flexShrink:0},
 ringLabelWrap:{position:'absolute',top:0,left:0,right:0,bottom:0,alignItems:'center',justifyContent:'center'},
 ringLabel:{fontSize:10,fontWeight:'900',color:C.accent,fontVariant:['tabular-nums']},
 chevron:{width:20,height:20,alignItems:'center',justifyContent:'center',flexShrink:0},
 chevronOpen:{transform:[{rotate:'180deg'}]},
 chevronMark:{width:8,height:8,borderRightWidth:2,borderBottomWidth:2,borderRadius:1,marginTop:-3,transform:[{rotate:'45deg'}]},
 body:{gap:10,paddingHorizontal:12,paddingBottom:12},
 benefit:{fontSize:12,lineHeight:17,color:C.text},
 meta:{fontSize:11,lineHeight:16,color:C.muted},
 metaRow:{flexDirection:'row',alignItems:'center',gap:6},
 metaDot:{width:3,height:3,borderRadius:1.5,backgroundColor:C.muted},
 resourceGrid:{flexDirection:'row',flexWrap:'wrap',gap:6},
 resCell:{flexDirection:'row',alignItems:'center',gap:6,flexBasis:'47%',flexGrow:1,padding:6,borderRadius:radii.sm+2,borderWidth:1,borderColor:'transparent',backgroundColor:C.panel2,minHeight:36},
 resCellDone:{borderColor:`${C.good}22`,backgroundColor:`${C.good}08`},
 resCellNeeded:{borderColor:`${C.accent}33`},
 resCellFull:{flexBasis:'100%'},
 resIcon:{width:22,height:22,alignItems:'center',justifyContent:'center',flexShrink:0},
 resCellInfo:{flex:1,minWidth:0,gap:3},
 resName:{fontSize:11,lineHeight:15,fontWeight:'700',color:C.text},
 resBar:{height:3,borderRadius:1.5,backgroundColor:C.line,overflow:'hidden'},
 resCount:{fontSize:10,fontWeight:'800',color:C.muted,fontVariant:['tabular-nums'],flexShrink:0},
 fill:{height:'100%'},
 manage:{flexDirection:'row',gap:8},
 manageBtn:{flex:1},
 sheet:{gap:10,padding:spacing.md},
 option:{flexDirection:'row',alignItems:'center',gap:10,minHeight:56,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,padding:10},
 art:{width:32,height:32,alignItems:'center',justifyContent:'center'},
 rowName:{flex:1,fontSize:13,lineHeight:18,fontWeight:'700',color:C.text},
 amounts:{flexDirection:'row',gap:8},
 amount:{flex:1,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,alignItems:'center',justifyContent:'center',paddingHorizontal:6},
 amountText:{fontSize:13,fontWeight:'800',color:C.text},disabled:{opacity:.4},
});}
