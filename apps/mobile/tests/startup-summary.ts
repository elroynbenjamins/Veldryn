import {createCharacter,effectiveStats,newGame,startGathering,OUT_OF_COMBAT_REGEN_INTERVAL_MS} from '../src/core/game';
import {settleStartupActivity} from '../src/core/playability';

function ok(condition:unknown,message:string){if(!condition)throw new Error(message)}

const started=startGathering(createCharacter(newGame(0),'IRONWARDEN','Return Tester'),'GREENWOOD_TREE',0);
const partial=settleStartupActivity(started,1_000);
ok(partial.reward===null,'A zero-action startup must not issue rewards');
// Recovery bookkeeping may clear a full-HP cursor, but must not consume work,
// change HP, or mutate the saved character or any activity/reward state.
const withoutRecovery=(state:typeof started)=>{const {outOfCombatSinceMs,outOfCombatRegenRemainder,...rest}=state;return rest;};
ok(JSON.stringify(withoutRecovery(partial.state))===JSON.stringify(withoutRecovery(started)),'A zero-action startup must preserve the partial cycle and all non-recovery state');

const resumed=settleStartupActivity(started,60_000);
ok(resumed.reward!==null,'Completed offline actions should create a startup summary');
ok(resumed.reward!.kills>0&&resumed.reward!.xp>0&&resumed.reward!.items.length>0,'Startup summary should include actions, XP, and resources');
ok(resumed.activity?.kind==='woodcutting'&&resumed.activity.targetId==='GREENWOOD_TREE','Startup summary should retain the completed skill and target');
ok(resumed.state.activity?.lastClaimAtMs===60_000,'Startup rewards should settle exactly once');
const wounded=createCharacter(newGame(0),'IRONWARDEN','Recovery Tester');
wounded.character!.currentHp=Math.floor(effectiveStats(wounded).hp/2);
const resting={...wounded,outOfCombatSinceMs:0};
const interval=OUT_OF_COMBAT_REGEN_INTERVAL_MS;
ok(interval===300_000,'Passive recovery interval is five minutes');
const early=settleStartupActivity(resting,interval-1);
ok(early.reward===null&&early.state.character!.currentHp===wounded.character!.currentHp,'No recovery before a full five-minute interval');
const recovered=settleStartupActivity(resting,interval);
const expected=Math.min(effectiveStats(wounded).hp,wounded.character!.currentHp+Math.floor(effectiveStats(wounded).hp*.02));
ok(recovered.reward===null&&recovered.state.character!.currentHp===expected,'Out-of-combat startup recovery restores exactly 2% maximum HP, rounded down');
const repeated=settleStartupActivity(recovered.state,interval);
ok(repeated.state.character!.currentHp===expected,'Repeated startup cannot replay the recovery tick');
ok(recovered.state.character!.currentHp<=effectiveStats(recovered.state).hp,'Out-of-combat recovery must respect max HP');
console.log('Startup activity summary tests passed.');
