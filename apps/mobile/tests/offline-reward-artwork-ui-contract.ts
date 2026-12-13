export {};
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');

const timeline=read('src/components/ActivityQueueResults.tsx');
const popup=read('src/components/RewardPopup.tsx');
const artwork=read('src/components/RewardEventArtwork.tsx');
const summary=read('src/components/WelcomeBackSummary.tsx');

ok(timeline.includes("import {MonsterPortraitFrame} from './MonsterPortraitFrame'"),'Activity timeline must have access to monster portraits');
ok(timeline.includes("monster=combat?MONSTERS.find(entry=>entry.id===row.activity.targetId):undefined"),'Combat timeline rows must resolve their hunted monster');
ok(timeline.includes('<MonsterPortraitFrame monster={monster} size={40} framed={false}/>'),'Combat timeline rows must show the hunted enemy, not the generic combat skill icon');
ok(fs.readFileSync('src/components/WelcomeBackSummary.tsx','utf8').includes('<ItemArtwork itemId={row.itemId} size={compact?28:32}/>'),'Offline loot summary must show the shared item icon for every reward type');
ok(artwork.includes('export function EventDiscoveryArtwork')&&fs.readFileSync('src/components/WelcomeBackSummary.tsx','utf8').includes("import {EventCurrencyArtwork,EventDiscoveryArtwork} from './RewardEventArtwork'"),'Reward popup must resolve event discovery art');
ok(artwork.includes('.discoveryArt[discoveryId]'),'Event discovery rows must use their dedicated event artwork');
ok(popup.includes('<WelcomeBackSummary collected={!welcomeBack}')&&read('src/components/WelcomeBackSummary.tsx').includes('<EventDiscoveryArtwork eventId={find.eventId} discoveryId={find.discoveryId} size={compact?30:34}/>'),'Reward breakdown must display the discovered item icon');

ok(summary.includes('<ItemArtwork itemId={row.itemId} size={compact?28:32}/>')&&summary.includes('<EventDiscoveryArtwork eventId={find.eventId} discoveryId={find.discoveryId}'),'Welcome-back loot grid and highlights must use the shared item and event discovery artwork');
ok(summary.includes('<MonsterPortraitFrame monster={monster} size={28} framed={false}/>'),'Welcome-back queue rows must show the hunted enemy');
const linework=read('src/components/NavigationLinework.tsx');
ok(summary.includes("if(moment.kind==='character_level')return 'rewardCharacterLevel'")&&summary.includes("exploration:'skillOther'"),'Character and Exploration highlights must have distinct shield and compass symbols');
ok(summary.includes('art:highlightIcon(progressionHighlightIcon(moment),accent)'),'Progression icons must inherit the highlight accent');
ok(summary.includes("highlightIcon('rewardGem',C.special)")&&artwork.includes('<NavigationLinework name="rewardGem" size={size} color={C.special}/>'),'Rare discoveries must use a violet outline gem when artwork is unavailable');
ok(summary.includes("highlightIcon('quests',C.good)")&&summary.includes("highlightIcon('trophy',C.accent)"),'Completed orders and milestones must have distinct symbols');
ok(linework.includes('rewardCharacterLevel:{lines:')&&linework.includes('rewardGem:{lines:')&&linework.includes('skillOther:{boxes:'),'Reward symbols must use the existing dependency-free linework renderer');
console.log('PASS: offline reward presentation uses item, event discovery, and hunted-enemy artwork');
