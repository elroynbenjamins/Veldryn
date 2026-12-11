import type {FirstSessionTutorialStep} from './first-session-tutorial';
import type {GameGuideId} from './onboarding';
export type GuidanceTargetV2='food'|'activity'|'combat'|'gathering'|'crafting'|'inventory'|'quests'|'regions'|'scouting'|'faith'|'guild'|'party'|'companions'|'dungeons'|'events'|'mastery'|'forge'|'account'|'home';
export function tutorialActionV2(step:FirstSessionTutorialStep):{target:GuidanceTargetV2;label:string;hint:string;required:boolean}{
 const base={required:false};
 // Background Scouting has its own report board, not the foreground activity collector.
 // Explicit review beacons distinguish these steps from the legacy exploration activity.
 if((step.id==='ironwood_scout'||step.id==='ironwood_scout_collect')&&step.highlightBeacon?.startsWith('scouting-'))return {...base,target:'scouting',label:step.actionLabel,hint:step.hint};
 switch(step.id){
  case 'first_hunt_collect':case 'first_skill_collect':case 'ironwood_scout_collect':return {...base,target:'activity',label:'Open current activity',hint:step.id==='ironwood_scout_collect'?'Collect the completed scouting route from the activity overview.':step.hint};
  case 'scouting2_open':return {...base,target:'scouting',label:step.actionLabel,hint:step.hint};
  case 'ironwood_scout':return {...base,target:'scouting',label:'Open scouting',hint:'Skills → Exploration. Choose Trace Ironwood paths.'};
  case 'ironwood_travel':return {...base,target:'regions',label:'Open regions',hint:'World → Regions & travel. Select Ironwood Forest.'};
  case 'first_gear':return {...base,target:'crafting',label:step.actionLabel,hint:step.hint};
  case 'ironwood_prepare':return {...base,target:'crafting',label:'Review cooking & crafting',hint:'Gather logs and fish in Skills → Gathering, then review cooking in Skills → Crafting.'};
  case 'first_skill':return {...base,target:'gathering',label:'Choose gathering',hint:'Skills → Gathering. Choose an available activity, then collect its rewards.'};
  case 'gear_check':return {...base,target:'inventory',label:'Review equipment',hint:'Inventory → Storage. Equip an owned item; withdraw it from Bank first if needed.'};
  default:
   if(step.destination==='Quests')return {...base,target:'quests',label:'Open Quests',hint:'World → Quests & events → Quests. Claim your completed story objective. Journal is separate.'};
   if(step.destination==='Combat'||step.id==='level_ten')return {...base,target:'combat',label:'Open hunting',hint:step.id==='first_hunt'?'World → Combat → Hunting & bosses. Choose Moss Rat in Greenfields.':step.hint};
   return {...base,target:'home',label:'Return Home',hint:step.hint};
 }
}
export const GUIDE_TARGETS_V2:Record<GameGuideId,GuidanceTargetV2>={getting_started:'home',equipment_inventory:'inventory',seasons_weather:'regions',chat_social:'party',parties:'party',gathering_crafting:'gathering',faith_blessings:'faith',gems_enhancements:'forge',monster_mastery:'mastery',guilds:'guild',combat_companions:'companions',coop_dungeons:'dungeons',dungeon_shop:'dungeons',companion_trials:'companions',live_events:'events',additional_characters:'account'};
/** Replace obsolete navigation instructions without changing unlock rules. */
export const GUIDE_STEPS_V2:Partial<Record<GameGuideId,readonly string[]>>={
 getting_started:['Choose a hunt in World → Combat. Collect your progress from the activity overview.','Claim completed objectives in World → Quests & events → Quests. Journal is your record, not the claim screen.','Follow your next step on Home.'],
 equipment_inventory:['Review equipment in Character → Equipment and inspect owned gear in Inventory → Storage.','Compare primary stats, bonus rolls and innate effects before switching.','Protect valuable gear before bulk actions.'],
 gathering_crafting:['Choose Mining, Woodcutting, Fishing or Herbalism in Skills → Gathering.','Collect activity rewards for skill XP and resources.','Open Skills → Crafting for components and the equipment recipe browser. Inspect ingredients to see sources. Each craftable has one recipe.'],
 chat_social:['Open World → Social → Party & friends or Guild. Review recruitment and profiles there.','Party chat requires an active party.'],
 parties:['Open World → Social → Party & friends. Review membership and contracts.','Persistent parties are separate from live dungeon groups.'],
 guilds:['Open World → Social → Guild. Review the current unlock requirement and recruitment.','Explore guild quests, projects, progression and shop after joining.'],
 faith_blessings:['Open Character → Stats → Faith. Review available choices and Holy Water requirements.','Select eligible blessings according to their category.'],
 monster_mastery:['Open World → Combat → Enemy mastery. Eligible kills advance species and family mastery.'],
 gems_enhancements:['Open Inventory → Enhance → Forge & enhancement. Review requirements, success chances and costs before an upgrade.'],
 coop_dungeons:['Open World → Dungeons. Review the level, Combat Power and party requirements on the selected dungeon.','Choose Solo (NPC/Echo) or Group (Live). Group formation is one Tank, two Damage and one Support.'],
 additional_characters:['Open Account. Review available character slots and account skill requirements.','The first three characters use different roles. Character equipment and progression remain separate.'],
};
