import {useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Image,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {type ThemeColors,radii,spacing,typography} from '../../theme/theme';
import {ResourceIcon} from '../ResourceIcon';
import {ItemArtwork} from '../ItemArtwork';
import {GameButton} from '../GameButton';
import {GameModalHeader,GameModalSurface} from '../GameModalSurface';
import {regionalChestArt} from '../../theme/regional-chest-art';
import {coopClient,coopRequestId} from '../../online/coop-client';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {formatLocalizedNumber} from '../../i18n/translator';
import {dungeonShopText} from '../../i18n/dungeon-shop';
import {localizedItemName} from '../../i18n/starter-item-names';
import type {Language} from '../../i18n/languages';
import type {RegionalChestSnapshot,RegionalChestRegionView,ChestOpenResult,ChestRegion} from '../../core/regional-chest-types';

const BULK_LIMIT=10;
const chestName=(region:ChestRegion)=>region==='EffectGem'?'Grade I Effect Gem Chest':region+' Chest';
const ACCOUNT_RESOURCES:Readonly<Record<string,{icon:string;name:string}>>={
 companionEssence:{icon:'essence',name:'Companion Essence'},
 bondstones:{icon:'bondstones',name:'Bondstones'},
};
interface OpenedSummary {region:ChestRegion;opened:number;requested:number;rewards:Array<{kind:string;id:string;quantity:number}>}

/** Sums every roll of one or more opened chests into one line per reward. */
export function summarizeChestResults(results:readonly ChestOpenResult[]):Array<{kind:string;id:string;quantity:number}>{
 const totals=new Map<string,{kind:string;id:string;quantity:number}>();
 for(const result of results)for(const roll of result.rolls){
  const key=roll.kind+':'+roll.id,row=totals.get(key);
  if(row)row.quantity+=roll.quantity;else totals.set(key,{kind:roll.kind,id:roll.id,quantity:roll.quantity});
 }
 return [...totals.values()];
}
function rewardName(language:Language,kind:string,id:string){
 if(kind==='dungeon_equipment')return id.startsWith('EQ2_')?localizedItemName(language,id):dungeonShopText(language,'Equipment Drop');
 if(kind==='dungeon_weapon')return id.startsWith('EQ2_')?localizedItemName(language,id):dungeonShopText(language,'Weapon Drop');
 const resource=kind==='account_resource'?ACCOUNT_RESOURCES[id]:undefined;
 return resource?dungeonShopText(language,resource.name):localizedItemName(language,id);
}
function EquipmentDropIcon({label,size}:{label:string;size:number}){
 const C=useGameTheme();
 return <View style={{width:size,height:size,borderRadius:size/4,backgroundColor:C.panel2,borderWidth:1,borderColor:C.legendary,alignItems:'center',justifyContent:'center'}}>
  <Text style={{fontSize:size*.55,lineHeight:size,fontWeight:'700',color:C.legendary}}>{label}</Text>
 </View>;
}
function RewardIcon({kind,id,size}:{kind:string;id:string;size:number}){
 if(kind==='dungeon_equipment'&&!id.startsWith('EQ2_'))return <EquipmentDropIcon label="A" size={size}/>;
 if(kind==='dungeon_weapon'&&!id.startsWith('EQ2_'))return <EquipmentDropIcon label="W" size={size}/>;
 const resource=kind==='account_resource'?ACCOUNT_RESOURCES[id]:undefined;
 return resource?<ResourceIcon resourceId={resource.icon} size={size}/>:<ItemArtwork itemId={id} size={size}/>;
}
function chestErrorText(language:Language,cause:unknown,fallback:string){
 const raw=cause instanceof Error?cause.message:typeof cause==='string'?cause:'';
 const known=raw.includes('regional_chest_bank_full')?'Your inventory and Bank are full. Free a slot, then open the chest again.'
  :raw.includes('no_chest_available')?'No chest of this region left to open.'
  :raw.includes('regional_chests_disabled')?'Regional Chests are not available right now.'
  :'';
 return dungeonShopText(language,known||fallback);
}

/** Dungeon Shop entry for Regional Chests. The server owns the chest count,
 * weekly limits, rolls and reward settlement; this only presents them. */
export function RegionalChestEntry({refreshKey=0,onRewardsChanged}:{refreshKey?:number;onRewardsChanged?:()=>void|Promise<unknown>}){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),language=useGameLanguage(),{height}=useWindowDimensions();
 const t=(source:string,params:Record<string,string|number>={})=>dungeonShopText(language,source,params);
 const mounted=useRef(true),requestLock=useRef(false);
 const [snapshot,setSnapshot]=useState<RegionalChestSnapshot|null>(null);
 const [open,setOpen]=useState(false),[busy,setBusy]=useState<ChestRegion|null>(null);
 const [error,setError]=useState(''),[syncWarning,setSyncWarning]=useState('');
 const [summary,setSummary]=useState<OpenedSummary|null>(null);

 const refresh=async(report=false)=>{
  try{const next=await coopClient.regionalChests();if(mounted.current)setSnapshot(next);}
  catch(cause){if(mounted.current&&report)setError(chestErrorText(language,cause,'Unable to load your chests. Try again.'));}
 };
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false};},[]);
 useEffect(()=>{void refresh();},[refreshKey]);

 const openChests=async(region:ChestRegion,count:number)=>{
  if(requestLock.current)return;
  requestLock.current=true;setBusy(region);setError('');setSyncWarning('');
  try{
   const results=count===1?[await coopClient.openChest(region,coopRequestId())]:await coopClient.openChestBulk(region,count);
   if(!mounted.current)return;
   if(results.length>0)setSummary({region,opened:results.length,requested:count,rewards:summarizeChestResults(results)});
   await refresh();
   // The rewards are already settled on the server; a failed resync is only a display delay.
   try{await onRewardsChanged?.();}
   catch{if(mounted.current)setSyncWarning(t('Rewards granted. Reopen your inventory to see them.'));}
  }catch(cause){
   if(mounted.current)setError(chestErrorText(language,cause,'Unable to open the chest. Try again.'));
   await refresh();
  }finally{requestLock.current=false;if(mounted.current)setBusy(null);}
 };

 if(!snapshot?.enabled)return null;
 const unopened=snapshot.regions.reduce((sum,region)=>sum+region.inventory,0);
 const entryArt=regionalChestArt((snapshot.regions.find(region=>region.inventory>0)??snapshot.regions[0]).region);
 const close=()=>{if(busy)return;setOpen(false);setSummary(null);setError('');setSyncWarning('');};
 const summaryArt=summary?regionalChestArt(summary.region):undefined;

 return <>
  <View style={[s.entry,unopened>0&&s.entryReady]}>
   {entryArt?<Image source={entryArt} resizeMode="contain" style={s.entryArt}/>:null}
   <View style={s.fill}>
    <Text style={s.entryTitle}>{t('Regional Chests')}</Text>
    <Text style={s.meta}>{unopened>0?t(unopened===1?'{count} chest ready to open':'{count} chests ready to open',{count:unopened}):t('Your first 3 dungeon clears per region each week earn a chest.')}</Text>
   </View>
   <GameButton compact title={t(unopened>0?'Open':'View')} tone={unopened>0?'primary':'secondary'} onPress={()=>{setOpen(true);void refresh(true);}}/>
  </View>
  <GameModalSurface visible={open} presentation="sheet" surfaceStyle={{maxHeight:Math.max(320,height-72)}} dismissOnBackdrop={!busy} onClose={close}>
   <GameModalHeader title={t(summary?(summary.opened===1?'Chest opened':'{count} chests opened'):'Regional Chests',summary?{count:summary.opened}:{})} closeDisabled={!!busy} onClose={close}/>
   {summary?<ScrollView style={s.scroll} contentContainerStyle={s.body} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.resultHero}>
     {summaryArt?<Image source={summaryArt} resizeMode="contain" style={s.resultArt}/>:null}
     <Text style={s.resultRegion}>{t(chestName(summary.region))}</Text>
     <Text style={s.meta}>{t('Added to your account')}</Text>
    </View>
    <View accessibilityLiveRegion="polite" style={s.resultList}>
     {summary.rewards.map(reward=><View key={reward.kind+reward.id} style={s.resultRow}>
      <View style={s.iconWell}><RewardIcon kind={reward.kind} id={reward.id} size={34}/></View>
      <Text style={[s.resultName,s.fill]}>{rewardName(language,reward.kind,reward.id)}</Text>
      <Text style={s.resultQty}>+{formatLocalizedNumber(language,reward.quantity)}</Text>
     </View>)}
    </View>
    {summary.opened<summary.requested?<Text accessibilityRole="alert" style={s.warning}>{t('Opened {opened} of {requested}. Free inventory or Bank space to open the rest.',{opened:summary.opened,requested:summary.requested})}</Text>:null}
    {syncWarning?<Text style={s.warning}>{syncWarning}</Text>:null}
    <GameButton title={t('Done')} tone="primary" onPress={()=>{setSummary(null);setSyncWarning('');}}/>
   </ScrollView>
   :<ScrollView style={s.scroll} contentContainerStyle={s.body} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <Text style={s.meta}>{t('Each regional chest gives 2 rewards. Earn one from each of your first 3 dungeon clears per region every week, or buy up to 3 per region in the shop. Resets Monday 00:00 UTC.')}</Text>
    {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
    {snapshot.regions.some(region=>region.region==='EffectGem')?<Text style={s.meta}>{t('Effect Gem Chests are shop-only and give one Grade I Effect Gem. All 14 families have equal odds.')}</Text>:null}
    {snapshot.regions.map(region=><ChestRegionCard key={region.region} region={region} busy={busy} language={language} s={s} C={C} onOpen={openChests}/>)}
   </ScrollView>}
  </GameModalSurface>
 </>;
}

