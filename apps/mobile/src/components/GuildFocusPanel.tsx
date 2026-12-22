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
import {guildFocusProgress,guildFocusTargets,type GuildFocusState,type GuildFocusTarget} from '../core/guild-focus';
import {clearGuildFocus,loadGuildFocus,setGuildFocus} from '../online/guild-focus';
import {loadOnlineGuildTokenShop,type GuildTokenShopSnapshot} from '../online/guild-token-shop';
import {loadOnlineGuildSkills,type GuildSkillsSnapshot} from '../online/guild-skills';
import {depositOnlineGuildBank} from '../online/guild-bank';
import type {GameState} from '../core/types';

// Donations land within seconds for the donor (forced refresh) and within this window for everyone else.
const LIVE_REFRESH_MS=20_000;

/**
 * Officer-pinned guild focus at the top of Guild Chat. The server stores only which
 * Skill rank or Construction is pinned; counters come from the Guild Bank reads, so
 * the card shows exactly what the Bank and Construction screens would.
 */
export function GuildFocusPanel({scope,active,playerState,reduceMotion=false,preview}:{scope:string;active:boolean;playerState?:GameState;reduceMotion?:boolean;
 /** Browser review only: fixed data, no network. */
 preview?:{state:GuildFocusState;shop:GuildTokenShopSnapshot|null;skills:GuildSkillsSnapshot|null}}){
 const st=useSocialText(),language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{height}=useWindowDimensions();
 // Server codes become player copy; anything unexpected keeps a generic message.
 const failure=(reason:unknown,fallback:string)=>{const raw=reason instanceof Error?reason.message:String(reason??'');
  return raw.includes('guild_focus_officer_required')?st('Only leaders and officers can change the guild focus.'):raw.includes('guild_focus_target_unknown')?st('That upgrade is no longer available. Refresh and try again.'):raw&&!/^[A-Za-z0-9_]+$/.test(raw)?raw:st(fallback);};
 const [focusState,setFocusState]=useState<GuildFocusState|null>(preview?.state??null);
 const [shop,setShop]=useState<GuildTokenShopSnapshot|null>(preview?.shop??null),[skills,setSkills]=useState<GuildSkillsSnapshot|null>(preview?.skills??null);
 const [expanded,setExpanded]=useState(()=>height>=720),[donateOpen,setDonateOpen]=useState(false),[pickerOpen,setPickerOpen]=useState(false);
 const [selected,setSelected]=useState<string|null>(null),[amountIndex,setAmountIndex]=useState(0);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [given,setGiven]=useState<Record<string,number>>({});
 const scopeRef=useRef(scope);scopeRef.current=scope;
 // Bumped whenever this device changes the pin, so a refresh that started
 // before the change cannot put the previous focus back when it lands.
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
  // Live ticks read only the source the pinned target needs; the picker needs both.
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
 // Collapsing is remembered per pinned focus: a newly pinned focus opens again so members notice it.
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
 const title=(row:{title:string;rank?:number})=>row.rank?`${row.title} · ${st('Rank {rank}',{rank:row.rank})}`:row.title;
 const kindLabel=(kind:'construction'|'skill')=>st(kind==='construction'?'CONSTRUCTION':'GUILD SKILL');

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
   if(!preview)await refresh(false);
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
    <View style={s.flex}>
     <Text style={s.eyebrow}>{st('PINNED GUILD FOCUS')} · {kindLabel(focus.kind)}</Text>
     <View style={s.headTitle}>
      <Text style={s.title} numberOfLines={1}>{progress?title(progress):st('Loading…')}</Text>
      {progress?<Text style={[s.percent,progress.funded&&{color:C.good}]}>{progress.finished?st('Done'):`${progress.percent}%`}</Text>:null}
     </View>
     {progress?<View style={s.headTrack}><View style={[s.fill,{width:`${Math.min(100,progress.percent)}%` as `${number}%`,backgroundColor:progress.funded?C.good:C.accent}]}/></View>:null}
    </View>
    <View style={[s.chevron,{transform:[{rotate:expanded?'180deg':'0deg'}]}]}><View style={[s.chevronMark,{borderColor:C.accent}]}/></View>
   </Pressable>
   {expanded&&progress?<View style={s.body}>
    {progress.benefit?<Text style={s.benefit}>{progress.benefit}</Text>:null}
    {focus.setByName?<Text style={s.meta}>{st('Pinned by {name}',{name:focus.setByName})}</Text>:null}
    {progress.rows.map(row=>{const done=row.have>=row.need;return <View key={row.resourceId} accessible accessibilityLabel={`${resourceTitle(row.resourceId)} ${row.have} / ${row.need}`} style={s.row}>
     <View style={s.rowHead}>
      <View style={s.rowIcon}>{row.resourceId==='gold'?<GoldIcon size={18}/>:<ResourceArtwork itemId={row.resourceId} size={18} framed={false}/>}</View>
      <Text style={s.rowName} numberOfLines={1}>{resourceTitle(row.resourceId)}</Text><Text style={[s.rowCount,done&&{color:C.good}]}>{row.have.toLocaleString(language)} / {row.need.toLocaleString(language)}</Text>
     </View>
     <View style={s.track}><View style={[s.fill,{width:`${Math.min(100,row.have/row.need*100)}%` as `${number}%`,backgroundColor:done?C.good:C.accent}]}/></View>
    </View>;})}
    {notice?<Text accessibilityLiveRegion="polite" style={[s.meta,{color:C.good}]}>{notice}</Text>:null}
    {!progress.funded?<GameButton title={st('Donate materials')} disabled={busy||!open.length} onPress={()=>{setSelected(open[0]?.resourceId??null);setAmountIndex(0);setDonateOpen(true);}}/>
     :<Text style={[s.meta,{color:C.good}]}>{st(progress.finished?'Completed. An officer can pin the next focus.':'Fully funded. An officer can now upgrade it.')}</Text>}
   </View>:null}
  </View>:null}
  {canManage?<View style={s.manage}>
   <GameButton compact tone="secondary" title={st(focus?'Change guild focus':'Post a guild focus')} disabled={busy} onPress={openPicker}/>
   {focus?<GameButton compact tone="secondary" title={st('Unpin')} loading={busy} disabled={busy} onPress={()=>void unpin()}/>:null}
  </View>:null}
  {error&&!donateOpen&&!pickerOpen?<Text accessibilityRole="alert" style={[s.meta,{color:C.bad}]}>{error}</Text>:null}

  <GameModalSurface visible={donateOpen} presentation="sheet" reduceMotion={reduceMotion} surfaceStyle={{maxHeight:height*.86}} dismissOnBackdrop={!busy} onClose={()=>{if(!busy)setDonateOpen(false);}}>
   <GameModalHeader domain="social" eyebrow={st('GUILD BANK · DONATE')} title={progress?title(progress):st('Guild focus')} closeDisabled={busy} onClose={()=>setDonateOpen(false)}/>
   <ScrollView contentContainerStyle={s.sheet} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <Text style={s.meta}>{st('Only what is still needed is shown.')}</Text>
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
 card:{borderWidth:1,borderColor:C.accent,borderRadius:radii.md,backgroundColor:C.accentSurface,overflow:'hidden'},
 head:{flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12,paddingVertical:10,minHeight:52},
 pressed:{opacity:.75},flex:{flex:1,minWidth:0},
 eyebrow:{fontSize:10,lineHeight:14,fontWeight:'900',letterSpacing:.9,color:C.accent},
 headTitle:{flexDirection:'row',alignItems:'baseline',gap:8},
 title:{fontSize:15,lineHeight:20,fontWeight:'800',color:C.text,flex:1,minWidth:0},
 percent:{fontSize:13,fontWeight:'900',color:C.accent,fontVariant:['tabular-nums']},
 headTrack:{height:4,borderRadius:2,backgroundColor:C.panel2,overflow:'hidden',marginTop:4},
 chevron:{width:24,height:24,alignItems:'center',justifyContent:'center'},
 chevronMark:{width:9,height:9,borderRightWidth:2.5,borderBottomWidth:2.5,borderRadius:1,marginTop:-3,transform:[{rotate:'45deg'}]},
 body:{gap:8,paddingHorizontal:12,paddingBottom:12},
 benefit:{fontSize:13,lineHeight:18,color:C.text},
 meta:{fontSize:12,lineHeight:17,color:C.muted},
 row:{gap:4},rowHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},
 rowIcon:{width:20,height:20,alignItems:'center',justifyContent:'center'},
 rowName:{flex:1,fontSize:13,lineHeight:18,fontWeight:'700',color:C.text},
 rowCount:{fontSize:13,fontWeight:'700',color:C.text,fontVariant:['tabular-nums']},
 track:{height:6,borderRadius:3,backgroundColor:C.panel2,overflow:'hidden'},fill:{height:'100%'},
 manage:{flexDirection:'row',gap:8,flexWrap:'wrap'},
 sheet:{gap:10,padding:spacing.md},
 option:{flexDirection:'row',alignItems:'center',gap:10,minHeight:56,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,padding:10},
 art:{width:32,height:32,alignItems:'center',justifyContent:'center'},
 amounts:{flexDirection:'row',gap:8},
 amount:{flex:1,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel,alignItems:'center',justifyContent:'center',paddingHorizontal:6},
 amountText:{fontSize:13,fontWeight:'800',color:C.text},disabled:{opacity:.4},
});}
