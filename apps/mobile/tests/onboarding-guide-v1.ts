import {equal,deepEqual} from './assertions';
import {createGameGuideReadPreferenceStore} from '../src/core/game-guide-read-preferences';
import {acknowledgeGameGuide,guideDefinition,GAME_GUIDE_STEPS,gameGuideStepAction,newlyUnlockedGameGuide,normalizeOnboardingGuideState,unlockedGameGuide} from '../src/core/onboarding';
import {migrateSave} from '../src/core/save-migrations';
import {browseGameGuides} from '../src/core/game-guide-browse';
import {GAME_GUIDE,GAME_GUIDE_CATEGORIES,type GameGuideId} from '../src/core/onboarding';
import {newGame,createCharacter} from '../src/core/game';
const state:any=createCharacter(newGame(1),'IRONWARDEN','Guide Tester');state.character.level=2;state.account.guildMember=false;state.account.unlockedCharacterSlots=1;
equal(unlockedGameGuide(state).some(item=>item.id==='getting_started'),true,'starter guide unlocks');equal(newlyUnlockedGameGuide(state).length>=2,true,'initial guides are discoverable');
const acknowledged=acknowledgeGameGuide(state,'getting_started',true);deepEqual(acknowledged.account.guideState,{seenGuideIds:['getting_started'],acknowledgedGuideIds:['getting_started']},'acknowledgement persists');
equal(newlyUnlockedGameGuide(acknowledged).some(item=>item.id==='getting_started'),false,'acknowledged guide is no longer new');deepEqual(normalizeOnboardingGuideState({seenGuideIds:['bad','chat_social']}),{seenGuideIds:['chat_social'],acknowledgedGuideIds:[]},'invalid guide ids normalize');
const persisted=migrateSave(JSON.parse(JSON.stringify({...acknowledged,version:11})));deepEqual(persisted.account.guideState,acknowledged.account.guideState,'guide state survives migration');
console.log('onboarding-guide-v1 passed');

// Guild and Party have independent account-wide level unlocks.
state.character.level=7;
equal(unlockedGameGuide(state).some(row=>row.id==='guilds'),true,'Guild guide unlocks at Level 7');
equal(unlockedGameGuide(state).some(row=>row.id==='parties'),false,'Party guide remains locked at Level 7');
state.character.level=9;
equal(unlockedGameGuide(state).some(row=>row.id==='parties'),false,'Party guide stays locked below Level 10');
state.character.level=10;
equal(unlockedGameGuide(state).some(row=>row.id==='parties'),true,'Party guide unlocks at Level 10');
equal(guideDefinition('parties').destination,'Party','Party guide links to the dedicated Party screen');
equal(GAME_GUIDE_STEPS.parties.some(step=>step.includes('Party Options')),true,'Party guide uses the current options disclosure');
equal(GAME_GUIDE_STEPS.chat_social.some(step=>step.includes('Party Chat appears only')),true,'Social guide documents contextual Party Chat');
equal(GAME_GUIDE_STEPS.guilds.some(step=>step.includes('Activities')),true,'Guild guide uses the Activities board');

// The older quest gates still apply to Companion and social-chat introductions.
state.character.level=100;
for(const id of ['combat_companions','chat_social','companion_trials'])equal(unlockedGameGuide(state).some(row=>row.id===id),false,id+' waits for its quest');
state.quests=state.quests.map((row:any)=>({...row,status:row.questId==='QST_002'?'claimed':row.status}));
state.otherCharacters=[{quests:[{questId:'QST_005',status:'claimed'}]}];
for(const id of ['guilds','combat_companions','chat_social','companion_trials','parties'])equal(unlockedGameGuide(state).some(row=>row.id===id),true,id+' respects its unlock');
state.account.liveEvent={enabled:true};
equal(unlockedGameGuide(state).some(row=>row.id==='live_events'),true,'released active events advertise their guide topic');

