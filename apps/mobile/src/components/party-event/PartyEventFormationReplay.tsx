
import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,Image,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {partyEventClock,partyEventFormationCue,partyEventFormationStacked,partyEventFormationReplay,partyEventCanonicalClassId,partyEventReplayDisplayName,partyEventReplayFormation,type PartyEventInstance,type PartyEventFormationReplay,type PartyEventFormationBeat,type PartyEventFormationEnemy,type PartyFinaleReplayTier} from '../../core/party-events-live';
import {PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY} from '../../content/party-event-content';
import {partyEventFamilyTint,partyEventFormationEnemyArt,partySigilArt} from '../../theme/party-event-art';
import {partyVisualCardWidthV2} from '../../content/party-visual-anchors-v2';
import {dungeonCombatAvatar} from '../../core/dungeon-combat-avatars';
import {useGameTheme} from '../../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../../theme/theme';
import {useAppActive,useMotionEnabled,LOOP_NATIVE_DRIVER} from '../anim/motion';
import {CombatTheaterModal} from '../CombatTheaterModal';
import {partyFormationImpactPlan,type PartyFormationImpactPlan,type PartyFormationFxShape,type PartyFormationFxAccent} from '../../core/party-event-formation-vfx';
import {playSound} from '../../storage/audio';
import type {SoundEffectId} from '../../theme/audio-assets';
import {CombatEffectShape} from '../CombatAttackSprite';
import {GameButton} from '../GameButton';
import {PartyEventReplayActor} from './PartyEventCombatCards';
import type {PartyEventShared} from './party-event-styles';

type Box={x:number;y:number;width:number;height:number};
type Point={x:number;y:number};
type Step={fight:number;beat:number;end?:boolean};
const ROLE_LABEL={boss:'Boss',healer:'Healer',buffer:'Buffer',ranger:'Ranger',fighter:'Fighter'} as const;
const FX_SOUND:Partial<Record<PartyFormationImpactPlan['kind'],SoundEffectId>>={damage:'hit',heal:'heal',shield:'shield',interrupt:'interrupt',phase:'phase',cast:'cast',down:'down'};
function effectColor(C:ThemeColors,accent:PartyFormationFxAccent):string{return accent==='gold'?C.warning:accent==='cyan'?C.info:accent==='danger'?C.bad:accent==='violet'?C.special:C.good;}
/** One travel sprite along the actual measured endpoints; no actor layout movement. */
function FormationShot({from,to,color,stepKey,kind}:{from:Point;to:Point;color:string;stepKey:string;kind:PartyFormationFxShape}){
 const value=useRef(new Animated.Value(0)).current;
 useEffect(()=>{value.setValue(0);const run=Animated.timing(value,{toValue:1,duration:190,easing:Easing.inOut(Easing.quad),useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false});run.start();return()=>run.stop();},[stepKey,value]);
 return <Animated.View pointerEvents="none" accessible={false} style={{position:'absolute',zIndex:12,left:from.x-20,top:from.y-20,width:40,height:40,alignItems:'center',justifyContent:'center',opacity:value.interpolate({inputRange:[0,.12,.8,1],outputRange:[0,1,1,0]}),transform:[{translateX:value.interpolate({inputRange:[0,1],outputRange:[0,to.x-from.x]})},{translateY:value.interpolate({inputRange:[0,1],outputRange:[0,to.y-from.y]})},{rotate:kind==='projectile'||kind==='magic'?Math.atan2(to.y-from.y,to.x-from.x)+'rad':'0deg'}]}}>
  <CombatEffectShape kind={kind} color={color}/>
 </Animated.View>;
}
/** A compact, one-shot impact over the recorded actor/target only. Cast, miss,
 * phase, interruption and defeat use distinct silhouettes, not hit flashes. */
