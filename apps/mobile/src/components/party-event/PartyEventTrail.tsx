import {useState,type ReactElement} from 'react';
import {Pressable,Text,View} from 'react-native';
import {useGameTheme} from '../../theme/ThemeContext';
import {localizedItemName} from '../../i18n/starter-item-names';
import {PARTY_EVENT_PATH_DAYS,partyEventTrail,type PartyEventInstance,type PartyEventPathFork} from '../../core/party-events-live';
import {PARTY_EVENT_PATH_GUIDE,PARTY_EVENT_PATH_NODE_COPY,PARTY_EVENT_PATH_SIGN_COPY,partyEventPathOutcome} from '../../content/party-event-content';
import {PartyEventFinaleReplay} from './PartyEventFinaleReplay';
import {PartyEventGuide,PartyEventHelpButton} from './PartyEventGuide';
import type {PartyEventShared} from './party-event-styles';

type Language=Parameters<typeof localizedItemName>[0];
type Point={x:number;y:number};
const SLOTS=[1,2,3] as const;
/** Heights of the map's rows. The map is laid out by hand so the lines can join the nodes. */
const MAP={start:18,walked:70,fork:150,note:30,fog:40,finale:86} as const;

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
export function PartyEventTrail({event,busy,over,clock,s,gl,n,language,onPathVote}:PartyEventShared&{event:PartyEventInstance;busy:boolean;over:boolean;
 clock:(until:string|null)=>string;language:Language;onPathVote:(day:number,slot:number)=>void}){
 const C=useGameTheme();
 const [guide,setGuide]=useState(false),[watching,setWatching]=useState<PartyEventPathFork|null>(null),[width,setWidth]=useState(0);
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
  // The paths the party passed stay on the map, dimmed, with the sign they showed.
  for(const slot of SLOTS){
   if(slot===chosen)continue;
   const passed={x:column(slot),y},sign=fork.options.find(option=>option.slot===slot)?.sign;
   lines.push(<TrailLine key={'passed'+fork.day+'-'+slot} from={from[0]!} to={passed} color={C.line}/>);
   nodes.push(<View key={'passed'+fork.day+'-'+slot} style={[s.trailDot,mask,{position:'absolute',left:passed.x-13,top:y-13,width:26,height:26,borderRadius:13}]}>
    <Text style={[s.trailDotText,{color:C.lineStrong}]}>{sign?PARTY_EVENT_PATH_SIGN_COPY[sign].mark:''}</Text></View>);
  }
  lines.push(<TrailLine key={'walked'+fork.day} from={from[0]!} to={at} color={C.good} width={3}/>);
  nodes.push(<View key={'node'+fork.day} accessible accessibilityLabel={gl('Day {day}').replace('{day}',n(fork.day))+', '+gl(node.name)+', '+outcome(fork)}
   style={[s.trailDot,good?s.trailDotGood:s.trailDotBad,{position:'absolute',left:at.x-20,top:y-20,width:40,height:40,borderRadius:20}]}>
   <Text style={[s.trailDotText,{fontSize:16,lineHeight:20}]}>{node.mark}</Text></View>);
  from=[at];top+=MAP.walked;
 });
 if(open){
  const y=top+38,choices=open.options.map(option=>({x:column(option.slot),y}));
  choices.forEach((to,index)=>lines.push(<TrailLine key={'choice'+index} from={from[0]!} to={to} color={C.accent} dash={5}/>));
  nodes.push(<View key="fork" accessibilityRole="radiogroup" style={{position:'absolute',left:0,right:0,top:y-30,flexDirection:'row'}}>
   {open.options.map(option=>{const mine=open.ownSlot===option.slot,sign=PARTY_EVENT_PATH_SIGN_COPY[option.sign];
    return <Pressable key={option.slot} accessibilityRole="radio" accessibilityState={{selected:mine,disabled:busy}} disabled={busy}
     accessibilityLabel={gl(sign.word)+', '+votes(option.votes)} onPress={()=>onPathVote(open.day,option.slot)} style={s.trailCol}>
     <View style={[s.trailChoice,mine&&s.trailChoiceOn]}><Text style={[s.trailChoiceText,mine&&s.trailChoiceTextOn]}>{sign.mark}</Text></View>
     <Text style={[s.optionTitle,mask]}>{gl(sign.word)}</Text>
     <Text style={[mine?s.trailMine:s.meta,mask]}>{mine?gl('Your vote'):votes(option.votes)}</Text>
    </Pressable>;})}</View>);
  nodes.push(<Text key="closes" style={[s.trailNote,mask,{position:'absolute',alignSelf:'center',top:y+82,paddingHorizontal:8}]}>{gl('Closes in')} {clock(open.closesAt)}</Text>);
  from=choices;top+=MAP.fork;
 }else if(waiting){
  nodes.push(<Text key="waiting" style={[s.trailNote,mask,{position:'absolute',alignSelf:'center',top:top+2,paddingHorizontal:8}]}>{gl('The next fork opens tomorrow')}</Text>);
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
 nodes.push(<View key="finale" style={[s.trailFinale,{position:'absolute',left:finale.x-22,top:finale.y-22}]}><Text style={s.trailFinaleText}>♛</Text></View>);
 nodes.push(<Text key="finaleWord" style={[s.trailNote,{position:'absolute',left:0,right:0,top:finale.y+26}]}>{gl('Finale')}</Text>);
 return <View style={s.card}>
  <View style={s.between}><Text style={s.cardTitle}>{gl('Party path')}</Text>
   <View style={s.trailHead}><Text style={s.meta}>{gl('Day {day} of {days}').replace('{day}',n(trail.day)).replace('{days}',n(PARTY_EVENT_PATH_DAYS))}</Text>
    <PartyEventHelpButton s={s} gl={gl} onPress={()=>setGuide(true)}/></View></View>
  <View style={{height:top+MAP.finale}} onLayout={event=>setWidth(event.nativeEvent.layout.width)}>
   {width>0?<>{lines}{nodes}</>:null}
  </View>
  {/* What the walked nodes did, as short chips under the map. */}
  {trail.walked.length?<View style={s.trailChips}>{trail.walked.map(fork=>{const node=PARTY_EVENT_PATH_NODE_COPY[fork.node!],good=node.good&&fork.outcome?.won!==false,fight=!!fork.outcome?.replay;
   const words=<Text style={s.meta}><Text style={[s.trailDotText,{color:good?C.good:C.bad}]}>{node.mark}  </Text>{outcome(fork)}{fight?<Text style={s.trailMine}>{'  '+gl('Watch')+' ▸'}</Text>:null}</Text>;
   return fight?<Pressable key={fork.day} accessibilityRole="button" accessibilityLabel={gl(node.name)+', '+outcome(fork)+', '+gl('Watch the fight')} onPress={()=>setWatching(fork)}
     style={[s.trailChip,s.trailChipFight]}>{words}</Pressable>
    :<View key={fork.day} accessible accessibilityLabel={gl(node.name)+', '+outcome(fork)} style={s.trailChip}>{words}</View>;})}</View>:null}
  <PartyEventFinaleReplay gl={gl} n={n} event={event} visible={!!watching} onClose={()=>setWatching(null)}
   encounter={watching?{replay:watching.outcome?.replay,elite:watching.node==='elite'}:null}/>
  <PartyEventGuide s={s} gl={gl} visible={guide} onClose={()=>setGuide(false)} title={PARTY_EVENT_PATH_GUIDE.title} intro={PARTY_EVENT_PATH_GUIDE.intro}
   rows={PARTY_EVENT_PATH_GUIDE.rows} notes={PARTY_EVENT_PATH_GUIDE.notes}/>
 </View>;
}
