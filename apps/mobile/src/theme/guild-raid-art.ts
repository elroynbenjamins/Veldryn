import type {ImageSourcePropType} from 'react-native';
import type {GuildPvePresentation} from '../core/guild-pve-encounters';

// Frostfall uses the shipped matching Herald artwork until a dedicated boss-size asset is available.
// Shared artwork for the raid card, combat arena and seasonal event overview.
export const guildRaidBossArtwork:Record<GuildPvePresentation['visualKey'],ImageSourcePropType>={
 treant:require('../../assets/monsters/ancient_treant.webp'),fallen_knight:require('../../assets/monsters/fallen_knight.webp'),forest_troll:require('../../assets/monsters/forest_troll.webp'),veilbreak:require('../../assets/monsters/oathglass_revenant.webp'),
 guild_fallen_oathbreaker:require('../../assets/guild-bosses/fallen_oathbreaker.webp'),guild_granite_moss_troll:require('../../assets/guild-bosses/granite_moss_troll.webp'),guild_veilbound_revenant:require('../../assets/guild-bosses/veilbound_revenant.webp'),harvestwake:require('../../assets/events/harvestwake/guardian-master-v2.webp'),merchant_guild:require('../../assets/monsters/oathbound_squire.webp'),frostfall:require('../../assets/event_collectibles/frostfall_festival/companions/EVT_UNIT_009_Frostbell_Herald.png'),default_event:require('../../assets/monsters/oathglass_revenant.webp'),
};
