import {useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Image,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {type ThemeColors,radii,spacing,typography} from '../../theme/theme';
import {ExpeditionMarkIcon} from '../ExpeditionMarkIcon';
import {ResourceIcon} from '../ResourceIcon';
import {UiIcon} from '../UiIcon';
import {GameButton} from '../GameButton';
import {regionalChestArt} from '../../theme/regional-chest-art';
import {coopClient,coopRequestId} from '../../online/coop-client';
import type {RegionalChestSnapshot,RegionalChestRegionView,ChestOpenResult,ChestOpenRoll,ChestRegion} from '../../core/regional-chest-types';

export function RegionalChestPanel({onBack}:{onBack?:()=>void}){
 const C=useGameTheme(),s=makeStyles(C);
 const mounted=useRef(true);
 const [snapshot,setSnapshot]=useState<RegionalChestSnapshot|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 const [openResult,setOpenResult]=useState<ChestOpenResult|null>(null);

 const refresh=async()=>{
  setLoading(true);setError('');
  try{const next=await coopClient.regionalChests();if(mounted.current)setSnapshot(next);}
  catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Unable to load chest inventory.');}
  finally{if(mounted.current)setLoading(false);}
 };
 useEffect(()=>{mounted.current=true;void refresh();return()=>{mounted.current=false};},[]);

 const openChest=async(region:ChestRegion)=>{
  if(busy)return;setBusy(true);setError('');
  try{
   const result=await coopClient.openChest(region,coopRequestId());
   if(mounted.current){setOpenResult(result);await refresh();}
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Failed to open chest.');}
  finally{if(mounted.current)setBusy(false);}
 };

 const openBulk=async(region:ChestRegion,count:number)=>{
  if(busy)return;setBusy(true);setError('');
  try{
   const results=await coopClient.openChestBulk(region,count);
   if(mounted.current&&results.length>0){setOpenResult(results[results.length-1]);await refresh();}
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:'Failed to open chests.');}
  finally{if(mounted.current)setBusy(false);}
 };

 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  {onBack?<GameButton compact title="‹ Back" tone="secondary" disabled={loading||busy} onPress={onBack}/>:null}
  <Text style={s.heading}>Regional Chests</Text>
  {!!error&&<Text style={s.error}>{error}</Text>}
  {loading&&!snapshot?<View style={s.loadingBox}><ActivityIndicator color={C.accent}/><Text style={{color:C.muted}}>Loading chest inventory…</Text></View>:null}
  {snapshot?.regions.map(region=><ChestRegionCard key={region.region} region={region} onOpen={openChest} onBulkOpen={openBulk} busy={busy} enabled={snapshot.enabled} C={C} s={s}/>)}

  <Modal visible={!!openResult} transparent animationType="fade" onRequestClose={()=>setOpenResult(null)}>
   <Pressable style={s.modalOverlay} onPress={()=>setOpenResult(null)}>
    <View style={s.modalContent}>
     <Text style={s.modalTitle}>{openResult?.region} Chest Opened!</Text>
     {openResult?.rolls.map((roll,i)=><View key={i} style={s.rollRow}>
      <ResourceIcon resourceId={roll.id} size={32}/>
      <View style={{flex:1,marginLeft:8}}>
       <Text style={s.rollName}>{roll.id.replace(/_/g,' ')}</Text>
       <Text style={s.rollQty}>×{roll.quantity}</Text>
      </View>
     </View>)}
     <GameButton title="Close" tone="primary" onPress={()=>setOpenResult(null)}/>
    </View>
   </Pressable>
  </Modal>
 </ScrollView>;
}

function ChestRegionCard({region,onOpen,onBulkOpen,busy,enabled,C,s}:{
 region:RegionalChestRegionView;onOpen:(r:ChestRegion)=>void;onBulkOpen:(r:ChestRegion,n:number)=>void;busy:boolean;enabled:boolean;C:ThemeColors;s:ReturnType<typeof makeStyles>;
}){
 const art=regionalChestArt(region.region);
 return <View style={s.card}>
  <View style={s.cardHeader}>
   {art?<Image source={art} resizeMode="contain" style={{width:48,height:48}}/>:<UiIcon name="inventory" size={40}/>}
   <View style={{flex:1,marginLeft:10}}>
    <Text style={s.regionName}>{region.region} Chest</Text>
    <View style={{flexDirection:'row',alignItems:'center',gap:4}}>
     <ExpeditionMarkIcon size={16}/><Text style={s.price}>{region.marks} Marks</Text>
    </View>
   </View>
   {region.inventory>0&&<View style={s.badge}><Text style={s.badgeText}>{region.inventory}</Text></View>}
  </View>

  <View style={s.statsRow}>
   <Text style={s.stat}>Earned: {region.earnedThisWeek}/3 this week ({region.earnedRemaining} left)</Text>
   <Text style={s.stat}>Shop: {region.purchasedThisWeek}/3 this week ({region.shopRemaining} left)</Text>
  </View>

  <View style={s.rewardTable}>
   <Text style={s.rewardHeading}>Possible Rewards (2 rolls per chest)</Text>
   {region.rewards.map(r=><View key={r.id} style={s.rewardRow}>
    <ResourceIcon resourceId={r.id} size={20}/>
    <Text style={s.rewardName}>{r.id.replace(/_/g,' ')}</Text>
    <Text style={s.rewardRange}>{r.min}–{r.max}</Text>
    <Text style={s.rewardWeight}>{r.weight}%</Text>
   </View>)}
  </View>

  <View style={s.actionRow}>
   {region.inventory>0&&enabled&&<GameButton compact title="Open 1" tone="primary" disabled={busy} onPress={()=>onOpen(region.region)}/>}
   {region.inventory>1&&enabled&&<GameButton compact title={`Open All (${region.inventory})`} tone="secondary" disabled={busy} onPress={()=>onBulkOpen(region.region,Math.min(region.inventory,10))}/>}
   {region.inventory===0&&<Text style={{color:C.muted,fontSize:12}}>No chests to open</Text>}
  </View>
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.md,gap:spacing.md},
 heading:{...typography.title,color:C.text},
 error:{color:C.bad,fontSize:13},
 loadingBox:{paddingVertical:24,alignItems:'center',gap:8},
 card:{backgroundColor:C.panel,borderRadius:radii.lg,padding:spacing.md,gap:spacing.sm},
 cardHeader:{flexDirection:'row',alignItems:'center'},
 regionName:{...typography.bodyStrong,color:C.text},
 price:{color:C.accent,fontSize:13,fontWeight:'600'},
 badge:{backgroundColor:C.accent,borderRadius:12,paddingHorizontal:8,paddingVertical:2},
 badgeText:{color:'#fff',fontSize:12,fontWeight:'700'},
 statsRow:{gap:2},
 stat:{color:C.muted,fontSize:12},
 rewardTable:{gap:4,paddingTop:4},
 rewardHeading:{color:C.text,fontSize:12,fontWeight:'600'},
 rewardRow:{flexDirection:'row',alignItems:'center',gap:6,paddingVertical:2},
 rewardName:{flex:1,color:C.text,fontSize:11},
 rewardRange:{color:C.muted,fontSize:11,width:50,textAlign:'right'},
 rewardWeight:{color:C.accent,fontSize:11,width:34,textAlign:'right'},
 actionRow:{flexDirection:'row',gap:spacing.sm,justifyContent:'flex-end'},
 modalOverlay:{flex:1,backgroundColor:'rgba(0,0,0,0.6)',justifyContent:'center',alignItems:'center'},
 modalContent:{backgroundColor:C.panel,borderRadius:radii.lg,padding:spacing.lg,width:280,gap:spacing.md},
 modalTitle:{...typography.bodyStrong,color:C.text,textAlign:'center'},
 rollRow:{flexDirection:'row',alignItems:'center',paddingVertical:4},
 rollName:{color:C.text,fontSize:13,fontWeight:'600'},
 rollQty:{color:C.accent,fontSize:12},
});}
