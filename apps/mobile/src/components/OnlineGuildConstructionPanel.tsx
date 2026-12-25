import {contentText} from '../i18n/content-text';
import type {Language} from '../i18n/languages';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useGuildConstructionUiText} from '../i18n/guild-construction-ui';
import {useGuildBankUiText} from '../i18n/guild-bank-ui';
import {recentScreenText} from '../i18n/recent-screens';
import type {GameState} from '../core/types';
import {GuildContributionSheet,guildContributionAvailable} from './GuildContributionSheet';
import {Image,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import {GameButton} from './GameButton';
import {ResourceArtwork} from './ResourceArtwork';
import {guildUpgradeComponentArtwork,guildUpgradeComponentName} from '../theme/guild-upgrade-component-art';
import {StripeBar} from './StripeBar';
import {FilterChipV2,ProgressLineV2,SectionHeadingV2} from './GameUiV2';
import {ItemIdentityV2} from './ItemIdentityV2';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {gameAlert} from '../core/game-alerts';
import {guildConstructionBlueprint,GUILD_CONSTRUCTION_BLUEPRINTS} from '../content/guild-construction-blueprints';
import {guildConstructionProgress} from '../core/guild-construction-progress';
import {guildFacilityArtwork} from '../theme/guild-remaster-art';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import type {GuildTokenShopSnapshot} from '../online/guild-token-shop';
import {discardPendingGuildConstructionDonation,donateOnlineGuildConstruction,
 pendingGuildConstructionDonation,type PendingGuildDonation} from '../online/guild-construction';

const BUILDINGS=[
 {id:'forge',title:'Forge',art:'workshop' as const},
 {id:'library',title:'Library',art:'training_room' as const},
 {id:'hall',title:'Hall',art:'banner_gallery' as const},
 {id:'treasury',title:'Treasury',art:'trophy_room' as const},
 {id:'war_room',title:'War Room',art:'raid_memorial' as const},
 {id:'expedition',title:'Lodge',art:'expedition_board' as const},
] as const;
function resourceNameIn(language:Language,key:string){
 if(key==='gold')return contentText(language,'Gold');
 const component=guildUpgradeComponentName(key);
 return component!==undefined?contentText(language,component):contentText(language,key.toLowerCase().split('_').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' '));
}

/** Server-owned gold/items are deducted only inside the atomic donation RPC.
 * This component never mutates local inventory optimistically.
 */
