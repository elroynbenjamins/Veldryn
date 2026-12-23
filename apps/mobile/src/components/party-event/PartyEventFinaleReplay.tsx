import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {
 PARTY_EVENT_FINALE_TIERS,partyEventClock,partyFinaleReplayTiers,type PartyEventInstance,type PartyFinaleReplayBeat,type PartyFinaleReplayTier,
} from '../../core/party-events-live';
import {PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_ROLE_COPY,partyEventBossMoveName} from '../../content/party-event-content';
import {partyEventBannerArt,partyEventFamilyTint,partySigilArt,PARTY_EVENT_BANNER_INK as INK} from '../../theme/party-event-art';
import {partyVisualCardWidthV2} from '../../content/party-visual-anchors-v2';
import type {CombatPortraitActorV2} from '../../content/combat-portrait-policy-v2';
import type {ClassId} from '../../core/types';
import {CombatActorPortraitV2} from '../CombatActorPortraitV2';
import {useGameTheme} from '../../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../../theme/theme';
import {useMotionEnabled} from '../anim/motion';
import {CombatImpactBurst,type CombatImpactKind} from '../CombatImpactBurst';
import {CombatTheaterModal} from '../CombatTheaterModal';
import {GameButton} from '../GameButton';
import type {PartyEventShared} from './party-event-styles';

const capital=(text:string)=>text.replace(/^./,letter=>letter.toUpperCase());
const IMPACT:Readonly<Record<PartyFinaleReplayBeat['k'],CombatImpactKind>>={strike:'damage',boss_cast:'cast',boss_shield:'shield',phase:'phase',interrupt:'interrupt',down:'down'};
/** How long each moment stays on screen. The fight is told in beats, not in real time. */
const HOLD_MS={intro:1100,beat:720,outcome:1900} as const;

/**
 * The finale as a fight to watch, laid out like a dungeon fight: the boss on top, the clash in
 * the middle, the party of two to four at the bottom on the same cards the dungeon uses, each with
 * its own health bar. It plays back the beats the server recorded for the tiers worth
 * seeing: the opening, the last tier cleared and the tier the party fell on. Everything shown
 * comes from that record; this screen decides nothing and can be skipped at any time.
 */
