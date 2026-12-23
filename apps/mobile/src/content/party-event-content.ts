import type {PartyEventDifficulty,PartyEventFamily,PartyEventRankingMetric,PartyEventRewardChoice} from '../core/party-events-live';

/** Player-facing words for Party Events. Ids come from the server; a missing label falls back to
 * a readable form of the id so a newer server never shows a blank. */
export const PARTY_EVENT_FAMILY_COPY:Readonly<Record<PartyEventFamily,{name:string;pitch:string;boss:string}>>={
 broken_caravan:{name:'The Broken Caravan',pitch:'Raiders hit the trade road. Rebuild the wagons and run them through.',boss:'the Roadbreaker Warlord'},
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
/** What the three stages are called inside each story. The work is the same (gather, decide,
 * prepare); the road reads as that story's own journey. Keep each name to one short word. */
export const PARTY_EVENT_FAMILY_STAGE_NAMES:Readonly<Record<PartyEventFamily,readonly [string,string,string]>>={
 broken_caravan:['Salvage','Route','Escort'],
 nightfall_hunt:['Track','Stalk','Corner'],
 broken_wards:['Mend','Hold','Seal'],
 lost_reliquary:['Descend','Unlock','Breach'],
};
/** What the supplies are for in each story, shown above the supply list. */
/** The party path. A sign is what the party sees before it votes; a node is what the path held.
 * The numbers in these lines are checked against the server's rules by the app test. */
export const PARTY_EVENT_PATH_SIGN_COPY:Readonly<Record<'contract'|'cache'|'camp'|'danger'|'unknown',{word:string;mark:string;hint:string}>>={
 contract:{word:'Contract',mark:'≣',hint:'Always an extra party contract.'},
 cache:{word:'Cache',mark:'◆',hint:'Usually supplies lifted. Sometimes a toll.'},
 camp:{word:'Camp',mark:'▲',hint:'Usually a rest. Sometimes a shrine.'},
 danger:{word:'Danger',mark:'!',hint:'Plunder, an encounter, an elite or an ambush.'},
 unknown:{word:'Unknown',mark:'?',hint:'Anything, most often a fight, plunder or an ambush.'},
};
/** Each story's own name for the five signs. What a sign can hide is the same in every story. */
export const PARTY_EVENT_PATH_STORY_SIGNS:Readonly<Record<PartyEventFamily,Readonly<Record<'contract'|'cache'|'camp'|'danger'|'unknown',string>>>>={
 broken_caravan:{contract:'Wagon job',cache:'Lost cargo',camp:'Roadside fire',danger:'Raider tracks',unknown:'Side road'},
 nightfall_hunt:{contract:'Trapper\'s request',cache:'Hunter\'s stash',camp:'Hunting blind',danger:'Fresh kill',unknown:'Moonless trail'},
 broken_wards:{contract:'Mender\'s call',cache:'Rune cache',camp:'Standing stone',danger:'Blighted ground',unknown:'Flickering ward'},
 lost_reliquary:{contract:'Surveyor\'s mark',cache:'Sealed alcove',camp:'Quiet chamber',danger:'Sprung trap',unknown:'Echoing hall'},
};
/** Each story's own enemies on the path. Mirrors PARTY_EVENT_PATH_ENEMIES in weekly-party-path-v1
 * (a test checks the names against it). */
export const PARTY_EVENT_PATH_ENEMY_NAMES:Readonly<Record<PartyEventFamily,Readonly<Record<'encounter'|'elite',string>>>>={
 broken_caravan:{encounter:'Roadside Raiders',elite:'Raid Captain'},
 nightfall_hunt:{encounter:'Moonfang Pack',elite:'Den Mother'},
 broken_wards:{encounter:'Blighted Wisps',elite:'Ward-Eater'},
 lost_reliquary:{encounter:'Vault Sentries',elite:'Echo Warden'},
};
/** A sign as one story shows it: the story's word, the shared mark and hint. */
export const partyEventPathSign=(family:PartyEventFamily,sign:'contract'|'cache'|'camp'|'danger'|'unknown')=>
 ({...PARTY_EVENT_PATH_SIGN_COPY[sign],word:PARTY_EVENT_PATH_STORY_SIGNS[family]?.[sign]??PARTY_EVENT_PATH_SIGN_COPY[sign].word});
/** The name of a walked node in one story: fights carry the story's enemy. */
export const partyEventPathNodeName=(family:PartyEventFamily,node:keyof typeof PARTY_EVENT_PATH_NODE_COPY)=>
 node==='encounter'||node==='elite'?PARTY_EVENT_PATH_ENEMY_NAMES[family]?.[node]??PARTY_EVENT_PATH_NODE_COPY[node].name:PARTY_EVENT_PATH_NODE_COPY[node].name;
export const PARTY_EVENT_PATH_NODE_COPY:Readonly<Record<'contract'|'cache'|'toll'|'camp'|'shrine'|'plunder'|'ambush'|'encounter'|'elite',{name:string;mark:string;good:boolean;effect:string}>>={
 contract:{name:'Contract',mark:'≣',good:true,effect:'One extra party contract at half the usual time.'},
 cache:{name:'Cache',mark:'◆',good:true,effect:'Lifts 40% of one required supply order.'},
 toll:{name:'Toll',mark:'●',good:true,effect:'Adds 25% to one supply order. +3% damage in the finale.'},
 camp:{name:'Camp',mark:'▲',good:true,effect:'+3 seconds on every finale tier.'},
 shrine:{name:'Shrine',mark:'✦',good:true,effect:'+6% damage in the finale, but 2 seconds less per tier.'},
 plunder:{name:'Plunder',mark:'★',good:true,effect:'The finale boss starts with 3% less health.'},
 ambush:{name:'Ambush',mark:'✕',good:false,effect:'3% less damage in the finale.'},
 encounter:{name:'Encounter',mark:'♞',good:true,effect:'Your saved characters fight. Win: +4% finale damage and 3 Event Points. Lose: 2% less damage.'},
 elite:{name:'Elite',mark:'♜',good:true,effect:'A harder fight. Win: +5% finale damage, +2 seconds per tier and 5 Event Points. Lose: 3% less damage.'},
};
/** The short line of a fought encounter, by node and result. */
export const PARTY_EVENT_PATH_FIGHT_LINES:Readonly<Record<'encounter'|'elite',{won:string;lost:string}>>={
 encounter:{won:'Won · +4% finale damage, +3 Event Points',lost:'Lost · 2% less finale damage'},
 elite:{won:'Won · +5% finale damage, +2s per tier, +5 Event Points',lost:'Lost · 3% less finale damage'},
};
/** What a walked fork did, as one short line. {quantity}, {item} and {points} are filled in by the screen. */
export function partyEventPathOutcome(fork:{node:string|null;outcome?:{itemId?:string;quantity?:number;points?:number;pending?:boolean;fought?:boolean;won?:boolean}|null}):{template:string;quantity:number;itemId:string|null}{
 const outcome=fork.outcome??{},quantity=Number(outcome.quantity??outcome.points??0),itemId=outcome.itemId??null;
 const line=(template:string)=>({template,quantity,itemId});
 switch(fork.node){
  case 'contract':return line('Extra contract added');
  case 'cache':return itemId?line('{quantity} {item} lifted'):line('+{points} Event Points');
  case 'toll':return itemId?line('{quantity} more {item} · +3% finale damage'):line('+3% finale damage');
  case 'camp':return line('+3s per finale tier');
  case 'shrine':return line('+6% finale damage, 2s less per tier');
  case 'plunder':return line('Boss has 3% less health');
  case 'ambush':return line('3% less finale damage');
  case 'encounter':case 'elite':return line(outcome.pending?'The fight is being decided':outcome.fought===false?'Not fought: fewer than two saved characters'
   :PARTY_EVENT_PATH_FIGHT_LINES[fork.node][outcome.won?'won':'lost']);
  default:return line('');
 }
}
export const PARTY_EVENT_PATH_GUIDE={
 title:'Party path',
 intro:'Each day your party votes on one of three paths. You see the sign, not what is behind it.',
 rows:[
  ...(['contract','cache','camp','danger','unknown'] as const).map(sign=>({mark:PARTY_EVENT_PATH_SIGN_COPY[sign].mark,title:PARTY_EVENT_PATH_SIGN_COPY[sign].word+' sign',text:PARTY_EVENT_PATH_SIGN_COPY[sign].hint})),
  ...(['contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite'] as const).map(node=>({mark:PARTY_EVENT_PATH_NODE_COPY[node].mark,title:PARTY_EVENT_PATH_NODE_COPY[node].name,text:PARTY_EVENT_PATH_NODE_COPY[node].effect})),
 ],
 notes:[
  'The most votes win. A tie goes to the party leader.',
  'A fork is decided when everyone has voted or the day ends. If nobody votes, the trail picks.',
  'A fight uses the gear each member saved for the finale. It needs at least two saved characters.',
  'There are six forks, one a day. The seventh day is the finale.',
  'No path can end the event. A bad one costs reward, not the run.',
 ],
} as const;
/** The path guide in one story's words: its five signs, then everything a path can hold. */
export function partyEventPathGuide(family:PartyEventFamily){
 return {...PARTY_EVENT_PATH_GUIDE,rows:[
  ...(['contract','cache','camp','danger','unknown'] as const).map(sign=>({mark:PARTY_EVENT_PATH_SIGN_COPY[sign].mark,title:partyEventPathSign(family,sign).word,text:PARTY_EVENT_PATH_SIGN_COPY[sign].hint})),
  ...(['contract','cache','toll','camp','shrine','plunder','ambush','encounter','elite'] as const).map(node=>({mark:PARTY_EVENT_PATH_NODE_COPY[node].mark,
   title:node==='encounter'||node==='elite'?PARTY_EVENT_PATH_NODE_COPY[node].name+': '+partyEventPathNodeName(family,node):PARTY_EVENT_PATH_NODE_COPY[node].name,text:PARTY_EVENT_PATH_NODE_COPY[node].effect})),
 ]};
}
export const PARTY_EVENT_CONTRACT_GUIDE={
 title:'Party contracts',
 intro:'Shared goals for this stage. The whole party fills them by playing.',
 notes:[
  'Each finished contract pays 2 Event Points to every member who did their part, up to 20 from contracts in one event.',
  'Doing your part means a quarter of an equal share of the time.',
  'Time spent after a contract is done no longer counts for it.',
  'An extra contract from the party path can be filled in any stage.',
 ],
} as const;
/** Party contracts. What each kind counts is the same in every story; the name tells the story. */
export const PARTY_EVENT_CONTRACT_COUNTS:Readonly<Record<'combat'|'elite'|'gathering'|'crafting',string>>={
 combat:'Any hunt or fight counts.',
 elite:'Only fights against elite enemies and bosses count.',
 gathering:'Woodcutting, mining, herbalism and fishing count.',
 crafting:'Crafting, refining and alchemy count.',
};
export const PARTY_EVENT_CONTRACT_NAMES:Readonly<Record<PartyEventFamily,Readonly<Record<'combat'|'elite'|'gathering'|'crafting',string>>>>={
 broken_caravan:{combat:'Drive off the raiders',elite:'Hunt the raid captains',gathering:'Restock the wagons',crafting:'Repair the wagons'},
 nightfall_hunt:{combat:'Thin the pack',elite:'Bring down the pack leaders',gathering:'Lay in bait and snares',crafting:'Make the hunting gear'},
 broken_wards:{combat:'Hold the breach',elite:'Break the unbound champions',gathering:'Quarry the ward stone',crafting:'Carve the runes'},
 lost_reliquary:{combat:'Clear the halls',elite:'Fell the vault wardens',gathering:'Gather lamp oil and rope',crafting:'Forge the vault keys'},
};
export const PARTY_EVENT_SUPPLY_PURPOSE:Readonly<Record<PartyEventFamily,string>>={
 broken_caravan:'Mostly wood: the wagons have to be rebuilt before they can roll.',
 nightfall_hunt:'Mostly herbs: bait, salves and scent to stay on the trail.',
 broken_wards:'Herbs and stone in equal parts, to cleanse and reset the ward stones.',
 lost_reliquary:'Mostly ore: tools and braces to hold the vault open.',
};
const readable=(id:string)=>id.replace(/_/g,' ').replace(/^./,letter=>letter.toUpperCase());
/** Each story's own name for the three preparations. The effect is the same in every story. */
const PREPARATION_NAMES:Readonly<Record<PartyEventFamily,Readonly<Record<string,string>>>>={
 broken_caravan:{reinforced:'Plated wagons',provisions:'Field rations',specialist:'Hired crossbows'},
 nightfall_hunt:{reinforced:'Hide armour',provisions:"Hunter's stew",specialist:'Barbed snares'},
 broken_wards:{reinforced:'Runed bulwark',provisions:'Warding incense',specialist:'Focus rods'},
 lost_reliquary:{reinforced:'Vault braces',provisions:'Lamp oil and salves',specialist:'Seal breakers'},
};
/** Mirrors deriveVerifiedPartyBossPreparation in weekly-party-boss-v2. Each one helps in the
 * race against the finale clock. */
const PREPARATION_EFFECT:Readonly<Record<string,string>>={
 reinforced:'7 more seconds on every finale tier, and the party takes less damage',
 provisions:'the party acts 8% faster in the finale, and heals more',
 specialist:'the party deals 8% more damage in the finale',
};
export const partyEventPreparationParts=(family:PartyEventFamily,preparation:string):{name:string;effect:string}|null=>{
 const effect=PREPARATION_EFFECT[preparation];
 return effect?{name:PREPARATION_NAMES[family]?.[preparation]??readable(preparation),effect}:null;
};
/** What the finale boss of each story does, and what helps. Mirrors the boss kits in
 * weekly-party-boss-traits-v90. Each tier is a race against a 90 second clock, so the advice is
 * about winning that race; no numbers are promised here. */
export const PARTY_EVENT_BOSS_BRIEFING:Readonly<Record<PartyEventFamily,{does:string;bring:string}>>={
 broken_caravan:{does:'Cleaves the whole party and leaves it taking more damage, then hits one target very hard.',bring:'Raw damage, and a tank if your party is fragile.'},
 nightfall_hunt:{does:'Makes the whole party bleed and finishes off anyone left wounded. It never shields itself.',bring:'Raw damage: every hit counts. Healing if your party is fragile.'},
 broken_wards:{does:'Hides behind shields and weakens the damage your party deals.',bring:'Interrupts to stop its shields, and cleanses for the weakening.'},
 lost_reliquary:{does:'Shadow that lingers on the whole party, from behind the largest shields of any boss.',bring:'Interrupts above all: every shield it raises costs you time.'},
};
/** The boss's named casts and stances, as the finale replay calls them out. Ids come from
 * weekly-party-boss-traits-v90; an unknown id falls back to a readable form of itself. */
const BOSS_MOVES:Readonly<Record<string,string>>={
 PE_V90_RALLY_CLEAVE:'Rallying Cleave',PE_V90_REINFORCED_SWING:'Reinforced Swing',PE_V90_CARAVAN_FORMATION:'Shield Formation',PE_V90_CARAVAN_LAST_STAND:'Last Stand',
 PE_V90_RENDING_HOWL:'Rending Howl',PE_V90_HUNTER_LUNGE:'Hunter Lunge',PE_V90_NIGHTFALL_SHROUD:'Nightfall Shroud',PE_V90_NIGHTFALL_LAST_HUNT:'The Last Hunt',
 PE_V90_RUNE_STORM:'Rune Storm',PE_V90_STONE_HEART:'Stone Heart',PE_V90_WARD_IGNITION:'Ward Ignition',PE_V90_WARD_FRACTURE:'Ward Fracture',
 // The enemies of the party path.
 PE_ENC_RAIDER_VOLLEY:'Arrow Volley',PE_ENC_RAIDER_RUSH:'Raider Rush',PE_ENC_RAIDER_DESPERATION:'Desperation',
 PE_ENC_CAPTAIN_WAR_CRY:'War Cry',PE_ENC_CAPTAIN_CLEAVER:'Captain\'s Cleaver',PE_ENC_CAPTAIN_NO_QUARTER:'No Quarter',
 PE_ENC_PACK_HARRY:'Harrying Bites',PE_ENC_PACK_POUNCE:'Pounce',PE_ENC_PACK_FRENZY:'Frenzy',
 PE_ENC_DEN_HOWL:'Den Howl',PE_ENC_DEN_MAUL:'Maul',PE_ENC_DEN_FURY:'Mother\'s Fury',
 PE_ENC_WISP_FLARE:'Blight Flare',PE_ENC_WISP_SPARK:'Spark',PE_ENC_WISP_SURGE:'Surge',
 PE_ENC_EATER_DRAIN:'Rune Drain',PE_ENC_EATER_BITE:'Devouring Bite',PE_ENC_EATER_GORGED:'Gorged',
 PE_ENC_SENTRY_SWEEP:'Halberd Sweep',PE_ENC_SENTRY_STRIKE:'Measured Strike',PE_ENC_SENTRY_ALARM:'Alarm',
 PE_ENC_WARDEN_ECHO:'Resounding Echo',PE_ENC_WARDEN_JUDGMENT:'Judgment',PE_ENC_WARDEN_LOCKDOWN:'Lockdown',
 PE_V90_SHADOW_ECHO:'Shadow Echo',PE_V90_MIRROR_VEIL:'Mirror Veil',PE_V90_RELIQUARY_REFLECTION:'Reflection',PE_V90_RELIQUARY_FRACTURED_MIRROR:'Fractured Mirror',
};
export const partyEventBossMoveKnown=(id:string)=>Object.prototype.hasOwnProperty.call(BOSS_MOVES,id);
export const partyEventBossMoveName=(id:string|undefined)=>!id?'':BOSS_MOVES[id]??readable(id.replace(/^PE_(V\d+_)?/,'').toLowerCase());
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
 {title:'Choose',detail:'Each day your party votes on one of three hidden paths.'},
 {title:'Prepare',detail:'Finish the goal. Extra supplies make the finale easier.'},
 {title:'Finale',detail:'When the week ends your party fights the boss automatically, with the gear each player saved.'},
] as const;
