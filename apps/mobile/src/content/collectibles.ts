import {EVENT_PET_COLLECTIBLES} from './event-collectible-content-active';
import {CORE_PET_COLLECTIBLES} from './core-pets';
import {GUILD_PET_COLLECTIBLES} from './guild-pets-v1';
import {DUNGEON_SHOP_COLLECTIBLES_V1} from './dungeon-shop-collectibles-v1';
import {WORLD_SIGIL_SHOP_COLLECTIBLES_V1} from './world-sigil-shop-collectibles-v1';
import {PARTY_EVENT_COLLECTIBLES_V1} from './party-event-collectibles-v1';
import {EVENTS_RELEASED,DUNGEON_MARKS_SHOP_RELEASED} from '../core/release-flags';

export type CollectibleKind='pet'|'background'|'border';
export type CollectibleTarget='hp'|'attack'|'defense'|'skillXp'|'characterXp'|'gold'|'gatheringYield'|'dropChance'|'actionSpeed'|'cookingSpeed'|'herbalismSpeed'|'healingEffectiveness'|'craftingSpeed'|'dungeonReward'|'fishingSpeed'|'materialPreservation'|'guildContribution';
export type CollectibleGroup='core'|'event'|'legacy'|'profile';
export interface CollectibleDefinition{
  id:string;
  kind:CollectibleKind;
  name:string;
  bonusFamilyId:string;
  target:CollectibleTarget;
  ownedBps:50;
  activeBps:number;
  source:string;
  requiredCharacterLevel?:number;
  event?:string;
  rarity?:string;
  buff?:string;
  description?:string;
  collectionGroup?:CollectibleGroup;
  region?:string;
  nativeSize?:48|64;
}
const entry=(id:string,kind:CollectibleKind,name:string,target:CollectibleTarget,source:string,activeBps=200,requiredCharacterLevel?:number,collectionGroup:CollectibleGroup='profile'):CollectibleDefinition=>({id,kind,name,bonusFamilyId:id,target,ownedBps:50,activeBps:activeBps as number,source,requiredCharacterLevel,collectionGroup});

export const PROFILE_COLLECTIBLES:readonly CollectibleDefinition[]=[
  entry('ironwood-dawn','background','Ironwood Dawn','skillXp','Reach character level 10',200,10,'profile'),
  entry('silverbrook-mist','background','Silverbrook Mist','gatheringYield','Reach character level 20',200,20,'profile'),
  entry('oathglass-hall','background','Oathglass Hall','hp','Reach character level 25',200,25,'profile'),
  entry('guild-border-silver','border','Fellowship Silver','guildContribution','Guild Token Shop · Guild Level 2',200,undefined,'profile'),
  entry('guild-border-emerald','border','Verdant Covenant','skillXp','Guild Token Shop · Guild Level 8',200,undefined,'profile'),
  entry('guild-border-royal','border','Royal Concord','defense','Guild Token Shop · Guild Level 14',200,undefined,'profile'),
  entry('bg_harvestwake','background','Golden Fields','gold','Harvestwake event shop',200,undefined,'event'),
  entry('bg_grand_storehouse','background','Grand Storehouse','gatheringYield','Harvestwake reputation milestone',200,undefined,'event'),
  entry('bg_spirit_storehouse','background','Spirit Storehouse','defense','Guardian Lantern discovery',200,undefined,'event'),
  entry('frame_amber_vine','border','Amber Vine','defense','Harvestwake reputation milestone',200,undefined,'event'),
  entry('frame_wheat_crown','border','Wheat Crown','gold','Harvestwake event shop',200,undefined,'event'),
  entry('frame_gloamward','border','Gloamward Frame','dropChance','Veilbreak event shop',200,undefined,'event'),
];

export const COLLECTIBLES:readonly CollectibleDefinition[]=[
  ...CORE_PET_COLLECTIBLES,
  ...GUILD_PET_COLLECTIBLES,
  ...(DUNGEON_MARKS_SHOP_RELEASED?DUNGEON_SHOP_COLLECTIBLES_V1:[]),
  // Always resolvable by id so an owned piece has its name and bonus; the
  // account catalogue hides unowned ones until the World Boss is released.
  ...WORLD_SIGIL_SHOP_COLLECTIBLES_V1,
  // Party Sigil Shop rewards are registered unconditionally: an owned reward must always resolve
  // its name and bonus. Unowned rows are kept out of the journal by collectibleCatalogForState.
  ...PARTY_EVENT_COLLECTIBLES_V1,
  ...(EVENTS_RELEASED?EVENT_PET_COLLECTIBLES:[]),
  // The authored event backgrounds/borders below are unreleased Harvestwake
  // prototypes. Retain their definitions for future authoring, not the journal.
  ...PROFILE_COLLECTIBLES.filter(row=>row.collectionGroup!=='event'),
];

export const COLLECTIBLE_TARGET_LABELS:Record<CollectibleTarget,string>={hp:'Maximum HP',attack:'Attack',defense:'Defense',skillXp:'Skill XP',characterXp:'Combat XP',gold:'Ordinary combat Gold',gatheringYield:'Ordinary gathered materials',dropChance:'Ordinary drop chance',actionSpeed:'Combat & Gathering Speed',cookingSpeed:'Cooking speed',herbalismSpeed:'Herbalism speed',healingEffectiveness:'Healing effectiveness',craftingSpeed:'Crafting speed',dungeonReward:'Dungeon reward quantity',fishingSpeed:'Fishing speed',materialPreservation:'Material preservation',guildContribution:'Guild contribution'};

export function validateCollectibleCatalog(catalog:readonly CollectibleDefinition[]=COLLECTIBLES){
  const ids=new Set<string>();
  for(const row of catalog){
    if(!row.id||ids.has(row.id)||row.ownedBps!==50||row.activeBps<200||!COLLECTIBLE_TARGET_LABELS[row.target])throw new Error(`Invalid collectible ${row.id}`);
    if(row.kind==='pet'&&!row.collectionGroup)throw new Error(`Pet ${row.id} is missing collectionGroup.`);
    ids.add(row.id);
  }
}
validateCollectibleCatalog();