export function PartyEventFinaleReplay({event,visible,onClose,gl,n}:Pick<PartyEventShared,'gl'|'n'>&{event:PartyEventInstance;visible:boolean;onClose:()=>void}){
 const C=useGameTheme(),r=useMemo(()=>styles(C),[C]),motion=useMotionEnabled(false,visible);
 const fights=useMemo(()=>partyFinaleReplayTiers(event.finale?.replay),[event.finale?.replay]);
 const names=useMemo(()=>new Map(event.members.map(member=>[member.accountId,member.name] as const)),[event.members]);
 const roles=useMemo(()=>new Map((event.finale?.contributions??[]).map(row=>[row.accountId,row.role] as const)),[event.finale?.contributions]);
 const boss=capital(gl(PARTY_EVENT_FAMILY_COPY[event.family].boss)),art=partyEventBannerArt(event.family),tint=partyEventFamilyTint(event.family);
 // `at` is the beat on screen: -1 is the tier's opening card, beats.length its outcome.
 const [fightIndex,setFightIndex]=useState(0),[at,setAt]=useState(-1),[paused,setPaused]=useState(false);
 useEffect(()=>{if(visible){setFightIndex(0);setAt(-1);setPaused(false);}},[visible]);
 const fight:PartyFinaleReplayTier|undefined=fights[fightIndex];
 const beats=fight?.beats??[],ended=at>=beats.length,lastFight=fightIndex>=fights.length-1,finished=ended&&lastFight;
 useEffect(()=>{
  if(!visible||!fight||paused||finished)return;
  const hold=(at<0?HOLD_MS.intro:ended?HOLD_MS.outcome:HOLD_MS.beat)*(motion?1:.6);
  const timer=setTimeout(()=>{if(ended){setFightIndex(index=>index+1);setAt(-1);}else setAt(value=>value+1);},hold);
  return()=>clearTimeout(timer);
 },[visible,fight,paused,finished,at,ended,motion]);

 const beat=at>=0&&!ended?beats[at]:undefined;
 const health=at<0?1000:(ended?beats[beats.length-1]:beat)?.hp??1000;
 const elapsed=at<0?0:ended?fight?.durationMs??0:beat?.t??0,clock=fight?.clockMs??90_000;
 const bar=useRef(new Animated.Value(1)).current;
 useEffect(()=>{
  if(!motion||at<0){bar.setValue(health/1000);return;}
  Animated.timing(bar,{toValue:health/1000,duration:380,easing:Easing.out(Easing.quad),useNativeDriver:false}).start();
 },[health,at,motion,bar]);
 const down=useMemo(()=>new Set(beats.slice(0,Math.max(0,at+1)).filter(row=>row.k==='down'&&row.by).map(row=>row.by!)),[beats,at]);
 const [stageWidth,setStageWidth]=useState(0);
 // The party as it fought this tier; an older record without it falls back to the event's members.
 const field=fight?.party?.length?fight.party:event.members.map(member=>({by:member.accountId,c:undefined as string|undefined,maxHp:0}));
 const shownBeat=at<0?undefined:ended?beats[beats.length-1]:beat;
 const memberState=(index:number,accountId:string,maxHp:number)=>{
  const share=shownBeat?.p?.[index],known=maxHp>0&&(at<0||share!==undefined);
  if(!known)return undefined;
  const ratio=at<0?1:share!/1000,out=down.has(accountId)||ratio<=0;
  return {hp:Math.round(maxHp*ratio),maxHp,shield:0,hpRatio:ratio,shieldRatio:0,downed:out,buffs:[] as string[],debuffs:[] as string[]};
 };
 const bossMax=fight?.bossMaxHp??1;
 const bossState={hp:Math.round(bossMax*health/1000),maxHp:bossMax,shield:0,hpRatio:health/1000,shieldRatio:0,downed:health<=0,buffs:[] as string[],debuffs:[] as string[]};
 const said=(text:string,color:string)=>({text,color,opacity:1,lift:0});
 const bossSays=!beat?undefined:beat.k==='strike'?said('−'+n(beat.n??0),C.bad):beat.k==='boss_shield'?said('+'+n(beat.n??0)+' '+gl('shield'),C.info)
  :beat.k==='boss_cast'||beat.k==='phase'?said(gl(partyEventBossMoveName(beat.a)),C.warning):beat.k==='interrupt'?said(gl('Interrupted'),C.accent):undefined;
 const memberSays=(accountId:string)=>!beat||beat.by!==accountId?undefined:beat.k==='strike'?said(n(beat.n??0)+' '+gl('damage'),C.warning)
  :beat.k==='interrupt'?said(gl('Interrupt'),C.accent):beat.k==='down'?said(gl('Down'),C.bad):undefined;
 const cardWidth=partyVisualCardWidthV2(stageWidth),bossWidth=partyVisualCardWidthV2(stageWidth,true);

 const who=(accountId:string|undefined)=>accountId?names.get(accountId)??gl('Adventurer'):gl('The party');
 const line=(row:PartyFinaleReplayBeat):string=>{
  const move=gl(partyEventBossMoveName(row.a));
  switch(row.k){
   case 'strike':return (row.by?gl('{name} leads a strike for {damage}'):gl('The party strikes for {damage}')).replace('{name}',who(row.by)).replace('{damage}',n(row.n??0));
   case 'boss_cast':return gl('{boss} uses {move}').replace('{boss}',boss).replace('{move}',move);
   case 'boss_shield':return gl('{boss} raises a shield of {amount}').replace('{boss}',boss).replace('{amount}',n(row.n??0));
   case 'phase':return gl('{boss} changes stance: {move}').replace('{boss}',boss).replace('{move}',move);
   case 'interrupt':return (move?gl('{name} interrupts {move}'):gl('{name} interrupts the boss')).replace('{name}',who(row.by)).replace('{move}',move);
   case 'down':return gl('{name} goes down').replace('{name}',who(row.by));
  }
 };
 const left=Math.max(0,Math.round(health/10));
 const outcome=!fight?'':fight.cleared?gl('Tier {tier} cleared with {time} to spare.').replace('{tier}',String(fight.tier)).replace('{time}',partyEventClock(Math.max(0,clock-fight.durationMs)))
  :fight.reason==='wipe'?gl('The party fell on tier {tier} with {left}% of its health left.').replace('{tier}',String(fight.tier)).replace('{left}',String(left))
  :gl('Time ran out on tier {tier} with {left}% of its health left.').replace('{tier}',String(fight.tier)).replace('{left}',String(left));
 const heading=at<0?gl('Tier {tier} of {total}').replace('{tier}',String(fight?.tier??1)).replace('{total}',String(PARTY_EVENT_FINALE_TIERS)):ended?outcome:line(beat!);
 const recent=at>0&&!ended?beats.slice(Math.max(0,at-2),at).reverse():[];
 const jump=(index:number)=>{setFightIndex(index);setAt(-1);setPaused(false);};
 const skip=()=>{setFightIndex(Math.max(0,fights.length-1));setAt((fights[fights.length-1]?.beats.length)??0);setPaused(false);};

 return <CombatTheaterModal visible={visible} onClose={onClose} tone="event" compactHeader reduceMotion={!motion} closeLabel={gl('Close the finale')}
  eyebrow={gl('FINALE')+' · '+gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name).toUpperCase()} title={boss}
  footer={fights.length?<View style={r.controls}>
   {finished?<><GameButton compact tone="secondary" style={r.flex} title={gl('Watch again')} onPress={()=>jump(0)}/><GameButton compact style={r.flex} title={gl('See the result')} onPress={onClose}/></>
    :<><GameButton compact tone="secondary" style={r.flex} title={gl(paused?'Resume':'Pause')} onPress={()=>setPaused(value=>!value)}/><GameButton compact tone="secondary" style={r.flex} title={gl('Skip to the end')} onPress={skip}/></>}
  </View>:undefined}>
  {!fight?<Text style={r.copy}>{gl('This finale was fought before fights were recorded, so there is nothing to watch.')}</Text>:<>
   <View style={r.tiers} accessibilityRole="tablist">{fights.map((row,index)=><Pressable key={row.tier} accessibilityRole="tab" accessibilityState={{selected:index===fightIndex}} onPress={()=>jump(index)} style={[r.tier,index===fightIndex&&r.tierOn]}>
    <Text style={[r.tierText,index===fightIndex&&r.tierTextOn]}>{gl('Tier {tier}').replace('{tier}',String(row.tier))}</Text>
    <Text style={[r.tierNote,!row.cleared&&r.tierNoteFell]}>{gl(row.cleared?'Cleared':'Fell here')}</Text></Pressable>)}</View>

   <View style={[r.stage,{borderColor:tint}]} onLayout={layout=>setStageWidth(Math.max(0,layout.nativeEvent.layout.width-spacing.md*2))}>
    {art?<><Image source={art} resizeMode="cover" style={r.stageArt} accessibilityElementsHidden importantForAccessibility="no"/><View style={r.stageScrim}/></>:<View style={[r.stageTint,{backgroundColor:tint}]}/>}
    <View style={r.stageBody}>
     <View style={r.between}><Text style={[r.stageEyebrow,{color:tint}]}>{gl('Tier {tier} of {total}').replace('{tier}',String(fight.tier)).replace('{total}',String(PARTY_EVENT_FINALE_TIERS))}</Text>
      <Text style={r.stageClock} accessibilityLabel={gl('Time left')+' '+partyEventClock(clock-elapsed)}>{partyEventClock(Math.max(0,clock-elapsed))}</Text></View>
     <View style={r.clockTrack}><View style={[r.clockFill,{width:`${Math.round(Math.max(0,1-elapsed/clock)*100)}%`}]}/></View>

     {/* The boss, on the dungeon's enemy card. */}
     <View style={r.bossRow}>{stageWidth>0?<CombatActorPortraitV2 enemy focused={false} width={bossWidth} enemyArtwork={art??partySigilArt}
      actor={{id:'boss',identity:{kind:'enemy',name:boss}}} state={bossState} feedback={bossSays}/>:null}</View>

     {/* The clash between the two sides. */}
     <View style={r.clash} accessibilityLiveRegion="polite">
      <View style={r.burst}>{beat?<CombatImpactBurst key={fight.tier+':'+at} eventId={event.eventId+':'+fight.tier+':'+at} kind={IMPACT[beat.k]} reduceMotion={!motion} size={56}/>:null}</View>
      <Text style={[r.calloutText,ended&&(fight.cleared?r.calloutGood:r.calloutBad)]}>{heading}</Text>
      {recent.slice(0,1).map((row,index)=><Text key={at+':'+index} style={r.earlier} numberOfLines={1}>{line(row)}</Text>)}
     </View>

     {/* The party, on the dungeon's party cards: one to four, two to a row. */}
     <View style={r.party}>{stageWidth>0?field.map((member,index)=>{
      const actor:CombatPortraitActorV2={id:member.by,classId:member.c as ClassId|undefined,role:roles.get(member.by),identity:{kind:'player',name:names.get(member.by)??gl('Adventurer')}};
      return <CombatActorPortraitV2 key={member.by} enemy={false} focused={!!beat&&beat.by===member.by} width={cardWidth} actor={actor}
       state={memberState(index,member.by,member.maxHp)} feedback={memberSays(member.by)}/>;}):null}</View>
    </View>
   </View>
   {finished?<Text style={r.copy}>{gl('Your party cleared {cleared} of {total} tiers.').replace('{cleared}',n(event.finale?.tiersCleared??0)).replace('{total}',String(PARTY_EVENT_FINALE_TIERS))}</Text>:null}
  </>}
 </CombatTheaterModal>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 flex:{flex:1,minWidth:0},between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:spacing.sm},
 copy:{...typography.body,color:C.muted,textAlign:'center'},controls:{flexDirection:'row',gap:spacing.sm},
 tiers:{flexDirection:'row',gap:spacing.xs},
 tier:{flex:1,minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 tierOn:{borderColor:C.accent,backgroundColor:C.accentSurface},tierText:{...typography.bodyStrong,color:C.muted},tierTextOn:{color:C.text},
 tierNote:{...typography.caption,color:C.good,fontWeight:'700'},tierNoteFell:{color:C.bad},
 stage:{borderRadius:radii.lg,borderWidth:1,overflow:'hidden',backgroundColor:INK.placeholder},
 stageArt:{position:'absolute',left:0,right:0,top:0,bottom:0,width:'100%',height:'100%'},
 stageScrim:{position:'absolute',left:0,right:0,top:0,bottom:0,backgroundColor:INK.scrim},
 stageTint:{position:'absolute',left:0,right:0,top:0,bottom:0,opacity:0.22},
 stageBody:{flex:1,padding:spacing.md,gap:spacing.xs},
 stageEyebrow:{...typography.caption,fontWeight:'800',letterSpacing:1},stageClock:{...typography.title,color:INK.text,fontVariant:['tabular-nums']},
 clockTrack:{height:4,borderRadius:2,backgroundColor:INK.chip,overflow:'hidden'},clockFill:{height:4,backgroundColor:INK.soft},
 bossRow:{alignItems:'center',marginTop:spacing.sm},
 clash:{minHeight:118,alignItems:'center',justifyContent:'center',gap:2,paddingVertical:spacing.xs},
 burst:{height:56,alignItems:'center',justifyContent:'center'},
 bossName:{...typography.title,color:INK.text},
 hpTrack:{height:14,borderRadius:7,borderWidth:1,borderColor:INK.chipLine,backgroundColor:INK.chip,overflow:'hidden'},hpFill:{height:'100%',backgroundColor:C.bad},
 hpText:{...typography.caption,color:INK.soft,fontWeight:'700',fontVariant:['tabular-nums']},
 callout:{minHeight:92,justifyContent:'center',gap:2,padding:spacing.md,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 calloutGood:{color:C.good},calloutBad:{color:C.bad},
 calloutText:{...typography.bodyStrong,color:INK.text,fontSize:16,lineHeight:22,textAlign:'center'},
 earlier:{...typography.caption,color:INK.soft,textAlign:'center'},
 party:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:spacing.sm},
 member:{flex:1,minWidth:0,minHeight:48,alignItems:'center',justifyContent:'center',paddingHorizontal:spacing.xs,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 memberOn:{borderColor:C.accent,backgroundColor:C.accentSurface},memberOut:{opacity:0.45},
 memberName:{...typography.bodyStrong,color:C.text},memberRole:{...typography.caption,color:C.muted,fontWeight:'700'},
});}
