/** Private 2.0 social review. All data below are typed, local examples.
 * No membership, invitations, donations, votes, chat or claims are submitted. */
import {useState} from 'react';
import {ScrollView,Text,View,StyleSheet,Pressable} from 'react-native';
import {GuildBoardHero} from './GuildBoardHero';
import {SectionV2,TabsV2,StatStripV2,DisclosureV2} from './GameUiV2';
import {GuildMemberRosterPanel} from './GuildMemberRosterPanel';
import {GameButton} from './GameButton';
import {projectProgressPercent,formatGuildRole,type GuildProjectView,type GuildMemberRow} from '../core/guild-projects-v18';
import {contractProgressRatio,partyOpenSpots,type PersistentPartySummary,type PartyContractView} from '../core/party-social';
import {GUILD_JOIN_LEVEL,PARTY_UNLOCK_LEVEL} from '../core/feature-unlocks';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
type Mode='guild'|'party';
type Tab='overview'|'projects'|'members'|'recruitment'|'contracts';
const members:GuildMemberRow[]=[
 {accountId:'fixture-g1',displayName:'Elowen',role:'leader',contributionThisWeek:1200,onlineState:'online',joinedAt:'2026-11-01T00:00:00Z'},
 {accountId:'fixture-g2',displayName:'Brann',role:'officer',contributionThisWeek:800,onlineState:'recent',joinedAt:'2026-11-01T00:00:00Z'},
 {accountId:'fixture-g3',displayName:'Mira',role:'member',contributionThisWeek:500,onlineState:'offline',joinedAt:'2026-11-02T00:00:00Z'}
];
const project:GuildProjectView={id:'fixture-project',name:'Weekly campaign example',description:'Shared effort from eligible activities.',kind:'weekly_campaign',focus:'mixed',status:'active',slotIndex:1,targetPoints:10000,completionPoints:6400,combatPoints:3200,skillingPoints:3200,meaningfulContributors:3,minimumMeaningfulContributors:2,personalPoints:500,personalRewardThreshold:200,dailyPoints:200,dailyCap:1000,members:[],resourceGoals:[],canClaimCompletionReward:false,completionRewardClaimed:false};
const party:PersistentPartySummary={id:'fixture-party',shortName:'STW',focus:'mixed',maxMembers:4,language:'en',activityLevel:'active',members:[
 {accountId:'fixture-p1',characterId:'fixture-c1',characterName:'Elowen',socialName:'Elowen',className:'Ironwarden',role:'tank',isLeader:true},
 {accountId:'fixture-p2',characterId:'fixture-c2',characterName:'Brann',socialName:'Brann',className:'Ravager',role:'damage',isLeader:false},
 {accountId:'fixture-p3',characterId:'fixture-c3',characterName:'Mira',socialName:'Mira',className:'Dawnkeeper',role:'support',isLeader:false}
]};
const contract:PartyContractView={id:'fixture-contract',name:'Weekly contract example',totalPoints:320,targetPoints:500,personalPoints:80,minimumPersonalPoints:40,category:'mixed',status:'active',rewards:[]};
const fmt=(n:number)=>n.toLocaleString('en-US');
function Progress({label,current,target,ratio}:{label:string;current:number;target:number;ratio:number}){
 const C=useGameTheme(),percent=Math.round(Math.max(0,ratio)*100);
 return <View style={s.details}><View style={s.row}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{label}</Text><Text style={[typography.bodyStrong,{color:gameplayAccentV2(C,'social'),fontVariant:['tabular-nums']}]}>{percent}%</Text></View><View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:Math.min(100,percent)}} style={[s.track,{backgroundColor:C.panelRaised}]}><View style={{width:Math.min(100,percent)+'%' as `${number}%`,height:'100%',backgroundColor:gameplayAccentV2(C,'social')}}/></View><Text style={[typography.caption,{color:C.muted}]}>{fmt(current)} / {fmt(target)} points</Text></View>;
}
export function SocialHubV2Review({mode,onClose,onOpenPartyEvents}:{mode:Mode;onClose:()=>void;onOpenPartyEvents:()=>void}){
 const C=useGameTheme(),[tab,setTab]=useState<Tab>('overview'),[expanded,setExpanded]=useState(false),[joined,setJoined]=useState(true),[recruit,setRecruit]=useState<'groups'|'players'>('groups');
 const isGuild=mode==='guild',accent=gameplayAccentV2(C,'social');
 const tabs:readonly {id:Tab;label:string}[]=[{id:'overview',label:'Overview'},...(isGuild?[{id:'projects' as const,label:'Projects'}]:[{id:'contracts' as const,label:'Contracts'}]),{id:'members',label:'Members'},{id:'recruitment',label:'Recruitment'}];
 const jump=(t:Tab)=>{setTab(t);setExpanded(false)};
 const row=(label:string,detail:string,onPress?:()=>void)=><Pressable key={label} disabled={!onPress} accessibilityRole={onPress?'button':undefined} onPress={onPress} style={[s.entry,{borderColor:C.line}]}><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{label}</Text><Text style={[typography.caption,{color:C.muted}]}>{detail}</Text></View>{onPress?<Text style={{color:accent}}>›</Text>:null}</Pressable>;
 return <ScrollView contentContainerStyle={s.root}>
  {isGuild?<GuildBoardHero compact title={joined?'Stormwatch':'Guilds'} subtitle={joined?'Example guild · level 8':'Discover or create a guild'} onBack={onClose} backLabel="Back to World social"/>:<View style={s.row}><GameButton compact tone="secondary" title="Back" onPress={onClose}/><Text accessibilityRole="header" style={[typography.hero,s.flex,{color:accent}]}>{joined?'Party · STW':'Parties'}</Text></View>}
  <Text style={[typography.caption,{color:C.muted}]}>Private fixture · not your guild, party or actual progress.</Text>
  <View style={s.row}><Text style={[typography.caption,s.flex,{color:C.muted}]}>Review membership state</Text><GameButton compact tone="secondary" title={joined?'Member':'Not joined'} onPress={()=>{setJoined(v=>!v);jump('overview')}}/></View>
  {!joined?<SectionV2 title={isGuild?'Find a guild':'Find a party'} domain="social"><Text style={[typography.body,{color:C.text}]}>Existing unlock reference: level {isGuild?GUILD_JOIN_LEVEL:PARTY_UNLOCK_LEVEL}. Account access is unverified.</Text>{row('Recruitment','Browse groups or players',()=>jump('recruitment'))}</SectionV2>:null}
  {joined?<TabsV2<Tab> domain="social" active={tab} onChange={jump} options={tabs}/>:tab==='recruitment'?<GameButton compact tone="secondary" title="Back to overview" onPress={()=>jump('overview')}/>:null}
  {joined&&tab==='overview'?<>
   <StatStripV2 domain="social" items={isGuild?[{label:'Example members',value:members.length+'/20'},{label:'Role',value:formatGuildRole('member')}]:[{label:'Example members',value:party.members.length+'/'+party.maxMembers},{label:'Open spots',value:String(partyOpenSpots(party))}]}/>
   <SectionV2 title="Current priority" domain="social">{isGuild?<Progress label={project.name} current={project.completionPoints} target={project.targetPoints} ratio={projectProgressPercent(project)/100}/>:<Progress label={contract.name} current={contract.totalPoints} target={contract.targetPoints} ratio={contractProgressRatio(contract)}/>}
   {row(isGuild?'Guild projects':'Party contracts','View progress and personal contribution',()=>jump(isGuild?'projects':'contracts'))}</SectionV2>
   <SectionV2 title="More" domain="social">{row('Members','Roles and identities',()=>jump('members'))}{row('Recruitment','Find compatible players',()=>jump('recruitment'))}{isGuild?<>{row('Hall & construction','Existing hall integration pending')}{row('Raid Gate','Existing raid integration pending')}{row('Guild shop','Existing token shop integration pending')}{row('Guild quests & seasonal projects','Existing guild activities integration pending')}</>:row('Party events','Open the existing World event review',onOpenPartyEvents)}</SectionV2>
  </>:joined&&tab==='projects'?<SectionV2 title="Guild projects" domain="social"><Progress label={project.name} current={project.completionPoints} target={project.targetPoints} ratio={projectProgressPercent(project)/100}/><DisclosureV2 title="Personal contribution" summary="Fixture only" expanded={expanded} onToggle={()=>setExpanded(v=>!v)}><Progress label="Your example effort" current={project.personalPoints} target={project.personalRewardThreshold} ratio={project.personalPoints/project.personalRewardThreshold}/></DisclosureV2><Text style={[typography.caption,{color:C.muted}]}>Weekly board, votes, project caps and reward rights require the server ledger. No daily cap or claim eligibility inferred.</Text></SectionV2>:joined&&tab==='contracts'?<SectionV2 title="Party contracts" domain="social"><Progress label={contract.name} current={contract.totalPoints} target={contract.targetPoints} ratio={contractProgressRatio(contract)}/><Text style={[typography.caption,{color:C.muted}]}>Contribution and reward settlement are server-owned. No claim action in this review.</Text></SectionV2>:joined&&tab==='members'?<SectionV2 title={isGuild?'Guild roster':'Party formation'} domain="social">{isGuild?<GuildMemberRosterPanel members={members}/>:party.members.map(m=>row(m.socialName??m.characterName,(m.isLeader?'Leader · ':'')+m.className+' · '+m.role))}{!isGuild&&partyOpenSpots(party)>0?row('Open slot','Invite or recruit through authenticated party service'):null}</SectionV2>:tab==='recruitment'?<SectionV2 title="Recruitment" domain="social"><TabsV2<'groups'|'players'> domain="social" active={recruit} onChange={setRecruit} options={[{id:'groups',label:isGuild?'Guilds':'Parties'},{id:'players',label:'Players'}]}/><Text style={[typography.body,{color:C.text}]}>{recruit==='groups'?'Browse groups by playstyle, focus and requirements.':'Find players by activity preferences, language and roles.'}</Text><Text style={[typography.caption,{color:C.muted}]}>No authenticated recruitment feed. No fake listings, invite or application actions.</Text></SectionV2>:null}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},details:{gap:spacing.xs},entry:{minHeight:touchTargetMin,paddingVertical:spacing.sm,borderBottomWidth:1,flexDirection:'row',alignItems:'center',gap:spacing.sm},track:{height:8,borderRadius:4,overflow:'hidden'}});
