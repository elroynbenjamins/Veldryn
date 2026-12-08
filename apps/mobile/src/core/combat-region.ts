import {WORLD_ZONES,worldZoneInDevelopment} from '../content/world-map';
import {WORLD_CHAPTER_GROUPS} from '../content/world-chapters';
import type {GameState} from './types';
import {regionTravelAvailability} from './world-navigation';

/** Resolves the persisted player location, with a safe fallback for legacy saves. */
export function currentRegionId(state:GameState){
  const usable=(id?:string|null)=>WORLD_ZONES.find(zone=>zone.id===id&&!worldZoneInDevelopment(zone)&&regionTravelAvailability(state,zone)==='available')?.id;
  const saved=usable(state.currentRegionId);
  if(saved)return saved;
  const activityZone=usable(state.activity?.environment?.zoneId);
  if(activityZone)return activityZone;
  // SUNSCAR and FROSTMARCH were region IDs until their sub-areas were promoted to
  // independent regions, so saves older than that still persist a chapter ID here.
  // Resolve one to a reachable region of the same chapter: the unknown-ID path below
  // cannot order an ID that no longer exists and would otherwise drop the player all
  // the way back to Chapter I. Only travel-available regions qualify, so a save that
  // has not earned the chapter still falls through to the nearest earlier region.
  const chapterRegion=WORLD_CHAPTER_GROUPS.find(chapter=>chapter.id===state.currentRegionId)?.regionIds.map(usable).find(Boolean);
  if(chapterRegion)return chapterRegion;
  // Existing saves may point into a newly story-locked *or unreleased* region.
  // Resolve to the nearest earlier playable region without altering stored progress.
  const savedIndex=WORLD_ZONES.findIndex(zone=>zone.id===state.currentRegionId);
  if(savedIndex>0){
    // Chapter level ranges were rebased separately from legacy unreleased
    // chapters, so numeric minimum levels are NOT a reliable geographic order.
    const previous=[...WORLD_ZONES.slice(0,savedIndex)].reverse().find(zone=>usable(zone.id));
    if(previous)return previous.id;
  }
  return WORLD_ZONES[0].id;
}

/** Compatibility name retained for existing callers and tests. */
export const currentCombatRegionId=currentRegionId;
