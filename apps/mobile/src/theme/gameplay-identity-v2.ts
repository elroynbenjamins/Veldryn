import type {ThemeColors} from './theme';

// Gameplay identity is independent from item rarity, semantic feedback and
// legacy base theme compatibility. UI 2.0 uses a fixed dark palette.
// Use accents on neutral surfaces only.
export const GAMEPLAY_ACCENTS_V2={
  "combat": [
    "#DC9090",
    "#963C46"
  ],
  "gathering": [
    "#89CB99",
    "#286842"
  ],
  "crafting": [
    "#E4B37E",
    "#87501E"
  ],
  "magic": [
    "#C4A9F0",
    "#65439A"
  ],
  "dungeons": [
    "#8DBCEB",
    "#285D92"
  ],
  "social": [
    "#83D0CD",
    "#176B69"
  ],
  "events": [
    "#E4B5E4",
    "#85447F"
  ],
  "companions": [
    "#D5B88C",
    "#765329"
  ],
  "quests": [
    "#E1CB83",
    "#755C16"
  ],
  "inventory": [
    "#A9B6ED",
    "#465995"
  ]
} as const;
export type GameplayDomainV2=keyof typeof GAMEPLAY_ACCENTS_V2;
export function gameplayAccentV2(theme:Pick<ThemeColors,'dark'>,domain:GameplayDomainV2):string {
 return GAMEPLAY_ACCENTS_V2[domain][theme.dark?0:1];
}
