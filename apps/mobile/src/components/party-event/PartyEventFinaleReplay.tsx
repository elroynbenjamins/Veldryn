import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {countText} from '../../i18n/context-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Animated,Easing,StyleSheet,Text,View} from 'react-native';
import {
 PARTY_EVENT_FINALE_TIERS,partyEventClock,partyFinaleReplayTiers,partyFinaleScript,partyEventCanonicalClassId,partyEventReplayDisplayName,partyEventReplayFormation,partyEventFormationReplay,type PartyEventInstance,type PartyFinaleReplayBeat,type PartyFinaleReplayTier,
} from '../../core/party-events-live';
import {PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY,partyEventBossMoveName} from '../../content/party-event-content';
import {partyEventBossPortraitArt,partyEventDailyEnemyArt,partyEventFamilyTint,PARTY_EVENT_BANNER_INK as INK} from '../../theme/party-event-art';
import {partyVisualCardWidthV2} from '../../content/party-visual-anchors-v2';
import {dungeonCombatAvatar} from '../../core/dungeon-combat-avatars';
import {useGameTheme} from '../../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../../theme/theme';
import {useMotionEnabled} from '../anim/motion';
import {PartyEventFormationReplay} from './PartyEventFormationReplay';
import {PartyEventReplayActor,PartyEventReplayBoss} from './PartyEventCombatCards';
import {CombatEffectShape} from '../CombatAttackSprite';
import {CombatImpactBurst,type CombatImpactKind} from '../CombatImpactBurst';
import {CombatTheaterModal} from '../CombatTheaterModal';
import {GameButton} from '../GameButton';
import type {PartyEventShared} from './party-event-styles';

const capital=(text:string)=>text.replace(/^./,letter=>letter.toUpperCase());
/** How long each moment stays on screen. The fight is told in beats, not in real time; the tiers
 * the party cleared move quickly so the last one gets the time. */
const HOLD_MS={tier:1000,early:560,last:820} as const;
/** How long a shot takes to cross from one card to the other; the impact plays when it lands. */
const SHOT_MS=260;
type Box={x:number;y:number;width:number;height:number};
type ShotKind=Parameters<typeof CombatEffectShape>[0]['kind'];
/** How each class's strike looks in flight. */
const CLASS_SHOT:Record<string,ShotKind>={IRONWARDEN:'slash',BASTION:'heavy',DREADGUARD:'heavy',RAVAGER:'slash',KNIFE_DANCER:'slash',WAYFINDER:'projectile',HEXWEAVER:'magic',DAWNKEEPER:'magic',STONECALLER:'magic'};

/** One skill in flight from the centre of one card to the centre of another. */
function FinaleShot({from,to,kind,color,shotKey,delayMs=0}:{from:{x:number;y:number};to:{x:number;y:number};kind:ShotKind;color:string;shotKey:string;delayMs?:number}){
 const flight=useRef(new Animated.Value(0)).current;
 useEffect(()=>{flight.setValue(0);Animated.timing(flight,{toValue:1,duration:SHOT_MS,delay:delayMs,easing:Easing.in(Easing.quad),useNativeDriver:true}).start();return()=>flight.stopAnimation();},[shotKey,delayMs,flight]);
 // Sprites face right; turn the shot along its path.
 const angle=Math.atan2(to.y-from.y,to.x-from.x)+'rad';
 return <Animated.View pointerEvents="none" style={{position:'absolute',zIndex:9,left:from.x-32,top:from.y-32,width:64,height:64,alignItems:'center',justifyContent:'center',
  opacity:flight.interpolate({inputRange:[0,.12,.9,1],outputRange:[0,1,1,0]}),
  transform:[{translateX:flight.interpolate({inputRange:[0,1],outputRange:[0,to.x-from.x]})},{translateY:flight.interpolate({inputRange:[0,1],outputRange:[0,to.y-from.y]})},{rotate:angle},{scale:1.5}]}}>
  <CombatEffectShape kind={kind} color={color}/>
 </Animated.View>;
}

