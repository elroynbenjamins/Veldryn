import {useState,type ReactElement} from 'react';
import {Image,Pressable,Text,View} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {localizedItemName} from '../../i18n/starter-item-names';
import {PARTY_EVENT_DAYS,partyEventTrail,type PartyEventInstance,type PartyEventPathFork} from '../../core/party-events-live';
import {PARTY_EVENT_PATH_NODE_COPY,partyEventPathGuide,partyEventPathNodeName,partyEventPathSign,partyEventPathOutcome} from '../../content/party-event-content';
import {PartyEventPathGlyph} from './PartyEventPathGlyph';
import {partyEventDailyEnemyArt} from '../../theme/party-event-art';
import {PartyEventFinaleReplay} from './PartyEventFinaleReplay';
import {GameButton} from '../GameButton';
import {PartyEventGuide,PartyEventHelpButton} from './PartyEventGuide';
import type {PartyEventShared} from './party-event-styles';

type Language=Parameters<typeof localizedItemName>[0];
type Point={x:number;y:number};
const SLOTS=[1,2,3] as const;
/** Heights of the map's rows. The map is laid out by hand so the lines can join the nodes. */
const MAP={start:18,walked:70,forkLabels:102,forkSpace:48,note:30,fog:40,finale:86} as const;

/** One straight line of the map, solid or dashed. Drawn as a thin rotated bar so it needs no
 * drawing library. */
