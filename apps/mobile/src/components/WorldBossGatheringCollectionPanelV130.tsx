/** Controlled gathering collection / equip screen. Exact copy IDs only.
 * Preview below never writes an account or grants a real item. */
import {useRef,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {worldBossGatheringArtworkSourceV146} from '../theme/world-boss-gathering-assets-v146';
import {useGameTheme} from '../theme/ThemeContext';
import {WORLD_BOSS_GATHERING_SETS_V64,WORLD_BOSS_GATHERING_SLOTS,type GatheringGearSlotV64,type WorldBossGatheringSkillV64} from '../content/world-boss-gathering-catalog-review';
import {reviewGatheringRewardChannelsV2} from '../core/gathering-speed-v2-review';
import {rollWorldBossGatheringSlotV96} from '../../../../backend/src/server/combat/world-boss-chest-policy-v96';
type Skill=WorldBossGatheringSkillV64;
type Slot=GatheringGearSlotV64;
type Roll=ReturnType<typeof rollWorldBossGatheringSlotV96>;
type Copy={instanceId:string;name:string;roll:Roll;holder:'inventory'|'selected_character'|'other_character'};
export type GatheringCollectionViewV130={characterId:string;skill:Skill;slot:Slot;ownedSlots:Readonly<Partial<Record<Slot,number>>>;canEquip:boolean;equipped:readonly Copy[];copies:readonly Copy[];nextCursor:string|null};
export type GatheringMoveV130={characterId:string;skill:Skill;slot:Slot;instanceId:string|null;requestId:string};
const SLOT_LABEL:Record<Slot,string>={helmet:'Head',chest:'Chest',gloves:'Hands',legs:'Legs',boots:'Feet',weapon:'Implement',offhand:'Focus',cape:'Cape',amulet:'Amulet',ring:'Ring'};
const GLYPH:Record<Slot,string>={helmet:'♜',chest:'▣',gloves:'◇',legs:'Ⅱ',boots:'▰',weapon:'⚒',offhand:'✦',cape:'▧',amulet:'◈',ring:'○'};
const RARITY:Record<string,string>={common:'#AAB6BE',uncommon:'#78C59A',rare:'#73AFE6',epic:'#B48AEC',legendary:'#E9B660',mythic:'#F08DA0'};
const PCT=(bps:number)=>(bps/100).toFixed(1).replace(/\.0$/,'')+'%';
const label=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const SET_BONUSES=[{count:2,text:'+3% Skill XP'},{count:4,text:'+4% Skill XP'},{count:6,text:'+10% relative rare drop chance'},{count:8,text:'−4% action time before diminishing returns'},{count:10,text:'+8% Skill XP'}] as const;
const AFFIX:Record<string,string>={gathering_speed:'Gathering speed',skill_xp:'Skill XP',gathering_rarity_chance:'Relative rare drop chance'};
export function WorldBossGatheringCollectionPanelV130({view,characters,onSelect,onMore,onMove}:{view:GatheringCollectionViewV130;
 characters:readonly {id:string;name:string}[];onSelect:(characterId:string,skill:Skill,slot:Slot)=>void;
 onMore:()=>void;onMove:(cmd:GatheringMoveV130)=>Promise<void>}){
 const C=useGameTheme(),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const pending=useRef<GatheringMoveV130|null>(null),lock=useRef(false),seq=useRef(0);
 const set=WORLD_BOSS_GATHERING_SETS_V64.find(x=>x.skill===view.skill)!;
 const equippedBySlot=new Map(view.equipped.map(c=>[c.roll.slot,c]));
 const ownedCount=WORLD_BOSS_GATHERING_SLOTS.filter(slot=>(view.ownedSlots[slot]??0)>0).length;
 const count=view.equipped.length;
 const affix=(stat:string)=>view.equipped.reduce((sum,c)=>sum+c.roll.bonusStats.filter(a=>a.stat===stat).reduce((n,a)=>n+a.bonusBasisPoints,0),0);
 const speed=view.equipped.reduce((sum,c)=>sum+c.roll.gatheringSpeedBasisPoints,0)+affix('gathering_speed');
 const channels=reviewGatheringRewardChannelsV2({matchingSetPieces:count,skillXpAffixBps:affix('skill_xp'),rareChanceAffixBps:affix('gathering_rarity_chance')});
 const blocked=busy||!!pending.current;
 const move=async(instanceId:string|null)=>{
  if(lock.current||!pending.current&&!view.canEquip)return;
  const cmd=pending.current??{characterId:view.characterId,skill:view.skill,slot:view.slot,instanceId,requestId:'gather:'+Date.now()+':'+(++seq.current)+':'+Math.random().toString(36).slice(2,12)};
  lock.current=true;pending.current=cmd;setBusy(true);setNotice('');
  try{await onMove(cmd);pending.current=null;setNotice(cmd.instanceId?'Equipment equipped.':'Equipment removed.');}
  catch{setNotice('Move not confirmed. Retry the same request.');}
  finally{lock.current=false;setBusy(false);}
 };
 const chip=(text:string,selected:boolean,action:()=>void)=><Pressable key={text} accessibilityRole="button" accessibilityState={{selected,disabled:blocked}} disabled={blocked} onPress={action} style={[s.chip,{borderColor:selected?C.accent:C.line,backgroundColor:selected?C.selection:C.panel2}]}><Text style={{color:C.text,fontWeight:'700',fontSize:12}}>{text}</Text></Pressable>;
 const action=(text:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={disabled} accessibilityState={{disabled}} onPress={fn} style={[s.action,{backgroundColor:C.primaryButton,borderColor:C.primaryButtonBorder,opacity:disabled?.5:1}]}><Text style={{color:C.primaryButtonText,fontWeight:'800'}}>{text}</Text></Pressable>;
 return <View style={[s.card,{backgroundColor:C.panel,borderColor:C.line}]}>
  <Text style={{color:C.accent,fontSize:10,fontWeight:'800',letterSpacing:1}}>WORLD BOSS COLLECTION</Text><Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{set.name}</Text>
  <Text style={{color:C.muted,fontSize:12}}>Gathering-only equipment · account collection, character-specific loadouts.</Text>
  <Text style={{color:C.muted,fontSize:12,lineHeight:17}}>Each earned chest has a 10% equipment chance. The Sigil shop offers a guaranteed random piece from the featured boss. Equipment drops fill uncollected slots first, including pieces equipped on other characters. After collecting all ten, further drops can improve your rolls or equip another character.</Text>
  <View style={s.wrap}>{characters.map(c=>chip(c.name,c.id===view.characterId,()=>onSelect(c.id,view.skill,view.slot)))}</View>
  <View style={s.wrap}>{WORLD_BOSS_GATHERING_SETS_V64.map(x=>chip(label(x.skill),x.skill===view.skill,()=>onSelect(view.characterId,x.skill,view.slot)))}</View>
  <View style={[s.stats,{backgroundColor:C.panel2}]}><View style={s.flex}><Text style={{color:C.muted,fontSize:11}}>COLLECTED</Text><Text style={[s.number,{color:C.accent}]}>{ownedCount} / 10</Text></View><View style={s.flex}><Text style={{color:C.muted,fontSize:11}}>EQUIPPED</Text><Text style={[s.number,{color:C.good}]}>{count} / 10</Text></View></View>
  <View style={s.grid}>{WORLD_BOSS_GATHERING_SLOTS.map(slot=>{
   const copy=equippedBySlot.get(slot),n=view.ownedSlots[slot]??0;
   const art=worldBossGatheringArtworkSourceV146(set.setId+'_'+slot.toUpperCase());
   return <Pressable key={slot} accessibilityRole="button" accessibilityState={{selected:view.slot===slot,disabled:blocked}} disabled={blocked} onPress={()=>onSelect(view.characterId,view.skill,slot)} style={[s.slot,{borderColor:view.slot===slot?C.accent:copy?C.good:C.line,backgroundColor:C.stage}]}>
    {art?<Image source={art} resizeMode="contain" accessible={false} style={{width:34,height:34,opacity:copy||n?1:.35}}/>:<Text style={{color:copy?RARITY[copy.roll.rarity]:n?C.accent:C.disabled,fontSize:22}}>{GLYPH[slot]}</Text>}<Text style={{color:C.text,fontSize:10,fontWeight:'700'}}>{SLOT_LABEL[slot]}</Text>{!art?<Text style={{color:C.muted,fontSize:9}}>Art pending</Text>:null}<Text style={{color:copy?C.good:C.muted,fontSize:10}}>{copy?'Equipped':n?n+' owned':'Missing'}</Text>
   </Pressable>;
  })}</View>
  <View style={[s.detail,{backgroundColor:C.panel2}]}><Text style={[s.value,{color:C.text}]}>Gathering bonuses</Text><View style={s.row}><Text style={{color:C.muted}}>Raw equipment speed rating</Text><Text style={[s.value,{color:C.good}]}>+{PCT(speed)}</Text></View><View style={s.row}><Text style={{color:C.muted}}>Skill XP</Text><Text style={[s.value,{color:C.good}]}>+{PCT(Math.round((channels.xpMultiplier-1)*10000))}</Text></View><View style={s.row}><Text style={{color:C.muted}}>Relative rare chance</Text><Text style={[s.value,{color:C.good}]}>+{PCT(Math.round((channels.rareChanceMultiplier-1)*10000))}</Text></View>
   <Text style={{color:C.muted,fontSize:11}}>Effective pace depends on your tools and the shared diminishing-return curve.</Text>
   {SET_BONUSES.map(b=><View key={b.count} style={s.row}><Text style={{color:count>=b.count?C.good:C.muted,fontSize:12}}>{count>=b.count?'✓':'◇'} {b.count} pieces</Text><Text style={{color:count>=b.count?C.good:C.muted,fontSize:12,flexShrink:1,textAlign:'right'}}>{b.text}</Text></View>)}
  </View>
  <Text style={[s.value,{color:C.text}]}>{SLOT_LABEL[view.slot]} · owned copies</Text>
  {!view.canEquip?<Text style={{color:C.warning,fontSize:12}}>Finish active activities before changing equipment.</Text>:null}
  {!view.copies.length?<Text style={{color:C.muted,fontSize:12}}>No copies in this slot yet. Collect a missing piece from this boss's chests.</Text>:null}
  {view.copies.map(copy=><View key={copy.instanceId} style={[s.detail,{backgroundColor:C.panel2,borderLeftWidth:3,borderLeftColor:RARITY[copy.roll.rarity]??C.line}]}>
   <View style={[s.row,{justifyContent:'flex-start'}]}>
    {worldBossGatheringArtworkSourceV146(copy.roll.itemId)?<Image source={worldBossGatheringArtworkSourceV146(copy.roll.itemId)} resizeMode="contain" style={{width:48,height:48}} accessible={false}/>:<Text style={{color:C.muted,fontSize:24}}>{GLYPH[copy.roll.slot]}</Text>}
    <View style={s.flex}><Text style={[s.value,{color:RARITY[copy.roll.rarity]??C.text}]}>{copy.name}</Text><Text style={{color:C.muted,fontSize:12}}>{label(copy.roll.rarity)} · Quality {copy.roll.quality}</Text></View>
   </View>
   <Text style={{color:C.good,fontSize:13}}>+{PCT(copy.roll.gatheringSpeedBasisPoints)} gathering speed</Text>
   {copy.roll.bonusStats.map(a=><Text key={a.stat} style={{color:C.text,fontSize:12}}>+{PCT(a.bonusBasisPoints)} {AFFIX[a.stat]}</Text>)}
   {copy.holder==='other_character'?<Text style={{color:C.warning,fontSize:12}}>Equipped on another character</Text>:action(copy.holder==='selected_character'?'Unequip':'Equip',()=>void move(copy.holder==='selected_character'?null:copy.instanceId),blocked||!view.canEquip)}
  </View>)}
  {view.nextCursor?action('Load more copies',onMore,blocked):null}
  {pending.current?action(busy?'Submitting…':'Retry move',()=>void move(pending.current!.instanceId),busy):null}
  {notice?<Text accessibilityLiveRegion="polite" style={{color:C.muted,fontSize:12}}>{notice}</Text>:null}
 </View>;
}
const HEROES=[{id:'sample-hero-1',name:'Aster Vanguard'},{id:'sample-hero-2',name:'Dune Wayfinder'},{id:'sample-hero-3',name:'Rime Keeper'}];
function sampleCopies():Copy[]{
 return WORLD_BOSS_GATHERING_SETS_V64.flatMap((set,j)=>WORLD_BOSS_GATHERING_SLOTS.slice(0,5+j).flatMap((slot,i)=>Array.from({length:i===0?2:1},(_,k)=>{
  let state=(j+1)*101+(i+1)*37+k*413;
  const roll=rollWorldBossGatheringSlotV96(set.bossId,slot,max=>{state=(state*1664525+1013904223)>>>0;return state%max;});
  return {instanceId:'sample:'+j+':'+i+':'+k,name:set.prefix+' '+SLOT_LABEL[slot],roll,holder:'inventory' as const};
 })));
}
export function WorldBossGatheringCollectionPreviewV130(){
 const [copies]=useState(sampleCopies),[characterId,setCharacter]=useState(HEROES[0].id),[skill,setSkill]=useState<Skill>('woodcutting'),[slot,setSlot]=useState<Slot>('helmet');
 const [holders,setHolders]=useState<Record<string,string>>({}),holderRef=useRef(holders),receipts=useRef(new Set<string>());
 const decorate=(copy:Copy):Copy=>({...copy,holder:holderRef.current[copy.instanceId]===characterId?'selected_character':holderRef.current[copy.instanceId]?'other_character':'inventory'});
 const relevant=copies.filter(c=>c.roll.skill===skill),equipped=relevant.filter(c=>holders[c.instanceId]===characterId).map(decorate);
 const ownedSlots=Object.fromEntries(WORLD_BOSS_GATHERING_SLOTS.map(slot=>[slot,relevant.filter(c=>c.roll.slot===slot).length]));
 const onMove=async(cmd:GatheringMoveV130)=>{
  if(receipts.current.has(cmd.requestId))return;
  const next={...holderRef.current},current=copies.find(c=>c.roll.skill===cmd.skill&&c.roll.slot===cmd.slot&&next[c.instanceId]===cmd.characterId);
  if(cmd.instanceId){const c=copies.find(x=>x.instanceId===cmd.instanceId);if(!c||c.roll.skill!==cmd.skill||c.roll.slot!==cmd.slot||next[c.instanceId]&&next[c.instanceId]!==cmd.characterId)throw Error('sample_invalid_copy');}
  if(current)delete next[current.instanceId];
  if(cmd.instanceId)next[cmd.instanceId]=cmd.characterId;
  receipts.current.add(cmd.requestId);holderRef.current=next;setHolders(next);
 };
 if(!__DEV__)return null;
 return <WorldBossGatheringCollectionPanelV130 view={{characterId,skill,slot,ownedSlots,canEquip:true,equipped,copies:relevant.filter(c=>c.roll.slot===slot).map(decorate),nextCursor:null}} characters={HEROES} onSelect={(id,nextSkill,nextSlot)=>{setCharacter(id);setSkill(nextSkill);setSlot(nextSlot);}} onMore={()=>{}} onMove={onMove}/>;
}
const s=StyleSheet.create({card:{borderWidth:1,borderRadius:12,padding:12,gap:10},title:{fontSize:22,fontWeight:'800'},wrap:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{minHeight:44,borderWidth:1,borderRadius:8,paddingHorizontal:9,justifyContent:'center',flexGrow:1,alignItems:'center'},stats:{flexDirection:'row',borderRadius:8,padding:10,gap:10},flex:{flex:1},number:{fontSize:22,fontWeight:'800'},grid:{flexDirection:'row',flexWrap:'wrap',gap:5},slot:{flexBasis:'18%',flexGrow:1,minHeight:65,borderWidth:1,borderRadius:8,alignItems:'center',justifyContent:'center',gap:2},detail:{borderRadius:8,padding:10,gap:6},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6},value:{fontSize:14,fontWeight:'800'},action:{minHeight:46,borderWidth:1,borderRadius:8,justifyContent:'center',alignItems:'center',paddingHorizontal:6}});