/**
 * The finale as one fight to watch, laid out like a dungeon fight: the boss on top, the party of
 * two to four at the bottom on the same cards the dungeon uses, each with its own health bar.
 * It runs straight through every tier the party fought: each time the boss falls it rises again,
 * stronger, until the party clears the twelfth tier or is stopped. Every effect plays on the card
 * it happens to: a strike lands on the boss, a boss attack on the members it hits. Everything
 * shown comes from the server's record; this screen decides nothing and can be skipped.
 */
type ReplayProps=Pick<PartyEventShared,'gl'|'n'>&{event:PartyEventInstance;visible:boolean;onClose:()=>void;reduceMotion?:boolean;encounter?:{replay:unknown;elite:boolean;enemy?:string}|null};
export function PartyEventFinaleReplay(props:ReplayProps){
 const fights=useMemo(()=>partyFinaleReplayTiers(props.event.finale?.replay),[props.event.finale?.replay]);
 const multi=!props.encounter&&fights.length>0&&fights.every(fight=>partyEventFormationReplay(fight)!==null);
 return multi?<PartyEventFormationReplay {...props} fights={fights}/>:<LegacyPartyEventFinaleReplay {...props}/>;
}
function LegacyPartyEventFinaleReplay({event,visible,onClose,gl,n,encounter,reduceMotion=false}:ReplayProps){
 const language=useGameLanguage();
 const C=useGameTheme(),r=useMemo(()=>styles(C),[C]),motion=useMotionEnabled(reduceMotion,visible);
 const fights=useMemo(()=>partyFinaleReplayTiers(encounter?[encounter.replay as PartyFinaleReplayTier]:event.finale?.replay),[encounter,event.finale?.replay]);
 const script=useMemo(()=>partyFinaleScript(fights),[fights]);
 const names=useMemo(()=>new Map(event.members.map(member=>[member.accountId,partyEventReplayDisplayName(event,member.accountId,!!encounter)??member.name] as const)),[event,encounter]);
 const roles=useMemo(()=>new Map((event.finale?.contributions??[]).map(row=>[row.accountId,row.role] as const)),[event.finale?.contributions]);
 const boss=encounter?.enemy?gl(encounter.enemy):capital(gl(PARTY_EVENT_FAMILY_COPY[event.family].boss)),art=encounter?partyEventDailyEnemyArt(event.family,encounter.elite?'elite':'encounter'):partyEventBossPortraitArt(event.family),tint=partyEventFamilyTint(event.family);
 const [at,setAt]=useState(0),[paused,setPaused]=useState(false),[stageWidth,setStageWidth]=useState(0);
 useEffect(()=>{if(visible){setAt(0);setPaused(false);}},[visible]);
 const step=script[Math.min(at,script.length-1)],finished=!!step&&step.kind==='end';
 const fight=step?fights[step.fight]:undefined,lastFight=!!step&&step.fight===fights.length-1;
 useEffect(()=>{
  if(!visible||!step||paused||finished)return;
  const hold=(step.kind==='tier'?HOLD_MS.tier:lastFight?HOLD_MS.last:HOLD_MS.early)*(motion?1:.6);
  const timer=setTimeout(()=>setAt(value=>Math.min(script.length-1,value+1)),hold);
  return()=>clearTimeout(timer);
 },[visible,step,paused,finished,lastFight,motion,script.length]);

 const beats=fight?.beats??[];
 const beat:PartyFinaleReplayBeat|undefined=step?.kind==='beat'?beats[step.beat]:undefined;
 // What the bars show: full at a tier's opening, the last beat's numbers at the end.
 const shown=step?.kind==='beat'?beat:step?.kind==='end'?beats[beats.length-1]:undefined;
 const health=shown?.hp??1000,clock=fight?.clockMs??90_000;
 const elapsed=step?.kind==='end'?fight?.durationMs??0:shown?.t??0;
 const down=useMemo(()=>new Set(step?.kind==='tier'?[]:beats.slice(0,(step?.kind==='beat'?step.beat:beats.length-1)+1).filter(row=>row.k==='down'&&row.by).map(row=>row.by!)),[beats,step]);
 // The party as it fought this tier; an older record without it falls back to the event's members.
 const field=fight?.party?.length?fight.party:event.members.map(member=>({by:member.accountId,c:undefined as string|undefined,maxHp:0,companionId:undefined}));
 const roleFor=(member:typeof field[number])=>roles.get(member.by)??dungeonCombatAvatar(partyEventCanonicalClassId(member.c))?.role;
 const formation=partyEventReplayFormation(field,roleFor);
 const memberState=(index:number,accountId:string,maxHp:number)=>{
  const share=shown?.p?.[index];
  if(maxHp<=0||(shown&&share===undefined))return undefined;
  const ratio=shown?share!/1000:1,out=down.has(accountId)||ratio<=0;
  return {hp:Math.round(maxHp*ratio),maxHp,shield:0,hpRatio:ratio,shieldRatio:0,downed:out,buffs:[] as string[],debuffs:[] as string[]};
 };
 const bossMax=fight?.bossMaxHp??1;
 const bossState={hp:Math.round(bossMax*health/1000),maxHp:bossMax,shield:0,hpRatio:health/1000,shieldRatio:0,downed:health<=0,buffs:[] as string[],debuffs:[] as string[]};

 // Where each effect plays. A strike, a shield, a stance change and an interrupt happen to the
 // boss; a boss attack happens to the member it is aimed at, or to the whole party.
 const bossEffect:CombatImpactKind|undefined=!beat?undefined:beat.k==='strike'?'damage':beat.k==='boss_shield'?'shield':beat.k==='phase'?'phase':beat.k==='interrupt'?'interrupt':undefined;
 const memberEffect=(accountId:string):CombatImpactKind|undefined=>!beat?undefined
  :beat.k==='boss_cast'?(beat.to===undefined||beat.to===accountId?(down.has(accountId)?undefined:'damage'):undefined)
  :beat.k==='down'&&beat.by===accountId?'down':undefined;
 const said=(text:string,color:string)=>({text,color,opacity:1,lift:0});
 const bossSays=!beat?undefined:beat.k==='strike'?said('−'+n(beat.n??0),C.bad):beat.k==='boss_shield'?said('+'+countText(language,n(beat.n??0),gl('shield')),C.info)
  :beat.k==='boss_cast'||beat.k==='phase'?said(gl(partyEventBossMoveName(beat.a)),C.warning):beat.k==='interrupt'?said(gl('Interrupted'),C.accent):undefined;
 const memberSays=(accountId:string)=>!beat?undefined:beat.k==='strike'&&beat.s?(()=>{const dealt=beat.s![field.findIndex(member=>member.by===accountId)]??0;return dealt>0?said(n(dealt),C.warning):undefined;})()
  :beat.by===accountId?(beat.k==='strike'?said(gl('Strike'),C.warning):beat.k==='interrupt'?said(gl('Interrupt'),C.accent):beat.k==='down'?said(gl('Down'),C.bad):undefined)
  :beat.k==='boss_cast'&&beat.to===accountId?said(gl('Hit'),C.bad):undefined;

 const who=(accountId:string|undefined)=>accountId?names.get(accountId)??gl('Adventurer'):gl('The party');
 const line=(row:PartyFinaleReplayBeat):string=>{
  const move=gl(partyEventBossMoveName(row.a));
  switch(row.k){
   case 'strike':return (row.by?gl('{name} leads a strike for {damage}'):gl('The party strikes for {damage}')).replace('{name}',who(row.by)).replace('{damage}',n(row.n??0));
   case 'boss_cast':return (row.to?gl('{boss} uses {move} on {name}'):gl('{boss} uses {move} on the whole party')).replace('{boss}',boss).replace('{move}',move).replace('{name}',who(row.to));
   case 'boss_shield':return gl('{boss} raises a shield of {amount}').replace('{boss}',boss).replace('{amount}',n(row.n??0));
   case 'phase':return gl('{boss} changes stance: {move}').replace('{boss}',boss).replace('{move}',move);
   case 'interrupt':return (move?gl('{name} interrupts {move}'):gl('{name} interrupts the boss')).replace('{name}',who(row.by)).replace('{move}',move);
   case 'down':return gl('{name} goes down').replace('{name}',who(row.by));
  }
 };
 const left=Math.max(0,Math.round(health/10));
 const outcome=!fight?'':encounter?(fight.cleared?gl('Your party won the fight.')
   :(fight.reason==='wipe'?gl('The party fell with {left}% of the enemy\'s health left.'):gl('Time ran out with {left}% of the enemy\'s health left.')).replace('{left}',String(left)))
  :fight.cleared?gl('All {total} tiers cleared. The boss is beaten.').replace('{total}',String(PARTY_EVENT_FINALE_TIERS))
  :fight.reason==='wipe'?gl('The party fell on tier {tier} with {left}% of its health left.').replace('{tier}',String(fight.tier)).replace('{left}',String(left))
  :gl('Time ran out on tier {tier} with {left}% of its health left.').replace('{tier}',String(fight.tier)).replace('{left}',String(left));
 const heading=!step||!fight?'':step.kind==='end'?outcome
  :step.kind==='tier'?(fight.tier===1||encounter?gl('{boss} takes the field.'):gl('{boss} rises again, stronger. Tier {tier}.')).replace('{boss}',boss).replace('{tier}',String(fight.tier))
  :line(beat!);
 const cardWidth=partyVisualCardWidthV2(stageWidth);
 const effectKey=(step?.fight??0)+':'+at;
 // Where the cards are inside the arena, so shots can fly from one to the other.
 const [rows,setRows]=useState<{boss?:Box;front?:Box;rear?:Box}>({}),[cards,setCards]=useState<Record<string,Box>>({});
 const centre=(id:string)=>{
  const row=id==='boss'?rows.boss:formation.front.some(({member})=>member.by===id)?rows.front:rows.rear,card=cards[id];
  return row&&card?{x:row.x+card.x+card.width/2,y:row.y+card.y+(id==='boss'?Math.min(card.height-16,116):Math.min(card.height/2,36))}:undefined;
 };
 const standing=field.filter(member=>!down.has(member.by));
 // A party strike and an interrupt fly at the boss; a boss attack flies at the member it is
 // aimed at, or at everyone still standing.
 // Everyone who dealt damage in a strike fires, each with their own class's shot.
 const strikers=beat?.k!=='strike'?[]:beat.s?field.filter((member,index)=>(beat.s![index]??0)>0&&!down.has(member.by)).map(member=>member.by):beat.by?[beat.by]:standing.map(member=>member.by);
 const shots:{id:string;from:string;to:string;kind:ShotKind;color:string}[]=!beat||!motion?[]
  :beat.k==='strike'?strikers.map(by=>({id:by,from:by,to:'boss',kind:CLASS_SHOT[field.find(member=>member.by===by)?.c??'']??'slash',color:C.warning}))
  :beat.k==='interrupt'&&beat.by?[{id:beat.by,from:beat.by,to:'boss',kind:'heavy',color:C.accent}]
  :beat.k==='boss_cast'?(beat.to?[beat.to]:standing.map(member=>member.by)).map(to=>({id:to,from:'boss',to,kind:'magic' as ShotKind,color:C.bad})):[];
 const flying=shots.filter(shot=>centre(shot.from)&&centre(shot.to));
 // The impact plays once the shot has landed.
 const [landed,setLanded]=useState('');
 const hasShots=flying.length>0;
 useEffect(()=>{if(!hasShots){setLanded(effectKey);return;}const timer=setTimeout(()=>setLanded(effectKey),SHOT_MS-40);return()=>clearTimeout(timer);},[effectKey,hasShots]);
 /** Shots leave one after another, so a volley reads as several skills and not one. */
 const SHOT_GAP_MS=70;
 const hit=landed===effectKey;
 const recent=step?.kind==='beat'?beats.slice(Math.max(0,step.beat-2),step.beat).reverse():[];
 const flash=useRef(new Animated.Value(0)).current;
 // A new tier is the one moment the whole field reacts.
 useEffect(()=>{if(step?.kind!=='tier'||!motion)return;flash.setValue(.5);Animated.timing(flash,{toValue:0,duration:520,easing:Easing.out(Easing.quad),useNativeDriver:true}).start();},[step?.kind,step?.fight,motion,flash]);

 return <CombatTheaterModal visible={visible} onClose={onClose} tone="event" compactHeader reduceMotion={!motion} closeLabel={gl('Close the finale')}
  eyebrow={gl(encounter?'ENCOUNTER':'FINALE')+' · '+gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name).toUpperCase()} title={boss}
  footer={fights.length?<View style={r.controls}>
   {finished?<><GameButton compact tone="secondary" style={r.flex} title={gl('Watch again')} onPress={()=>{setAt(0);setPaused(false);}}/><GameButton compact style={r.flex} title={gl(encounter?'Close':'See the result')} onPress={onClose}/></>
    :<><GameButton compact tone="secondary" style={r.flex} title={gl(paused?'Resume':'Pause')} onPress={()=>setPaused(value=>!value)}/><GameButton compact tone="secondary" style={r.flex} title={gl('Skip to the end')} onPress={()=>{setAt(script.length-1);setPaused(false);}}/></>}
  </View>:undefined}>
  {!fight||!step?<Text style={r.copy}>{gl('This finale was fought before fights were recorded, so there is nothing to watch.')}</Text>:<>
   {/* Where the party is on the climb: one fight, twelve tiers. */}
   <View style={[r.strip,{borderColor:tint}]}>
    <View style={[r.stripTint,{backgroundColor:tint}]}/>
    <View style={r.stripBody}>
     <View style={r.between}><Text style={r.stripTier}>{encounter?gl(encounter.elite?'Elite encounter':'Encounter'):gl('Tier {tier} of {total}').replace('{tier}',String(fight.tier)).replace('{total}',String(PARTY_EVENT_FINALE_TIERS))}</Text>
      <Text style={r.stripClock} accessibilityLabel={gl('Time left')+' '+partyEventClock(clock-elapsed)}>{partyEventClock(Math.max(0,clock-elapsed))}</Text></View>
     <View style={r.clockTrack}><View style={[r.clockFill,{width:`${Math.round(Math.max(0,1-elapsed/clock)*100)}%`}]}/></View>
     {encounter?null:<View style={r.pips} accessibilityElementsHidden importantForAccessibility="no">{Array.from({length:PARTY_EVENT_FINALE_TIERS},(_,index)=>{
      const tier=index+1,cleared=tier<fight.tier||(finished&&fight.cleared&&tier===fight.tier),now=tier===fight.tier&&!cleared;
      return <View key={tier} style={[r.pip,cleared&&r.pipCleared,now&&(finished?r.pipFell:r.pipNow)]}/>;})}</View>}
    </View>
   </View>

   <View style={r.arena} onLayout={layout=>setStageWidth(Math.max(0,layout.nativeEvent.layout.width-spacing.md*2))}>
    <Animated.View pointerEvents="none" style={[r.arenaFlash,{backgroundColor:tint,opacity:flash}]}/>

    <View style={r.side} onLayout={layout=>{const box=layout.nativeEvent.layout;setRows(value=>({...value,boss:box}));}}>
     <View style={r.bossWrap} onLayout={layout=>{const box=layout.nativeEvent.layout;setCards(value=>({...value,boss:box}));}}>
      <PartyEventReplayBoss name={boss} art={art} tint={tint} health={bossState} feedback={bossSays} gl={gl} n={n}/>
      {bossEffect&&hit?<View pointerEvents="none" style={r.onBoss}><CombatImpactBurst key={effectKey} eventId={event.eventId+':boss:'+effectKey} kind={bossEffect} reduceMotion={!motion} size={160}/></View>:null}
     </View>
    </View>
    <View style={r.clash} accessibilityLiveRegion="polite">
     <Text style={[r.heading,finished&&(fight.cleared?r.headingGood:r.headingBad)]}>{heading}</Text>
     {recent.slice(0,1).map((row,index)=><Text key={effectKey+':'+index} numberOfLines={2} style={r.earlier}>{line(row)}</Text>)}
    </View>
    {(['front','rear'] as const).map(rowName=>formation[rowName].length?<View key={rowName} style={r.party} onLayout={layout=>{const box=layout.nativeEvent.layout;setRows(value=>({...value,[rowName]:box}));}}>
     {stageWidth>0?formation[rowName].map(({member,index})=>{
      const effect=memberEffect(member.by);
      return <View key={member.by} onLayout={layout=>{const box=layout.nativeEvent.layout;setCards(value=>({...value,[member.by]:box}));}}>
       <PartyEventReplayActor width={cardWidth} name={names.get(member.by)??gl('Adventurer')} classId={member.c} role={roleFor(member)} companionId={member.companionId} health={memberState(index,member.by,member.maxHp)} feedback={memberSays(member.by)} focused={!!beat&&(beat.by===member.by||beat.to===member.by)} gl={gl} n={n}/>
       {effect&&hit?<View pointerEvents="none" style={r.onCard}><CombatImpactBurst key={effectKey} eventId={event.eventId+':'+member.by+':'+effectKey} kind={effect} reduceMotion={!motion} size={120}/></View>:null}
      </View>;
     }):null}
    </View>:null)}
    {flying.map((shot,index)=><FinaleShot key={effectKey+':'+shot.id} shotKey={effectKey+':'+shot.id} delayMs={index*SHOT_GAP_MS} from={centre(shot.from)!} to={centre(shot.to)!} kind={shot.kind} color={shot.color}/>)}
   </View>
   {finished&&!encounter?<Text style={r.copy}>{gl('Your party cleared {cleared} of {total} tiers.').replace('{cleared}',n(event.finale?.tiersCleared??0)).replace('{total}',String(PARTY_EVENT_FINALE_TIERS))}</Text>:null}
  </>}
 </CombatTheaterModal>;
}