function FormationImpact({plan,color,stepKey}:{plan:PartyFormationImpactPlan;color:string;stepKey:string}){
 const value=useRef(new Animated.Value(0)).current;
 useEffect(()=>{value.setValue(0);const run=Animated.timing(value,{toValue:1,duration:300,easing:Easing.out(Easing.quad),useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false});run.start();return()=>run.stop();},[stepKey,value]);
 const mark=plan.kind==='miss'?'○':plan.kind==='interrupt'?'×':plan.kind==='down'?'↓':plan.kind==='phase'?'◇':'✦';
 return <Animated.View pointerEvents="none" accessible={false} style={{position:'absolute',zIndex:8,left:'50%',top:'50%',marginLeft:-27,marginTop:-27,width:54,height:54,alignItems:'center',justifyContent:'center',opacity:value.interpolate({inputRange:[0,.13,.65,1],outputRange:[0,1,.75,0]}),transform:[{scale:value.interpolate({inputRange:[0,1],outputRange:plan.kind==='down'?[1.1,.6]:[.65,1.3]})}]}}>
  {plan.shape?<CombatEffectShape kind={plan.shape} color={color}/>:<View style={{width:44,height:44,borderRadius:22,borderWidth:plan.kind==='phase'?3:2,borderColor:color,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(8,15,24,.4)'}}><Text style={{color,fontSize:26,fontWeight:'800'}}>{mark}</Text></View>}
 </Animated.View>;
}
function Enemy({enemy,eventFamily,ratio,absolute,feedback,target,gl,n,boss}:Pick<PartyEventShared,'gl'|'n'>&{
 enemy:PartyEventFormationEnemy;eventFamily:string;ratio:number;absolute:number;feedback?:{text:string;color:string};target:boolean;boss:boolean;
}){
 const C=useGameTheme(),s=useMemo(()=>style(C),[C]),art=partyEventFormationEnemyArt(eventFamily,enemy.role,enemy.artKey),tint=partyEventFamilyTint(eventFamily);
 return <View style={[s.enemy,target&&{borderColor:tint},ratio<=0&&s.fallen]} accessible accessibilityLabel={[gl(enemy.name),gl(ROLE_LABEL[enemy.role]),n(absolute)+' / '+n(enemy.maxHp),feedback?.text].filter(Boolean).join(', ')}>
  <Text numberOfLines={2} style={[s.enemyName,boss&&{color:tint}]}>{gl(enemy.name)}</Text>
  <Text style={s.caption}>{gl(ROLE_LABEL[enemy.role])}</Text>
  <View style={[s.enemyArtBox,boss&&s.bossArtBox]}><Image source={art??partySigilArt} resizeMode="contain" accessible={false} style={art?s.enemyArt:s.enemyFallback}/></View>
  <Text style={s.caption}>{n(absolute)} / {n(enemy.maxHp)}</Text>
  <View style={s.hpTrack}><View style={[s.hpFill,{width:(Math.round(ratio*100)+'%') as never,backgroundColor:C.bad}]}/></View>
  {feedback?<Text style={[s.feedback,{color:feedback.color}]}>{feedback.text}</Text>:null}
 </View>;
}
/** B replay is read-only and uses only actual versioned sidecars. No live target selection. */
export function PartyEventFormationReplay({event,visible,onClose,gl,n,fights,reduceMotion=false}:Pick<PartyEventShared,'gl'|'n'>&{
 event:PartyEventInstance;visible:boolean;onClose:()=>void;fights:readonly PartyFinaleReplayTier[];reduceMotion?:boolean;
}){
 const C=useGameTheme(),s=useMemo(()=>style(C),[C]),{fontScale}=useWindowDimensions(),[at,setAt]=useState(0),[paused,setPaused]=useState(false),[stageWidth,setStageWidth]=useState(0);
 const foreground=useAppActive(),motion=useMotionEnabled(reduceMotion,visible&&foreground&&!paused);
 const presented=useRef(new Set<string>()),[effectKey,setEffectKey]=useState('');
 const reset=()=>{presented.current.clear();setEffectKey('');setAt(0);setPaused(false);};
 const formations=useMemo(()=>fights.map(tier=>partyEventFormationReplay(tier)),[fights]);
 const sequence=useMemo(()=>{
  const list:Step[]=[];formations.forEach((f,index)=>{if(!f)return;list.push({fight:index,beat:-1});f.beats.forEach((_,beat)=>list.push({fight:index,beat}));});
  if(list.length)list.push({...list[list.length-1]!,end:true});return list;
 },[formations]);
 useEffect(()=>{if(!visible)reset();},[visible,event.eventId]); // eslint-disable-line react-hooks/exhaustive-deps
 const step=sequence[Math.min(at,sequence.length-1)],fight=step?fights[step.fight]:undefined,formation=step?formations[step.fight]:null,done=!!step?.end;
 const beat=formation&&step&&step.beat>=0?formation.beats[step.beat]:undefined;
 useEffect(()=>{if(!visible||!foreground||!step||paused||done)return;const ms=(step.beat<0?950:step.fight===fights.length-1?760:520)*(motion?1:.6);const timer=setTimeout(()=>setAt(v=>Math.min(sequence.length-1,v+1)),ms);return()=>clearTimeout(timer)},[visible,foreground,step,paused,done,motion,sequence.length,fights.length]);
 const party=fight?.party??[],names=new Map(event.members.map(member=>[member.accountId,partyEventReplayDisplayName(event,member.accountId)??member.name] as const)),roles=new Map((event.finale?.contributions??[]).map(row=>[row.accountId,row.role] as const));
 const arranged=partyEventReplayFormation(party,member=>roles.get(member.by)??dungeonCombatAvatar(partyEventCanonicalClassId(member.c))?.role);
 const enemies=formation?.enemies??[],{actor,target,affected}=partyEventFormationCue(beat,formation,party);
 const plan=partyFormationImpactPlan(beat?.k,party.find(member=>member.by===actor)?.c,enemies.find(enemy=>enemy.enemyId===actor)?.role,event.family),impact=plan?.kind;
 const stacked=partyEventFormationStacked(stageWidth,fontScale);
 const nameOf=(id:string|undefined)=>id?(enemies.find(enemy=>enemy.enemyId===id)?.name?gl(enemies.find(enemy=>enemy.enemyId===id)?.name):names.get(id)??gl('Adventurer')):undefined;
 const color=impact==='heal'?C.good:impact==='shield'||impact==='miss'?C.info:impact==='damage'||impact==='down'?C.bad:C.warning;
 const fxColor=plan?effectColor(C,plan.accent):color;
 const numeric=impact==='damage'||impact==='heal'||impact==='shield';
 const feedback=beat&&affected&&impact&&!done?{text:numeric&&typeof beat.amount==='number'&&Number.isFinite(beat.amount)?(impact==='damage'?'−':'+')+n(Math.round(Math.abs(beat.amount))):gl(impact==='miss'?'Miss':impact==='down'?'Down':impact==='interrupt'?'Interrupted':impact==='phase'?'Stance change':impact==='damage'?'damage':impact==='heal'?'healing':impact==='shield'?'shield':'Cast'),color}:undefined;
 const [rows,setRows]=useState<Record<string,Box>>({}),[cards,setCards]=useState<Record<string,Box>>({});
 const centre=(id:string|undefined):Point|undefined=>{
  if(!id)return undefined;const row=enemies.some(enemy=>enemy.enemyId===id)?rows.enemies:arranged.front.some(member=>member.member.by===id)?rows.front:rows.rear,card=cards[id];
  return row&&card?{x:row.x+card.x+card.width/2,y:row.y+card.y+Math.min(card.height/2,enemies.some(enemy=>enemy.enemyId===id)?90:38)}:undefined;
 };
 const from=centre(actor),to=centre(affected);
 const key=(step?.fight??0)+':'+at,[landed,setLanded]=useState('');
 // Mark each displayed beat once, independent of geometry, pause, or OS motion changes.
 // A resumed beat retains truthful text/HP but cannot replay a stale sound or flash.
 useEffect(()=>{
  if(!visible||!foreground||paused||done||!impact||!affected){setEffectKey('');return;}
  if(presented.current.has(key)){if(!motion)setEffectKey('');return;}
  presented.current.add(key);const sound=FX_SOUND[impact];if(sound)playSound(sound);
  setEffectKey(motion?key:'');
 },[visible,foreground,paused,done,impact,affected,key,motion]);
 const playingEffect=motion&&effectKey===key&&!done;
 const hasShot=!!(playingEffect&&plan?.travel&&actor&&affected&&actor!==affected&&from&&to);
 useEffect(()=>{if(!playingEffect)return;if(!hasShot){setLanded(key);return;}const timer=setTimeout(()=>setLanded(key),200);return()=>clearTimeout(timer)},[key,hasShot,playingEffect]);
 const elapsed=done?fight?.durationMs??0:beat?.t??0,clock=fight?.clockMs??90000,cardWidth=partyVisualCardWidthV2(stageWidth);
 const bossName=gl(PARTY_EVENT_FAMILY_COPY[event.family].boss);
 const abilityName=enemies.find(enemy=>enemy.enemyId===actor)?.abilities?.find(ability=>ability.abilityId===beat?.abilityId)?.name;
 const phrase=beat&&impact?([nameOf(actor),abilityName?gl(abilityName):undefined,feedback?.text,affected===actor&&target!==actor?nameOf(target):affected!==actor?nameOf(affected):undefined].filter(Boolean).join(' · ')):undefined;
 return <CombatTheaterModal visible={visible} onClose={onClose} tone="event" compactHeader reduceMotion={!motion} closeLabel={gl('Close the finale')} eyebrow={gl('FINALE')+' · '+gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name).toUpperCase()} title={bossName}
  footer={sequence.length?<View style={s.actions}>{done?<><GameButton compact tone="secondary" style={s.flex} title={gl('Watch again')} onPress={reset}/><GameButton compact style={s.flex} title={gl('See the result')} onPress={onClose}/></>:<><GameButton compact tone="secondary" style={s.flex} title={gl(paused?'Resume':'Pause')} onPress={()=>setPaused(v=>!v)}/><GameButton compact tone="secondary" style={s.flex} title={gl('Skip to the end')} onPress={()=>{setEffectKey('');setAt(sequence.length-1);setPaused(false)}}/></>}</View>:undefined}>
  {!fight||!formation?<Text style={s.caption}>{gl('This finale was fought before fights were recorded, so there is nothing to watch.')}</Text>:<>
   <View style={s.strip}><View style={s.actions}><Text style={[s.strong,s.flex]}>{gl('Tier {tier} of {total}').replace('{tier}',n(fight.tier)).replace('{total}','12')}</Text><Text style={s.strong}>{partyEventClock(Math.max(0,clock-elapsed))}</Text></View>
    <View style={s.hpTrack}><View style={[s.hpFill,{width:(Math.round(Math.max(0,1-elapsed/clock)*100)+'%') as never,backgroundColor:C.accent}]}/></View>
    <View style={s.pips}>{Array.from({length:12},(_,i)=><View key={i} style={[s.pip,i+1<fight.tier&&{backgroundColor:C.accent},i+1===fight.tier&&{borderColor:C.accent}]}/>)}</View>
   </View>
   <View style={s.arena} onLayout={layout=>setStageWidth(Math.max(0,layout.nativeEvent.layout.width-16))}>
    <View style={[s.enemyRow,stacked&&s.enemyRowStacked]} onLayout={layout=>setRows(old=>({...old,enemies:layout.nativeEvent.layout}))}>
     {(stacked?[0,1,2]:[1,0,2]).map(position=>{const enemy=enemies[position];if(!enemy)return null;const ratio=done?enemy.finalHp/enemy.maxHp:(beat?.enemyHp[position]??1000)/1000,absolute=done?Math.round(enemy.finalHp):Math.round(enemy.maxHp*ratio);
      return <View key={enemy.enemyId} style={stacked?(position===0?s.bossCellStacked:s.guardCellStacked):(position===0?s.bossCell:s.guardCell)} onLayout={layout=>setCards(old=>({...old,[enemy.enemyId]:layout.nativeEvent.layout}))}>
       <Enemy enemy={enemy} eventFamily={event.family} ratio={ratio} absolute={absolute} feedback={affected===enemy.enemyId?feedback:undefined} target={affected===enemy.enemyId} gl={gl} n={n} boss={position===0}/>
       {playingEffect&&affected===enemy.enemyId&&plan&&landed===key?<FormationImpact key={key} plan={plan} color={fxColor} stepKey={key}/>:null}
      </View>;
     })}
    </View>
    <View style={s.clash} accessibilityLiveRegion="polite"><Text style={s.strong}>{done?gl('Your party cleared {cleared} of {total} tiers.').replace('{cleared}',n(event.finale?.tiersCleared??0)).replace('{total}','12'):phrase??gl('Tier {tier}').replace('{tier}',n(fight.tier))}</Text></View>
    {(['front','rear'] as const).map(row=>arranged[row].length?<View key={row} style={s.party} onLayout={layout=>setRows(old=>({...old,[row]:layout.nativeEvent.layout}))}>
     {stageWidth>0?arranged[row].map(({member,index})=>{const hpRatio=(beat?.partyHp[index]??1000)/1000;return <View key={member.by} onLayout={layout=>setCards(old=>({...old,[member.by]:layout.nativeEvent.layout}))}>
      <PartyEventReplayActor name={names.get(member.by)??gl('Adventurer')} classId={member.c} role={roles.get(member.by)??dungeonCombatAvatar(partyEventCanonicalClassId(member.c))?.role} companionId={member.companionId} health={{hp:Math.round(member.maxHp*hpRatio),maxHp:member.maxHp,hpRatio,downed:hpRatio<=0}} feedback={affected===member.by?feedback:undefined} focused={actor===member.by||affected===member.by} width={cardWidth} gl={gl} n={n}/>
      {playingEffect&&affected===member.by&&plan&&landed===key?<FormationImpact key={key} plan={plan} color={fxColor} stepKey={key}/>:null}
     </View>}):null}
    </View>:null)}
    {hasShot&&from&&to&&plan?.travel?<FormationShot key={key} from={from} to={to} color={fxColor} stepKey={key} kind={plan.travel}/>:null}
   </View>
  </>}
 </CombatTheaterModal>;
}
function style(C:ThemeColors){return StyleSheet.create({
 flex:{flex:1,minWidth:0},actions:{flexDirection:'row',alignItems:'center',gap:8},strong:{...typography.bodyStrong,color:C.text,textAlign:'center'},caption:{...typography.caption,color:C.muted,textAlign:'center',fontSize:11,lineHeight:15},
 strip:{padding:10,gap:6,borderRadius:radii.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel2},pips:{flexDirection:'row',gap:3},pip:{flex:1,height:6,borderRadius:3,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel},
 hpTrack:{height:6,borderRadius:3,overflow:'hidden',backgroundColor:C.lineStrong},hpFill:{height:6,borderRadius:3},
 arena:{padding:8,gap:8,borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,overflow:'hidden'},enemyRow:{flexDirection:'row',alignItems:'flex-end',gap:4},enemyRowStacked:{flexWrap:'wrap',alignItems:'stretch',justifyContent:'center'},bossCellStacked:{flexBasis:'100%',minWidth:0},guardCellStacked:{flexBasis:'46%',flexGrow:1,minWidth:0},guardCell:{flex:1,minWidth:0},bossCell:{flex:1.55,minWidth:0},
 enemy:{borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,padding:5,gap:3,backgroundColor:C.panel2},enemyName:{...typography.bodyStrong,fontSize:12,lineHeight:16,textAlign:'center',color:C.text},enemyArtBox:{height:76,alignItems:'center',justifyContent:'center'},bossArtBox:{height:125},enemyArt:{width:'100%',height:'100%'},enemyFallback:{width:38,height:38},fallen:{opacity:.4},feedback:{...typography.caption,fontWeight:'800',textAlign:'center'},
 clash:{minHeight:36,alignItems:'center',justifyContent:'center',paddingHorizontal:6},party:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:8},
});}
