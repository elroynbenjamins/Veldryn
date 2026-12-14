/** Private enrollment panel. Existing social-party invitation/member
 * management remains the sole roster authority. No public requests here. */
import {useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {SectionV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
type Difficulty='standard'|'veteran'|'heroic';
type Request={kind:'status';partyId:string}|{kind:'propose';partyId:string;weekStartMs:number;difficulty:Difficulty}|
 {kind:'accept'|'enroll';partyId:string;weekStartMs:number;revision:number};
export interface PartyEnrollmentHost23{
 readonly accountId:string;
 readonly partyId:string;
 submit(request:Request):Promise<unknown>;
 /** Names and party navigation come from the existing social UI. */
 memberLabel?(accountId:string,characterId:string):string|undefined;
 onOpenParty?():void;
 onEnrolled?():void;
}
type RosterMember={accountId:string;characterId:string;classId:string;accepted:boolean};
type Enrollment={weekStartMs:number;isLeader:boolean;enrolled:boolean;
 proposal:{revision:number;difficulty:Difficulty}|null;roster:RosterMember[]};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const difficulties=['standard','veteran','heroic'] as const;
function decode(raw:unknown,host:PartyEnrollmentHost23):Enrollment|null{
 if(!record(raw)||raw.schema!=='party-event-enrollment-23-review'||raw.reviewOnly!==true||
  raw.partyId!==host.partyId||typeof raw.weekStartMs!=='number'||!Number.isSafeInteger(raw.weekStartMs)||
  raw.weekStartMs<1_000_000_000_000||raw.weekStartMs%86400000!==0||new Date(raw.weekStartMs).getUTCDay()!==1||
  typeof raw.isLeader!=='boolean'||typeof raw.enrolled!=='boolean'||!Array.isArray(raw.roster)||
  raw.roster.length<2||raw.roster.length>4)return null;
 const roster:RosterMember[]=[];
 for(const m of raw.roster){
  if(!record(m)||typeof m.accountId!=='string'||!uuid.test(m.accountId)||
   typeof m.characterId!=='string'||!uuid.test(m.characterId)||
   typeof m.classId!=='string'||!m.classId||m.classId.length>80||typeof m.accepted!=='boolean'||
   roster.some(x=>x.accountId===m.accountId||x.characterId===m.characterId))return null;
  roster.push({accountId:m.accountId,characterId:m.characterId,classId:m.classId,accepted:m.accepted});
 }
 if(!roster.some(m=>m.accountId===host.accountId))return null;
 let proposal:Enrollment['proposal']=null;
 if(raw.proposal!==null){
  const p=raw.proposal;
  if(!record(p)||typeof p.revision!=='number'||!Number.isSafeInteger(p.revision)||p.revision<1||
   !difficulties.includes(p.difficulty as Difficulty))return null;
  proposal={revision:p.revision,difficulty:p.difficulty as Difficulty};
 }
 if(!proposal&&roster.some(m=>m.accepted))return null;
 return {weekStartMs:raw.weekStartMs,isLeader:raw.isLeader,enrolled:raw.enrolled,proposal,roster};
}
const title=(x:string)=>x.toLowerCase().replace(/_/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
const descriptions:Record<Difficulty,string>={
 standard:'90 min required gathering per member',
 veteran:'120 min required gathering per member · stronger finale',
 heroic:'150 min required gathering per member · hardest finale',
};
export function PartyEventEnrollment23({host}:{host:PartyEnrollmentHost23}){
 const C=useGameTheme(),[snapshot,setSnapshot]=useState<Enrollment|null>(null);
 const [pending,setPending]=useState(false),[message,setMessage]=useState('');
 const [difficulty,setDifficulty]=useState<Difficulty>('standard');
 const busy=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const send=async(request:Request)=>{
  if(busy.current)return;busy.current=true;setPending(true);setMessage('');
  try{
   const next=decode(await host.submit(request),host);
   if(!next)throw Error('invalid_enrollment_readback');
   if(!mounted.current)return;
   setSnapshot(next);
   if(next.proposal)setDifficulty(next.proposal.difficulty);
   if(request.kind==='enroll'&&!next.enrolled)throw Error('enrollment_not_confirmed');
   if(next.enrolled)host.onEnrolled?.();
  }catch{if(mounted.current){setSnapshot(null);setMessage('Enrollment status unavailable. Refresh to check your party, the event window and any recorded consent.');}}
  finally{busy.current=false;if(mounted.current)setPending(false);}
 };
 const accepted=snapshot?.roster.filter(m=>m.accepted).length??0;
 const me=snapshot?.roster.find(m=>m.accountId===host.accountId);
 return <SectionV2 title="Party enrollment" domain="social" summary="Private review">
  <Text style={[typography.caption,{color:C.muted}]}>Use your existing social party of 2–4 adventurers. Everyone confirms the selected character, roster and difficulty before the leader starts. Changes require new consent.</Text>
  <View style={s.row}>
   {host.onOpenParty?<GameButton compact tone="secondary" style={s.flex} title="Manage party" disabled={pending} onPress={host.onOpenParty}/>:null}
   <GameButton compact tone="secondary" style={s.flex} title="Refresh party" loading={pending} onPress={()=>send({kind:'status',partyId:host.partyId})}/>
  </View>
  {snapshot?<View style={s.stack}>
   {snapshot.enrolled?<Text style={[typography.bodyStrong,{color:C.good}]}>Enrollment confirmed</Text>:<>
    <Text style={[typography.bodyStrong,{color:C.text}]}>Difficulty</Text>
    {snapshot.isLeader?<><View style={s.row}>{difficulties.map(d=><GameButton key={d} compact tone="secondary" style={s.flex} title={title(d)} selected={difficulty===d} disabled={pending} onPress={()=>setDifficulty(d)}/>)}</View>
     <Text style={[typography.caption,{color:C.muted}]}>{descriptions[difficulty]}</Text>
     <GameButton compact title={snapshot.proposal?'Update proposal':'Propose adventure'} disabled={pending||snapshot.proposal?.difficulty===difficulty} onPress={()=>send({kind:'propose',partyId:host.partyId,weekStartMs:snapshot.weekStartMs,difficulty})}/></>:
     <Text style={[typography.caption,{color:C.muted}]}>{snapshot.proposal?title(snapshot.proposal.difficulty):'Awaiting leader proposal'}</Text>}
   </>}
   <Text style={[typography.bodyStrong,{color:C.text}]}>Party confirmation · {accepted}/{snapshot.roster.length}</Text>
   {snapshot.roster.map(m=><View key={m.accountId} style={[s.row,s.card,{borderColor:C.panelRaised}]}>
    <View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{m.accountId===host.accountId?'You':host.memberLabel?.(m.accountId,m.characterId)??'Party member'}</Text>
     <Text style={[typography.caption,{color:C.muted}]}>{title(m.classId)}</Text></View>
    <Text style={[typography.caption,{color:m.accepted?C.good:C.muted}]}>{m.accepted?'Confirmed':'Waiting'}</Text>
   </View>)}
   {!snapshot.enrolled&&snapshot.proposal?<>
    {!me?.accepted?<GameButton compact title={'Accept '+title(snapshot.proposal.difficulty)} disabled={pending} onPress={()=>send({kind:'accept',partyId:host.partyId,weekStartMs:snapshot.weekStartMs,revision:snapshot.proposal!.revision})}/>:null}
    {snapshot.isLeader?<GameButton compact title="Enroll party" disabled={pending||accepted!==snapshot.roster.length} onPress={()=>send({kind:'enroll',partyId:host.partyId,weekStartMs:snapshot.weekStartMs,revision:snapshot.proposal!.revision})}/>:null}
   </>:null}
  </View>:null}
  {message?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.muted}]}>{message}</Text>:null}
 </SectionV2>;
}
const s=StyleSheet.create({stack:{gap:spacing.sm},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},card:{padding:spacing.sm,borderWidth:1,borderRadius:8}});
