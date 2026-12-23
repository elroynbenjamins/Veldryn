import type {ImageSourcePropType} from 'react-native';
import type {RankingBoardId,RankingGroup} from '../core/rankings';
import {smallSkillIcons} from './skill-assets';

/** Per-board art, drawn from sprites VELDRYN already ships.
 *
 * A board gets its own icon only where authored art actually depicts the thing
 * it ranks: every profession has its activity sprite, and Gold has the coins.
 * The rest fall back to their group's icon rather than borrowing a sprite that
 * means something else - a pickaxe beside "Bosses Defeated" would be worse than
 * no icon at all. These are presentation only; board ids and scores never
 * change with them. */
const BOARD_ART:Partial<Record<RankingBoardId,ImageSourcePropType>>={
  gold:require('../../assets/currency/gold-coins.webp'),
  mining:smallSkillIcons.mining,
  woodcutting:smallSkillIcons.woodcutting,
  fishing:smallSkillIcons.fishing,
  smithing:smallSkillIcons.smithing,
  cooking:smallSkillIcons.cooking,
  herbalism:smallSkillIcons.herbalism,
  alchemy:smallSkillIcons.alchemy,
  exploration:smallSkillIcons.exploration,
  tailoring:smallSkillIcons.tailoring,
  enchanting:smallSkillIcons.enchanting,
  faith:smallSkillIcons.faith,
  dungeon_clears:require('../../assets/navigation-icons-v4/dungeon.webp'),
  dungeon_tier:require('../../assets/navigation-icons-v4/dungeon.webp'),
  dungeon_speed:require('../../assets/navigation-icons-v4/dungeon.webp'),
  event_points:require('../../assets/ui-icons-v2/small/events.webp'),
  events_joined:require('../../assets/ui-icons-v2/small/events.webp'),
  character_level_total:require('../../assets/ui-icons-v2/small/character.webp'),
  character_level_best:require('../../assets/ui-icons-v2/small/character.webp'),
  profession_total:require('../../assets/ui-icons-v2/small/skills.webp'),
  // Combat Power is a combat rating and Monsters Defeated is combat done, so
  // both take the combat sprite. Bosses Defeated deliberately does not: one
  // sprite on two adjacent boards would make them look like the same board.
  combat_power:smallSkillIcons.combat,
  monster_kills:smallSkillIcons.combat,
  // Achievement Score is earned in the Adventurer's Journal.
  achievement_score:require('../../assets/navigation-icons-v4/quests.webp'),
};
const GROUP_ART:Record<RankingGroup,ImageSourcePropType>={
  Account:require('../../assets/ui-icons-v2/small/account.webp'),
  Professions:require('../../assets/ui-icons-v2/small/skills.webp'),
  Competitive:require('../../assets/navigation-icons-v4/training.webp'),
  Dungeons:require('../../assets/navigation-icons-v4/dungeon.webp'),
  Events:require('../../assets/ui-icons-v2/small/events.webp'),
  Guilds:require('../../assets/navigation-icons-v4/guild.webp'),
};
export function rankingGroupArt(group:RankingGroup):ImageSourcePropType{return GROUP_ART[group];}
export function rankingBoardArt(board:RankingBoardId,group:RankingGroup):ImageSourcePropType{
  return BOARD_ART[board]??GROUP_ART[group];
}
/** True where the board shows art of its own rather than its group's. Used by
 * the tests that keep this map honest, never by layout. */
export function rankingBoardHasOwnArt(board:RankingBoardId):boolean{
  return Object.prototype.hasOwnProperty.call(BOARD_ART,board);
}
