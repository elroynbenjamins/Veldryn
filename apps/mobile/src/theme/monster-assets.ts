import {ImageSourcePropType} from 'react-native';
import {MonsterDef} from '../content/monsters';
export const monsterPortraits:Record<MonsterDef['id'],ImageSourcePropType>={
 MOSS_RAT:require('../../assets/monsters/moss_rat.webp'),FIELD_WISP:require('../../assets/monsters/field_wisp.webp'),ROADSIDE_BOAR:require('../../assets/monsters/roadside_boar.webp'),SILVERFIN_SWARM:require('../../assets/monsters/silverfin_swarm.webp'),IRONWOOD_WOLF:require('../../assets/monsters/ironwood_wolf.webp'),
 VENOM_WEAVER:require('../../assets/monsters/venom_weaver.webp'),THORNLING:require('../../assets/monsters/thornling.webp'),BRIAR_HUSK:require('../../assets/monsters/briar_husk.webp'),MIRE_HERON:require('../../assets/monsters/mire_heron.webp'),FOREST_TROLL:require('../../assets/monsters/forest_troll.webp'),
 ANCIENT_TREANT:require('../../assets/monsters/ancient_treant.webp'),CAVE_SKITTER:require('../../assets/monsters/cave_skitter.webp'),IRONBACK_MOLE:require('../../assets/monsters/ironback_mole.webp'),ECHO_BAT:require('../../assets/monsters/echo_bat.webp'),RUNEBOUND_MINER:require('../../assets/monsters/runebound_miner.webp'),
 GLOAM_MITE:require('../../assets/monsters/gloam_mite.webp'),LANTERN_WRETCH:require('../../assets/monsters/lantern_wretch.webp'),DROWNED_PILGRIM:require('../../assets/monsters/drowned_pilgrim.webp'),OATHBOUND_SQUIRE:require('../../assets/monsters/oathbound_squire.webp'),BANNER_SHADE:require('../../assets/monsters/banner_shade.webp'),
 FALLEN_SENTINEL:require('../../assets/monsters/fallen_sentinel.webp'),OATHGLASS_REVENANT:require('../../assets/monsters/oathglass_revenant.webp'),FALLEN_KNIGHT:require('../../assets/monsters/fallen_knight.webp'),
 SUNSCAR_SCORPION:require('../../assets/monsters/sunscar_scorpion.png'),DUNE_ORACLE:require('../../assets/monsters/dune_oracle.png'),GLASSBOUND_SENTINEL:require('../../assets/monsters/glassbound_sentinel.png'),
 DUSTVEIL_RUNNER:require('../../assets/monsters/dustveil_runner.webp'),SANDPLATE_JUGGERNAUT:require('../../assets/monsters/sandplate_juggernaut.webp'),PRISM_HEXER:require('../../assets/monsters/prism_hexer.webp'),CROWN_EXECUTIONER:require('../../assets/monsters/crown_executioner.webp'),RIME_BERSERKER:require('../../assets/monsters/rime_berserker.webp'),FROSTNEEDLE_BROOD:require('../../assets/monsters/frostneedle_brood.webp'),CHOIR_DEFILER:require('../../assets/monsters/choir_defiler.webp'),STORMGLASS_COLOSSUS:require('../../assets/monsters/stormglass_colossus.webp'),
 SAFFRON_MARAUDER:require('../../assets/monsters/saffron_marauder.webp'),GLASS_DUNE_STRIDER:require('../../assets/monsters/glass_dune_strider.webp'),MIRAGE_SHADE:require('../../assets/monsters/mirage_shade.webp'),OBSERVATORY_KEEPER:require('../../assets/monsters/observatory_keeper.webp'),ROYAL_SANDGUARD:require('../../assets/monsters/royal_sandguard.webp'),
 FROSTWOLF:require('../../assets/monsters/frostwolf.webp'),BELLWRAITH:require('../../assets/monsters/bellwraith.webp'),CHOIR_HUNTER:require('../../assets/monsters/choir_hunter.webp'),
 ICEBOUND_RAIDER:require('../../assets/monsters/icebound_raider.webp'),SNOW_TREANT:require('../../assets/monsters/snow_treant.webp'),RIME_STALKER:require('../../assets/monsters/rime_stalker.webp'),LAKEBOUND_SPECTER:require('../../assets/monsters/lakebound_specter.webp'),WYRMSPINE_GUARDIAN:require('../../assets/monsters/wyrmspine_guardian.webp'),
 BLACKGLASS_MIRELING:require('../../assets/monsters/blackglass_mireling.webp'),CINDER_TITAN:require('../../assets/monsters/cinder_titan.webp'),ASHEN_REVENANT:require('../../assets/monsters/ashen_revenant.webp'),
};

/** Legacy 48px regional atlas retained as fallback; dedicated 256px portraits take precedence. */
export const NEW_REGIONAL_MONSTER_CELL=48;
export const NEW_REGIONAL_MONSTER_SHEET_SIZE=144;
export const newRegionalMonsterPortraitAtlas:ImageSourcePropType=require('../../assets/monsters/regional-monsters-v2.png');
export const newRegionalMonsterPortraitCells:Readonly<Record<string,{column:number;row:number}>>={
 DUSTVEIL_RUNNER:{column:0,row:0},
 SANDPLATE_JUGGERNAUT:{column:1,row:0},
 PRISM_HEXER:{column:2,row:0},
 CROWN_EXECUTIONER:{column:0,row:1},
 RIME_BERSERKER:{column:1,row:1},
 FROSTNEEDLE_BROOD:{column:2,row:1},
 CHOIR_DEFILER:{column:0,row:2},
 STORMGLASS_COLOSSUS:{column:1,row:2},
};
export function newRegionalMonsterPortraitCell(monsterId:string){return newRegionalMonsterPortraitCells[monsterId];}

export const REGIONAL_MONSTER_CELL=48;
export const REGIONAL_MONSTER_SHEET_SIZE=144;
export const regionalMonsterPortraitAtlas:ImageSourcePropType=require('../../assets/monsters/regional-monsters-v1.webp');
export const regionalMonsterPortraitCells:Readonly<Record<string,{column:number;row:number}>>={
 SUNSCAR_SCORPION:{column:0,row:0},DUNE_ORACLE:{column:1,row:0},GLASSBOUND_SENTINEL:{column:2,row:0},
 FROSTWOLF:{column:0,row:1},BELLWRAITH:{column:1,row:1},CHOIR_HUNTER:{column:2,row:1},
 BLACKGLASS_MIRELING:{column:0,row:2},CINDER_TITAN:{column:1,row:2},ASHEN_REVENANT:{column:2,row:2},
};
/** Every authored overworld encounter now has its own existing 256px portrait.
 * Keep the legacy atlas lookup for its actual cells and unknown-ID fallback. */
export function regionalMonsterPortraitCell(monsterId:string){return regionalMonsterPortraitCells[monsterId];}
export function monsterPortraitSource(monsterId:string){return monsterPortraits[monsterId];}
export function hasMonsterPortrait(monsterId:string){return !!monsterPortraitSource(monsterId)||!!regionalMonsterPortraitCell(monsterId)||!!newRegionalMonsterPortraitCell(monsterId);}
