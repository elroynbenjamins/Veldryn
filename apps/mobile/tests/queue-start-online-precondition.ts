import {createCharacter,newGame,startGathering} from '../src/core/game';
import {enqueueActivity} from '../src/core/activity-queue';
import {newHoursQueueJob,canStartSavedHoursJob} from '../src/core/activity-queue-ui';
import {OnlineGameRepository,OnlineCommandError,type PendingGameCommand,type OnlineSnapshot} from '../src/core/online-game-repository';
function ok(v:unknown,m:string):asserts v{if(!v)throw Error(m)}
async function main(){
 const time=Date.UTC(2026,11,25,12),base=createCharacter(newGame(time),'WAYFINDER','Start Guard'),job=newHoursQueueJob({kind:'gathering',targetId:'GREENWOOD_TREE'},4)!;
 const queued=enqueueActivity(base,job);let snapshot:OnlineSnapshot={accountId:'alice',state:queued,version:1,serverNow:time};let durable:PendingGameCommand|null=null,sends=0,keys=0,releaseRead:(()=>void)|undefined;
 const repo=new OnlineGameRepository('alice',{read:async()=>snapshot,send:async request=>{sends++;ok(request.expectedVersion===snapshot.version,'Checked version is sent without value substitution');return {...snapshot,version:snapshot.version+1};}},{read:()=>new Promise(resolve=>{releaseRead=()=>resolve(durable)}),write:async value=>{durable=value;}},()=>`id-${++keys}`);
 await repo.refresh();ok(canStartSavedHoursJob(queued,job),'Original UI thinks it can start');
 const result=repo.execute({type:'queue_start'},false,s=>canStartSavedHoursJob(s.state,job)).catch(error=>error);
 await Promise.resolve();snapshot={...snapshot,state:startGathering(queued,'MEADOW_PERCH_POOL',time),version:2};await repo.refresh();releaseRead?.();
 const refusal=await result;ok(refusal instanceof OnlineCommandError&&refusal.message==='queue_state_changed','Refresh invalidates the previously idle check');ok(sends===0&&keys===0&&durable===null,'No durable command or server action was created, current activity and pending job are intact');
 snapshot={...snapshot,state:queued,version:3};await repo.refresh();const valid=repo.execute({type:'queue_start'},false,s=>canStartSavedHoursJob(s.state,job));await Promise.resolve();releaseRead?.();await valid;ok(Number(sends)===1&&Number(keys)===1&&durable===null,'Exact pending job is admitted once under the verified version');
 console.log('PASS: direct start checks latest confirmed snapshot before durable command creation');
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