// Existing saves retain unlocks when switching to a low-level alt.
state.character.level=1;
state.otherCharacters=[{level:10,quests:[]}];
equal(unlockedGameGuide(state).some(row=>row.id==='parties'),true,'Party Guide honors another character reaching Level 10');
// Solo/NPC dungeons can be explained at Level 10; live entry still has separate server-owned requirements.
state.character.level=9;state.defeatedBossIds=[];
equal(unlockedGameGuide(state).some(row=>row.id==='coop_dungeons'),false,'Dungeon guide waits until Level 10');
state.character.level=10;
equal(unlockedGameGuide(state).some(row=>row.id==='coop_dungeons'),true,'Dungeon guide opens for Solo/NPC at Level 10');
state.character.level=25;
equal(unlockedGameGuide(state).some(row=>row.id==='coop_dungeons'),true,'Dungeon guide remains available regardless of a live boss gate');

// Reading online help is a device preference. It must not mutate the authoritative game state.
void (async()=>{
 const stored=new Map<string,string>();
 const adapter={getItem:async(key:string)=>stored.get(key)??null,setItem:async(key:string,value:string)=>{stored.set(key,value)}};
 const readPreferences=createGameGuideReadPreferenceStore(adapter);
 const snapshot=JSON.stringify(state);
 await Promise.all([readPreferences.markRead('account-a','getting_started'),readPreferences.markRead('account-a','faith_blessings')]);
 deepEqual(await readPreferences.load('account-a'),['getting_started','faith_blessings'],'multiple quick guide reads are kept');
 const restarted=createGameGuideReadPreferenceStore(adapter);
 deepEqual(await restarted.load('account-a'),['getting_started','faith_blessings'],'online guide read flags persist on device');
 deepEqual(await restarted.load('account-b'),[],'guide read flags do not leak to another account');
 equal(JSON.stringify(state),snapshot,'reading online guide never mutates server-owned game state');
 console.log('online guide read preferences passed');
})().catch(error=>{console.error(error);throw error;});

// Guide library regression: search, categories, progress and locked previews.
const guideState:any=createCharacter(newGame(2),'IRONWARDEN','Guide Hub Test');
const openIds=new Set(unlockedGameGuide(guideState).map(entry=>entry.id));
const readIds=new Set<GameGuideId>(['getting_started']);
const browse=(category:'all'|'basics'|'progress'|'social'|'adventures',query='',unreadOnly=false)=>browseGameGuides({unlockedIds:openIds,readIds,category,query,unreadOnly});
equal(Object.keys(GAME_GUIDE_CATEGORIES).length,GAME_GUIDE.length,'every topic has a category');
equal(browse('basics').every(entry=>GAME_GUIDE_CATEGORIES[entry.id]==='basics'),true,'category filtering stays precise');
equal(browse('all','expedition marks').some(entry=>entry.id==='dungeon_shop'),true,'search includes locked guide content');
equal(browse('all','NO SUCH GUIDE').length,0,'no matches for an unrelated query');
equal(browseGameGuides({unlockedIds:openIds,readIds,category:'all',query:'rüstung',unreadOnly:false,localize:copy=>copy==='Equipment & Inventory'?'Ausrüstung und Inventar':copy}).some(entry=>entry.id==='equipment_inventory'),true,'localized search indexes translated topics');
equal(browse('all','',true).every(entry=>openIds.has(entry.id)&&!readIds.has(entry.id)),true,'unread filter excludes read and locked entries');
equal(browse('all').some(entry=>entry.id==='coop_dungeons'),true,'locked features can be previewed');
equal(guideDefinition('additional_characters').summary.includes('three'),true,'character guide reflects the three-character roster');
equal(GAME_GUIDE_STEPS.coop_dungeons.some(step=>step.includes('Asterfall')),true,'dungeon guide describes Asterfall solo access');
console.log('guide hub navigation and current-copy contract passed');

