import {STANDARD_REWORK_FRAME_REVIEW,standardReworkFrameReview,standardReworkSceneReview} from './standard-rework-frame-art';
import {standardReworkEffectReview} from './standard-rework-effect-review';
import {standardReworkMotionReview} from './standard-rework-motion-review';
import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {PublicProfileScene} from '../components/PublicProfileScene';
import {useCosmeticScrollVisibility} from '../components/ProfileCosmeticMotion';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {GameThemeProvider,useGameTheme} from '../theme/ThemeContext';
import type {UiThemeId} from '../theme/theme';
import type {PublicPlayerProfileV43} from '../online/profile-extension-v43';
import {cosmeticArtByBorder,cosmeticArtByEffect} from '../theme/profile-cosmetic-render-art';
import {PROFILE_COSMETIC_RUNTIME,profileCosmeticRuntimeByBorder,profileCosmeticRuntimeByEffect} from '../theme/profile-cosmetic-runtime-v1';
import {PROFILE_COSMETIC_PORTRAITS,profileCosmeticPortraits} from '../core/profile-cosmetic-icons';
import {PREMIUM_PROFILE_COSMETICS,type PremiumProfileCosmetic} from '../core/profile-premium-cosmetics';
import {WAVE2_SETS} from '../core/profile-cosmetic-wave2';

