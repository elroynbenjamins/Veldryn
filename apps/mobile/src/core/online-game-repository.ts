import {fullSetRequestId,ultraLuxeUndoRequestId,ULTRA_LUXE_UNDO_COMMAND,ULTRA_LUXE_FULL_SET_COMMAND} from './ultra-luxe-full-set-command';
import type {VerifiedFullSetNames} from './ultra-luxe-full-set-name';
import type {GameRepository} from './repository';
import type {GameState,RewardBundle} from './types';
import type {GameCommand,GameCommandResult} from './game-commands';
import {sameTreeKeystoneEffectsV2,type ConfirmedTreeDisplayV2} from './stat-tree-stat-projection-v2';
import type {ConfirmedChoiceWriteV2} from './choice-loadout-repository-v2';
export interface OnlineSnapshot {/** A saved build named a companion that is on a Sanctuary Expedition; the rest was applied. */skippedCompanionId?:string;liveStatTreeRefreshV2?:true;confirmedTreeV2?:ConfirmedTreeDisplayV2|null;ultraLuxeUndoEquipRequestId?:string|null;ultraLuxeNameSelection?:VerifiedFullSetNames;ultraLuxeBadgeSelection?:{accountId:string;selectedId:string|null};ultraLuxeFullSetReplayed?:boolean;accountId:string;state:GameState;version:number;serverNow:number;reward?:RewardBundle;activity?:GameState['activity'];message?:string;won?:boolean;storyBossBattle?:GameCommandResult['storyBossBattle'];upgrade?:GameCommandResult['upgrade'];forgeResults?:GameCommandResult['forgeResults']}
/** Only an active tree receipt for the still-visible character may initiate
 * a claim. A recovered receipt or external write for another character must
 * not collect rewards from whichever hunt happens to be selected now. */
export function shouldObserveLiveStatTreeV2(snapshot:OnlineSnapshot,receipt:ConfirmedChoiceWriteV2){
 const a=snapshot.state.activity,t=snapshot.confirmedTreeV2;
 if(!receipt.activeTreeChanged||snapshot.liveStatTreeRefreshV2!==true||snapshot.accountId!==receipt.accountId||snapshot.state.character?.id!==receipt.characterId||
  a?.kind!=='combat'||a.guardCheckpointReviewV2||!t||t.accountId!==receipt.accountId||t.characterId!==receipt.characterId||t.gameRevision!==snapshot.version||
  t.buildRevision<receipt.receiptRevision||t.buildRevision<=Math.max(a.soloHuntTreeV2?.buildRevision??0,a.pendingSoloHuntTreeV2?.buildRevision??0))return false;
 const applied=a.pendingSoloHuntTreeV2?.effects??a.soloHuntTreeV2?.effects??{};
 const frozen=a.pendingSoloHuntTreeV2??a.soloHuntTreeV2;
 return !sameTreeKeystoneEffectsV2(t,frozen)||[...new Set([...Object.keys(t.effects),...Object.keys(applied)])].some(k=>(t.effects[k]??0)!==(applied[k]??0));
}
/** Local command context for presentation, including a retry loaded from storage.
 * It is never sent to the server, persisted in a save, or added to a receipt.
 */
