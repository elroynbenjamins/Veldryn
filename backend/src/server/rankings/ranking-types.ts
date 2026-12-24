export const RANKING_PROFESSION_BOARDS=['mining','woodcutting','fishing','smithing','cooking','herbalism','alchemy','hunting','exploration','tailoring','enchanting','faith'] as const;
export type RankingProfessionBoard=typeof RANKING_PROFESSION_BOARDS[number];
/** Account-wide save-derived boards served by the same ranking pipeline. */
export const RANKING_ACCOUNT_STAT_BOARDS=['character_level_total','character_level_best','gold','monster_kills','boss_kills','combat_power'] as const;
export type RankingAccountStatBoard=typeof RANKING_ACCOUNT_STAT_BOARDS[number];
/** Guild totals summed from member scores; Guild Level is the 'guild' board. There are no event boards: those standings belong inside Party Events and World Bosses. */
export const RANKING_GUILD_BOARDS=['guild_combat_power','guild_profession_levels'] as const;
export type RankingGuildBoard=typeof RANKING_GUILD_BOARDS[number];
export type RankingBoardId='profession_total'|RankingProfessionBoard|RankingAccountStatBoard|RankingGuildBoard|'arena_rating'|'arena_wins'|'dungeon_tier'|'dungeon_clears'|'dungeon_speed'|'achievement_score'|'guild';
export type RankingEntityType='account'|'guild';
export interface RankingEntryProjection{accountId?:string;playerBadges?:{staff:'admin'|'moderator'|null;supporter:boolean;validUntilMs:number};rank:number;entityType:RankingEntityType;displayName:string;guildTag?:string|null;guildTagColorId?:string|null;subtitle?:string;value:number;secondaryValue?:number;detail?:string;isSelf:boolean;}
export interface RankingSelfProjection{listed:boolean;rank?:number;value:number;secondaryValue?:number;detail?:string;reason?:string;topPercent?:number;}
export interface RankingBoardProjection{board:RankingBoardId;title:string;description:string;unit:string;prestigeOnly:true;seasonId?:string;generatedAtMs:number;entries:RankingEntryProjection[];self?:RankingSelfProjection;totalRanked?:number;nearby?:RankingEntryProjection[];}
