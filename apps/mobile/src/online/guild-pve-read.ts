import {ShortLivedReadCache} from '../core/short-lived-read-cache';
import {guildPveBoard,myGuild} from './social';
import type {GuildPveEncounter} from '../core/guild-pve-encounters';

/**
 * Guild-boss progress is a scoped snapshot, not a global leaderboard.
 * Always confirm current membership before serving cached content. No
 * membership means no cached board, and mutations remain server-authoritative.
 */
const bossReads=new ShortLivedReadCache<GuildPveEncounter[]>(25_000);
export async function loadGuildPveBoard(force=false,characterId?:string):Promise<GuildPveEncounter[]>{
 // Passive Home/Week/raid reads may share only an overlapping membership
 // verification. Force reads after mutations always start a fresh check.
 const membership=await myGuild(!force);
 if(!membership){bossReads.clear();return [];}
 return bossReads.read(membership.account_id+':'+membership.guild_id+':'+(characterId??'unknown'),()=>guildPveBoard(),force);
}
export function invalidateGuildPveBoard(){bossReads.clear();}

/** One opportunistic warm read; entry still requires a fresh membership check. */
export async function prefetchGuildPveBoard(characterId:string){await loadGuildPveBoard(false,characterId);}
