import {Text,View} from 'react-native';
import {ChatMessageRow} from '../components/ChatMessageRow';
import {ChatComposer} from '../components/ChatComposer';
import {SectionHeadingV2} from '../components/GameUiV2';
import {PlayerBadgeReviewProvider} from '../online/PlayerBadgeProvider';
import type {SocialProfileIcon} from '../online/social';
import {useGameTheme} from '../theme/ThemeContext';

/** Fictional players and messages for store screenshots; nothing is read or sent. */
const players:Array<[string,string,string,string|null]>=[
 ['store-mossbeard','Mossbeard','starter:stonebound-explorer','BLM'],
 ['store-elowyn','Elowyn','cosmetic:briarbound:portrait-ranger','BLM'],
 ['store-kaelith','Kaelith','cosmetic:frostbound:portrait-oracle',null],
 ['store-thornwick','Thornwick','cosmetic:frostbound:portrait-warden','BLM'],
 ['store-wren','Wren','starter:hooded-ranger','EMBR'],
 ['store-lyrasol','Lyrasol','starter:dawn-priestess','BLM'],
 ['store-brannoc','Brannoc','cosmetic:amberglass:portrait-vanguard','EMBR'],
];
const icons=new Map<string,SocialProfileIcon>(players.map(([id,,icon])=>[id,{profile_icon_id:icon}]));
const said:Array<[number,string]>=[
 [0,'212 copper ore overnight 😄'],
 [2,'LF healer, Rootbound Vault T3'],
 [5,'@Kaelith I can heal, inviting!'],
 [6,'Hollow Regent down, gg team'],
 [1,'Grats! First clear is the best'],
 [3,'Bloomwardens recruiting, all welcome'],
];
const rows=said.map(([who,body],i)=>{const [id,name,,tag]=players[who];return {id:'store-world-'+i,account_id:id,name,body,tag,createdAt:new Date(Date.UTC(2026,11,8,9,12+i*2)).toISOString()};});

export function WorldChatReview(){
 const C=useGameTheme();
 return <PlayerBadgeReviewProvider icons={icons}><View style={{padding:16,gap:12}}>
  <SectionHeadingV2 domain="social">World chat</SectionHeadingV2>
  <View style={{flexDirection:'row',gap:8}}>{[['Global','English',true],['Global','Español',false]].map(([name,language,active])=><View key={String(language)} style={{paddingHorizontal:14,paddingVertical:8,borderRadius:999,borderWidth:1,borderColor:active?C.selectionLine:C.line,backgroundColor:active?C.selection:C.panel}}><Text style={{color:active?C.text:C.muted,fontWeight:'700'}}>{name} <Text style={{fontWeight:'400',color:C.muted}}>{language}</Text></Text></View>)}</View>
  <View style={{gap:4}}>{rows.map(row=><ChatMessageRow key={row.id} messageId={row.id} accountId={row.account_id} name={row.name} body={row.body} createdAt={row.createdAt} guildTag={row.tag} mentionName="Kaelith" reduceMotion/>)}</View>
  <ChatComposer accessibilityLabel="World chat message" value="" onChangeText={()=>{}} onSend={()=>{}} placeholder="Message world chat"/>
 </View></PlayerBadgeReviewProvider>;
}
