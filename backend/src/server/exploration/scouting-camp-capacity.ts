/** Additive Scouting Camp capacity.
 *
 * The Sanctuary facility tier is the floor and still decides which missions a
 * camp may accept at all; account-wide Exploration milestones add parallel
 * slots on top of it. Nothing here grants a slot to an account without a camp:
 * tier 0 means no parallel missions, whatever the Exploration level.
 *
 * Exploration became an account-wide skill, so these grants are account-wide
 * too — every character on the account dispatches against the same pool. */
/** The Sanctuary tier clamp itself lives here so the facility and the account-wide
 * grants stay in one module; companions/assignments re-exports it for its old callers. */
export const companionExpeditionPenCapacity=(level:number)=>level<=0?0:Math.min(3,Math.max(1,Math.floor(level)));

/** Highest Sanctuary Scouting Camp tier. Unchanged by this model. */
export const SCOUTING_CAMP_FACILITY_MAX=3;
/** Account Exploration levels that each grant one further parallel slot.
 * Deliberately early: 25 is roughly 2% of the full grind to 100 and 50 about 17%
 * on a back-loaded curve, so the extra slots are breathing room during the climb
 * rather than an endgame prize. 25 lands below the Exploration 35/42/55 special
 * mission gates, so the fourth slot arrives before most of what it can run; the
 * facility tier still has to be built for any of it to apply. */
export const SCOUTING_CAMP_MILESTONE_LEVELS=[25,50] as const;
/** A fully upgraded camp on a maxed Exploration skill. */
export const SCOUTING_CAMP_CAPACITY_MAX=SCOUTING_CAMP_FACILITY_MAX+SCOUTING_CAMP_MILESTONE_LEVELS.length;

/** Slots earned from account Exploration level. Never negative, never partial. */
export function scoutingCampMilestoneSlots(explorationLevel:number){
 if(!Number.isFinite(explorationLevel)||explorationLevel<=0)return 0;
 const level=Math.floor(explorationLevel);
 return SCOUTING_CAMP_MILESTONE_LEVELS.filter(required=>level>=required).length;
}

/** The next Exploration level that grants a slot, or undefined once all are earned. */
export function nextScoutingCampMilestone(explorationLevel:number){
 const level=Number.isFinite(explorationLevel)?Math.floor(explorationLevel):0;
 return SCOUTING_CAMP_MILESTONE_LEVELS.find(required=>level<required);
}

/** Authoritative parallel-mission capacity for one account. */
export function scoutingCampCapacity(campLevel:number,explorationLevel:number){
 const facility=companionExpeditionPenCapacity(campLevel);
 if(facility<=0)return 0;
 return Math.min(SCOUTING_CAMP_CAPACITY_MAX,facility+scoutingCampMilestoneSlots(explorationLevel));
}

/** Where a camp's capacity came from, for the Exploration screen. */
export function scoutingCampCapacitySources(campLevel:number,explorationLevel:number){
 const facility=companionExpeditionPenCapacity(campLevel);
 const milestones=facility<=0?0:Math.min(SCOUTING_CAMP_CAPACITY_MAX-facility,scoutingCampMilestoneSlots(explorationLevel));
 return {facility,milestones,total:facility+milestones,nextMilestoneLevel:facility<=0?undefined:nextScoutingCampMilestone(explorationLevel)};
}