export interface ExecutedOnlineCommand extends OnlineSnapshot {executedCommand:GameCommand;recovered?:ExecutedOnlineCommand}
/** Optional local admission check, evaluated against the actual versioned snapshot before journalling a new command. */
export type OnlineCommandPrecondition=(snapshot:OnlineSnapshot)=>boolean;
export interface PendingGameCommand {requestId:string;expectedVersion:number;command:GameCommand}
export interface OnlineTransport {read():Promise<OnlineSnapshot>;send(command:PendingGameCommand):Promise<OnlineSnapshot>}
export interface PendingStore {read():Promise<PendingGameCommand|null>;write(value:PendingGameCommand|null):Promise<void>}
export class OnlineCommandError extends Error{constructor(message:string,readonly definitive=false){super(message);}}
export class OnlineGameRepository implements GameRepository{
 snapshot:OnlineSnapshot|null=null;private queue:Promise<unknown>=Promise.resolve();
 constructor(readonly accountId:string,private readonly transport:OnlineTransport,private readonly pending:PendingStore,private readonly key:()=>string){}
 private accept(value:OnlineSnapshot){
  if(value.accountId!==this.accountId)throw new Error('account_mismatch');
  // A foreground read can finish after a newer command or another read.
  if(this.snapshot&&(value.version<this.snapshot.version||(value.version===this.snapshot.version&&value.serverNow<this.snapshot.serverNow)))return this.snapshot;
  this.snapshot=value;return value;
 }
 async refresh(){return this.accept(await this.transport.read());}
 async load(){return (await this.refresh()).state;}
 async save(_state:GameState):Promise<void>{throw new Error('Online saves require a gameplay command.');}
 async reset():Promise<void>{throw new Error('Online characters cannot be reset from a local save action.');}
 async hasPending(){return Boolean(await this.pending.read());}
 async execute(command?:GameCommand,returnClaim=false,precondition?:OnlineCommandPrecondition):Promise<ExecutedOnlineCommand>{
  const next=this.queue.then(()=>this.executeQueued(command,returnClaim,precondition));
  this.queue=next.then(()=>undefined,()=>undefined);
  return next;
 }
 private async executeQueued(command?:GameCommand,returnClaim=false,precondition?:OnlineCommandPrecondition):Promise<ExecutedOnlineCommand>{
  // A timed-out response is not proof that the gameplay command failed.
  // Replay the durable request ID first, so server receipts stay idempotent.
  const previous=await this.pending.read();
  let recovered:ExecutedOnlineCommand|undefined;
  if(previous){
   recovered=await this.sendPending(previous);
   // Repeating a command while its acknowledgement is uncertain means
   // "recover that command", not "perform the purchase/sale/claim twice".
   // Match the full validated payload, not merely its command type.
   if(!command||JSON.stringify(command)===JSON.stringify(previous.command)||
    (command.type==='claim'&&previous.command.type==='claim'))return recovered;
  }
  if(!command)throw new Error('No pending action.');
  if(!this.snapshot)await this.refresh();
  const original=this.snapshot!;
  // Previously journalled commands are replayed first; admission only applies to a new write.
  // Pin the checked version in the durable request, so a later server mutation is rejected as stale.
  if(precondition&&!precondition(original))throw new OnlineCommandError('queue_state_changed',true);
  const request={requestId:command.type===ULTRA_LUXE_FULL_SET_COMMAND?fullSetRequestId(this.key()):command.type===ULTRA_LUXE_UNDO_COMMAND?ultraLuxeUndoRequestId(this.key()):this.key(),expectedVersion:original.version,command};
  await this.pending.write(request);
  let completed:ExecutedOnlineCommand;
  try{completed=await this.sendPending(request);}
  catch(error){
   if(precondition)throw error;
   // Only a definitive stale rejection may create a new receipt. Never
   // retry a different activity/training session or an ambiguous write.
   const latest=this.snapshot,prior=original.state,next=latest?.state;
   // Choosing the first companion spends nothing and the server grants it once,
   // so it may follow a save that only an account read moved. Nothing else may.
   const starter=command.type==='companion_starter'&&!prior.account.starterCombatCompanionId&&!next?.account.starterCombatCompanionId;
   if(!starter&&(!returnClaim||command.type!=='claim')||previous||!(error instanceof OnlineCommandError)||
      !error.definitive||error.message!=='stale_state'||!latest||!next||
      latest.accountId!==original.accountId||latest.version<=original.version||
      !prior.character?.id||next.character?.id!==prior.character.id||
      !starter&&(!prior.activity&&!prior.character.classTraining||
      JSON.stringify(prior.activity)!==JSON.stringify(next.activity)||
      JSON.stringify(prior.character.classTraining)!==JSON.stringify(next.character.classTraining))||
      await this.pending.read())throw error;
   // A concurrent refresh can change the snapshot while storage is read.
   if(this.snapshot!==latest)throw error;
   const retry={requestId:this.key(),expectedVersion:latest.version,command};
   await this.pending.write(retry);
   completed=await this.sendPending(retry);
  }
  return recovered?{...completed,recovered}:completed;
 }

 private async sendPending(request:PendingGameCommand):Promise<ExecutedOnlineCommand>{
   try{const result=await this.transport.send(request);if(result.accountId!==this.accountId)throw new Error('account_mismatch');await this.pending.write(null);
    // A newer authoritative snapshot already confirms the current state. Do not
    // turn a confirmed command into an apparent failure by requiring another read.
    const confirmed=this.accept(result);
    // A recovered receipt can be older than a foreground snapshot. Keep its
    // original reward and command result for presentation, but not its stale state.
    return {...confirmed,reward:result.reward,activity:result.activity,message:result.message,
     won:result.won,storyBossBattle:result.storyBossBattle,upgrade:result.upgrade,
     forgeResults:result.forgeResults,executedCommand:request.command};
   }catch(error){if(error instanceof OnlineCommandError&&error.definitive){await this.pending.write(null);await this.refresh();}throw error;}
  }
}
