import type {PartyEventDifficulty,PartyEventFamily,PartyEventRankingMetric,PartyEventRewardChoice} from '../core/party-events-live';

/** Player-facing words for Party Events. Ids come from the server; a missing label falls back to
 * a readable form of the id so a newer server never shows a blank. */
export const PARTY_EVENT_FAMILY_COPY:Readonly<Record<PartyEventFamily,{name:string;pitch:string;boss:string}>>={
 broken_caravan:{name:'The Broken Caravan',pitch:'Raiders hit the trade road. Rebuild the wagons and run them through.',boss:'the Raider Warlord'},
 nightfall_hunt:{name:'The Nightfall Hunt',pitch:'Something is hunting the hunters. Track it before the moon sets.',boss:'the Nightfall Beast'},
 broken_wards:{name:'The Broken Wards',pitch:'The old ward stones are failing. Mend them before the breach widens.',boss:'the Unbound'},
 lost_reliquary:{name:'The Lost Reliquary',pitch:'A sealed vault has opened. Reach its heart before it closes again.',boss:'the Reliquary Guardian'},
};
export const PARTY_EVENT_DIFFICULTY_COPY:Readonly<Record<PartyEventDifficulty,{name:string;detail:string}>>={
 standard:{name:'Standard',detail:'For a first run.'},
 veteran:{name:'Veteran',detail:'More supplies to deliver and a tougher finale.'},
 heroic:{name:'Heroic',detail:'For well-geared parties. The toughest finale.'},
};
export const PARTY_EVENT_STAGE_NAMES=['Gather','Decide','Prepare'] as const;
const VOTE_LABELS:Readonly<Record<string,string>>={
 guard_the_wagons:'Guard the wagons',chase_the_raiders:'Chase the raiders',scout_the_pass:'Scout the pass',
 storm_the_camp:'Storm the camp',ambush_the_warlord:'Ambush the warlord',
 track_by_moonlight:'Track by moonlight',set_the_snares:'Set the snares',drive_the_herd:'Drive the herd',
 corner_the_beast:'Corner the beast',bait_the_den:'Bait the den',
 mend_the_runes:'Mend the runes',hold_the_circle:'Hold the circle',burn_the_blight:'Burn the blight',
 seal_the_breach:'Seal the breach',overload_the_wards:'Overload the wards',
 map_the_vaults:'Map the vaults',disarm_the_traps:'Disarm the traps',follow_the_echoes:'Follow the echoes',
 open_the_reliquary:'Open the reliquary',silence_the_guardian:'Silence the guardian',
};
const readable=(id:string)=>id.replace(/_/g,' ').replace(/^./,letter=>letter.toUpperCase());
export const partyEventVoteLabel=(choice:string)=>VOTE_LABELS[choice]??readable(choice);
export const PARTY_EVENT_PREPARATION_COPY:Readonly<Record<string,string>>={
 reinforced:'Reinforced: the party takes less damage in the finale',
 provisions:'Provisions: more healing in the finale',
 specialist:'Specialist: the party hits harder in the finale',
};
export const PARTY_EVENT_REWARD_COPY:Readonly<Record<PartyEventRewardChoice,{name:string;detail:string}>>={
 warrior:{name:"Warrior's Cache",detail:'Gold and combat XP.'},
 artisan:{name:"Artisan's Cache",detail:'Gold and XP for one profession you pick.'},
 /** The gold-only choice. Its server key stays `companion`. */
 companion:{name:"Treasurer's Cache",detail:'Extra Gold and no XP.'},
};
export const PARTY_EVENT_METRIC_COPY:Readonly<Record<PartyEventRankingMetric,{name:string;unit:string}>>={
 depth:{name:'Depth',unit:'tiers'},damage:{name:'Damage',unit:'damage'},support:{name:'Support',unit:'healing'},
 shielding:{name:'Guard',unit:'absorbed'},mechanics:{name:'Mechanics',unit:'interrupts'},
};
/** Ranking titles awarded two days after each finale. */
export const PARTY_EVENT_HONOUR_COPY=[
 {rank:'1st',reward:'Finale Champion title and the Event Champion badge'},
 {rank:'2nd and 3rd',reward:'Finale Vanguard title'},
 {rank:'4th to 10th',reward:'Finale Contender title'},
] as const;
export type PartySigilShopSection='Gear chests'|'Profile sets'|'Pets'|'Name colours'|'Companion';
export const PARTY_SIGIL_SHOP_SECTIONS:readonly PartySigilShopSection[]=['Gear chests','Profile sets','Pets','Name colours','Companion'];
/** One line of what the buyer gets, per offer. */
export const PARTY_SIGIL_OFFER_COPY:Readonly<Record<string,{section:PartySigilShopSection;detail:string}>>={
 psigil_gear_chest_t2:{section:'Gear chests',detail:'One random Tier 2 Party weapon. Every weapon is equally likely.'},
 psigil_gear_chest_t3:{section:'Gear chests',detail:'One random Tier 3 Party weapon or set piece. Every piece is equally likely.'},
 psigil_gear_chest_t4:{section:'Gear chests',detail:'One random Tier 4 Party set piece. Every piece is equally likely.'},
 psigil_gear_chest_t5:{section:'Gear chests',detail:'One random Tier 5 Party weapon. Every weapon is equally likely.'},
 psigil_caravan_border:{section:'Profile sets',detail:'Profile frame. Matches Broken Caravan Road.'},
 psigil_caravan_background:{section:'Profile sets',detail:'Profile background. Matches the Caravan Lantern Frame.'},
 psigil_nightfall_border:{section:'Profile sets',detail:'Profile frame. Matches Nightfall Hunting Grounds.'},
 psigil_nightfall_background:{section:'Profile sets',detail:'Profile background. Matches the Moonfang Frame.'},
 psigil_pet_pack_mule:{section:'Pets',detail:'Event pet from The Broken Caravan.'},
 psigil_pet_moon_pup:{section:'Pets',detail:'Event pet from The Nightfall Hunt.'},
 psigil_name_lantern_gold:{section:'Name colours',detail:'Your name in lantern gold, everywhere it is shown.'},
 psigil_name_moonfang_silver:{section:'Name colours',detail:'Your name in moonfang silver, everywhere it is shown.'},
 psigil_name_ward_teal:{section:'Name colours',detail:'Your name in wardlight teal, everywhere it is shown.'},
 psigil_name_reliquary_violet:{section:'Name colours',detail:'Your name in reliquary violet, everywhere it is shown.'},
 psigil_name_finale_gradient:{section:'Name colours',detail:'A moving gold-to-violet gradient on your name.'},
 psigil_companion_wardling:{section:'Companion',detail:'A support companion that fights beside you.'},
};

