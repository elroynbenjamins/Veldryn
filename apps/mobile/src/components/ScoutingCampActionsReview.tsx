import {timeUnits} from '../i18n/duration-format';
import {localizedItemName} from '../i18n/starter-item-names';
import {contentText} from '../i18n/content-text';
import {accountExplorationLevelFromXp} from '../core/progression';
import {scoutingRepeatXp} from '../../../../backend/src/server/exploration/scouting-xp-policy';
import {companionOwned} from '../core/companion-runtime';
import {useMemo,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import type {ScoutingDispatchCommand,ScoutingSnapshotProjection,ScoutingExpeditionBoardProjection} from '../../../../backend/src/server/exploration/scouting-types';
import {rotatingExpeditionDefinition} from '../../../../backend/src/server/exploration/rotating-expedition-definition';
import {SCOUT_OPTIONAL_MISSIONS} from '../core/exploration-scouting-missions-review';
import {SPECIAL_SCOUTING_MISSIONS} from '../../../../backend/src/server/exploration/scouting-special-missions-review';
import {SCOUT_ROUTES} from '../core/exploration-scouting-review';
import {scoutingProvisionQuote} from '../core/exploration-scouting-economy-review';
import {companionExpeditionStaminaCost,rotatingExpeditionStaminaCost,COMPANION_STAMINA_HP_PER_POINT,scoutingSpendableProvisionCounts} from '../core/companion-provisions';
import {ITEMS} from '../content/items';
import {companionMission,companionServerDefinition} from '../../../../backend/src/server/companions/content';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {scoutingReviewText} from '../i18n/exploration-scouting-review';
import {SCOUT_MISSION_COPY} from '../i18n/scouting-missions-review';
import {useGameTheme} from '../theme/ThemeContext';
import {ZoneSceneArtwork} from './ZoneSceneArtwork';
import {WORLD_ZONES} from '../content/world-map';
export function availableScoutingMissions(snapshot:ScoutingSnapshotProjection,routeId?:string){
 return [
  ...SCOUT_OPTIONAL_MISSIONS.map(m=>({missionId:m.missionId,name:m.name,routeId:m.routeId,requiredExplorationLevel:m.requiredExplorationLevel,minimumPenLevel:m.minimumPenLevel,durationMs:m.durationMs,costs:m.base.costs,special:false,bonusExplorationXp:0,rewardMaterials:[] as readonly {itemId:string;quantity:number}[]})),
  ...SPECIAL_SCOUTING_MISSIONS.filter(m=>m.materials.every(r=>ITEMS.some(i=>i.id===r.itemId))&&!snapshot.assignments.some(a=>a.missionId===m.id)).map(m=>({missionId:m.id,name:m.name,routeId:'scout2:'+m.routeId,requiredExplorationLevel:m.level,minimumPenLevel:m.camp,durationMs:m.minutes*60000,costs:{gold:m.gold,materials:{} as Record<string,number>},special:true,bonusExplorationXp:m.bonusExplorationXp,rewardMaterials:m.materials})),
 ].filter(m=>!snapshot.expeditionBoard||m.special).filter(m=>SCOUT_ROUTES.some(r=>r.id===m.routeId&&r.released)&&snapshot.character.discoveredRouteIds.includes(m.routeId.replace(/^scout2:/,''))&&m.requiredExplorationLevel<=accountExplorationLevelFromXp(snapshot.account.xp)&&m.minimumPenLevel<=snapshot.camp.level).filter(m=>!routeId||m.routeId===routeId);
}
import {companionMasteryAward,COMPANION_MASTERY_MAX_XP,normalizeCompanionMasteryXp} from '../core/companion-mastery';
import {adventureTeam,recommendAdventureTeam,automaticAdventureFood,adventureBaseRewards,adventureDurationMs,adventureDurationLabel} from '../core/scouting-adventure-setup';
import {expeditionSlots,slotFilledBy} from '../core/expedition-slots';
import {COMPANION_AFFINITIES} from '../core/companion-affinities';
import {companionLabel} from '../i18n/companions';
import {ExpeditionSlotChips} from './ExpeditionSlotChips';
import {scoutingAdventureText} from '../i18n/scouting-adventure-copy';
import {individualCompanionPower} from '../../../../backend/src/server/companions/team';
import {companionArtSource} from '../theme/companion-art';
import {ResourceIcon} from './ResourceIcon';
import {LineworkIcon} from './LineworkIcon';
type Props={offer?:ScoutingExpeditionBoardProjection['offers'][number];nowMs?:number;routeId?:string;missionId?:string;embedded?:boolean;state:GameState;snapshot:ScoutingSnapshotProjection;available:string[];trainingBusy:boolean;busy:boolean;onSend:(command:ScoutingDispatchCommand)=>void;onReleaseCompanion?:()=>void};
export function ScoutingCampActionsReview({state,snapshot,available,trainingBusy,busy,onSend,routeId,missionId,offer,nowMs=Date.now(),embedded=false,onReleaseCompanion}:Props){
 const C=useGameTheme(),language=useGameLanguage(),copy=SCOUT_MISSION_COPY[language];
 const t=(key:Parameters<typeof scoutingAdventureText>[1])=>scoutingAdventureText(language,key);
 const {fontScale}=useWindowDimensions(),[width,setWidth]=useState(0);
 const twoColumns=(width||320)/Math.max(1,fontScale,state.settings.textScale??1)>=260;
 const [chosen,setChosen]=useState<string>(),[teamOverride,setTeamOverride]=useState<string[]>(),[quantities,setQuantities]=useState<Record<string,string>>();
 const [showTeam,setShowTeam]=useState(false),[showFood,setShowFood]=useState(false);
 const missions=availableScoutingMissions(snapshot,routeId);
 const offerDefinition=useMemo(()=>offer?rotatingExpeditionDefinition(offer.template):undefined,[offer]);
 const mission=offer&&offerDefinition?{missionId:offer.template.id,name:offer.template.name,routeId:'scout2:'+offer.template.routeId,requiredExplorationLevel:offer.template.minimumExplorationLevel,minimumPenLevel:offer.template.minimumCampLevel,durationMs:offerDefinition.durationMs,costs:offerDefinition.costs,special:false,bonusExplorationXp:0,rewardMaterials:[] as readonly {itemId:string;quantity:number}[]}:missions.find(m=>m.missionId===(missionId??chosen))??(!missionId?missions[0]:undefined);
 const owned=useMemo(()=>companionOwned(state),[state.account.unlockedCombatCompanionIds,state.account.combatCompanionProgress,state.account.companionMasteryXp,state.account.companionHousingTiers]);
 const availableKey=available.join('|');
 const missionZoneId=SCOUT_ROUTES.find(r=>r.id===mission?.routeId)?.zoneId;
 const recommended=useMemo(()=>mission?recommendAdventureTeam(mission.missionId,mission.special,availableKey.split('|').filter(Boolean),owned,snapshot.camp.level,offerDefinition,missionZoneId):[],[mission?.missionId,mission?.special,availableKey,owned,snapshot.camp.level,offerDefinition,missionZoneId]);
 const team=teamOverride??recommended;
 const regular=mission&&!mission.special?(offerDefinition??companionMission(mission.missionId)):undefined;
 const slots=useMemo(()=>regular?expeditionSlots(regular,owned):[],[regular,owned]);
 const maxTeam=regular?.maxCompanions??3;
 const sortedAvailable=useMemo(()=>availableKey.split('|').filter(id=>id&&owned[id]&&companionServerDefinition(id)).sort((a,b)=>individualCompanionPower(owned[b])-individualCompanionPower(owned[a])||a.localeCompare(b)),[availableKey,owned]);
 const checked=mission?adventureTeam(mission.missionId,mission.special,available,owned,snapshot.camp.level,team,offerDefinition):undefined;
 const effectiveXp=!!mission&&!mission.special&&!trainingBusy;
 const rewards=mission&&checked?.grade?adventureBaseRewards(mission.missionId,team,owned,checked.grade,offerDefinition):undefined;
 const wallet=useMemo(()=>({
  gold:state.character?.gold??0,
  materials:scoutingSpendableProvisionCounts([...state.inventory.stacks,...state.bank.stacks],state.settings,state.account.companionMaterials),
 }),[state.account.companionMaterials,state.inventory.stacks,state.bank.stacks,state.character?.gold,state.settings.lockedItemIds,state.settings.favoriteItemIds]);
 const foodStock=useMemo(()=>ITEMS.filter(i=>i.type==='food'&&!!i.heal&&(wallet.materials[i.id]??0)>0).map(i=>({id:i.id,name:i.name,heal:i.heal!,quantity:wallet.materials[i.id]})),[wallet.materials]);
 const required=mission?(offer?rotatingExpeditionStaminaCost(mission.durationMs/3600000):companionExpeditionStaminaCost(mission.durationMs/3600000))*COMPANION_STAMINA_HP_PER_POINT:0;
 const automatic=automaticAdventureFood(foodStock,required,mission?.costs.materials??{});
 const food=quantities===undefined?automatic:foodStock.flatMap(i=>{const n=Number(quantities[i.id]??0);return Number.isSafeInteger(n)&&n>0?[{itemId:i.id,quantity:n}]:[]});
 const quantitiesValid=quantities===undefined||Object.entries(quantities).every(([id,value])=>{if(value===''||value==='0')return true;const n=Number(value);return /^\d+$/.test(value)&&Number.isSafeInteger(n)&&n>0&&n<=Math.min(9999,foodStock.find(i=>i.id===id)?.quantity??0);});
 const quote=mission?scoutingProvisionQuote({costs:{gold:mission.costs.gold,materials:mission.costs.materials??{}},healingHpRequired:required},wallet,food):undefined;
 const supplied=food.reduce((n,r)=>n+(foodStock.find(i=>i.id===r.itemId)?.heal??0)*r.quantity,0);
 const offerAvailable=!offer||!!snapshot.expeditionBoard&&snapshot.expeditionBoard.expiresAt>nowMs&&snapshot.expeditionBoard.offers.some(o=>o.offerId===offer.offerId&&!o.startedAssignmentId&&o.routeAvailableForCharacter);
 const canSend=offerAvailable&&!!mission&&!!checked&&!!quote?.ok&&quantitiesValid&&food.length<=16&&snapshot.camp.active<snapshot.camp.capacity&&!busy;
 const portrait=(id:string)=>{const art=companionArtSource(id),name=contentText(language,companionServerDefinition(id)?.name??id);return <View key={id} accessible accessibilityRole="image" accessibilityLabel={name} style={[s.portrait,{borderColor:C.line,backgroundColor:C.panel2}]}>{art?<Image source={art} resizeMode="contain" style={s.art}/>:<Text style={{color:C.text}}>{name.slice(0,2)}</Text>}</View>};
 // Green where this companion covers something the expedition asks for.
 const typeText=(id:string)=>{const d=companionServerDefinition(id);if(!d)return null;const fits=(type:'role_count'|'affinity_count')=>slots.some(slot=>slot.type===type&&slotFilledBy({...slot,count:1},[id],owned));return <Text style={[s.meta,{color:C.muted}]}><Text style={fits('role_count')?{color:C.good,fontWeight:'700'}:undefined}>{companionLabel(language,d.role)}</Text> · <Text style={fits('affinity_count')?{color:C.good,fontWeight:'700'}:undefined}>{COMPANION_AFFINITIES[d.affinity].glyph} {companionLabel(language,d.affinity)}</Text></Text>;};
 const button=(label:string,onPress:()=>void)=><Pressable accessibilityRole="button" disabled={busy} onPress={onPress} style={s.link}><Text style={{color:C.info,fontWeight:'700'}}>{label}</Text></Pressable>;
 if(!mission)return <Text style={{color:C.muted}}>{copy.none}</Text>;
 const region=SCOUT_ROUTES.find(r=>r.id===mission.routeId)?.zoneId;
 const durationMs=region&&checked?adventureDurationMs(mission.durationMs,region,team,owned,accountExplorationLevelFromXp(snapshot.account.xp),snapshot.camp.level):undefined;
 const estimate=durationMs===undefined?undefined:timeUnits(language,adventureDurationLabel(durationMs));
 const masteryXp=!mission.special&&rewards&&checked?.grade&&durationMs!==undefined?Math.min(COMPANION_MASTERY_MAX_XP-normalizeCompanionMasteryXp(state.account.companionMasteryXp),companionMasteryAward('expedition',{hours:durationMs/3600000,grade:checked.grade})):undefined;
 const xp=mission.special?mission.bonusExplorationXp:effectiveXp?scoutingRepeatXp(mission.routeId,mission.durationMs/60000,'camp'):0;
 const special=mission.special?SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===mission.missionId):undefined;
 type RewardIcon={resourceId:string}|{glyph:Parameters<typeof LineworkIcon>[0]['name']};
 type RewardRow={id:string;label:string;value:string;icon:RewardIcon};
 const rewardRows:RewardRow[]=[
  {id:'explorationXp',label:t('explorationXp'),value:xp>0?'+'+xp.toLocaleString(language):'—',icon:{glyph:'expedition'}},
  ...(masteryXp===undefined?[]:[{id:'masteryXp',label:t('masteryXp'),value:'+'+masteryXp.toLocaleString(language),icon:{glyph:'mastery' as const}}]),
  ...(special?[{id:'landmark',label:t('landmark'),value:contentText(language,special.landmark.name),icon:{glyph:'world' as const}}]:rewards?[
   {id:'companionXp',label:t('companionXp'),value:'+'+rewards.companionXp.toLocaleString(language),icon:{glyph:'companions' as const}},
   {id:'essence',label:t('essence'),value:'+'+rewards.essence.toLocaleString(language),icon:{resourceId:'essence'}},
   {id:'bondXp',label:t('bondXp'),value:'+'+rewards.bondXp.toLocaleString(language),icon:{glyph:'friends' as const}},
   {id:'gold',label:t('gold'),value:'+'+rewards.gold.toLocaleString(language),icon:{resourceId:'gold'}}
  ]:[]),
  ...(special?mission.rewardMaterials:rewards?.materials??[]).map(r=>({id:'material:'+r.itemId,label:localizedItemName(language,r.itemId),value:'×'+r.quantity.toLocaleString(language),icon:{resourceId:r.itemId}}))
 ];
 return <View style={s.root} onLayout={e=>{const w=e.nativeEvent.layout.width;setWidth(old=>Math.abs(old-w)>1?w:old)}}>
  {!offer&&!missionId&&missions.length>1?<View style={s.root}>{missions.map(m=><Pressable key={m.missionId} accessibilityRole="button" accessibilityState={{selected:m.missionId===mission.missionId,disabled:busy}} disabled={busy} onPress={()=>{setChosen(m.missionId);setTeamOverride(undefined);setQuantities(undefined)}} style={[s.card,{borderColor:m.missionId===mission.missionId?C.selectionLine:C.line,backgroundColor:C.panel}]}><Text style={[s.heading,{color:C.text}]}>{contentText(language,m.name)} · {timeUnits(language,m.durationMs/3600000+'h')}</Text></Pressable>)}</View>:null}
  <View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}>
   {region&&!embedded?<View style={s.panorama}><ZoneSceneArtwork regionId={region}/></View>:null}
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{contentText(language,mission.name)}</Text>
   <Text style={[s.meta,{color:C.muted}]}>{estimate?t('estimatedTime')+': '+estimate:timeUnits(language,mission.durationMs/3600000+'h')}{region&&!embedded?' · '+(WORLD_ZONES.find(z=>z.id===region)?.name??region):''}</Text>
   <View style={s.line}><Text style={[s.heading,{color:C.text,flex:1}]}>{teamOverride===undefined?t('recommended'):scoutingReviewText(language,'Choose companions')}</Text>{button(showTeam?t('done'):t('change'),()=>setShowTeam(v=>!v))}</View>
   <View style={s.line}><View style={s.portraits}>{team.map(portrait)}</View>{checked?<View style={{flex:1,alignItems:'flex-end'}}><Text style={[s.heading,{color:C.accent}]}>{checked.power.toLocaleString(language)} CP</Text>{checked.grade?<Text style={[s.meta,{color:C.good}]}>{scoutingReviewText(language,'Expected grade')} {checked.grade}</Text>:null}</View>:null}</View>
   {slots.length?<View style={{gap:4}}><Text style={[s.meta,{color:C.muted}]}>{t('requirements')}</Text><ExpeditionSlotChips slots={slots} filled={slot=>slotFilledBy(slot,team,owned)}/></View>:null}
   {!checked?<View style={{gap:3}}><Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{recommended.length?scoutingReviewText(language,'Choose companions'):t('noTeam')}</Text>{regular?<Text style={[s.meta,{color:C.muted}]}>{t('teamSize')}: {regular.minCompanions}–{regular.maxCompanions}{regular.minimumLevel?' · '+t('minLevel')+' '+regular.minimumLevel:''}{regular.minimumBondLevel?' · '+t('minBond')+' '+regular.minimumBondLevel:''}</Text>:null}{recommended.length&&!showTeam?button(t('restore'),()=>setTeamOverride(undefined)):null}{onReleaseCompanion&&!recommended.length?button(t('release'),onReleaseCompanion):null}</View>:null}
   {showTeam?<View style={s.root}>{sortedAvailable.map(id=>{const selected=team.includes(id),locked=busy||!selected&&team.length>=maxTeam;return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{checked:selected,disabled:locked}} disabled={locked} onPress={()=>setTeamOverride(selected?team.filter(x=>x!==id):[...team,id])} style={[s.choice,{borderTopColor:C.line,opacity:locked?.5:1}]}>{portrait(id)}<View style={{flex:1,minWidth:0}}><Text style={{color:C.text}}>{contentText(language,companionServerDefinition(id)?.name)||id}</Text><Text style={[s.meta,{color:C.muted}]}>Lv. {owned[id].level} · {individualCompanionPower(owned[id]).toLocaleString(language)} CP</Text>{typeText(id)}</View><Text style={{color:selected?C.good:C.muted}}>{selected?'✓':'○'}</Text></Pressable>})}{button(t('restore'),()=>setTeamOverride(undefined))}</View>:null}
  </View>
  {checked?<><View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}>
   <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{t('rewards')}</Text>
   {Array.from({length:Math.ceil(rewardRows.length/(twoColumns?2:1))},(_,i)=>rewardRows.slice(i*(twoColumns?2:1),i*(twoColumns?2:1)+(twoColumns?2:1))).map((row,i)=><View key={i} style={s.rewardRow}>{row.map(r=><View key={r.id} style={[s.rewardCell,{backgroundColor:C.panel2}]}><View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.rewardIcon}>{'resourceId' in r.icon?<ResourceIcon resourceId={r.icon.resourceId} size={24}/>:<LineworkIcon name={r.icon.glyph} size={24} tint={C.info}/>}</View><View style={s.rewardText}><Text style={[s.meta,{color:C.muted}]}>{r.label}</Text><Text style={[s.heading,{color:C.accent}]}>{r.value}</Text></View></View>)}{twoColumns&&row.length===1?<View style={{flex:1,minWidth:0}}/>:null}</View>)}
   {offer?<Text style={[s.meta,{color:C.info}]}>{t('rareFinds')}: {(offer.rareDiscoveryBps/100).toLocaleString(language,{maximumFractionDigits:2})}%</Text>:null}
   {!mission.special?<Text style={[s.meta,{color:C.muted}]}>{t('baseNote')}</Text>:null}
   {!mission.special&&trainingBusy?<Text style={[s.meta,{color:C.warning}]}>{t('xpBusy')}</Text>:null}
  </View>
  <View style={[s.card,{borderColor:C.line,backgroundColor:C.panel}]}>
   <View style={s.line}><Text style={[s.heading,{color:C.text,flex:1}]}>{copy.gold}</Text><Text style={{color:wallet.gold>=mission.costs.gold?C.text:C.bad}}>{mission.costs.gold.toLocaleString(language)}</Text></View>
   {Object.entries(mission.costs.materials??{}).map(([id,n])=><Text key={id} style={{color:(wallet.materials[id]??0)>=n?C.muted:C.bad}}>{contentText(language,ITEMS.find(i=>i.id===id)?.name??id)} ×{n}</Text>)}
   <View style={s.line}><Text style={[s.meta,{color:C.muted,flex:1}]}>{quantities===undefined?t('autoFood'):copy.food}</Text>{button(showFood?t('done'):t('editFood'),()=>setShowFood(v=>!v))}</View>
   {food.map(r=><Text key={r.itemId} style={[s.meta,{color:C.text}]}>{contentText(language,foodStock.find(i=>i.id===r.itemId)?.name)||r.itemId} ×{r.quantity}</Text>)}
   <Text style={[s.meta,{color:supplied>=required?C.good:C.warning}]}>{copy.requiredHp}: {supplied.toLocaleString(language)} / {required.toLocaleString(language)}</Text>
   {showFood?<View style={s.root}>{foodStock.map(i=><View key={i.id} style={s.line}><View style={{flex:1,minWidth:0}}><Text style={{color:C.text}}>{localizedItemName(language,i.id)}</Text><Text style={[s.meta,{color:C.muted}]}>{copy.available}: {i.quantity} · +{i.heal} HP</Text></View><TextInput accessibilityLabel={copy.food+' '+contentText(language,i.name)} keyboardType="number-pad" value={quantities===undefined?String(automatic.find(r=>r.itemId===i.id)?.quantity??0):quantities[i.id]??'0'} onChangeText={value=>setQuantities(old=>({...(old??Object.fromEntries(automatic.map(r=>[r.itemId,String(r.quantity)]))),[i.id]:value.replace(/[^0-9]/g,'').slice(0,4)}))} editable={!busy} maxLength={4} style={[s.input,{color:C.text,borderColor:C.line}]}/></View>)}{button(t('restore'),()=>setQuantities(undefined))}</View>:null}
   {!quantitiesValid||food.length>16?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{t('invalidFood')}</Text>:quote&&!quote.ok?<Text accessibilityLiveRegion="polite" style={{color:C.warning}}>{quote.reason==='missing_gold'?t('goldMissing'):quote.reason==='missing_stamina'?t('foodMissing'):quote.reason.startsWith('missing_material:')?t('materialsMissing')+' · '+contentText(language,ITEMS.find(i=>i.id===quote.reason.slice('missing_material:'.length))?.name??quote.reason.slice('missing_material:'.length)):t('invalidFood')}</Text>:null}
   {snapshot.camp.active>=snapshot.camp.capacity?<Text style={{color:C.warning}}>{t('campFull')}</Text>:null}
  </View>
  </>:null}
  <Pressable accessibilityRole="button" accessibilityState={{disabled:!canSend}} disabled={!canSend} onPress={()=>{if(canSend)onSend({kind:'camp',missionId:mission.missionId,...(offer?{offerId:offer.offerId}:{}),companionIds:team,earnExplorationXp:effectiveXp,food});}} style={[s.primary,{backgroundColor:C.selection,borderColor:C.selectionLine,opacity:canSend?1:.5}]}><Text style={{color:C.text,fontWeight:'800'}}>{t('start')}</Text></Pressable>
 </View>;
}
const s=StyleSheet.create({root:{gap:8},card:{borderWidth:1,borderRadius:10,padding:10,gap:6},line:{flexDirection:'row',alignItems:'center',gap:6},heading:{fontSize:14,fontWeight:'800'},meta:{fontSize:12,lineHeight:17},link:{minHeight:44,justifyContent:'center',paddingHorizontal:6},portraits:{flexDirection:'row',flexWrap:'wrap',gap:4},portrait:{width:40,height:40,borderWidth:1,borderRadius:6,overflow:'hidden',alignItems:'center',justifyContent:'center'},art:{width:'100%',height:'100%'},choice:{minHeight:44,borderTopWidth:1,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:4},rewardRow:{flexDirection:'row',gap:6,alignItems:'stretch'},rewardCell:{flex:1,minWidth:0,borderRadius:6,padding:7,gap:6,flexDirection:'row',alignItems:'center'},rewardIcon:{width:24,height:24,flexShrink:0,alignItems:'center',justifyContent:'center'},rewardText:{flex:1,minWidth:0,gap:2},input:{width:72,minHeight:44,borderWidth:1,borderRadius:8,padding:8,textAlign:'center'},primary:{minHeight:48,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center'},panorama:{height:110,borderRadius:8,overflow:'hidden'}});
