import {scoutingRepeatXp} from '../../../../backend/src/server/exploration/scouting-xp-policy';
import {companionOwned} from '../core/companion-runtime';
import {companionTeamPower} from '../../../../backend/src/server/companions/team';
import {predictedCompanionMissionGrade} from '../../../../backend/src/server/companions/assignments';
import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import type {GameState} from '../core/types';
import type {ScoutingDispatchCommand,ScoutingSnapshotProjection} from '../../../../backend/src/server/exploration/scouting-types';
import {SCOUT_OPTIONAL_MISSIONS} from '../core/exploration-scouting-missions-review';
import {SPECIAL_SCOUTING_MISSIONS} from '../../../../backend/src/server/exploration/scouting-special-missions-review';
import {SCOUT_ROUTES} from '../core/exploration-scouting-review';
import {scoutingProvisionQuote} from '../core/exploration-scouting-economy-review';
import {companionExpeditionStaminaCost,COMPANION_STAMINA_HP_PER_POINT} from '../core/companion-provisions';
import {ITEMS} from '../content/items';
import {companionMission,companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {scoutingReviewText} from '../i18n/exploration-scouting-review';
import {SCOUT_MISSION_COPY} from '../i18n/scouting-missions-review';
import {SCOUT_ACTION_COPY} from '../i18n/scouting-actions-review';
import {useGameTheme} from '../theme/ThemeContext';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';
import {LineworkIcon} from './LineworkIcon';
import {WORLD_ZONES} from '../content/world-map';
export function availableScoutingMissions(snapshot:ScoutingSnapshotProjection,routeId?:string){
 return [
  ...SCOUT_OPTIONAL_MISSIONS.map(m=>({missionId:m.missionId,name:m.name,routeId:m.routeId,requiredExplorationLevel:m.requiredExplorationLevel,minimumPenLevel:m.minimumPenLevel,durationMs:m.durationMs,costs:m.base.costs,special:false,bonusExplorationXp:0,rewardMaterials:[] as readonly {itemId:string;quantity:number}[]})),
  ...SPECIAL_SCOUTING_MISSIONS.filter(m=>m.materials.every(r=>ITEMS.some(i=>i.id===r.itemId))&&!snapshot.assignments.some(a=>a.missionId===m.id)).map(m=>({missionId:m.id,name:m.name,routeId:'scout2:'+m.routeId,requiredExplorationLevel:m.level,minimumPenLevel:m.camp,durationMs:m.minutes*60000,costs:{gold:m.gold,materials:{} as Record<string,number>},special:true,bonusExplorationXp:m.bonusExplorationXp,rewardMaterials:m.materials})),
 ].filter(m=>SCOUT_ROUTES.some(r=>r.id===m.routeId&&r.released)&&snapshot.character.discoveredRouteIds.includes(m.routeId.replace(/^scout2:/,''))&&m.requiredExplorationLevel<=snapshot.account.level&&m.minimumPenLevel<=snapshot.camp.level).filter(m=>!routeId||m.routeId===routeId);
}
type Props={routeId?:string;embedded?:boolean;state:GameState;snapshot:ScoutingSnapshotProjection;available:string[];trainingBusy:boolean;busy:boolean;onSend:(command:ScoutingDispatchCommand)=>void};
export function ScoutingCampActionsReview({state,snapshot,available,trainingBusy,busy,onSend,routeId,embedded=false}:Props){
 const C=useGameTheme(),language=useGameLanguage(),copy=SCOUT_MISSION_COPY[language],actionCopy=SCOUT_ACTION_COPY[language];
 const [missionId,setMission]=useState<string>(),[team,setTeam]=useState<string[]>([]),[earnXp,setEarnXp]=useState(true),[quantities,setQuantities]=useState<Record<string,string>>({});
 const missions=availableScoutingMissions(snapshot,routeId);
 const mission=missions.find(m=>m.missionId===missionId)??missions[0];
 const [showMissions,setShowMissions]=useState(false),[showTeam,setShowTeam]=useState(false),[showFood,setShowFood]=useState(false),[showCosts,setShowCosts]=useState(false);
 const regionFor=(routeId:string)=>SCOUT_ROUTES.find(r=>r.id===routeId)?.zoneId;
 const regionName=(id:string)=>WORLD_ZONES.find(z=>z.id===id)?.name??id;
 const effectiveXp=!!mission&&!mission.special&&earnXp;
 const foodStock=useMemo(()=>{
  const counts:Record<string,number>={};for(const row of [...state.inventory.stacks,...state.bank.stacks])if(row.instanceId===undefined)counts[row.itemId]=(counts[row.itemId]??0)+row.quantity;
  return ITEMS.filter(i=>i.type==='food'&&!!i.heal&&(counts[i.id]??0)>0).map(i=>({id:i.id,name:i.name,heal:i.heal!,quantity:counts[i.id]}));
 },[state.inventory.stacks,state.bank.stacks]);
 const wallet=useMemo(()=>{
  const materials:Record<string,number>={...(state.account.companionMaterials??{})};
  for(const item of ITEMS)if(item.type==='food')delete materials[item.id];
  for(const row of [...state.inventory.stacks,...state.bank.stacks])if(row.instanceId===undefined)materials[row.itemId]=(materials[row.itemId]??0)+row.quantity;
  return {gold:state.character?.gold??0,materials};
 },[state.account.companionMaterials,state.inventory.stacks,state.bank.stacks,state.character?.gold]);
 const food=foodStock.flatMap(i=>{const n=Number(quantities[i.id]??0);return Number.isSafeInteger(n)&&n>0?[{itemId:i.id,quantity:n}]:[]});
 const quantitiesValid=Object.entries(quantities).every(([id,value])=>{if(value===''||value==='0')return true;const n=Number(value);return /^\d+$/.test(value)&&Number.isSafeInteger(n)&&n>0&&n<=Math.min(9999,foodStock.find(i=>i.id===id)?.quantity??0);})&&food.length<=16;
 const required=mission?companionExpeditionStaminaCost(mission.durationMs/3600000)*COMPANION_STAMINA_HP_PER_POINT:0;
 const quote=mission?scoutingProvisionQuote({costs:{gold:mission.costs.gold,materials:mission.costs.materials??{}},healingHpRequired:required},wallet,food):undefined;
 const supplied=food.reduce((n,r)=>n+(foodStock.find(i=>i.id===r.itemId)?.heal??0)*r.quantity,0);
 const validTeam=team.every(id=>available.includes(id));
 const owned=companionOwned(state);
 const teamPower=validTeam&&team.length&&team.every(id=>!!owned[id]&&!!companionServerDefinition(id))?companionTeamPower(team,owned):0;
 const regular=mission&&!mission.special?companionMission(mission.missionId):undefined;
 const grade=regular&&teamPower?predictedCompanionMissionGrade(regular.id,team,owned):undefined;
 const canSend=!!mission&&!!quote?.ok&&quantitiesValid&&team.length>0&&validTeam&&snapshot.camp.active<snapshot.camp.capacity&&(!effectiveXp||!trainingBusy)&&!busy;
 const btn=(label:string,action:()=>void,selected=false,disabled=busy,key=label)=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected,disabled}} onPress={action} disabled={disabled} style={[s.button,{borderColor:selected?C.selectionLine:C.secondaryButtonBorder,backgroundColor:selected?C.selection:C.secondaryButton,opacity:disabled?.5:1}]}><Text style={{color:selected?C.text:C.secondaryButtonText,fontWeight:'700',textAlign:'center'}}>{label}</Text></Pressable>;
 if(!mission)return <Text style={{color:C.muted}}>{copy.none}</Text>;
 const regionId=regionFor(mission.routeId);
 const teamLabel=team.map(id=>companionServerDefinition(id)?.name??id).join(' · ')||(available.length?scoutingReviewText(language,'Choose companions'):actionCopy.noCampCompanions);
 return <View style={s.root}>
  <View style={[s.hero,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
   {regionId&&!embedded?<View style={[s.panorama,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={regionId}/></View>:null}
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{mission.name}</Text>
   {regionId&&!embedded?<Text style={[s.meta,{color:C.muted}]}>{regionName(regionId)}</Text>:null}
  </View>
  {missions.length>1?<Pressable accessibilityRole="button" accessibilityState={{expanded:showMissions,disabled:busy}} disabled={busy} onPress={()=>setShowMissions(v=>!v)} style={[s.button,{borderColor:C.line,backgroundColor:C.panel,opacity:busy?.5:1}]}><Text style={{color:C.info,fontWeight:'700',textAlign:'center'}}>{scoutingReviewText(language,'Missions')} ({missions.length}) {showMissions?'▴':'▾'}</Text></Pressable>:null}
  {showMissions?<View style={s.root}>{missions.filter(m=>m.missionId!==mission.missionId).map(m=>{
   const id=regionFor(m.routeId);
   return <Pressable key={m.missionId} accessibilityRole="button" accessibilityLabel={m.name} accessibilityState={{disabled:busy}} disabled={busy} onPress={()=>{setMission(m.missionId);setShowMissions(false);}} style={[s.option,{borderColor:C.line,backgroundColor:C.panel,opacity:busy?.5:1}]}>
    {id&&!embedded?<View style={[s.thumb,{backgroundColor:C.panel2}]}><ZoneSceneArtwork regionId={id}/></View>:null}
    <View style={s.optionText}><Text style={[s.heading,{color:C.text}]}>{m.name}</Text><Text style={[s.meta,{color:C.muted}]}>{Math.floor(m.durationMs/3600000)}h {Math.floor(m.durationMs/60000)%60}m · {copy.gold}: {m.costs.gold.toLocaleString(language)}</Text>{id&&!embedded?<Text style={[s.meta,{color:C.muted}]}>{regionName(id)}</Text>:null}</View><Text style={{color:C.info}}>›</Text>
   </Pressable>;
  })}</View>:null}
  <View style={[s.group,{borderColor:C.line,backgroundColor:C.panel}]}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showCosts,disabled:busy}} disabled={busy} onPress={()=>setShowCosts(v=>!v)} style={s.selector}>
    <View style={s.optionText}><Text style={[s.heading,{color:C.text}]}>{copy.gold}: {mission.costs.gold.toLocaleString(language)}</Text><Text style={[s.meta,{color:quote?.ok?C.muted:C.warning}]}>{Math.floor(mission.durationMs/3600000)}h {Math.floor(mission.durationMs/60000)%60}m · {copy.available}: {wallet.gold.toLocaleString(language)}</Text></View><Text style={{color:C.info}}>{showCosts?'⌃':'⌄'}</Text>
   </Pressable>
   {showCosts?<View style={{padding:10,gap:4}}>{Object.entries(mission.costs.materials??{}).map(([id,n])=><Text key={id} style={{color:(wallet.materials[id]??0)>=n?C.muted:C.bad}}>{ITEMS.find(i=>i.id===id)?.name??id}: {n} · {copy.available}: {(wallet.materials[id]??0).toLocaleString(language)}</Text>)}</View>:null}
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showTeam,disabled:busy}} disabled={busy} onPress={()=>setShowTeam(v=>!v)} style={[s.selector,{borderTopWidth:1,borderTopColor:C.line}]}>
    <View style={s.optionText}><Text style={[s.heading,{color:C.text}]}>{scoutingReviewText(language,'Choose companions')} · {team.length}/3</Text><Text style={[s.meta,{color:C.muted}]}>{teamLabel}{teamPower>0?' · '+teamPower.toLocaleString(language)+' CP'+(regular?' / '+regular.recommendedPower.toLocaleString(language)+' CP · '+grade:''):''}</Text></View><Text style={{color:C.info}}>{showTeam?'⌃':'⌄'}</Text>
   </Pressable>
   {showTeam?available.map(id=>{const checked=team.includes(id),locked=busy||team.length===3&&!checked;return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{checked,disabled:locked}} disabled={locked} onPress={()=>setTeam(old=>old.includes(id)?old.filter(x=>x!==id):old.length<3?[...old,id]:old)} style={[s.choice,{borderTopColor:C.line,opacity:locked?.5:1}]}><LineworkIcon name="companions" size={18} tint={checked?C.good:C.muted}/><Text style={{flex:1,color:C.text}}>{companionServerDefinition(id)?.name??id}</Text><Text style={{color:checked?C.good:C.muted}}>{checked?'✓':'○'}</Text></Pressable>}):null}
   {!validTeam?<><Text accessibilityLiveRegion="polite" style={{color:C.warning,fontSize:12,padding:10}}>{actionCopy.unavailable}</Text>{btn(actionCopy.clearTeam,()=>setTeam([]),false,busy,'clear-team')}</>:null}
   {mission.special?<View style={{padding:10,gap:4,borderTopWidth:1,borderTopColor:C.line}}><Text style={{color:C.accent,fontWeight:'700'}}>+{mission.bonusExplorationXp.toLocaleString(language)} XP</Text>{mission.rewardMaterials.map(r=><Text key={r.itemId} style={{color:C.text}}>{ITEMS.find(i=>i.id===r.itemId)?.name??r.itemId} ×{r.quantity}</Text>)}</View>:<Pressable accessibilityRole="switch" accessibilityState={{checked:effectiveXp,disabled:busy||mission.special||(!effectiveXp&&trainingBusy)}} disabled={busy||mission.special||(!effectiveXp&&trainingBusy)} onPress={()=>setEarnXp(v=>!v)} style={[s.selector,{borderTopWidth:1,borderTopColor:C.line}]}>
    <Text style={[s.heading,{flex:1,color:C.text}]}>{effectiveXp?copy.xp+' · +'+scoutingRepeatXp(mission.routeId,mission.durationMs/60000,'camp').toLocaleString(language)+' XP':copy.noXp}</Text><View style={{width:36,height:20,borderRadius:10,backgroundColor:effectiveXp?C.good:C.line,padding:3,alignItems:effectiveXp?'flex-end':'flex-start',justifyContent:'center'}}><View style={{width:14,height:14,borderRadius:7,backgroundColor:C.panel}}/></View>
   </Pressable>}
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showFood,disabled:busy}} disabled={busy} onPress={()=>setShowFood(v=>!v)} style={[s.selector,{borderTopWidth:1,borderTopColor:C.line}]}>
    <View style={s.optionText}><Text style={[s.heading,{color:C.text}]}>{copy.food}</Text><Text style={[s.meta,{color:supplied>=required?C.good:C.muted}]}>{copy.requiredHp}: {supplied.toLocaleString(language)} / {required.toLocaleString(language)}</Text></View><Text style={{color:C.info}}>{showFood?'⌃':'⌄'}</Text>
   </Pressable>
   {showFood?<View style={{padding:10,gap:8}}>{foodStock.map(i=><View key={i.id} style={s.food}><View style={{flex:1,minWidth:0}}><Text style={{color:C.text}}>{i.name}</Text><Text style={{color:C.muted,fontSize:12}}>{copy.available}: {i.quantity} · +{i.heal} HP</Text></View><TextInput accessibilityLabel={copy.food+' '+i.name} keyboardType="number-pad" value={quantities[i.id]??''} onChangeText={value=>setQuantities(old=>({...old,[i.id]:value.replace(/[^0-9]/g,'').slice(0,4)}))} placeholder="0" placeholderTextColor={C.muted} editable={!busy} maxLength={4} style={[s.input,{color:C.text,borderColor:C.line}]}/></View>)}</View>:null}
  </View>
  <Pressable accessibilityRole="button" accessibilityState={{disabled:!canSend}} disabled={!canSend} onPress={()=>{if(canSend)onSend({kind:'camp',missionId:mission.missionId,companionIds:team,earnExplorationXp:effectiveXp,food});}} style={[s.primary,{backgroundColor:C.selection,borderColor:C.selectionLine,opacity:canSend?1:.5}]}><Text style={{color:C.text,fontWeight:'800'}}>{copy.send}</Text></Pressable>
  {!mission.special?<Text style={{color:C.muted,fontSize:12}}>{scoutingReviewText(language,'Rare bonus outcome remains hidden until claim.')}</Text>:null}
 </View>;
}
const s=StyleSheet.create({root:{gap:10},group:{borderWidth:1,borderRadius:10,overflow:'hidden'},selector:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,padding:10},choice:{minHeight:44,borderTopWidth:1,flexDirection:'row',alignItems:'center',paddingHorizontal:12,gap:8},primary:{minHeight:48,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center',paddingHorizontal:12},hero:{borderWidth:1,borderRadius:10,padding:8,gap:5},panorama:{height:110,borderRadius:8,overflow:'hidden'},meta:{fontSize:12,lineHeight:17},option:{minHeight:58,borderWidth:1,borderRadius:8,padding:6,flexDirection:'row',alignItems:'center',gap:8},thumb:{width:66,height:48,borderRadius:6,overflow:'hidden'},optionText:{flex:1,minWidth:0,gap:2},costCard:{borderWidth:1,borderRadius:10,padding:10,gap:4},row:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{minHeight:44,borderWidth:1,borderRadius:8,padding:10,justifyContent:'center',alignItems:'center'},heading:{fontSize:14,fontWeight:'800'},food:{flexDirection:'row',alignItems:'center',gap:8},input:{width:72,minHeight:44,borderWidth:1,borderRadius:8,padding:8,textAlign:'center'}});
