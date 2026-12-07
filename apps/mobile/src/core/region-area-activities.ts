import {MONSTERS} from '../content/monsters';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';

/** Presentation-only activity counts for a region. */
export function regionalAreaActivityCounts(regionId:string){
  const zone=regionId;
  return {
    enemies:MONSTERS.filter(monster=>monster.zone===zone&&!monster.boss).length,
    gathering:[...GATHERING,...HERB_NODES].filter(node=>node.zoneId===regionId).length,
  };
}
export function validateRegionalAreaContent():string[]{
  return [];
}
