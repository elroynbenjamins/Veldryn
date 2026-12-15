/** V121 candidate: replace fixed bundles with server-wide resource points.
 * Pure policy only. The scheduled runtime remains V120 until transactional
 * debits, five-tier combat snapshots and both currency lanes are wired together.
 * No client-supplied point values, caps or milestones are authoritative.
 */
import type {WorldBossIdV108} from './world-boss-season-v108';
import type {WorldBossCampTrackV109} from './world-boss-service-v109';

export const WORLD_BOSS_CONTRIBUTION_VERSION_V121='wb_contribution_v121' as const;
export const WORLD_BOSS_CONTRIBUTION_LIVE_V121=false as const;
export const PERSONAL_DONATION_MILESTONES_V121=[
 {points:250,premiumCurrency:5},{points:500,premiumCurrency:5},{points:1000,premiumCurrency:5},
 {points:2500,premiumCurrency:5},{points:5000,premiumCurrency:5},
] as const;
export const PERSONAL_DONATION_PREMIUM_CAP_V121=25 as const;
export const TARGET_COSMETIC_SET_PREMIUM_PRICE_V121=250 as const;
// Preserve the old ten donation Sigils, independently of premium currency.
export const PERSONAL_DONATION_SIGIL_CAP_V121=10 as const;
export const WORLD_BOSS_COMBAT_SIGIL_CAP_V121=90 as const;
export const WORLD_BOSS_TOTAL_SIGIL_CAP_V121=100 as const;

export const COMMUNITY_MILESTONES_AT_100_V121=[10000,25000,50000,85000,125000] as const;
export const CONTRIBUTION_TRACKS_V121=['fortifications','fieldProvisions','siegecraft'] as const;
export type CampTierV121=0|1|2|3|4|5;
export type CampGoalsV121=readonly [number,number,number,number,number];
export type CampCountsV121=Readonly<Record<WorldBossCampTrackV109,number>>;
export type CampResourceV121={readonly itemId:string;readonly points:number;readonly unlockRegion:WorldBossIdV108};
const regionRank:Readonly<Record<WorldBossIdV108,number>>={hollowroot:1,sunscar:2,frostmarch:3};
const resource=(itemId:string,points:number,unlockRegion:WorldBossIdV108='hollowroot'):CampResourceV121=>({itemId,points,unlockRegion});
const resources:Readonly<Record<WorldBossCampTrackV109,readonly CampResourceV121[]>>={
 fortifications:[
  resource('GREENWOOD_LOG',1),resource('IRONWOOD_LOG',3),resource('CROWNWOOD_LOG',5),
  resource('COPPER_INGOT',4),resource('ASTER_IRON_INGOT',10),
  resource('DUNEWOOD',12,'sunscar'),resource('SUNSTONE_INGOT',35,'sunscar'),
  resource('WHITEPINE_LOG',18,'frostmarch'),resource('FROSTIRON_INGOT',55,'frostmarch'),
 ],
 fieldProvisions:[
  resource('DEWLEAF',1),resource('IRONBLOOM',3),resource('MEADOW_PERCH',1),
  resource('ROOTSTREAM_TROUT',3),resource('CROWN_CARP',6),
  resource('COOKED_MEADOW_PERCH',3),resource('ROASTED_ROOTSTREAM_TROUT',7),
  resource('SUNSCALE',12,'sunscar'),resource('OASIS_CARP',12,'sunscar'),
  resource('GLASSFIN',20,'sunscar'),resource('GRILLED_OASIS_CARP',22,'sunscar'),
  resource('FROSTBLOOM',18,'frostmarch'),resource('WINTERMINT',20,'frostmarch'),
  resource('ICEFIN',20,'frostmarch'),resource('FROSTED_ICEFIN',42,'frostmarch'),
 ],
 siegecraft:[
  resource('COPPER_ORE',1),resource('ASTER_IRON_ORE',3),resource('COPPER_INGOT',4),
  resource('ASTER_IRON_INGOT',10),resource('REINFORCED_FITTING',15),
  resource('SUNSTONE_ORE',10,'sunscar'),resource('SUNSTONE_INGOT',35,'sunscar'),
  resource('BLACKGLASS_ORE',25,'sunscar'),resource('FROSTIRON',18,'frostmarch'),
  resource('FROSTIRON_INGOT',55,'frostmarch'),
 ],
};
const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const whole=(n:unknown,min=0,max=Number.MAX_SAFE_INTEGER):n is number=>
 typeof n==='number'&&Number.isSafeInteger(n)&&n>=min&&n<=max;

