import {accountQuestClaimed,earlyFeatureUnlocked,PARTY_UNLOCK_LEVEL,GUILD_UNLOCK_LEVEL,type FeatureUnlockHost} from './feature-unlocks';
import {EVENTS_RELEASED} from './release-flags';
import {EXPLORATION_ROUTES} from '../content/exploration';
import {WORLD_ZONES} from '../content/world-map';
export type GameGuideId='getting_started'|'seasons_weather'|'chat_social'|'parties'|'gathering_crafting'|'faith_blessings'|'guilds'|'combat_companions'|'coop_dungeons'|'companion_trials'|'live_events'|'additional_characters'|'equipment_inventory'|'gems_enhancements'|'monster_mastery'|'dungeon_shop'|'stats_combat_power'|'loadout'|'exploration';
export type GameGuideDestination='Home'|'World'|'Skills'|'Inventory'|'Character'|'Guild'|'Coop'|'Companions'|'Social'|'Party'|'Recruitment'|'More'|'Events'|'Settings';
export interface OnboardingGuideState{seenGuideIds:GameGuideId[];acknowledgedGuideIds:GameGuideId[];}
export type GameGuideCategory='basics'|'progress'|'social'|'adventures';
export interface GameGuideDefinition{id:GameGuideId;title:string;summary:string;unlockHint:string;destination:GameGuideDestination;unlock:(state:OnboardingGuideHost)=>boolean;}
export const GAME_GUIDE_CATEGORIES:Record<GameGuideId,GameGuideCategory>={getting_started:'basics',seasons_weather:'basics',equipment_inventory:'basics',stats_combat_power:'basics',loadout:'basics',gathering_crafting:'progress',faith_blessings:'progress',gems_enhancements:'progress',monster_mastery:'progress',additional_characters:'progress',exploration:'progress',chat_social:'social',parties:'social',guilds:'social',combat_companions:'adventures',companion_trials:'adventures',coop_dungeons:'adventures',dungeon_shop:'adventures',live_events:'adventures'};
export interface OnboardingGuideHost extends FeatureUnlockHost{character?:{level?:number}|null;defeatedBossIds?:readonly string[];account:{guildMember?:boolean;unlockedCombatCompanionIds?:readonly string[];companionTrialProgress?:unknown;liveEvent?:{enabled?:boolean}|null;unlockedCharacterSlots?:number;guideState?:Partial<OnboardingGuideState>;}}
const level=(state:OnboardingGuideHost)=>Math.max(0,Math.floor(Number(state.character?.level)||0));
export const GAME_GUIDE:readonly GameGuideDefinition[]=[
 {id:'getting_started',title:'Your first steps',summary:'Choose activities, collect progress, improve gear and follow your current goal.',unlockHint:'Create your first character.',destination:'Home',unlock:s=>!!s.character},
 {id:'equipment_inventory',title:'Equipment & Inventory',summary:'Equip stronger gear, compare stats and keep your materials organized.',unlockHint:'Create your first character.',destination:'Inventory',unlock:s=>!!s.character},
 {id:'seasons_weather',title:'Seasons & Weather',summary:'Check the weather in World before choosing your next activity.',unlockHint:'Reach character level 2.',destination:'World',unlock:s=>!!s.character&&level(s)>=2},
 {id:'chat_social',title:'Recruitment & player profiles',summary:'Browse Party and Guild recruitment separately. Party Chat is available only to current Party members.',unlockHint:'Complete Into Ironwood',destination:'Recruitment',unlock:s=>earlyFeatureUnlocked(s,'social')},
 {id:'parties',title:'Parties & weekly rewards',summary:'Create or join a persistent Party, manage members and claim shared rewards.',unlockHint:`Reach Level ${PARTY_UNLOCK_LEVEL}`,destination:'Party',unlock:s=>earlyFeatureUnlocked(s,'party')},
 {id:'gathering_crafting',title:'Gathering & Crafting',summary:'Gather regional resources, process them and craft upgrades over time.',unlockHint:'Claim your first story reward.',destination:'Skills',unlock:s=>accountQuestClaimed(s,'QST_001')},
 {id:'faith_blessings',title:'Faith & Blessings',summary:'Recover Holy Water, train Faith and choose one active blessing per category.',unlockHint:'Available from Level 1. Obtain Holy Water to begin Faith practice.',destination:'Skills',unlock:s=>!!s.character&&level(s)>=1},
 {id:'gems_enhancements',title:'Gems & Gear Upgrades',summary:'Use Stat and Effect Gem sockets and combine gems to improve your equipment.',unlockHint:'Claim your first story reward.',destination:'Inventory',unlock:s=>accountQuestClaimed(s,'QST_001')},
 {id:'monster_mastery',title:'Monster & Type Mastery',summary:'Every eligible kill helps develop mastery for that monster and its enemy type.',unlockHint:'Create your first character.',destination:'Character',unlock:s=>!!s.character},
 {id:'guilds',title:'Guilds',summary:'Find a Guild, follow weekly Quests and Projects in Activities, and review shared upgrades in Progression.',unlockHint:`Reach Level ${GUILD_UNLOCK_LEVEL}`,destination:'Guild',unlock:s=>earlyFeatureUnlocked(s,'guild')},
 {id:'combat_companions',title:'Combat Companions',summary:'Equip an account-owned Companion that complements your character role.',unlockHint:'Complete Into Ironwood',destination:'Companions',unlock:s=>earlyFeatureUnlocked(s,'companions')},
 {id:'coop_dungeons',title:'Co-op Dungeons',summary:'Enter with NPC or Echo allies, or team up live to tackle three dungeon tiers.',unlockHint:'Reach Level 10 to explore Solo/NPC dungeons; Combat Power is advisory in Solo.',destination:'Coop',unlock:s=>!!s.character&&level(s)>=10},
 {id:'dungeon_shop',title:'Dungeon Rewards & Shop',summary:'Earn Expedition Marks from dungeon runs and trade them for useful rewards.',unlockHint:'Reach Level 15 and clear your first dungeon.',destination:'Coop',unlock:s=>!!s.character&&level(s)>=15},
 {id:'companion_trials',title:'Weekly Proving Grounds',summary:'Earn weekly companion rewards through regular combat, bosses and dungeons.',unlockHint:'Complete Into Ironwood',destination:'Companions',unlock:s=>earlyFeatureUnlocked(s,'companions')},
 {id:'live_events',title:'Live Events',summary:'Time-limited events add activities, rewards and cosmetics.',unlockHint:'Wait for an active Live Event.',destination:'Events',unlock:s=>EVENTS_RELEASED&&earlyFeatureUnlocked(s,'events')&&s.account.liveEvent?.enabled===true},
 {id:'additional_characters',title:'Additional Characters',summary:'Recruit up to three characters: one Tank, one Damage and one Support.',unlockHint:'Unlock your second character slot with account skill levels.',destination:'More',unlock:s=>Math.max(1,Math.floor(Number(s.account.unlockedCharacterSlots)||1))>=2},
 {id:'stats_combat_power',title:'Stats & Combat Power',summary:'Understand what feeds into your Combat Power and how to improve it.',unlockHint:'Reach character level 3.',destination:'Character',unlock:s=>!!s.character&&level(s)>=3},
 {id:'loadout',title:'Loadout & Builds',summary:'Save equipment loadouts for different activities and switch between them.',unlockHint:'Equip at least 3 gear pieces.',destination:'Character',unlock:s=>!!s.character&&level(s)>=5},
 {id:'exploration',title:'Exploration & Scouting',summary:'Send companions to discover new routes and encounters while you train.',unlockHint:'Claim your first story reward.',destination:'Skills',unlock:s=>accountQuestClaimed(s,'QST_001')},
];
export const GAME_GUIDE_STEPS:Record<GameGuideId,readonly string[]>={
 getting_started:['Start a hunt in Combat, then collect rewards on Home.','Claim completed story rewards in the Asterfall Journal to unlock your next objective.','Follow your current activity in the top bar; queued activities can continue after the current task.'],
 equipment_inventory:['Use Character to review equipped gear and Combat Power, then open Inventory to compare item stats.','Gear is stored in your character Equipment Pouch; gathering materials and other items use their appropriate inventories.','Favorite or lock valuables before using bulk sell or salvage. Check the comparison and expected returns before confirming.'],
 seasons_weather:['Open World and check the current weather.','Choose a region and review its available activities.'],
 chat_social:['Open Recruitment from Account to browse Parties, players and Guilds.','Select Party or Guild, then switch Groups or Players to find the right advert.','Party Chat appears only when you join a Party. Open player profiles from recruitment listings or member rosters.'],
 parties:['Open Party from Account. Create your team or use the separate Recruitment screen to find one.','Use Overview for members, Contracts for shared rewards, and Party Options for invitations and membership actions.','Use Recruitment to find players; Chat appears only when you are in an active Party.'],
 gathering_crafting:['Choose Mining, Woodcutting or Fishing in Skills.','Start gathering, then collect rewards on Home to gain skill XP.','Process resources into components in Smithing and Tailoring, then craft equipment upgrades in the Forge.','Check recipe tier requirements before gathering large batches of materials.'],
 faith_blessings:['Choose Faith in Skills and review the Holy Water cost.',"Train Faith, then select one unlocked blessing per category. Changing a blessing replaces only that category's choice."],
 gems_enhancements:['Open your Gem Pouch to review owned gems and their grades.','Refine unrefined gems before socketing. Review the matching socket and roll range before installing a gem.','Combine gems of the required grade to try for a higher grade. The success chance decreases for higher tiers.','Gem merging can fail. Review the displayed odds, reserved materials and Gold before starting; claim the finished job to resolve it.'],
 monster_mastery:['Fight monsters in Combat to build progress toward each species mastery.','Defeating monsters also improves their broader enemy type mastery, with longer-term milestones.','Review mastery rewards while planning hunts; mastery is progress earned through combat, not a separate action you need to start.'],
 guilds:['Reach Level 7 to browse or join a Guild; a persistent Party is a separate system.','Use Activities for weekly Quests, Muster and Guild Projects. Open Progression for Guild Skills; use Guild Chat for announcements.','Progression contains All upgrades, Skills and Construction. Open All upgrades for the Guild Bank, Legacy and Guild Shop. Guild Skills use earned skill points.','Use Raid for Weekly and Event bosses. Guild Bank donations support released Construction and Guild Skills; donate from an upgrade to see its requirements.'],
 combat_companions:['Open your roster and select an owned companion to equip.','Review its Tank, Damage or Support role, affinity, and special abilities before equipping it.','Train levels with Essence and Gold, raise Ascension to increase the cap, and improve Housing for companion bonuses.','Exploration uses available companions. Your active companion can help in eligible dungeon runs.'],
 coop_dungeons:['Start with Asterfall Solo dungeons at Level 10. NPC or Echo allies join you; Combat Power is suggested but not enforced.','Choose Solo for practice or Live to group with other players. Live groups use 1 Tank, 2 Damage and 1 Support and enforce minimum Combat Power.','Each dungeon has three difficulty tiers. Higher tiers award better loot and more Expedition Marks.','Sunscar dungeons unlock at Level 25 after defeating the Fallen Knight. Review the regional requirements before attempting higher regions.'],
 dungeon_shop:['Earn Expedition Marks from normal and elite dungeon encounters and clear rewards. Higher tiers offer greater rewards.','Open the Shop from the Dungeons home screen to browse cosmetics, pets, companions and crafting resource packs.','Main resource packs contain 100 materials and respect the crafting tiers you have unlocked. Prices and availability are shown before purchase.','Purchases and reward balances are saved online; your dungeon loadout and available charges are checked when starting runs.'],
 companion_trials:['Weekly objectives reward companion materials from your regular gameplay: combat, bosses and dungeons all count.','Check your weekly progress in the Companion hub. Objectives reset each Monday.','Claim completed weekly milestones for Essence, Bondstones and upgrade materials.'],
 live_events:['Overview shows your journey, daily gift and event progress.','Activities shows what to do; Rewards shows unlocks and collection progress.','Use Shop to spend event currency before the event ends.'],
 additional_characters:['Open Characters from Account and review your account skill total and available slots.','New accounts may create up to three characters. Each character must fill a different role: Tank, Damage or Support.','The second and third slots unlock through account skill milestones. Equipment and personal progression stay character-specific; eligible cosmetics and other account bonuses are shared.'],
 stats_combat_power:['Open Character to see your equipped gear, base stats and Combat Power total.','Combat Power combines Attack, Defense, HP, Speed and bonuses from gems, food, blessings and companions.','Improving any contributing stat raises your Combat Power. Focus on the weakest area for the biggest gains.','Dungeons and live group content use Combat Power as a readiness check. Solo content shows it as a suggestion.'],
 loadout:['Open Character and review your equipped weapon, armor and accessories.','Compare gear in Inventory before equipping. Stats, bonus rolls and innate effects all matter.','Save a loadout so you can switch between combat and gathering setups without re-equipping each piece.','Food, blessings and companion choices complement your loadout. Review them together before harder content.'],
 exploration:['Open Skills and choose Exploration to see available zones and routes.','Assign an idle companion to scout a route. Your character continues other activities while scouting runs.','Collect completed reports in Assignments to earn Exploration XP and discover new encounters.','Practice mapped routes for extra XP. Longer surveys can reveal rare discoveries once your roster is ready.','Discoveries do not bypass separate travel, profession or combat access requirements.'],
};
/** Read-only navigation actions for individual guide steps. Never start, buy, equip or claim. */
export type GameGuideCompanionSection='Collection'|'Training'|'Sanctuary'|'Trials'|'Expeditions'|'Codex';
export type GameGuideGuildSection='Home'|'Activities/Quests'|'Progress/Projects'|'Hall'|'PvE';
export type GameGuideAction={destination:GameGuideDestination;inventorySection?:'gem_pouch';guildSection?:GameGuideGuildSection;companionSection?:GameGuideCompanionSection;skillId?:'faith'|'forge'|'smithing'|'enchanting'|'exploration'};
const GUIDE_ACTIONS:Partial<Record<GameGuideId,readonly (GameGuideAction|undefined)[]>>={
 guilds:[{destination:'Guild',guildSection:'Home'},{destination:'Guild',guildSection:'Activities/Quests'},{destination:'Guild',guildSection:'Hall'},{destination:'Guild',guildSection:'PvE'}],
 coop_dungeons:[{destination:'Coop'}],
 dungeon_shop:[undefined,{destination:'Coop'}],
 equipment_inventory:[{destination:'Character'},{destination:'Inventory'}],
 gathering_crafting:[{destination:'Skills'},{destination:'Home'},{destination:'Skills',skillId:'forge'}],
 combat_companions:[{destination:'Companions',companionSection:'Collection'},undefined,{destination:'Companions',companionSection:'Training'},{destination:'Skills',skillId:'exploration'}],
 companion_trials:[{destination:'Companions',companionSection:'Collection'}],
 stats_combat_power:[{destination:'Character'}],
 loadout:[{destination:'Character'},{destination:'Inventory'}],
 exploration:Array.from({length:5},()=>({destination:'Skills' as const,skillId:'exploration' as const})),
 faith_blessings:[{destination:'Skills',skillId:'faith'}],
 gems_enhancements:[{destination:'Inventory',inventorySection:'gem_pouch'},{destination:'Character'},{destination:'Skills',skillId:'enchanting'}],
};
export function gameGuideStepAction(id:GameGuideId,index:number,canNavigate:boolean):GameGuideAction|undefined{
 if(!canNavigate||!Number.isInteger(index)||index<0||index>=GAME_GUIDE_STEPS[id].length)return undefined;
 return GUIDE_ACTIONS[id]?.[index];
}
const ids=new Set<GameGuideId>(GAME_GUIDE.map(item=>item.id));
export const DEFAULT_ONBOARDING_GUIDE_STATE:OnboardingGuideState={seenGuideIds:[],acknowledgedGuideIds:[]};
export function normalizeOnboardingGuideState(value:unknown):OnboardingGuideState{const raw=value&&typeof value==='object'?value as Partial<OnboardingGuideState>:{};const clean=(input:unknown)=>Array.isArray(input)?[...new Set(input.filter((id):id is GameGuideId=>typeof id==='string'&&ids.has(id as GameGuideId)))]:[];return{seenGuideIds:clean(raw.seenGuideIds),acknowledgedGuideIds:clean(raw.acknowledgedGuideIds)};}
export function guideDefinition(id:GameGuideId){const definition=GAME_GUIDE.find(item=>item.id===id);if(!definition)throw new Error('Unknown Game Guide topic.');return definition;}
export function unlockedGameGuide(state:OnboardingGuideHost){return GAME_GUIDE.filter(item=>item.unlock(state));}
export function newlyUnlockedGameGuide(state:OnboardingGuideHost){const saved=normalizeOnboardingGuideState(state.account.guideState);return unlockedGameGuide(state).filter(item=>!saved.acknowledgedGuideIds.includes(item.id));}
export function acknowledgeGameGuide<T extends OnboardingGuideHost>(state:T,id:GameGuideId,markSeen=false):T{const definition=guideDefinition(id);if(!definition.unlock(state))throw new Error('This Game Guide topic is not unlocked yet.');const saved=normalizeOnboardingGuideState(state.account.guideState);return {...state,account:{...state.account,guideState:{seenGuideIds:markSeen?[...new Set([...saved.seenGuideIds,id])]:saved.seenGuideIds,acknowledgedGuideIds:[...new Set([...saved.acknowledgedGuideIds,id])]}}} as T;}
export function markGameGuideSeen<T extends OnboardingGuideHost>(state:T,id:GameGuideId):T{return acknowledgeGameGuide(state,id,true);}
export function acknowledgeAllUnlockedGameGuide<T extends OnboardingGuideHost>(state:T):T{const saved=normalizeOnboardingGuideState(state.account.guideState);return {...state,account:{...state.account,guideState:{seenGuideIds:saved.seenGuideIds,acknowledgedGuideIds:[...new Set([...saved.acknowledgedGuideIds,...unlockedGameGuide(state).map(item=>item.id)])]}}} as T;}