const TIERS=['Standard','Premium','Event'] as const;
type ReviewSet={key:string;label:string;tier:'Standard'|'Premium'|'Event';borderId:string;effectId:string};
const SETS:readonly ReviewSet[]=[
 ...PROFILE_COSMETIC_RUNTIME.map(row=>({key:row.motionProfile,label:row.collection,tier:PREMIUM_PROFILE_COSMETICS.some(p=>p.borderId===row.borderId)?'Premium' as const:'Standard' as const,borderId:row.borderId,effectId:row.effectId})),
 ...STANDARD_REWORK_FRAME_REVIEW.map(row=>({key:row.setKey,label:row.setName+' (motion review)',tier:'Standard' as const,borderId:row.borderId,effectId:row.effectId})),
 ...WAVE2_SETS.map(row=>({key:row.id,label:row.name,tier:'Standard' as const,borderId:row.borderId,effectId:row.effectId})),
 {key:'aurora-bellframe',label:'Frostfall Aurora Bellframe',tier:'Event' as const,borderId:'frame_frostfall_aurora_bellframe',effectId:''},
].sort((a,b)=>TIERS.indexOf(a.tier)-TIERS.indexOf(b.tier));
const fixture:PublicPlayerProfileV43={accountId:'cosmetic-review-local',displayName:'Aster Nightfall',visibility:'public',character:{id:'cosmetic-review-hero',name:'Aster Nightfall',classId:'IRONWARDEN',level:38,bodyPresentation:'female',profileIconId:'class:IRONWARDEN'},title:'Veil Watcher',backgroundId:'bg_forest_sanctum',petId:'EVT_PET_013',guild:{tag:'QA'},combatPower:6992,bio:'',achievementShowcaseIds:[],collectionShowcase:[],recordShowcaseIds:[],masteryShowcaseActionIds:[],revision:0};
const param=(key:string)=>typeof window==='undefined'?null:new URLSearchParams(window.location.search).get(key);
const initialSet=()=>SETS.find(row=>row.key===param('set'))??SETS[0];
function Preview({theme,setTheme}:{theme:UiThemeId;setTheme:(id:UiThemeId)=>void}){
 const C=useGameTheme(),{width}=useWindowDimensions();
 const cosmeticViewport=useCosmeticScrollVisibility();
 const [set,setSet]=useState(initialSet);
 const [reduce,setReduce]=useState(false),[active,setActive]=useState(true),[pet,setPet]=useState(true),[guild,setGuild]=useState(true),[longName,setLongName]=useState(false),[size,setSize]=useState(Number(param('size'))||340);
 const candidateScene=standardReworkSceneReview(set.borderId);
 const candidateMotion=standardReworkMotionReview(set.borderId);
 const candidateEffect=standardReworkEffectReview(set.effectId);
 const premiumFor=(row:ReviewSet)=>PREMIUM_PROFILE_COSMETICS.find(item=>item.borderId===row.borderId)??null;
 const [icon,setIcon]=useState(profileCosmeticPortraits(initialSet().key)[0]?.id??fixture.character.profileIconId),[premium,setPremium]=useState<PremiumProfileCosmetic|null>(()=>premiumFor(initialSet())),[badge,setBadge]=useState(true);
 const selectSet=(row:ReviewSet)=>{setSet(row);setPremium(premiumFor(row));setIcon(profileCosmeticPortraits(row.key)[0]?.id??fixture.character.profileIconId);};
 const btn=(key:string,label:string,selected:boolean,action:()=>void)=><Pressable key={key} accessibilityRole="button" accessibilityState={{selected}} onPress={action} style={[s.button,{backgroundColor:selected?C.selection:C.panel,borderColor:selected?C.selectionLine:C.line}]}><Text style={{color:C.text,fontSize:12,fontWeight:'700'}}>{label}</Text></Pressable>;
 const heading=(label:string)=><Text style={{color:C.text,fontSize:14,fontWeight:'800'}}>{label}</Text>;
 const profile:PublicPlayerProfileV43={...fixture,...(set.tier==='Event'?{borderId:set.borderId}:{}),character:{...fixture.character,name:longName?'AsterNightfallLongName':fixture.character.name,profileIconId:icon,bodyPresentation:PROFILE_COSMETIC_PORTRAITS.find(row=>row.id===icon)?.presentation??fixture.character.bodyPresentation},backgroundId:premium?.backgroundId??fixture.backgroundId,petId:pet?fixture.petId:null,playerBadges:premium&&badge?{staff:null,supporter:false,validUntilMs:0,extras:[premium.badgeId],featured:[premium.badgeId],equippedBadgeId:premium.badgeId}:undefined};
 return <SafeAreaView style={[s.root,{backgroundColor:C.bg}]}><ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} onLayout={cosmeticViewport.onViewportLayout} onScroll={cosmeticViewport.onScroll} scrollEventThrottle={64} contentContainerStyle={s.content}>
 {heading('PROFILE COSMETICS · '+set.tier.toUpperCase()+' · '+set.label)}
 <Text style={{color:C.muted}}>Local review only. No account writes, grants, purchases or publication.</Text>
 {candidateScene?<Text style={{color:C.muted}}>{candidateScene.fullResolution?(candidateEffect?'Approved HD scene, frame and illustrated particles with static fallback. Frame glow, portrait and ownership certification pending.':'Approved HD scene and frame; procedural motion preview only. Final particle art, portraits and ownership integration pending.'):'Thumbnail-only scene preview; full-resolution background, portraits and effects pending.'}</Text>:null}
 <View onLayout={cosmeticViewport.onSceneLayout} style={{width:Math.min(size,Math.max(0,width-24)),alignSelf:'center'}}>
 <PublicProfileScene cosmeticsActive={cosmeticViewport.visible} profile={profile} height={size===260?174:size===480?270:205} showGuild={guild} reduceMotion={reduce} reviewCosmetics={set.tier==='Event'?undefined:{backgroundSources:candidateScene?.sources,borderSource:standardReworkFrameReview(set.borderId),reviewFrameId:set.borderId,borderArt:cosmeticArtByBorder.get(set.borderId),effectArt:candidateEffect??cosmeticArtByEffect.get(set.effectId),borderRuntime:candidateMotion??profileCosmeticRuntimeByBorder.get(set.borderId),effectRuntime:candidateMotion??profileCosmeticRuntimeByEffect.get(set.effectId),active,surroundColor:C.bg}}/>
 </View>
 {TIERS.map(tier=><View key={tier} style={s.section}>{heading(tier==='Event'?'Event frames':tier+' animated sets')}<View style={s.row}>{SETS.filter(row=>row.tier===tier).map(row=>btn(row.key,row.label,set.key===row.key,()=>selectSet(row)))}</View></View>)}
 {heading('Profile icon')}
 <View style={s.row}>{btn('class-icon','Class default',icon===fixture.character.profileIconId,()=>setIcon(fixture.character.profileIconId))}{PROFILE_COSMETIC_PORTRAITS.map(a=>btn(a.id,a.name,icon===a.id,()=>setIcon(a.id)))}</View>
 {heading('Review controls')}
 <View style={s.row}>{btn('motion',reduce?'Reduced motion on':'Reduced motion off',reduce,()=>setReduce(v=>!v))}{btn('active',active?'Animation active':'Animation paused',active,()=>setActive(v=>!v))}{btn('pet',pet?'Pet on':'Pet off',pet,()=>setPet(v=>!v))}{btn('guild',guild?'Guild on':'Guild off',guild,()=>setGuild(v=>!v))}{btn('name','Long name',longName,()=>setLongName(v=>!v))}{premium?btn('badge',badge?'Badge on':'Badge off',badge,()=>setBadge(v=>!v)):null}</View>
 <View style={s.row}>{([260,340,480] as const).map(v=>btn('size'+v,v+' dp',v===size,()=>setSize(v)))}</View>
 <View style={s.row}>{(['obsidian','ember','ivory'] as const).map(id=>btn(id,id,id===theme,()=>setTheme(id)))}</View>
 </ScrollView></SafeAreaView>
}
export default function ProfileCosmeticsReview(){
 const [theme,setTheme]=useState<UiThemeId>('obsidian');
 return <SafeAreaProvider><GameThemeProvider themeId={theme}><GameLanguageProvider language="en"><Preview theme={theme} setTheme={setTheme}/></GameLanguageProvider></GameThemeProvider></SafeAreaProvider>;
}
const s=StyleSheet.create({root:{flex:1},content:{padding:12,gap:12,paddingBottom:32},section:{gap:8},row:{flexDirection:'row',flexWrap:'wrap',gap:6},button:{minHeight:44,borderWidth:1,borderRadius:6,paddingHorizontal:10,justifyContent:'center'}});
