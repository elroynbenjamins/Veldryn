import type {ImageSourcePropType} from 'react-native';
import {COLLECTIBLES} from '../../content/collectibles';
import {combatCompanionDef} from '../../content/combat-companions';
import {itemDef} from '../../content/items';
import {GEAR_RARITIES,itemRarity,type ItemRarity} from '../../core/item-rarity';
import type {JournalAchievementCategory,JournalAchievementTier} from '../../core/adventurers-journal-v42';
import type {PersonalRecordCategory} from '../../core/personal-records-v43';
import type {ProfileCollectionRefV43} from '../../online/profile-extension-v43';
import {companionArtSource} from '../../theme/companion-art';
import {petArtSource} from '../../theme/pet-art';
import {profileBackgroundPreviewById} from '../../theme/profile-background-assets';
import {profileBorderSourceById} from '../../theme/profile-border-assets';
import {skillIcons,type ActivityIconId} from '../../theme/skill-assets';
import {uiIcons} from '../../theme/ui-icons';
import {companionRarityBorder} from '../CompanionPresentation';

/** Rarity line plus its short label, for any showcase option that has one. */
export interface OptionTone{color:string;label:string}

const gearTone=(rarity:ItemRarity,dark:boolean):OptionTone=>{
 const meta=GEAR_RARITIES.find(row=>row.id===rarity)??GEAR_RARITIES[0];
 return {color:dark?meta.color:meta.lightTextColor,label:meta.label};
};
/** Collectible rarities are authored in title case ("Mythic"); gear rarities in lower case. */
const collectibleTone=(rarity:string|undefined,dark:boolean):OptionTone|undefined=>{
 if(!rarity)return undefined;
 const key=rarity.toLowerCase();
 const meta=GEAR_RARITIES.find(row=>row.id===key)
  ??(key==='normal'?GEAR_RARITIES.find(row=>row.id==='common'):undefined);
 return meta?{color:dark?meta.color:meta.lightTextColor,label:rarity}:undefined;
};

export function companionTone(id:string,dark:boolean):OptionTone|undefined{
 const def=combatCompanionDef(id);
 return def?{color:companionRarityBorder(def.rarity,dark),label:def.rarity.toUpperCase()}:undefined;
}
export function collectionRefTone(ref:ProfileCollectionRefV43,dark:boolean):OptionTone|undefined{
 if(ref.kind==='companion')return companionTone(ref.id,dark);
 if(ref.kind==='pet')return collectibleTone(COLLECTIBLES.find(row=>row.id===ref.id)?.rarity,dark);
 if(ref.kind==='item'){try{return gearTone(itemRarity(itemDef(ref.id)),dark)}catch{return undefined}}
 return undefined;
}
export function collectionRefArt(ref:ProfileCollectionRefV43):ImageSourcePropType|undefined{
 return ref.kind==='pet'?petArtSource(ref.id)
  :ref.kind==='companion'?companionArtSource(ref.id)
  :ref.kind==='background'?profileBackgroundPreviewById.get(ref.id)?.source
  :ref.kind==='border'?profileBorderSourceById.get(ref.id)
  :undefined;
}

export const skillOptionIcon=(skillId:string):ImageSourcePropType|undefined=>skillIcons[skillId as ActivityIconId];

const ACHIEVEMENT_ICONS:Record<JournalAchievementCategory,ImageSourcePropType>={
 combat:skillIcons.combat,skills:uiIcons.skills,professions:skillIcons.smithing,exploration:skillIcons.exploration,
 dungeons:uiIcons.dungeon,companions:uiIcons.companions,collections:uiIcons.inventory,account:uiIcons.account,
};
export const achievementIcon=(category:JournalAchievementCategory|undefined)=>category?ACHIEVEMENT_ICONS[category]:uiIcons.quests;

/** Journal tiers reuse the gear rarity ladder so one colour language covers the profile. */
const ACHIEVEMENT_TIER_RARITY:Record<JournalAchievementTier,ItemRarity>={
 novice:'common',adventurer:'uncommon',veteran:'rare',master:'epic',grandmaster:'legendary',
};
export const achievementTone=(tier:JournalAchievementTier|undefined,dark:boolean):OptionTone|undefined=>
 tier?{...gearTone(ACHIEVEMENT_TIER_RARITY[tier],dark),label:tier.toUpperCase()}:undefined;

const RECORD_ICONS:Record<PersonalRecordCategory,ImageSourcePropType>={
 combat:skillIcons.combat,dungeon:uiIcons.dungeon,raid:uiIcons.trials,profession:uiIcons.skills,
 activity:uiIcons.training,companion:uiIcons.companions,party:uiIcons.party,guild:uiIcons.guild,
};
export const recordIcon=(category:PersonalRecordCategory|undefined)=>category?RECORD_ICONS[category]:uiIcons.quests;
