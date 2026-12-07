import type {CharacterState} from './types';

export type DungeonCandyBuffTarget = 'combat_xp' | 'skill_xp' | 'gathering_speed';
export interface ActiveDungeonCandy {
  buffTarget:DungeonCandyBuffTarget;
  percent:number;
  remainingSeconds:number;
  lastUpdatedAtMs:number;
}

export const DUNGEON_CANDY_MAX_SECONDS=5*3600;

export const DUNGEON_CANDY_DEFINITIONS:readonly {buffTarget:DungeonCandyBuffTarget;label:string;percent:number;durationSeconds:number}[]=[
  {buffTarget:'combat_xp',label:'+10% Combat XP',percent:10,durationSeconds:5*3600},
  {buffTarget:'skill_xp',label:'+10% Skill XP',percent:10,durationSeconds:5*3600},
  {buffTarget:'gathering_speed',label:'+10% Gathering speed',percent:10,durationSeconds:5*3600},
];

export function normalizeActiveDungeonCandy(raw:unknown):ActiveDungeonCandy|undefined{
  if(raw===undefined||raw===null)return undefined;
  if(typeof raw!=='object')throw new Error('Invalid dungeon candy buff; preserve the save backup.');
  const v=raw as Partial<ActiveDungeonCandy>;
  if(!v.buffTarget||!['combat_xp','skill_xp','gathering_speed'].includes(v.buffTarget))return undefined;
  if(typeof v.percent!=='number'||!Number.isFinite(v.percent)||v.percent<=0)return undefined;
  if(typeof v.remainingSeconds!=='number'||!Number.isFinite(v.remainingSeconds)||v.remainingSeconds<=0)return undefined;
  return {buffTarget:v.buffTarget,percent:v.percent,remainingSeconds:Math.min(DUNGEON_CANDY_MAX_SECONDS,Math.max(1,Math.floor(v.remainingSeconds))),lastUpdatedAtMs:Math.max(0,Math.floor(Number(v.lastUpdatedAtMs??0)))};
}

export function tickDungeonCandy(candy:ActiveDungeonCandy|undefined,nowMs:number):ActiveDungeonCandy|undefined{
  if(!candy||candy.remainingSeconds<=0)return undefined;
  const elapsed=Math.max(0,(nowMs-candy.lastUpdatedAtMs)/1000);
  const remaining=candy.remainingSeconds-elapsed;
  if(remaining<=0)return undefined;
  return {...candy,remainingSeconds:remaining,lastUpdatedAtMs:nowMs};
}

export function activeDungeonCandyBonus(character:CharacterState|null|undefined,nowMs=Date.now()):ActiveDungeonCandy|undefined{
  return tickDungeonCandy(character?.activeDungeonCandy,nowMs);
}

export function activateDungeonCandy(character:CharacterState,buffTarget:DungeonCandyBuffTarget,percent:number,durationSeconds:number,nowMs=Date.now()):CharacterState{
  const ticked=tickDungeonCandy(character.activeDungeonCandy,nowMs);
  const remaining=ticked&&ticked.buffTarget===buffTarget?Math.max(0,ticked.remainingSeconds):0;
  const remainingSeconds=Math.min(DUNGEON_CANDY_MAX_SECONDS,remaining+durationSeconds);
  return {...character,activeDungeonCandy:{buffTarget,percent,remainingSeconds,lastUpdatedAtMs:nowMs}};
}