export function campResourcesV121(bossId:WorldBossIdV108,track:WorldBossCampTrackV109):readonly CampResourceV121[]{
 if(!Object.prototype.hasOwnProperty.call(regionRank,bossId)||!CONTRIBUTION_TRACKS_V121.includes(track))return fail('invalid_contribution_scope');
 return resources[track].filter(r=>regionRank[r.unlockRegion]<=regionRank[bossId]).map(r=>({...r}));
}
/** Provision once at event start from an operator/server population estimate.
 * No live population changes may move the milestone goalposts mid-event. */
export function campGoalsForPopulationV121(expectedContributors:number):CampGoalsV121{
 if(!whole(expectedContributors,1,100000))return fail('invalid_contributor_forecast');
 const [a,b,c,d,e]=COMMUNITY_MILESTONES_AT_100_V121.map(n=>Math.ceil(n*expectedContributors/100));
 return [a,b,c,d,e];
}
function validateGoals(goals:CampGoalsV121){
 if(!Array.isArray(goals)||goals.length!==5||goals.some((g,i)=>!whole(g,1,125000000)||i>0&&g<=goals[i-1]))return fail('invalid_contribution_goals');
}
export function campTierV121(points:number,goals:CampGoalsV121):CampTierV121{
 validateGoals(goals);
 if(!whole(points,0,goals[4]))return fail('invalid_camp_points');
 return goals.filter(g=>points>=g).length as CampTierV121;
}
export function personalDonationPremiumV121(points:number):number{
 if(!whole(points))return fail('invalid_personal_points');
 return PERSONAL_DONATION_MILESTONES_V121.reduce((n,m)=>n+(points>=m.points?m.premiumCurrency:0),0);
}
export function personalDonationSigilsV121(points:number):number{
 if(!whole(points))return fail('invalid_personal_points');
 return (points>=250?5:0)+(points>=500?5:0);
}
/** Stable separate keys for the two currencies; persist and pay atomically. */
export function personalDonationAwardsV121(before:number,after:number){
 if(!whole(before)||!whole(after,before))return fail('invalid_personal_points');
 return PERSONAL_DONATION_MILESTONES_V121.filter(m=>before<m.points&&after>=m.points)
  .map(m=>({key:'donation_premium_'+m.points,premiumCurrency:m.premiumCurrency,points:m.points}));
}
export function personalDonationSigilAwardsV121(before:number,after:number){
 if(!whole(before)||!whole(after,before))return fail('invalid_personal_points');
 return [250,500].filter(p=>before<p&&after>=p).map(p=>({key:'donation_points_'+p,sigils:5,points:p}));
}
/** Late-donor protection: only once all three tracks are complete, during
 * preparation, an account can finish its own reward milestones. No more
 * community power or uncapped overflow. The caller derives this from the
 * locked event counters, never a request flag. */
