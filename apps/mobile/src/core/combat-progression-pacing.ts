/** Ordinary character XP pacing only. No level threshold, class-skill, loot,
 * profession, combat damage or sustain change. Version 1 is the immutable
 * pre-2.0.7 settlement rate for already earned intervals. Enemy-level bands
 * keep the reward independent of level-ups inside an aggregate offline claim.
 * First rat/wisp levels are untouched; level 25 bridges back to the existing
 * Sunscar+ rate. Preserve bosses separately. */
export function characterCombatXpScale(enemyLevel:number,boss=false,version:1|2=2):number{
 if(boss)return 1;
 if(version===2){
  if(enemyLevel===25)return .48;
  if(enemyLevel>=10&&enemyLevel<25)return .37;
  if(enemyLevel>=7&&enemyLevel<10)return .46;
  if(enemyLevel>=4&&enemyLevel<7)return .52;
 }
 if(enemyLevel>=10)return .60;
 if(enemyLevel>=7)return .75;
 if(enemyLevel>=4)return .85;
 return 1;
}
