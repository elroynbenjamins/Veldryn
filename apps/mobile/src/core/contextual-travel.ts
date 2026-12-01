import type {GameState} from './types';
import type {WorkingTowardDestination} from './working-toward';
import {GATHERING} from '../content/skills';
import {HERB_NODES} from '../content/herbalism';
import {MONSTERS} from '../content/monsters';
import {WORLD_ZONES} from '../content/world-map';
import {worldChapterForRegionId} from '../content/world-chapters';
import {regionalArea} from '../content/regional-areas';
import {gatheringNodeAvailability} from './regional-gathering';
import {regionTravelAvailability,regionTravelLockReason} from './world-navigation';
import {currentRegionId} from './combat-region';

export function contextualTravelObjective(state:GameState,destination:WorkingTowardDestination|undefined){
 if(!destination||!('regionId' in destination)||!destination.regionId)return undefined;
 const region=WORLD_ZONES.find(row=>row.id===destination.regionId);
 if(!region)return undefined;
 const current=WORLD_ZONES.find(row=>row.id===currentRegionId(state));
 const node=destination.kind==='skills'&&destination.mode==='gathering'? [...GATHERING,...HERB_NODES].find(row=>row.id===destination.actionId&&row.zoneId===region.id):undefined;
 const monster=destination.kind==='combat'?MONSTERS.find(row=>row.id===destination.monsterId&&row.zone===region.name):undefined;
 const area=regionalArea(region.id,node?.areaId??monster?.areaId);
 const canTravel=!!state.character&&regionTravelAvailability(state,region)==='available';
 const availability=node?gatheringNodeAvailability(state,node):undefined;
 const ready=!!availability&&availability.skillReady&&availability.areaReady&&(availability.readyHere||availability.travelReady||availability.active);
 const combatReady=!!monster&&!monster.boss&&state.unlockedMonsterIds.includes(monster.id)&&(!area||(state.character?.level??0)>=area.minLevel);
 const action=node?{kind:'gathering' as const,id:node.id}:combatReady&&monster?{kind:'combat' as const,id:monster.id}:undefined;
 const canStart=canTravel&&!!action&&(node?ready:combatReady);
 return {region,current,chapter:worldChapterForRegionId(region.id),area,node,monster,action,canTravel,canStart,atDestination:current?.id===region.id,
  title:node?.name??monster?.name??region.name,
  reason:!canTravel?(regionTravelLockReason(state,region)??'Region not unlocked'):availability&&!ready?(!availability.skillReady?`Requires ${node!.skillId} level ${node!.unlockLevel}`:!availability.areaReady?`Requires Level ${area?.minLevel??1}.`:destination.detail):monster&&!combatReady&&!monster.boss?destination.detail:undefined};
}