/** The line under each boss name on the finale card. Story only: no numbers are promised here. */
export const PARTY_EVENT_BOSS_TAGLINE:Readonly<Record<PartyEventFamily,string>>={
 broken_caravan:'He holds the road with every raider he has left.',
 nightfall_hunt:'It has hunted this ground longer than anyone has lived on it.',
 broken_wards:'What the ward stones held back, now loose.',
 lost_reliquary:'It has guarded the vault since the day it was sealed.',
};
export const PARTY_EVENT_ROLE_COPY:Readonly<Record<'tank'|'damage'|'support',string>>={tank:'Tank',damage:'Damage',support:'Support'};
/** The reward bonus shown on each difficulty. Mirrors rewardValueMultiplier in weekly-party-events-v2. */
export const PARTY_EVENT_DIFFICULTY_BONUS:Readonly<Record<PartyEventDifficulty,string>>={standard:'Normal rewards',veteran:'+20% rewards',heroic:'+35% rewards'};
/** How an event week goes, for the resting screen. */
export const PARTY_EVENT_HOW_IT_WORKS=[
 {title:'Gather',detail:'Play together to earn Event Points and deliver supplies.'},
 {title:'Decide',detail:'Vote on how the story goes on.'},
 {title:'Prepare',detail:'Finish the goal. Extra supplies make the finale easier.'},
 {title:'Finale',detail:'When the week ends your party fights the boss automatically, with the gear each player saved.'},
] as const;
