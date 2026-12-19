import type {ChronicleMetric,ChronicleMetricKey,ChronicleView} from './remembrance-view';
import {CHRONICLE_DURATION_KEYS} from './remembrance-view';
import type {RemembranceTextKey} from '../i18n/remembrance';

export type StoryChapterId='opening'|'attendance'|'time'|'combat'|'gathering'|'craft'|'exploration'|'collection'|'closing';
export type StoryChapter={id:StoryChapterId;title:RemembranceTextKey;subtitle:RemembranceTextKey;featured?:ChronicleMetric;supporting:readonly ChronicleMetric[];ranked?:readonly ChronicleMetric[];topActivity?:ChronicleMetric};
type Ready=Extract<ChronicleView,{status:'ready'}>;
const durationKeys=new Set<ChronicleMetricKey>(CHRONICLE_DURATION_KEYS);
export const storyMetricDate=(value:number,language:string)=>new Date(value).toLocaleDateString(language,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
export function storyMetricValue(metric:ChronicleMetric,language:string){
 if(metric.key==='estimatedOnlineSeconds'||metric.key==='activitySeconds'||durationKeys.has(metric.key)){
  const hours=Math.floor(metric.value/3600),minutes=Math.floor((metric.value%3600)/60);
  return hours===0&&minutes===0?metric.value.toLocaleString(language)+'s':hours.toLocaleString(language)+'h '+minutes.toLocaleString(language)+'m';
 }
 return metric.value.toLocaleString(language);
}
/** Only frozen verified metrics. No player rankings, derived lifetime totals,
 * invented zeroes, or guesses for missing activity. Stable narrative order,
 * sparse accounts skip empty chapters; exact statistics remain in the archive. */
export function buildRemembranceStory(view:Ready):StoryChapter[]{
 const byKey=new Map(view.metrics.filter(m=>m.key!=='activeDays'&&Number.isSafeInteger(m.value)&&m.value>=0).map(m=>[m.key,m]));
 const positive=(keys:readonly ChronicleMetricKey[])=>keys.flatMap(key=>{const m=byKey.get(key);return m&&m.value>0?[m]:[];});
 const result:StoryChapter[]=[{id:'opening',title:'storyOpening',subtitle:'storyOpeningCopy',supporting:[]}];
 const add=(id:StoryChapterId,title:RemembranceTextKey,subtitle:RemembranceTextKey,keys:readonly ChronicleMetricKey[])=>{
  const [featured,...supporting]=positive(keys);
  if(featured)result.push({id,title,subtitle,featured,supporting:supporting.slice(0,3)});
 };
 add('attendance','storyAttendance','storyAttendanceCopy',['recordedActiveDays','longestActiveStreak']);
 const durations=positive(CHRONICLE_DURATION_KEYS).sort((a,b)=>b.value-a.value||a.key.localeCompare(b.key));
 // Only compare like-for-like coverage. A tie is displayed as a list, never
 // arbitrarily called a favourite. Do not rank unlike time windows.
 const comparable=durations.length>0&&durations.every(m=>m.trackedSinceMs===durations[0].trackedSinceMs&&m.coverage===durations[0].coverage);
 const ranked=comparable?durations.slice(0,3):[];
 const topActivity=comparable&&durations.length>0&&(durations.length===1||durations[0].value>durations[1].value)?durations[0]:undefined;
 const time=positive(['activitySeconds','estimatedOnlineSeconds'])[0];
 const timeFeature=time??topActivity??positive(CHRONICLE_DURATION_KEYS)[0];
 if(timeFeature)result.push({id:'time',title:'storyTime',subtitle:'storyTimeCopy',featured:timeFeature,supporting:comparable?[]:positive(CHRONICLE_DURATION_KEYS).filter(m=>m.key!==timeFeature.key).slice(0,3),ranked,topActivity});
 add('combat','storyCombat','storyCombatCopy',['monstersDefeated','dungeonCompletions','uniqueBossesDefeated','highestCombatLevel','foodEaten','uniqueMonstersUnlocked']);
 add('gathering','storyGathering','storyGatheringCopy',['oreMined','woodCollected','fishCaught','herbsGathered']);
 add('craft','storyCraft','storyCraftCopy',['craftingActions','itemsCrafted','professionActions','highestSkillLevel','totalSkillLevels']);
 add('exploration','storyExploration','storyExplorationCopy',['scoutingClaims','explorationRoutesCompleted','explorationSurveysCompleted','companionMissionsCompleted','companionTrainingCompleted']);
 add('collection','storyCollection','storyCollectionCopy',['companionsOwned','petsOwned','charactersOwned','charactersCreated']);
 // Keep the finale a compact, private keepsake from distinct chapters. The
 // first four populated highlights follow narrative order, never a global rank.
 const summary=result.flatMap(chapter=>chapter.featured?[chapter.featured]:[]).slice(0,4);
 result.push({id:'closing',title:'storyClosing',subtitle:'storyClosingCopy',supporting:summary});
 return result;
}
