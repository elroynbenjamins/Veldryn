import {STANDARD_REWORK_FRAME_REVIEW} from './profile-standard-replacement-frames';
import type {ImageSourcePropType} from 'react-native';
import {EVENT_DECORATIONS} from './event-decoration-assets-active';
import {WAVE2_ART} from './profile-cosmetic-wave2-assets';
import {PARTY_EVENT_BORDER_ART} from './party-event-cosmetic-art';

export const profileBorderSourceById=new Map<string,ImageSourcePropType>([
  ['cosmetic:frostbound:chime-frame',require('../../assets/profile-borders/animated-frostbound-chime-v2.webp')],
  ['cosmetic:amberglass:loop-frame',require('../../assets/profile-borders/animated-amberglass-loop-v2.webp')],
  ['cosmetic:briarbound:verdant-frame',require('../../assets/profile-borders/animated-briarbound-v2.webp')],
  ['frame_gloamward',require('../../assets/profile-borders/frame_gloamward.png')],
  // Static surfaces (showcase headline, collections) need every animated frame, not only the animated renderer.
  ...WAVE2_ART.map(({borderId,border}):[string,ImageSourcePropType]=>[borderId,border]),
  ...STANDARD_REWORK_FRAME_REVIEW.filter(row=>row.ready).map(row=>[row.borderId,row.source] as [string,ImageSourcePropType]),
  ['frame_frostfall_aurora_bellframe',require('../../assets/profile-borders/frame_frostfall_aurora_bellframe.webp')],
  ['guild-border-silver',require('../../assets/profile-borders/guild-border-silver.png')],
  ['guild-border-emerald',require('../../assets/profile-borders/guild-border-emerald.png')],
  ['guild-border-royal',require('../../assets/profile-borders/guild-border-royal.png')],
  ['dungeon:asterfall:briarbound-frame',require('../../assets/profile-borders/dungeon-asterfall-briarbound-frame.webp')],
  ['dungeon:sunscar:amberglass-loop',require('../../assets/profile-borders/dungeon-sunscar-amberglass-loop.webp')],
  ['dungeon:frostmarch:frostbound-chime',require('../../assets/profile-borders/dungeon-frostmarch-frostbound-chime.webp')],
  ['WBS_HOLLOWROOT_BORDER',require('../../assets/profile-borders/world-boss-hollowroot-living-roots.webp')],
  ['WBS_SUNSCAR_BORDER',require('../../assets/profile-borders/world-boss-sunscar-bronze-and-ember.webp')],
  ['WBS_FROSTMARCH_BORDER',require('../../assets/profile-borders/world-boss-frostmarch-ice-rune.webp')],
  // Party Sigil Shop frames.
  ...PARTY_EVENT_BORDER_ART.map(([id,source]):[string,ImageSourcePropType]=>[id,source]),
  ...EVENT_DECORATIONS.map(({borderId,border}):[string,ImageSourcePropType]=>[borderId,border]),
]);

/** The approved-for-review dedicated art IDs take precedence over reward fallbacks. */
const dedicatedStandardFrameIds=new Set(['cosmetic:frostbound:chime-frame','cosmetic:amberglass:loop-frame','cosmetic:briarbound:verdant-frame']);
export function resolveProfileBorderArtworkId(id:string|undefined,fallbackId?:string){
 return id&&dedicatedStandardFrameIds.has(id)&&profileBorderSourceById.has(id)?id:(fallbackId??id??'');
}
