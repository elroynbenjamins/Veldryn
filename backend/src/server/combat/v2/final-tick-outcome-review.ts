/** Private, version-bound outcome projection. Never imported by live Edge or
 * the legacy engine. No extra simulation tick, reward, or persisted authority.
 * The verified caller selects the version; old runs retain their exact replay. */
import type {CombatInput,CombatResult,CombatEvent} from '../types';

export const PARTY_V2_FINAL_TICK_BALANCE_REVIEW='balance_v2_action_stream_final_tick_review_2' as const;

/** The engine checks living teams before actor actions, then falls through
 * to timeout after its final inclusive tick. Reclassify only an engine-produced
 * terminal timeout with a matching final-tick elimination event. */
export function projectFinalTickOutcomeReviewV2(
 result:CombatResult,input:Pick<CombatInput,'maxDurationMs'|'tickMs'>,
):CombatResult{
 if(result.reason!=='timeout')return result;
 const max=input.maxDurationMs??180000,tick=input.tickMs??100;
 if(!Number.isSafeInteger(max)||max<0||!Number.isSafeInteger(tick)||tick<=0||
    result.durationMs!==max||result.victory||!result.players.length||!result.enemies.length)
  throw Error('combat_v2_final_tick_invalid_timeout');
 const terminal=result.events.at(-1);
 if(terminal?.type!=='combat_end'||terminal.detail!=='timeout'||terminal.atMs!==max||
    result.events.slice(0,-1).some(e=>e.type==='combat_end'))
  throw Error('combat_v2_final_tick_invalid_terminal_event');
 const finalTick=Math.floor(max/tick)*tick;
 const enemiesGone=result.enemies.every(x=>!x.alive);
 const playersGone=result.players.every(x=>!x.alive);
 if(!enemiesGone&&!playersGone)return result;
 // Preserve the engine's existing enemy-first terminal precedence.
 const victory=enemiesGone,eliminated=victory?result.enemies:result.players;
 if(eliminated.some(x=>x.hp!==0)||
    !result.events.slice(0,-1).some(e=>e.atMs===finalTick&&
      (e.type==='death'||e.type==='down')&&eliminated.some(x=>x.definition.id===e.targetId)))
  throw Error('combat_v2_final_tick_missing_elimination_evidence');
 const reason=victory?'victory':'wipe';
 const end:CombatEvent={atMs:finalTick,type:'combat_end',detail:reason};
 return {...result,victory,reason,durationMs:finalTick,events:[...result.events.slice(0,-1),end]};
}