function ChestRegionCard({region,busy,language,s,C,onOpen}:{region:RegionalChestRegionView;busy:ChestRegion|null;language:Language;s:ReturnType<typeof makeStyles>;C:ThemeColors;onOpen:(region:ChestRegion,count:number)=>void}){
 const t=(source:string,params:Record<string,string|number>={})=>dungeonShopText(language,source,params);
 const art=regionalChestArt(region.region),totalWeight=region.rewards.reduce((sum,reward)=>sum+reward.weight,0)||1;
 const [showRewards,setShowRewards]=useState(false);
 const bulk=Math.min(region.inventory,BULK_LIMIT),mine=busy===region.region;
 return <View style={[s.card,region.inventory>0&&s.cardReady]}>
  <View style={s.cardHead}>
   {art?<Image source={art} resizeMode="contain" style={s.cardArt}/>:null}
   <View style={s.fill}>
    <Text style={s.cardTitle}>{t(chestName(region.region))}</Text>
    <Text style={s.meta}>{region.region==='EffectGem'?t('Shop {bought}/3 this week · 1 guaranteed gem',{bought:region.purchasedThisWeek}):t('Dungeon clears {earned}/3 · Shop {bought}/3 this week',{earned:region.earnedThisWeek,bought:region.purchasedThisWeek})}</Text>
   </View>
   <View style={[s.count,region.inventory>0&&s.countReady]}><Text style={[s.countText,region.inventory>0&&s.countTextReady]}>×{region.inventory}</Text></View>
  </View>
  {showRewards?<View style={s.rewardList}>
   {region.rewards.map(reward=><View key={reward.kind+reward.id} style={s.rewardRow}>
    <RewardIcon kind={reward.kind} id={reward.id} size={22}/>
    <Text numberOfLines={1} style={[s.rewardName,s.fill]}>{rewardName(language,reward.kind,reward.id)}</Text>
    <Text style={s.rewardMeta}>{reward.min===reward.max?reward.min:reward.min+'–'+reward.max}</Text>
    <Text style={[s.rewardMeta,s.rewardChance]}>{region.region==='EffectGem'?formatLocalizedNumber(language,Math.round(reward.weight*10000/totalWeight)/100):Math.round(reward.weight*100/totalWeight)}%</Text>
   </View>)}
  </View>:null}
  <View style={s.actions}>
   <GameButton compact tone="secondary" title={t(showRewards?'Hide rewards':'Possible rewards')} onPress={()=>setShowRewards(value=>!value)}/>
   <View style={s.fill}/>
   {mine?<ActivityIndicator color={C.accent}/>:null}
   {region.inventory>1?<GameButton compact tone="secondary" title={t('Open {count}',{count:bulk})} disabled={!!busy} onPress={()=>onOpen(region.region,bulk)}/>:null}
   <GameButton compact tone="primary" title={t('Open')} disabled={!!busy||region.inventory<1} onPress={()=>onOpen(region.region,1)}/>
  </View>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 fill:{flex:1,minWidth:0},
 meta:{...typography.caption,color:C.muted},
 entry:{flexDirection:'row',alignItems:'center',gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 entryReady:{borderColor:C.accent,backgroundColor:C.selection},
 entryArt:{width:52,height:52},
 entryTitle:{...typography.bodyStrong,color:C.text},
 scroll:{flexGrow:0},
 body:{gap:spacing.sm,padding:spacing.md,paddingTop:spacing.sm},
 error:{...typography.body,color:C.bad},
 warning:{...typography.caption,color:C.warning},
 card:{gap:spacing.sm,padding:spacing.sm,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 cardReady:{borderColor:C.accent},
 cardHead:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 cardArt:{width:56,height:56},
 cardTitle:{...typography.bodyStrong,color:C.text},
 count:{minWidth:40,alignItems:'center',paddingHorizontal:8,paddingVertical:4,borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.panel2},
 countReady:{borderColor:C.accent,backgroundColor:C.selection},
 countText:{...typography.bodyStrong,color:C.muted},
 countTextReady:{color:C.text},
 rewardList:{gap:2,paddingVertical:4,borderTopWidth:1,borderTopColor:C.line},
 rewardRow:{minHeight:28,flexDirection:'row',alignItems:'center',gap:8},
 rewardName:{...typography.caption,color:C.text},
 rewardMeta:{...typography.caption,color:C.muted,minWidth:52,textAlign:'right'},
 rewardChance:{minWidth:36},
 actions:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:spacing.sm},
 resultHero:{alignItems:'center',gap:2,paddingVertical:spacing.sm},
 resultArt:{width:132,height:132},
 resultRegion:{...typography.bodyStrong,fontSize:17,lineHeight:23,color:C.text},
 resultList:{gap:6},
 resultRow:{minHeight:52,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingHorizontal:spacing.sm,paddingVertical:6,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 iconWell:{width:40,height:40,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,backgroundColor:C.panel2},
 resultName:{...typography.bodyStrong,color:C.text},
 resultQty:{...typography.bodyStrong,fontSize:16,color:C.good},
});}
