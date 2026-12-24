import type {ExpeditionTemplate} from './rotating-expedition-catalogue-review';
export const SCOUTING_TRAINING_MINUTES=[5,15,30,60,120,240,480] as const;
export type ScoutingTrainingMinutes=typeof SCOUTING_TRAINING_MINUTES[number];
export type ScoutingAssignmentKind='route'|'practice'|'survey'|'camp';
export type ScoutingFoodSelection={itemId:string;quantity:number};
export type ScoutingDispatchCommand=
 |{kind:'route';routeId:string;companionIds:string[]}
 |{kind:'practice'|'survey';routeId:string;companionIds:string[];trainingMinutes:ScoutingTrainingMinutes}
 |{kind:'camp';missionId:string;offerId?:string;companionIds:string[];earnExplorationXp:boolean;food:ScoutingFoodSelection[]};
export interface ScoutingAccountProjection{accountId:string;xp:number;level:number;creditedDiscoveryIds:string[];retainedSlots:number}
export interface ScoutingCharacterProjection{characterId:string;retainedRegionIds:string[];retainedAreaIds:string[];discoveredRouteIds:string[];retainedPrerequisiteRouteIds?:string[]}
export interface ScoutingAssignmentProjection{assignmentId:string;characterId:string;kind:ScoutingAssignmentKind;status:'active'|'completed'|'claimed';endsAt:string;companionIds:string[];explorationXp:number;bonusExplorationXp?:number;routeId?:string;missionId?:string;missionName?:string;offerId?:string;companionMasteryXpAwarded?:number;rareDiscovery?:{itemId:string;quantity:number}}
export interface ScoutingExpeditionBoardProjection{rotation:number;expiresAt:number;offers:{offerId:string;template:ExpeditionTemplate;rareDiscoveryBps:number;startedAssignmentId?:string;routeAvailableForCharacter:boolean}[]}
/** Trips the 2.0.7 update ended early and paid in full, with the sum of what they brought. */
export interface ScoutingRolloutNotice{id:string;settledAt:number;count:number;gold:number;essence:number;explorationXp:number;materials:{itemId:string;quantity:number}[]}
export interface ScoutingSnapshotProjection{account:ScoutingAccountProjection;character:ScoutingCharacterProjection;assignments:ScoutingAssignmentProjection[];camp:{level:number;capacity:number;active:number};legacyReports:number;expeditionBoard?:ScoutingExpeditionBoardProjection;eliteDiscoveries?:{eliteId:string;routeId:string;completionId:string}[];landmarks?:{id:string;name:string;description:string}[];/** Present only when this read itself moved the gameplay save to a newer revision, so the caller's gameplay snapshot is stale. */gameplayRevisionChanged?:true;rolloutSettlement?:ScoutingRolloutNotice}
export interface ScoutingDispatchResult{requestId:string;idempotentReplay:boolean;assignment:ScoutingAssignmentProjection;snapshot:ScoutingSnapshotProjection}
export interface ScoutingClaimResult{requestId:string;assignmentId:string;idempotentReplay:boolean;explorationXpAwarded:number;reward:Record<string,unknown>|null;snapshot:ScoutingSnapshotProjection}
export interface ScoutingMigrationResult{accountId:string;alreadyMigrated:boolean;xp:number;level:number;retainedSlots:number;characters:number;/** This call wrote the gameplay save. */gameplayRevisionChanged?:true}

/** A resolution cancels only an uncommitted request identity, never an assignment.
 * The server serializes it against the original mutation before returning proof. */
export type ScoutingResolveCommand=({operation:'dispatch';requestId:string;command:ScoutingDispatchCommand}|{operation:'claim';requestId:string;assignmentId:string})&{originCharacterId?:string};
export interface ScoutingResolveResult{requestId:string;operation:'dispatch'|'claim';outcome:'committed'|'cancelled';snapshot:ScoutingSnapshotProjection}
