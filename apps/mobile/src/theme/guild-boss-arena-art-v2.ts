import type {ImageSourcePropType} from 'react-native';
/** Reuse shipped artwork, selected by an explicit encounter presentation key.
 * Names are not identifiers. Unknown keys never select an unrelated boss.
 * No new raster bytes or remote artwork downloads. */
const art={
 guild_fallen_oathbreaker:{portrait:require('../../assets/guild-bosses/fallen_oathbreaker.webp'),arena:require('../../assets/card-backgrounds/veilbreak_wide_v2.webp')},
 guild_granite_moss_troll:{portrait:require('../../assets/guild-bosses/granite_moss_troll.webp'),arena:require('../../assets/card-backgrounds/forest_sanctum_wide_v2.webp')},
 guild_veilbound_revenant:{portrait:require('../../assets/guild-bosses/veilbound_revenant.webp'),arena:require('../../assets/card-backgrounds/veilbreak_wide_v2.webp')},
 frostfall:{portrait:require('../../assets/event_collectibles/frostfall_festival/companions/EVT_UNIT_009_Frostbell_Herald.png'),arena:require('../../assets/card-backgrounds/frostfall_wide_v2.webp')},
} satisfies Record<string,{portrait:ImageSourcePropType;arena:ImageSourcePropType}>;
export type GuildBossArenaKeyV2=keyof typeof art;
export function guildBossArenaArtV2(key:unknown):{portrait:ImageSourcePropType;arena:ImageSourcePropType}|undefined{
 return typeof key==='string'&&Object.prototype.hasOwnProperty.call(art,key)?art[key as GuildBossArenaKeyV2]:undefined;
}
