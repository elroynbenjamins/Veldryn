import {useState} from 'react';
import {Text,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {RewardPopup} from '../components/RewardPopup';
import {GameButton} from '../components/GameButton';
import {GameThemeProvider} from '../theme/ThemeContext';
import {GameLanguageProvider} from '../i18n/GameLanguageProvider';
import {isSupportedLanguage} from '../i18n/languages';
import {resolveTheme,type UiThemeId} from '../theme/theme';
import {COLLECTIBLES} from '../content/collectibles';
import {totalXpAtLevel,skillXpForNextLevel} from '../core/progression';
import {masteryPointsForRank} from '../core/profession-mastery-v40';
import type {ActiveActivity,RewardBundle} from '../core/types';
import type {WelcomeBackProgressReport} from '../core/welcome-back-v46';
import type {RewardProgressionMoment} from '../core/reward-game-feel';

type Mode='haul'|'stopped'|'queue';
interface Fixture{reward:RewardBundle;activity:ActiveActivity|null;report:WelcomeBackProgressReport;moments:RewardProgressionMoment[]}

const now=Date.now();
const mining:ActiveActivity={kind:'mining',targetId:'COPPER_VEIN',startedAtMs:now-22320000,lastClaimAtMs:now} as ActiveActivity;
const hunt:ActiveActivity={kind:'combat',targetId:'ROADSIDE_BOAR',startedAtMs:now-29100000,lastClaimAtMs:now} as ActiveActivity;
const woodcutting:ActiveActivity={kind:'woodcutting',targetId:'GREENWOOD_TREE',startedAtMs:now,lastClaimAtMs:now} as ActiveActivity;
const emptyReport=(extra:Partial<WelcomeBackProgressReport>):WelcomeBackProgressReport=>({elapsedSeconds:0,activityName:'',actions:0,xp:0,gold:0,items:[],skillChanges:[],masteryChanges:[],goalChanges:[],weeklyOrderChanges:[],rareDiscoveries:[],milestones:[],overflowed:false,...extra});
const skill=(skillId:string,beforeLevel:number,afterLevel:number,beforeShare:number,afterShare:number)=>{const before=totalXpAtLevel(beforeLevel)+skillXpForNextLevel(beforeLevel)*beforeShare,after=totalXpAtLevel(afterLevel)+skillXpForNextLevel(afterLevel)*afterShare;return {skillId,beforeLevel,afterLevel,xpGained:Math.round(after-before),beforeXp:Math.round(before),afterXp:Math.round(after)};};
const mastery=(actionId:string,beforeRank:number,afterRank:number,afterShare:number)=>{const before=masteryPointsForRank(beforeRank)+2,after=masteryPointsForRank(afterRank)+Math.round((masteryPointsForRank(afterRank+1)-masteryPointsForRank(afterRank))*afterShare);return {actionId,beforeRank,afterRank,pointsGained:after-before,beforePoints:before,afterPoints:after};};

/** Sample away sessions for visual review only; nothing is saved or sent. */
function fixture(mode:Mode):Fixture{
 const pet=COLLECTIBLES[0];
 if(mode==='stopped')return {
  activity:hunt,
  reward:{xp:9820,gold:1305,kills:64,elapsedSeconds:7800,foodConsumed:12,endHp:38,stoppedReason:'Out of food. Your hero retreated safely.',items:[{itemId:'COPPER_ORE',quantity:18},{itemId:'OATHSTONE_ORE',quantity:6}]},
  report:emptyReport({skillChanges:[skill('mining',21,21,0.2,0.81)],weeklyOrderChanges:[{orderId:'pelts',title:'Pelts for the tannery',beforeProgress:22,afterProgress:40,target:40,completed:true}]}),
  moments:[{kind:'mastery_rank',id:'ROADSIDE_BOAR',label:'Roadside Boar Mastery',beforeLevel:1,afterLevel:2,unlocks:['+3% drops']}],
 };
 if(mode==='queue')return {
  activity:null,
  reward:{xp:24600,gold:880,kills:301,elapsedSeconds:28800,items:[{itemId:'COPPER_ORE',quantity:212},{itemId:'GREENWOOD_LOG',quantity:96},{itemId:'BOAR_HIDE',quantity:31},{itemId:'EQ2_MOSS_RAT_PELT',quantity:8}],
   activityResults:[
    {activity:mining,goalReached:true,reward:{xp:14200,gold:0,kills:220,elapsedSeconds:14400,items:[{itemId:'COPPER_ORE',quantity:212}]}},
    {activity:hunt,goalReached:false,reward:{xp:6400,gold:880,kills:41,elapsedSeconds:9000,foodConsumed:8,items:[{itemId:'BOAR_HIDE',quantity:31},{itemId:'EQ2_MOSS_RAT_PELT',quantity:8}]}},
    {activity:woodcutting,goalReached:false,reward:{xp:4000,gold:0,kills:40,elapsedSeconds:5400,items:[{itemId:'GREENWOOD_LOG',quantity:96}]}},
   ],
   continuingActivity:{kind:'woodcutting',targetId:'GREENWOOD_TREE',queueGoalsCompleted:false},
   pendingQueue:[{kind:'gathering',targetId:'IRONWOOD_TREE'}],
  },
  report:emptyReport({skillChanges:[skill('mining',14,15,0.7,0.38),skill('woodcutting',9,9,0.1,0.64)],masteryChanges:[mastery('COPPER_VEIN',3,3,0.71)]}),
  moments:[{kind:'skill_level',id:'mining',skillId:'mining',label:'Mining',beforeLevel:14,afterLevel:15,unlocks:['Aster-Iron Vein','Bronze pickaxe','Oathstone seam']}],
 };
 return {
  activity:mining,
  reward:{xp:18400,gold:2140,kills:441,elapsedSeconds:22320,items:[{itemId:'COPPER_ORE',quantity:312},{itemId:'OATHSTONE_ORE',quantity:88},{itemId:'ASTER_IRON_ORE',quantity:41},{itemId:'TEMPERING_CORE',quantity:3},{itemId:'REGIONAL_CATALYST',quantity:1},{itemId:'CROWNWOOD_LOG',quantity:12},{itemId:'CINDERWOOD_LOG',quantity:9},{itemId:'OATHSTONE_INGOT',quantity:4},{itemId:'REINFORCED_FITTING',quantity:2},{itemId:'BLACKGLASS_INGOT',quantity:1},{itemId:'TEMPERING_DUST',quantity:27},{itemId:'ASTERFALL_MINERAL_ESSENCE',quantity:5},{itemId:'IRONWOOD_LOG',quantity:7}].filter(row=>row.quantity>0),
   petDrops:pet?[{petId:pet.id,name:pet.name,sourceId:'COPPER_VEIN'}]:[]} as RewardBundle,
  report:emptyReport({skillChanges:[skill('mining',14,15,0.7,0.38)],masteryChanges:[mastery('COPPER_VEIN',3,3,0.71)]}),
  moments:[{kind:'skill_level',id:'mining',skillId:'mining',label:'Mining',beforeLevel:14,afterLevel:15,unlocks:['Aster-Iron Vein','Bronze pickaxe']}],
 };
}

export default function WelcomeBackReview(){return <SafeAreaProvider><WelcomeBackReviewContent/></SafeAreaProvider>;}
function WelcomeBackReviewContent(){
 const query=typeof window==='undefined'?new URLSearchParams():new URLSearchParams(window.location.search);
 const theme:UiThemeId=(['obsidian','onyx','ember','ivory'] as const).find(id=>id===query.get('theme'))??'onyx',language=query.get('language')??query.get('lang'),C=resolveTheme(theme);
 const initial=(['haul','stopped','queue'] as const).find(mode=>mode===query.get('mode'))??'haul';
 const [mode,setMode]=useState<Mode>(initial),[open,setOpen]=useState(true),data=fixture(mode);
 return <GameThemeProvider themeId={theme}><GameLanguageProvider language={isSupportedLanguage(language)?language:'en'}>
  <View style={{flex:1,backgroundColor:C.bg,padding:12,gap:8}}>
   <Text style={{color:C.muted,fontSize:11}}>WELCOME-BACK PREVIEW · SAMPLE DATA · NOTHING IS SAVED</Text>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{(['haul','stopped','queue'] as const).map(name=><GameButton key={name} compact tone={name===mode?'primary':'secondary'} title={name} onPress={()=>{setMode(name);setOpen(true);}}/>)}</View>
  </View>
  <RewardPopup reward={open?data.reward:null} activity={data.activity} classId="IRONWARDEN" welcomeBack welcomeReport={data.report} progressionMoments={data.moments} reduceMotion={query.get('motion')==='off'} numberMode="abbreviated" onClose={()=>setOpen(false)} onInventory={()=>setOpen(false)} onSkill={()=>setOpen(false)} onCollections={()=>setOpen(false)} onCompanions={()=>setOpen(false)}/>
 </GameLanguageProvider></GameThemeProvider>;
}