function styles(C:ThemeColors){return StyleSheet.create({
 flex:{flex:1,minWidth:0},between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:spacing.sm},
 copy:{...typography.body,color:C.muted,textAlign:'center'},controls:{flexDirection:'row',gap:spacing.sm},
 // A short strip of the story's art: wide and low, so the picture is never stretched.
 strip:{minHeight:66,borderRadius:radii.md,borderWidth:1,overflow:'hidden',backgroundColor:INK.placeholder},
 stripArt:{position:'absolute',left:0,right:0,top:0,bottom:0,width:'100%',height:'100%'},
 stripScrim:{position:'absolute',left:0,right:0,top:0,bottom:0,backgroundColor:INK.scrim},
 stripTint:{position:'absolute',left:0,right:0,top:0,bottom:0,opacity:0.22},
 stripBody:{flex:1,justifyContent:'center',gap:spacing.xs,paddingHorizontal:spacing.md},
 stripTier:{...typography.bodyStrong,color:INK.text},stripClock:{...typography.title,color:INK.text,fontVariant:['tabular-nums']},
 clockTrack:{height:4,borderRadius:2,backgroundColor:INK.chip,overflow:'hidden'},clockFill:{height:4,backgroundColor:INK.soft},
 pips:{flexDirection:'row',gap:3},pip:{flex:1,height:5,borderRadius:3,backgroundColor:INK.chip,borderWidth:1,borderColor:INK.chipLine},
 pipCleared:{backgroundColor:C.accent,borderColor:C.accent},pipNow:{backgroundColor:INK.text,borderColor:INK.text},pipFell:{backgroundColor:C.bad,borderColor:C.bad},
 // The arena: the game's own dark panel, the same ground the dungeon cards sit on.
 arena:{flexGrow:1,minHeight:390,justifyContent:'flex-start',gap:spacing.sm,padding:spacing.md,borderRadius:radii.lg,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,overflow:'hidden'},
 arenaFlash:{position:'absolute',left:0,right:0,top:0,bottom:0},
 side:{alignItems:'center'},bossWrap:{width:'100%'},onBoss:{position:'absolute',left:0,right:0,top:50,height:150,alignItems:'center',justifyContent:'center'},onCard:{position:'absolute',left:0,right:0,top:0,bottom:0,alignItems:'center',justifyContent:'center'},
 clash:{minHeight:44,alignItems:'center',justifyContent:'center',gap:4,paddingHorizontal:spacing.sm},
 heading:{...typography.bodyStrong,color:C.text,fontSize:14,lineHeight:19,textAlign:'center'},
 earlier:{...typography.caption,color:C.muted,textAlign:'center'},earliest:{opacity:.55},headingGood:{color:C.good},headingBad:{color:C.bad},
 party:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:spacing.sm},
});}