export const PERSONAL_DONATION_TARGET_V148=PERSONAL_DONATION_MILESTONES_V121[PERSONAL_DONATION_MILESTONES_V121.length-1].points;
export function campPersonalCatchupAvailableV148(counts:CampCountsV121,goals:CampGoalsV121,personalPoints:number){
 if(!whole(personalPoints))return fail('invalid_personal_points');
 const full=CONTRIBUTION_TRACKS_V121.map(t=>campTierV121(counts[t],goals)).every(t=>t===5);
 return full&&personalPoints<PERSONAL_DONATION_TARGET_V148;
}
export function campCanAcceptDonationV148(counts:CampCountsV121,goals:CampGoalsV121,personalPoints:number){
 const catchup=campPersonalCatchupAvailableV148(counts,goals,personalPoints);
 return catchup||CONTRIBUTION_TRACKS_V121.some(t=>campTierV121(counts[t],goals)<5);
}
/** One chosen resource per request. Normal contributions remain capped
 * by the track's capacity. Once the entire realm camp is complete,
 * personal-only catch-up is capped at the last personal milestone
 * (with at most one item's indivisible point overshoot).
 * Default false preserves the historical standalone V121 quote. */
export function quoteCampContributionV121(input:{
 bossId:WorldBossIdV108;track:WorldBossCampTrackV109;itemId:string;quantity:number;
 goals:CampGoalsV121;communityPoints:number;personalPoints:number;
 personalCatchup?:boolean;
}){
 const {bossId,track,itemId,quantity,goals,communityPoints,personalPoints}=input;
 const tierBefore=campTierV121(communityPoints,goals);
 if(!whole(quantity,1,1000000)||!whole(personalPoints))return fail('invalid_contribution_quantity');
 const personalOnly=tierBefore===5&&input.personalCatchup===true&&personalPoints<PERSONAL_DONATION_TARGET_V148;
 if(tierBefore===5&&!personalOnly)return fail('camp_track_complete');
 const entry=campResourcesV121(bossId,track).find(r=>r.itemId===itemId);
 if(!entry)return fail('invalid_contribution_resource');
 const remaining=personalOnly?PERSONAL_DONATION_TARGET_V148-personalPoints:goals[4]-communityPoints;
 const acceptedQuantity=Math.min(quantity,Math.ceil(remaining/entry.points));
 const points=acceptedQuantity*entry.points,nextPersonal=personalPoints+points;
 if(!whole(nextPersonal))return fail('invalid_personal_points');
 const nextCommunity=Math.min(goals[4],communityPoints+points);
 return {policy:WORLD_BOSS_CONTRIBUTION_VERSION_V121,itemId,track,requestedQuantity:quantity,acceptedQuantity,
  pointsPerItem:entry.points,personalPointsAdded:points,communityPointsAdded:nextCommunity-communityPoints,
  personalPoints:nextPersonal,communityPoints:nextCommunity,tierBefore,tierAfter:campTierV121(nextCommunity,goals),
  premiumAwards:personalDonationAwardsV121(personalPoints,nextPersonal),totalDonationPremium:personalDonationPremiumV121(nextPersonal),
  sigilAwards:personalDonationSigilAwardsV121(personalPoints,nextPersonal),totalDonationSigils:personalDonationSigilsV121(nextPersonal)};
}
/** Cumulative five-tier bonuses. All players get the same frozen server-wide
 * snapshot at battle start; personal donation points grant no extra combat buffs. */
export function campBonusesV121(levels:Readonly<Record<WorldBossCampTrackV109,CampTierV121>>){
 if(!levels||CONTRIBUTION_TRACKS_V121.some(t=>!whole(levels[t],0,5)))return fail('invalid_camp_tier');
 return {bossDamageReduction:levels.fortifications*.03,startingHpMultiplier:1+levels.fieldProvisions*.03,
  healingMultiplier:levels.fieldProvisions===5?1.10:1,guardBreakMultiplier:1+levels.siegecraft*.05,
  weakPointMultiplier:levels.siegecraft===5?1.10:1};
}
/** First event target: deliberately demanding against a fixed forecast.
 * Future events should use actual participation, not mid-event HP reductions. */
export function firstWorldBossHpTargetV121(forecastTotalDamage:number){
 if(!whole(forecastTotalDamage,1,8000000000000))return fail('invalid_damage_forecast');
 return Math.ceil(forecastTotalDamage*1.25);
}