export function OnlineGuildConstructionPanel({
 snapshot,onRewardsChanged,onReload,initialBuilding,initialTemplateId,initialSelection,onOpenBank,playerState,onRefreshInventory,
}:{
 snapshot:GuildTokenShopSnapshot;
 onRewardsChanged?:()=>void|Promise<unknown>;
 onReload?:()=>void|Promise<unknown>;
 playerState?:GameState;
 onRefreshInventory?:()=>void|Promise<unknown>;
 initialBuilding?:string;
 initialTemplateId?:string;
 initialSelection?:{templateId:string;resourceId:string};
 onOpenBank?:(resourceId:string,building:string,selection:{templateId:string;resourceId:string})=>void;
}){
 const language=useGameLanguage(),resourceName=(key:string)=>resourceNameIn(language,key);
 const ui=useGuildConstructionUiText(),bankUi=useGuildBankUiText(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{width,fontScale}=useWindowDimensions(),quest=gameplayAccentV2(C,'quests');
 const compactLayout=width<390||fontScale>=1.25;
 const [selected,setSelected]=useState<{templateId:string;resourceId:string}|null>(initialSelection??null);
 const [selectedBuilding,setSelectedBuilding]=useState<(typeof BUILDINGS)[number]['id']|null>(()=>
  BUILDINGS.find(building=>building.id===initialBuilding||(initialSelection?.templateId??initialTemplateId)?.startsWith('construction_'+building.id+'_'))?.id??null);
 const [selectedTemplateId,setSelectedTemplateId]=useState<string|null>(initialSelection?.templateId??initialTemplateId??null);
 const [personalDonation,setPersonalDonation]=useState<{templateId:string;resourceId:string}|null>(null);
 const tierIds=(building:string)=>[...new Set([
  ...GUILD_CONSTRUCTION_BLUEPRINTS.filter(plan=>plan.id.startsWith('construction_'+building+'_')).map(plan=>plan.id),
  ...snapshot.constructionTemplates.filter(template=>template.id.startsWith('construction_'+building+'_')).map(template=>template.id),
 ])].sort((a,b)=>Number(a.slice(a.lastIndexOf('_')+1))-Number(b.slice(b.lastIndexOf('_')+1)));
 const preferredTier=(building:string)=>{
  const ids=tierIds(building);
  return ids.find(id=>snapshot.constructionTemplates.some(template=>template.id===id&&template.enabled)&&!snapshot.construction.some(row=>row.templateId===id&&row.completed))
   ??ids.find(id=>!snapshot.construction.some(row=>row.templateId===id&&row.completed))??ids[ids.length-1]??null;
 };
 const activeTemplateId=selectedBuilding?(selectedTemplateId&&tierIds(selectedBuilding).includes(selectedTemplateId)?selectedTemplateId:preferredTier(selectedBuilding)):null;
 const selectBuilding=(building:(typeof BUILDINGS)[number]['id'])=>{
  setSelectedBuilding(building);setSelectedTemplateId(preferredTier(building));setSelected(null);setPersonalDonation(null);
 };
 const selectTier=(id:string)=>{setSelectedTemplateId(id);setSelected(null);setPersonalDonation(null);};
 const goCatalog=()=>{setSelectedBuilding(null);setSelectedTemplateId(null);setSelected(null);setPersonalDonation(null);};
 const pricesAvailable=!snapshot.unavailableSections?.includes('constructionCosts');
 const [quantity,setQuantity]=useState(()=>{
  if(!initialSelection)return '100';
  const template=snapshot.constructionTemplates.find(row=>row.id===initialSelection.templateId);
  const required=initialSelection.resourceId==='gold'?template?.gold??0:template?.materials.find(row=>row.materialKey===initialSelection.resourceId)?.amount??0;
  const committed=snapshot.construction.find(row=>row.templateId===initialSelection.templateId)?.resources[initialSelection.resourceId]??0;
  const available=snapshot.bank?.balances.find(row=>row.resourceId===initialSelection.resourceId)?.amount??0;
  return String(Math.max(1,Math.min(100,Math.max(0,required-committed),available)));
 }),[busy,setBusy]=useState(false);
 const mounted=useRef(true),writeLock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const [pending,setPending]=useState<PendingGuildDonation|null>(null);
 const [receiptReady,setReceiptReady]=useState(false);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{
  let active=true;
  void pendingGuildConstructionDonation().then(value=>{if(active){setPending(value);setReceiptReady(true);}})
   .catch(reason=>{if(active)setError(gameErrorText(language,reason,'Could not restore pending donation.'));});
  return()=>{active=false;};
 },[]);
 const donate=async(input:{templateId:string;resourceId:string;amount:number})=>{
  if(!mounted.current||writeLock.current)return;
  writeLock.current=true;setBusy(true);setError('');setNotice('');
  try{
   const result=await donateOnlineGuildConstruction(input);
   if(!mounted.current)return;
   setPending(null);
   setNotice(result.alreadyProcessed?ui('Previous project allocation confirmed. No second deduction.'):
    result.completed?ui('Guild Bank allocation accepted. Construction complete!'):ui('Guild Bank supplies allocated to construction.'));
   const sync=await Promise.allSettled([Promise.resolve().then(()=>{if(mounted.current)return onRewardsChanged?.()}),Promise.resolve().then(()=>{if(mounted.current)return onReload?.()})]);
   if(mounted.current&&sync.some(result=>result.status==='rejected'))setError(ui('Current Guild Construction prices are unavailable. Refresh before funding.'));
  }catch(reason){
   if(!mounted.current)return;
   setError(gameErrorText(language,reason,'Donation could not be confirmed. Retry your saved request.'));
   try{const saved=await pendingGuildConstructionDonation();if(mounted.current)setPending(saved);}catch{/* Retain existing receipt state. */}
  }finally{writeLock.current=false;if(mounted.current)setBusy(false);}
 };
 const confirmFunding=(templateId:string,resourceId:string,amount:number)=>gameAlert.alert(
  ui('Allocate Guild Bank materials?'),
  ui('Allocate {amount} {resource} to {upgrade}? This Guild Bank allocation cannot be reversed.',{amount:amount.toLocaleString(),resource:resourceName(resourceId),upgrade:guildConstructionBlueprint(templateId)?contentText(language,guildConstructionBlueprint(templateId)!.name):ui('this upgrade')}),
  [{text:ui('Cancel'),style:'cancel'},{text:ui('Allocate'),onPress:()=>void donate({templateId,resourceId,amount})}],
 );
 const confirmDiscard=()=>gameAlert.alert(
  ui('Discard pending donation?'),
  ui('Only discard after checking Guild Construction and your balances. If the earlier request succeeded, a new request could spend resources again.'),
  [{text:ui('Keep request'),style:'cancel'},
   {text:ui('Discard local retry'),style:'destructive',onPress:()=>{if(mounted.current&&!writeLock.current)void discardPendingGuildConstructionDonation().then(()=>{if(mounted.current)setPending(null)}).catch(reason=>{if(mounted.current)setError(gameErrorText(language,reason,'Action failed. Please try again.'))})}}],
 );
 return <View style={s.root}>
  {selectedBuilding?<GameButton compact tone="secondary" title={'‹ '+bankUi('Back')} onPress={goCatalog}/>:<>
   <SectionHeadingV2 domain="social">{ui('Build something together')}</SectionHeadingV2>
   <Text style={s.copy}>{ui('Choose a building to view upgrades and costs.')}</Text>
   <View style={s.buildingGrid}>{BUILDINGS.map(building=>{
    const ids=tierIds(building.id),nextId=preferredTier(building.id);
    const plan=nextId?guildConstructionBlueprint(nextId):undefined;
    const template=snapshot.constructionTemplates.find(t=>t.id===nextId),row=snapshot.construction.find(p=>p.templateId===nextId);
    const requirements=template?[...(template.gold>0?[{key:'gold',required:template.gold}]:[]),...template.materials.map(m=>({key:m.materialKey,required:m.amount}))]:[];
    const progress=guildConstructionProgress(requirements,row?.resources);
    const complete=ids.filter(id=>snapshot.construction.some(p=>p.templateId===id&&p.completed)).length;
    const covered=pricesAvailable&&snapshot.bank!==null&&requirements.length>0&&requirements.every(req=>Math.max(0,req.required-(row?.resources[req.key]??0))<=(snapshot.bank?.balances.find(b=>b.resourceId===req.key)?.amount??0));
    const status=row?.completed?ui('Completed'):!template?.enabled?ui('Coming soon'):snapshot.guildLevel<template.guildLevel?ui('Guild level locked'):
     covered?bankUi('Covered'):progress.funded>0?recentScreenText(language,'In progress'):snapshot.bank!==null&&pricesAvailable?bankUi('Needed now'):ui('Donations open');
    return <Pressable key={building.id} accessibilityRole="button" accessibilityLabel={ui('View {title} upgrades',{title:ui(building.title)})} onPress={()=>selectBuilding(building.id)}
     style={({pressed})=>[s.building,compactLayout&&s.buildingWide,pressed&&s.pressed]}>
     <Image source={guildFacilityArtwork(building.art)} style={s.buildingArt} resizeMode="contain" accessible={false}/>
     <View style={s.flex}><Text style={s.buildingName}>{plan?contentText(language,plan.name):nextId?resourceName(nextId):ui(building.title)}</Text>
      {plan?<Text style={s.projectMeta}>{contentText(language,plan.benefit)}</Text>:null}
      <Text style={s.projectMeta}>{ui('Completed')} {complete} / {ids.length} · {status}</Text>
      {template?.enabled&&pricesAvailable&&!row?.completed&&progress.required>0?<StripeBar value={progress.ratio*100} fill={quest} label={resourceName(template.id)}/>:null}
     </View><Text style={[s.levelTag,{color:quest}]}>›</Text>
    </Pressable>;
   })}</View>
  </>}
  {snapshot.unavailableSections?.includes('constructionCosts')
   ?<View style={[s.banner,{borderLeftColor:C.warning}]}><Text style={s.bannerText}>{ui('Current Guild Construction prices are unavailable. Refresh before funding.')}</Text></View>
   :null}
  {error?<View style={[s.banner,{borderLeftColor:C.bad}]}><Text accessibilityRole="alert" style={s.bannerText}>{error}</Text></View>:null}
  {notice?<View style={[s.banner,{borderLeftColor:C.good}]}><Text accessibilityLiveRegion="polite" style={s.bannerText}>{notice}</Text></View>:null}
  {pending?<View accessibilityRole="alert" style={[s.pending,{borderLeftColor:C.warning}]}>
   <Text style={s.projectName}>{ui('Previous donation needs confirmation')}</Text>
   <Text style={s.copy}>{pending.amount.toLocaleString()} {resourceName(pending.resourceId)} · {resourceName(pending.templateId)}</Text>
   <View style={s.actions}>
    <GameButton compact title={ui(busy?'Checking…':'Retry same receipt')} disabled={busy} onPress={()=>donate(pending)}/>
    <GameButton compact title={ui("Discard local retry")} tone="secondary" disabled={busy} onPress={confirmDiscard}/>
   </View>
  </View>:null}
  {selectedBuilding?<View style={s.tierSelector}>
   {tierIds(selectedBuilding).map(id=>{
    const plan=guildConstructionBlueprint(id),name=plan?contentText(language,plan.name):resourceName(id);
    return <GameButton key={id} compact tone="secondary" selected={activeTemplateId===id} title={name} onPress={()=>selectTier(id)} style={s.tierButton}/>;
   })}
  </View>:null}
  {snapshot.constructionTemplates.filter(template=>template.id===activeTemplateId&&(template.enabled||snapshot.construction.some(row=>row.templateId===template.id&&row.completed))).map(template=>{
   const row=snapshot.construction.find(p=>p.templateId===template.id);
   const requirements=[...(template.gold>0?[{key:'gold',required:template.gold}]:[]),...template.materials.map(material=>({key:material.materialKey,required:material.amount}))];
   const {required:totalRequired,ratio}=guildConstructionProgress(requirements,row?.resources);
  const completion=row?.completed?1:totalRequired>0?ratio:0;
   const unlocked=snapshot.guildLevel>=template.guildLevel;
   const canDonate=pricesAvailable&&unlocked&&template.enabled&&!row?.completed&&!pending&&receiptReady&&snapshot.bank!==null;
   const selectedHere=selected?.templateId===template.id;
   const chosen=requirements.find(res=>res.key===selected?.resourceId);
   const remaining=chosen?Math.max(0,chosen.required-Math.max(0,row?.resources[chosen.key]??0)):0;
   const bankAmount=chosen?(snapshot.bank?.balances.find(b=>b.resourceId===chosen.key)?.amount??0):0;
   const donationAmount=Number(quantity);
   const validQuantity=Number.isSafeInteger(donationAmount)&&donationAmount>0
    &&donationAmount<=remaining&&donationAmount<=bankAmount&&donationAmount<=1000000;
   return <View key={template.id} style={s.project}>
    <View style={[s.head,compactLayout&&s.compactHead]}><View style={s.flex}>
     <Text style={s.projectName}>{guildConstructionBlueprint(template.id)?contentText(language,guildConstructionBlueprint(template.id)!.name):resourceName(template.id)}</Text>
     <Text style={s.projectMeta}>{ui('Guild Level {level}',{level:template.guildLevel})} · {ui(row?.completed?'Completed':!unlocked?'Guild level locked':template.enabled?'Donations open':'Coming soon')}</Text>
     {template.costMemberCount?<Text style={s.projectMeta}>{ui(template.costMemberCount===1?'Costs for {count} member':'Costs for {count} members',{count:template.costMemberCount})}</Text>:null}
     {guildConstructionBlueprint(template.id)?<Text style={s.planBenefit}>{contentText(language,guildConstructionBlueprint(template.id)!.benefit)}</Text>:null}
    </View><Text style={[s.percent,{color:row?.completed?C.good:quest}]}>{pricesAvailable||row?.completed?Math.round(completion*100)+'%':'—'}</Text></View>
    {pricesAvailable||row?.completed?<StripeBar value={completion*100} fill={row?.completed?C.good:quest} label={resourceName(template.id)}/>:null}
    {pricesAvailable?requirements.map(res=>{
     const amount=Math.max(0,row?.resources[res.key]??0),pct=res.required?Math.min(100,Math.round(amount/res.required*100)):100;
     const active=selectedHere&&selected?.resourceId===res.key;
     const bank=snapshot.bank?.balances.find(item=>item.resourceId===res.key)?.amount??0;
     const remaining=Math.max(0,res.required-amount),shortage=Math.max(0,remaining-bank);
     const own=guildContributionAvailable(playerState,res.key);
     const donateAmount=own===null?0:Math.min(1000000,shortage,own);
     const allocateAmount=Math.min(1000000,remaining,bank);
     return <View key={res.key} style={[s.resource,active&&[s.resourceSelected,{borderColor:quest}]]}>
      <View style={[s.head,compactLayout&&s.compactHead]}>
       <ItemIdentityV2 name={resourceName(res.key)}
        artwork={res.key==='gold'?<View style={s.goldArt}><Text style={[s.goldGlyph,{color:quest}]}>◈</Text></View>:guildUpgradeComponentArtwork(res.key)?<Image source={guildUpgradeComponentArtwork(res.key)} style={s.materialIcon} resizeMode="contain" accessible={false}/>:<ResourceArtwork itemId={res.key} size={32} framed/>}
        details={[ui('Bank {bank} · Allocated {allocated} · Need {needed}',{
         bank:snapshot.bank===null?'—':bank.toLocaleString(),
         allocated:amount.toLocaleString(),needed:remaining.toLocaleString()}),
         ...(own!==null?[bankUi('Available unlocked: {count}',{count:own.toLocaleString()})]:[])]}/>
       <Text style={[s.resourceAmount,{color:pct>=100?C.good:quest}]}>{amount.toLocaleString()} / {res.required.toLocaleString()}</Text>
      </View>
      <ProgressLineV2 label={resourceName(res.key)} current={amount} max={res.required||1} domain="quests" complete={pct>=100}/>
      {canDonate&&remaining>0?<View style={s.actions}>
       {shortage>0&&own!==null&&onRefreshInventory?<GameButton compact tone="secondary" title={bankUi('Donate')+' '+donateAmount.toLocaleString()} accessibilityLabel={ui('Deposit {resource} into Guild Bank',{resource:resourceName(res.key)})} disabled={busy||donateAmount<=0}
        onPress={()=>{setSelected(null);setPersonalDonation({templateId:template.id,resourceId:res.key});}} style={s.actionButton}/>:null}
       {shortage>0&&(own===null||!onRefreshInventory)&&onOpenBank&&selectedBuilding?<GameButton compact tone="secondary" title={ui('Deposit {resource} into Guild Bank',{resource:resourceName(res.key)})} disabled={busy}
        onPress={()=>onOpenBank(res.key,selectedBuilding,{templateId:template.id,resourceId:res.key})} style={s.actionButton}/>:null}
       {allocateAmount>0?<GameButton compact title={ui('Allocate')+' '+allocateAmount.toLocaleString()} disabled={busy}
        onPress={()=>{setSelected({templateId:template.id,resourceId:res.key});setQuantity(String(allocateAmount));}} style={s.actionButton}/>:null}
      </View>:null}
    {canDonate&&active&&chosen&&remaining>0?<View style={s.donationControls}>
     <Text style={s.projectMeta}>{ui('{resource} · Need {needed} · Bank {bank}',{resource:resourceName(chosen.key),needed:remaining.toLocaleString(),bank:bankAmount.toLocaleString()})}</Text>
     <View style={s.actions}>
      <TextInput accessibilityLabel={ui("Donation amount")} value={quantity} onChangeText={setQuantity}
       keyboardType="number-pad" maxLength={7} selectTextOnFocus style={s.input}/>
      <GameButton compact title={ui(busy?'Funding…':'Allocate')} disabled={busy||!validQuantity}
       onPress={()=>confirmFunding(template.id,chosen.key,donationAmount)}/>
     </View>
     <View accessibilityLabel={ui('Set funding amount to {amount}',{amount:quantity})} style={s.actions}>{[10,100,'Max' as const].map(value=>{const amount=Math.min(value==='Max'?1000000:value,remaining,bankAmount,1000000);return <FilterChipV2 key={value} domain="quests" label={value==='Max'?ui('Max'):value.toLocaleString()} selected={quantity===String(amount)} disabled={busy} onPress={()=>setQuantity(String(amount))}/>;})}</View>
      {bankAmount<remaining&&onOpenBank&&selectedBuilding?<GameButton compact tone="secondary" title={ui('Deposit {resource} into Guild Bank',{resource:resourceName(chosen.key)})} disabled={busy}
       onPress={()=>onOpenBank(chosen.key,selectedBuilding,{templateId:template.id,resourceId:chosen.key})}/>:null}
    </View>:null}
     </View>;
    }):null}

    <View style={s.rewardRow}><View style={[s.dot,{backgroundColor:C.good}]}/><Text style={s.unlock}>{row?.completed?ui('Guild upgrade completed'):ui('Reward: {reward}',{reward:guildConstructionBlueprint(template.id)?contentText(language,guildConstructionBlueprint(template.id)!.benefit):resourceName(template.unlockId)})}</Text></View>
    {!template.enabled?<Text style={s.projectMeta}>{ui('Awaiting construction release')}</Text>:null}
   </View>;
  })}
  {GUILD_CONSTRUCTION_BLUEPRINTS.filter(plan=>plan.id===activeTemplateId&&!snapshot.constructionTemplates.some(template=>template.id===plan.id&&(template.enabled||snapshot.construction.some(row=>row.templateId===template.id&&row.completed)))).map(plan=><View key={plan.id} style={s.lockedTier}><View style={[s.head,compactLayout&&s.compactHead]}><Text style={s.projectName}>{contentText(language,plan.name)}</Text><Text style={[s.levelTag,{color:quest}]}>{ui('Guild Lv {level}',{level:plan.requiredGuildLevel})}</Text></View><Text style={s.planBenefit}>{contentText(language,plan.benefit)}</Text><View style={s.rewardRow}><View style={[s.dot,{backgroundColor:C.muted}]}/><Text style={s.projectMeta}>{ui('Coming soon')}</Text></View></View>)}
  {selectedBuilding?<Text style={s.copy}>{ui('Deposit resources into the Guild Bank, then allocate them here. Deposits and allocations cannot be reversed.')}</Text>:null}
  {(()=>{
   const template=snapshot.constructionTemplates.find(t=>t.id===personalDonation?.templateId);
   const resourceId=personalDonation?.resourceId??null;
   const row=snapshot.construction.find(p=>p.templateId===template?.id);
   const required=resourceId==='gold'?template?.gold??0:template?.materials.find(m=>m.materialKey===resourceId)?.amount??0;
   const eligible=pricesAvailable&&template?.enabled&&snapshot.guildLevel>=template.guildLevel&&!row?.completed&&snapshot.bank!==null;
   return <GuildContributionSheet targetName={template?(guildConstructionBlueprint(template.id)?contentText(language,guildConstructionBlueprint(template.id)!.name):resourceName(template.id)):''}
    resourceId={eligible?resourceId:null} required={required} allocated={resourceId?row?.resources[resourceId]??0:0}
    bankAmount={snapshot.bank?.balances.find(b=>b.resourceId===resourceId)?.amount??0} playerState={playerState}
    onClose={()=>setPersonalDonation(null)} onReload={async()=>{await onReload?.()}} onRefreshInventory={onRefreshInventory}/>;
  })()}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{minWidth:0},
 roadmap:{marginTop:20,paddingTop:14,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,marginBottom:4},
 banner:{marginTop:10,paddingVertical:10,paddingHorizontal:12,borderLeftWidth:3,borderRadius:12,backgroundColor:C.panelRaised},bannerText:{fontSize:13,lineHeight:18,color:C.text},
 rewardRow:{flexDirection:'row',alignItems:'center',gap:7},dot:{width:7,height:7,borderRadius:4},
 levelTag:{fontSize:12,fontWeight:'800'},planBenefit:{fontSize:13,lineHeight:18,color:C.text},
 goldArt:{width:32,height:32,borderRadius:8,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2},goldGlyph:{fontSize:18,fontWeight:'800'},
 buildingGrid:{gap:8,marginTop:13},
 building:{minHeight:80,flexDirection:'row',alignItems:'center',gap:9,padding:10,borderWidth:1,borderColor:C.line,borderRadius:12,backgroundColor:C.panel},
 buildingWide:{minHeight:88,padding:9},
 buildingArt:{width:46,height:46},buildingName:{fontSize:15,fontWeight:'800',color:C.text},pressed:{opacity:.72},
 tierSelector:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:12},tierButton:{flexGrow:1,minWidth:100},
 actionButton:{flexGrow:1},
 lockedTier:{gap:5,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 copy:{fontSize:13,color:C.muted,lineHeight:18,marginTop:8},
 pending:{padding:12,borderLeftWidth:3,borderRadius:12,backgroundColor:C.panelRaised,gap:7,marginTop:12},
 project:{marginTop:14,padding:14,borderRadius:16,backgroundColor:C.panel,gap:10},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},compactHead:{flexWrap:'wrap',alignItems:'flex-start'},
 flex:{flex:1,minWidth:0},projectName:{fontSize:16,lineHeight:21,color:C.text,fontWeight:'800'},projectMeta:{fontSize:12,lineHeight:17,color:C.muted,marginTop:2},
 percent:{fontSize:22,lineHeight:26,fontWeight:'800'},
 resource:{gap:8,paddingVertical:10,paddingHorizontal:10,minHeight:56,borderWidth:1.5,borderColor:'transparent',borderRadius:12},
 materialIcon:{width:32,height:32},resourceSelected:{backgroundColor:C.panelRaised},
 resourceAmount:{fontSize:13,fontWeight:'800',fontVariant:['tabular-nums'],flexShrink:0},
 unlock:{color:C.good,fontSize:13,lineHeight:18,fontWeight:'700',flex:1},
 actions:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:8},
 donationControls:{gap:8,padding:10,borderRadius:12,backgroundColor:C.panel2},
 input:{minWidth:90,minHeight:44,flex:1,borderWidth:1,borderColor:C.lineStrong,borderRadius:10,paddingHorizontal:12,color:C.text,backgroundColor:C.inputBg,fontSize:15},
 });}