deepEqual(gameGuideStepAction('equipment_inventory',0,true),{destination:'Character'},'equipment step opens character');
deepEqual(gameGuideStepAction('equipment_inventory',1,true),{destination:'Inventory'},'inventory step opens items');
equal(gameGuideStepAction('equipment_inventory',2,true),undefined,'avoid repeated actions for the same destination');
deepEqual(gameGuideStepAction('gathering_crafting',2,true),{destination:'Skills',skillId:'forge'},'crafting guidance targets the Forge, where equipment is made');
deepEqual(gameGuideStepAction('combat_companions',2,true),{destination:'Companions',companionSection:'Training'},'training opens the exact companion section');
deepEqual(gameGuideStepAction('combat_companions',3,true),{destination:'Skills',skillId:'exploration'},'mission guidance opens Exploration');
// The 2.0.2 guide rewrite points weekly objectives at the Companion hub rather
// than the Sanctuary, because the rewards now come from regular combat, bosses
// and dungeons instead of a separate proving-grounds screen. The copy moved with it.
deepEqual(gameGuideStepAction('companion_trials',0,true),{destination:'Companions',companionSection:'Collection'},'challenge guidance opens the Companion hub');
deepEqual(gameGuideStepAction('faith_blessings',0,true),{destination:'Skills',skillId:'faith'},'faith guide opens Faith');
deepEqual(gameGuideStepAction('gems_enhancements',2,true),{destination:'Skills',skillId:'enchanting'},'gem guide opens Enchanting');
equal(gameGuideStepAction('combat_companions',2,false),undefined,'locked previews cannot navigate');
equal(gameGuideStepAction('equipment_inventory',-1,true),undefined,'invalid step cannot navigate');
equal(gameGuideStepAction('equipment_inventory',99,true),undefined,'invalid step cannot navigate');
equal(gameGuideStepAction('getting_started',0,true),undefined,'generic guide keeps its existing primary action');
console.log('PASS contextual guide navigation contracts');

deepEqual(gameGuideStepAction('guilds',0,true),{destination:'Guild',guildSection:'Home'},'Guild introduction opens membership discovery or Home');
deepEqual(gameGuideStepAction('guilds',1,true),{destination:'Guild',guildSection:'Activities/Quests'},'Guild activity guidance opens quests');
deepEqual(gameGuideStepAction('guilds',2,true),{destination:'Guild',guildSection:'Hall'},'Guild Hall guide opens overview');
deepEqual(gameGuideStepAction('guilds',3,true),{destination:'Guild',guildSection:'PvE'},'Guild boss guidance opens Raid Gate');
equal(gameGuideStepAction('guilds',3,false),undefined,'Locked guild preview cannot navigate');
deepEqual(gameGuideStepAction('coop_dungeons',0,true),{destination:'Coop'},'Dungeon guide opens finder');
equal(gameGuideStepAction('coop_dungeons',0,false),undefined,'Locked dungeon preview cannot navigate');
// The 2.0.2 rewrite splits one dense sentence across two steps: Solo says Combat
// Power is suggested, Live says it is enforced. Assert that distinction, which is
// the thing players act on, rather than the single sentence that used to carry it.
equal(GAME_GUIDE_STEPS.coop_dungeons[0].includes('suggested but not enforced'),true,'Solo CP is advisory');
equal(GAME_GUIDE_STEPS.coop_dungeons[1].includes('enforce minimum Combat Power'),true,'Live CP is enforced');
equal(GAME_GUIDE_STEPS.guilds[1].includes('Guild Projects. Open Progression for Guild Skills'),true,'Guild guide reflects current navigation');
console.log('PASS dungeon and guild actionable help routes');

// The regional story gate now has its own step instead of riding along in the
// opening sentence. It must stay Sunscar-specific: the Live guidance above it
// gates on role and Combat Power, never on the Fallen Knight.
const sunscarStep=GAME_GUIDE_STEPS.coop_dungeons[3];
equal(sunscarStep.includes('Sunscar')&&sunscarStep.includes('Level 25')&&sunscarStep.includes('Fallen Knight'),true,'Story gate applies to Sunscar rather than every Live dungeon');
equal(GAME_GUIDE_STEPS.coop_dungeons[1].includes('Fallen Knight'),false,'Live grouping must not inherit the Sunscar story gate');

deepEqual(gameGuideStepAction('gems_enhancements',0,true),{destination:'Inventory',inventorySection:'gem_pouch'},'Gem guide opens the pouch directly');
equal(gameGuideStepAction('gems_enhancements',0,false),undefined,'locked Gem guide cannot navigate');
equal(GAME_GUIDE_STEPS.faith_blessings[1].includes('per category'),true,'Faith guide reflects category selections');
equal(GAME_GUIDE_STEPS.gems_enhancements[3].includes('can fail'),true,'Gem guide explains merge risk');