function TrailLine({from,to,color,width=2,dash=0}:{from:Point;to:Point;color:string;width?:number;dash?:number}){
 const dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
 if(length<1)return null;
 return <View pointerEvents="none" style={{position:'absolute',left:(from.x+to.x)/2-length/2,top:(from.y+to.y)/2-width/2,width:length,height:width,
  borderRadius:width/2,overflow:'hidden',flexDirection:'row',gap:dash,backgroundColor:dash?undefined:color,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}>
  {dash?Array.from({length:Math.ceil(length/(dash*2))},(_,index)=><View key={index} style={{width:dash,height:width,backgroundColor:color}}/>):null}
 </View>;
}

/** The party path as a map running down the screen: the nodes already walked joined by a solid
 * trail, today's three hidden ways forward branching from it, the days still in the dark, and the
 * finale at the bottom. */
export function PartyEventTrail({event,busy,over,clock,s,gl,n,language,onPathVote,reduceMotion=false}:PartyEventShared&{reduceMotion?:boolean;event:PartyEventInstance;busy:boolean;over:boolean;
 clock:(until:string|null)=>string;language:Language;onPathVote:(day:number,slot:number)=>void}){
 const C=useGameTheme();
 const [guide,setGuide]=useState(false),[expanded,setExpanded]=useState(false),[watching,setWatching]=useState<PartyEventPathFork|null>(null),[width,setWidth]=useState(0),[forkHeight,setForkHeight]=useState<number>(MAP.forkLabels);
 const trail=partyEventTrail(event);
 if(!trail)return null;
 const outcome=(fork:PartyEventPathFork)=>{
  const text=partyEventPathOutcome(fork);
  return gl(text.template).replace('{quantity}',n(text.quantity)).replace('{points}',n(text.quantity))
   .replace('{item}',text.itemId?localizedItemName(language,text.itemId):'');
 };
 const votes=(count:number)=>count===1?gl('1 vote'):gl('{count} votes').replace('{count}',n(count));
 const open=over?null:trail.open,ahead=over?0:trail.daysAhead,waiting=!open&&!over&&ahead>0;
 const column=(slot:number)=>width*(2*slot-1)/6;
 const lines:ReactElement[]=[],nodes:ReactElement[]=[];
 const mask={backgroundColor:C.panel2} as const;
 let top:number=MAP.start*2+8;
 // The start of the trail, top centre.
 let from:Point[]=[{x:width/2,y:MAP.start}];
 nodes.push(<View key="start" style={{position:'absolute',left:width/2-7,top:MAP.start-7,width:14,height:14,borderRadius:7,backgroundColor:C.good}}/>);
 trail.walked.forEach(fork=>{
  const node=PARTY_EVENT_PATH_NODE_COPY[fork.node!],good=node.good&&fork.outcome?.won!==false,chosen=fork.chosenSlot??2,y=top+26;
  const at={x:column(chosen),y};
  lines.push(<TrailLine key={'walked'+fork.day} from={from[0]!} to={at} color={C.good} width={3}/>);
  nodes.push(<View key={'node'+fork.day} accessible accessibilityLabel={gl('Day {day}').replace('{day}',n(fork.day))+', '+gl(partyEventPathNodeName(event.family,fork.node!))+', '+outcome(fork)}
   style={[s.trailDot,good?s.trailDotGood:s.trailDotBad,{position:'absolute',left:at.x-20,top:y-20,width:40,height:40,borderRadius:20}]}>
   <PartyEventPathGlyph kind={fork.node!} fallback={node.mark} color={good?C.good:C.bad} size={22}/></View>);
  from=[at];top+=MAP.walked;
 });
 if(open){
  const y=top+38,choices=open.options.map(option=>({x:column(option.slot),y}));
  choices.forEach((to,index)=>lines.push(<TrailLine key={'choice'+index} from={from[0]!} to={to} color={C.accent} dash={5}/>));
  // The names of the ways take one or two lines, by language: what follows starts below the tallest one.
  nodes.push(<View key="fork" accessibilityRole="radiogroup" onLayout={event=>setForkHeight(event.nativeEvent.layout.height)} style={{position:'absolute',left:0,right:0,top:y-30,flexDirection:'row'}}>
   {open.options.map(option=>{const mine=open.ownSlot===option.slot,sign=partyEventPathSign(event.family,option.sign);
    return <Pressable key={option.slot} accessibilityRole="radio" accessibilityState={{selected:mine,disabled:busy}} disabled={busy}
     accessibilityLabel={gl(sign.word)+', '+votes(option.votes)} onPress={()=>onPathVote(open.day,option.slot)} style={[s.trailCol,s.trailColTop]}>
     <View style={[s.trailChoice,mine&&s.trailChoiceOn]}><PartyEventPathGlyph kind={option.sign} fallback={sign.mark} color={mine?C.accentSoft:C.muted} size={28}/></View>
     <Text style={[s.trailSign,mask]}>{gl(sign.word)}</Text>
     <Text style={[mine?s.trailMine:s.meta,mask]}>{mine?gl('Your vote'):votes(option.votes)}</Text>
    </Pressable>;})}</View>);
  nodes.push(<Text key="closes" style={[s.trailNote,mask,{position:'absolute',alignSelf:'center',top:y-20+forkHeight,paddingHorizontal:8}]}>{gl('Closes in')} {clock(open.closesAt)}</Text>);
  from=choices;top+=forkHeight+MAP.forkSpace;
 }else if(waiting||(trail.finaleDay&&!over)){
  nodes.push(<Text key="waiting" style={[s.trailNote,mask,{position:'absolute',alignSelf:'center',top:top+2,paddingHorizontal:8}]}>{gl(waiting?'The next fork opens tomorrow':'Finale day: the fight starts when the day ends')}</Text>);
  top+=MAP.note;
 }
 for(let row=0;row<ahead;row++){
  const y=top+16,dots=SLOTS.map(slot=>({x:column(slot),y}));
  // A single node fans out to all three; three nodes run on, with the middle one branching.
  const joins:[Point,Point][]=from.length===1?dots.map(dot=>[from[0]!,dot] as [Point,Point])
   :[...dots.map((dot,index)=>[from[index]!,dot] as [Point,Point]),...(row===0?[[from[1]!,dots[0]!],[from[1]!,dots[2]!]] as [Point,Point][]:[])];
  joins.forEach(([a,b],index)=>lines.push(<TrailLine key={'fog'+row+'-'+index} from={a} to={b} color={C.lineStrong} dash={3}/>));
  dots.forEach((dot,index)=>nodes.push(<View key={'dot'+row+'-'+index} style={[s.trailDot,s.trailDotFog,mask,{position:'absolute',left:dot.x-9,top:dot.y-9}]}/>));
  from=dots;top+=MAP.fog;
 }
 const finale={x:width/2,y:top+34};
 from.forEach((point,index)=>lines.push(<TrailLine key={'finale'+index} from={point} to={finale} color={over?C.good:C.lineStrong} width={over?3:2} dash={over?0:3}/>));
 nodes.push(<View key="finale" style={[s.trailFinale,{position:'absolute',left:finale.x-22,top:finale.y-22}]}><PartyEventPathGlyph kind="finale" fallback="♛" color={C.bad} size={26}/></View>);
 nodes.push(<Text key="finaleWord" style={[s.trailNote,{position:'absolute',left:0,right:0,top:finale.y+26}]}>{gl('Finale')}</Text>);
 return <View style={s.card}>
  <View style={s.between}><Text style={s.cardTitle}>{gl('Party path')}</Text>
   <View style={s.trailHead}><Text style={s.meta}>{gl('Day {day} of {days}').replace('{day}',n(trail.day)).replace('{days}',n(PARTY_EVENT_DAYS))}</Text>
    <PartyEventHelpButton s={s} gl={gl} onPress={()=>setGuide(true)}/></View></View>

  {!expanded&&open?<View style={s.section}><View style={s.actions} accessibilityRole="radiogroup">{open.options.map(option=>{
   const mine=open.ownSlot===option.slot,sign=partyEventPathSign(event.family,option.sign);
   return <Pressable key={option.slot} disabled={busy} accessibilityRole="radio" accessibilityState={{selected:mine,disabled:busy}} accessibilityLabel={gl(sign.word)+', '+votes(option.votes)} onPress={()=>onPathVote(open.day,option.slot)} style={[s.trailCol,s.option,mine&&s.optionOn,{flexDirection:'column',padding:6,minHeight:72}]}>
    <PartyEventPathGlyph kind={option.sign} fallback={sign.mark} color={mine?C.accentSoft:C.muted} size={26}/><Text style={s.trailSign}>{gl(sign.word)}</Text><Text style={mine?s.trailMine:s.meta}>{mine?gl('Your vote'):votes(option.votes)}</Text>
   </Pressable>;})}</View><Text style={s.meta}>{gl('Closes in')} {clock(open.closesAt)}</Text></View>:null}
  {!expanded&&waiting?<Text style={s.meta}>{gl('The next fork opens tomorrow')}</Text>:null}
  <GameButton compact tone="secondary" title={gl(expanded?'Hide full path':'View full path')} onPress={()=>setExpanded(value=>!value)}/>
  {expanded?<View style={{height:top+MAP.finale}} onLayout={event=>setWidth(event.nativeEvent.layout.width)}>
   {width>0?<>{lines}{nodes}</>:null}
  </View>:null}
  {/* What the walked nodes did, as short chips under the map. */}
  {expanded&&trail.walked.length?<View style={s.trailChips}>{trail.walked.map(fork=>{const node=PARTY_EVENT_PATH_NODE_COPY[fork.node!],good=node.good&&fork.outcome?.won!==false,fight=!!fork.outcome?.replay;
   const fightNode=fork.node==='encounter'||fork.node==='elite',name=gl(partyEventPathNodeName(event.family,fork.node!));
   const portrait=fightNode?partyEventDailyEnemyArt(event.family,fork.node==='elite'?'elite':'encounter'):undefined;
   const words=<View style={{flexDirection:'row',alignItems:'center',gap:6}}>{portrait?<Image accessible={false} source={portrait} resizeMode="contain" style={{width:36,height:36,flexShrink:0}}/>:<PartyEventPathGlyph kind={fork.node!} fallback={node.mark} color={good?C.good:C.bad} size={14}/>}<Text style={[s.meta,{flexShrink:1}]}>{fightNode?<Text style={s.strong}>{name} · </Text>:null}{outcome(fork)}{fight?<Text style={s.trailMine}>{'  '+gl('Watch')+' ▸'}</Text>:null}</Text></View>;
   return fight?<Pressable key={fork.day} accessibilityRole="button" accessibilityLabel={name+', '+outcome(fork)+', '+gl('Watch the fight')} onPress={()=>setWatching(fork)}
     style={[s.trailChip,s.trailChipFight]}>{words}</Pressable>
    :<View key={fork.day} accessible accessibilityLabel={name+', '+outcome(fork)} style={s.trailChip}>{words}</View>;})}</View>:null}
  <PartyEventFinaleReplay reduceMotion={reduceMotion} gl={gl} n={n} event={event} visible={!!watching} onClose={()=>setWatching(null)}
   encounter={watching?{replay:watching.outcome?.replay,elite:watching.node==='elite',enemy:partyEventPathNodeName(event.family,watching.node==='elite'?'elite':'encounter')}:null}/>
  <PartyEventGuide s={s} gl={gl} visible={guide} onClose={()=>setGuide(false)} {...partyEventPathGuide(event.family)}/>
 </View>;
}