const REGION_TRANSITION_ROUTES=EXPLORATION_ROUTES
 .filter(r=>r.unlockZoneId)
 .map(r=>({id:r.id,requiredLevel:r.requiredLevel,requiredExplorationLevel:r.requiredExplorationLevel,zoneName:WORLD_ZONES.find(z=>z.id===r.unlockZoneId)?.name??r.unlockZoneId!,routeName:r.name}))
 .sort((a,b)=>a.requiredLevel-b.requiredLevel);

/** Contextual nudges: surface a guide topic the player may have missed. */
/** `message` is the English text; `source` and `params` let the UI translate it. */
export type ContextualNudge={guideId:GameGuideId;message:string;source?:string;params?:Record<string,string|number>};
export const REGION_TRAIN_NUDGE='Train Exploration to level {level} to scout {zone}. Practice mapped routes for quick XP.';
export const REGION_READY_NUDGE='{zone} is ready to scout. Send a companion to {route} in Exploration to discover what awaits.';
function regionNudge(source:string,params:Record<string,string|number>):ContextualNudge{
 return {guideId:'exploration',source,params,message:source.replace(/\{(\w+)\}/g,(_,key:string)=>String(params[key]))};
}
export interface ContextualNudgeHost extends OnboardingGuideHost{
 gemPouchSize?:number;faithLevel?:number;companionCount?:number;dungeonClears?:number;
 lastLoginDaysAgo?:number;
 discoveredRouteIds?:readonly string[];explorationLevel?:number;
}
export function contextualNudges(state:ContextualNudgeHost):ContextualNudge[]{
 const saved=normalizeOnboardingGuideState(state.account.guideState);
 const seen=new Set(saved.seenGuideIds);
 const lv=level(state);
 const nudges:ContextualNudge[]=[];
 if(lv>=15&&!seen.has('gems_enhancements')&&(state.gemPouchSize??0)>0)
  nudges.push({guideId:'gems_enhancements',message:'You have unrefined gems waiting. The Gem Pouch guide explains socketing and merging.'});
 if(lv>=5&&!seen.has('faith_blessings')&&(state.faithLevel??0)===0)
  nudges.push({guideId:'faith_blessings',message:'Faith blessings are free permanent buffs. Train Faith to unlock your first choice.'});
 if(lv>=10&&!seen.has('combat_companions')&&(state.companionCount??0)===0)
  nudges.push({guideId:'combat_companions',message:'Companions fight alongside you and unlock scouting. Recruit your first one.'});
 if(lv>=10&&!seen.has('coop_dungeons')&&(state.dungeonClears??0)===0)
  nudges.push({guideId:'coop_dungeons',message:'Solo dungeons are available at your level. Try Asterfall with NPC allies for extra rewards.'});
 if(lv>=5&&!seen.has('stats_combat_power'))
  nudges.push({guideId:'stats_combat_power',message:'Check your Combat Power breakdown to find which stat needs the most attention.'});
 if(lv>=10&&!seen.has('exploration')&&accountQuestClaimed(state,'QST_001'))
  nudges.push({guideId:'exploration',message:'Companion scouting discovers routes and encounters while you train other skills.'});
 const discovered=new Set(state.discoveredRouteIds??[]);
 const expLv=state.explorationLevel??0;
 for(const route of REGION_TRANSITION_ROUTES){
  if(lv<route.requiredLevel)break;
  if(discovered.has(route.id))continue;
  if(expLv<route.requiredExplorationLevel){
   nudges.push(regionNudge(REGION_TRAIN_NUDGE,{level:route.requiredExplorationLevel,zone:route.zoneName}));
  }else{
   nudges.push(regionNudge(REGION_READY_NUDGE,{zone:route.zoneName,route:route.routeName}));
  }
  break;
 }
 return nudges;
}

/** Returning player: guides that are most useful after a long break. */
export function returningPlayerGuides(state:ContextualNudgeHost):GameGuideId[]{
 if((state.lastLoginDaysAgo??0)<14)return [];
 const unlocked=new Set(unlockedGameGuide(state).map(g=>g.id));
 const priority:GameGuideId[]=['getting_started','stats_combat_power','equipment_inventory','gathering_crafting','combat_companions','exploration'];
 return priority.filter(id=>unlocked.has(id));
}
