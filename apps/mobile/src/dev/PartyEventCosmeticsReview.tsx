/** Party Sigil cosmetics on the real profile scene. Memory only: no account, grant or purchase. */
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import {PublicProfileScene} from '../components/PublicProfileScene';
import {GuildTaggedPlayerName} from '../components/GuildTaggedPlayerName';
import {useGameTheme} from '../theme/ThemeContext';
import {typography} from '../theme/theme';
import {PARTY_EVENT_NAME_STYLES,type PartyEventNameStyle} from '../content/party-event-name-styles';
import type {PlayerNameStylePreference} from '../core/player-name-style';
import type {PublicPlayerProfileV43} from '../online/profile-extension-v43';

const preference=(style:PartyEventNameStyle):PlayerNameStylePreference=>style.mode==='solid'
 ?{mode:'solid',solidColor:style.colors[0],animation:style.animation}:{mode:'gradient',gradientColors:[...style.colors],animation:style.animation};
const style=(id:string)=>preference(PARTY_EVENT_NAME_STYLES.find(row=>row.id===id)!);
const profile=(name:string,classId:string,title:string,borderId:string,backgroundId:string,petId:string,styleId:string,champion:boolean):PublicPlayerProfileV43=>({
 accountId:'party-cosmetic-review-'+classId,displayName:name,visibility:'public',character:{id:'party-cosmetic-hero-'+classId,name,classId,level:44,bodyPresentation:'female',profileIconId:'class:'+classId},
 title,backgroundId,borderId,petId,nameStyle:style(styleId),playerBadges:champion?{staff:null,supporter:false,validUntilMs:0,extras:['event_champion'],featured:['event_champion'],equippedBadgeId:'event_champion'}:undefined,
 guild:{tag:'QA'},combatPower:9120,bio:'',achievementShowcaseIds:[],collectionShowcase:[],recordShowcaseIds:[],masteryShowcaseActionIds:[],revision:0});
const SETS=[
 {label:'The Broken Caravan set: Caravan Lantern Frame, Broken Caravan Road, Lantern Pack Mule',
  profile:profile('Aster Nightfall','IRONWARDEN','Finale Champion','party:broken-caravan:lantern-frame','party:broken-caravan:road','PARTY_PET_CARAVAN_001','party:name:lantern_gold',true)},
 {label:'The Nightfall Hunt set: Moonfang Frame, Nightfall Hunting Grounds, Moonfang Pup',
  profile:profile('Mirelle Dusk','WAYFINDER','Finale Vanguard','party:nightfall-hunt:moonfang-frame','party:nightfall-hunt:hunting-grounds','PARTY_PET_NIGHTFALL_001','party:name:finale_radiance',false)},
];

export default function PartyEventCosmeticsReview(){
 const C=useGameTheme();
 return <ScrollView style={{backgroundColor:C.bg}} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  {SETS.map(set=><View key={set.label} style={s.block}>
   <Text style={[typography.caption,{color:C.muted}]}>{set.label}</Text>
   <PublicProfileScene cosmeticsActive profile={set.profile} height={205} showGuild/>
  </View>)}
  <View style={[s.block,s.card,{backgroundColor:C.panel,borderColor:C.line}]}>
   <Text style={[typography.caption,{color:C.muted}]}>Name colours and the gradient, as other players see them</Text>
   {PARTY_EVENT_NAME_STYLES.map(row=><View key={row.id} style={s.nameRow}>
    <GuildTaggedPlayerName accountId="party-cosmetic-review-name" name="Aster Nightfall" nameStyle={preference(row)} style={[typography.title,{color:C.text}]}/>
    <Text style={[typography.caption,{color:C.muted}]}>{row.name}</Text></View>)}
  </View>
 </ScrollView>;
}
const s=StyleSheet.create({content:{padding:12,gap:16,paddingBottom:32},block:{gap:6},card:{borderWidth:1,borderRadius:10,padding:12},nameRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',minHeight:36}});
