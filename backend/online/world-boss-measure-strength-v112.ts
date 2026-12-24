/**
 * World Boss V112 — how hard the active players really hit.
 *
 * Sizing by level alone ignores gear, builds, gems, companions and class choice. This tool takes a sample of
 * real saves (`supabase/ops/world-boss-sizing-save-sample-preview.sql`), compiles each account's party exactly
 * as a live attempt does and FIGHTS the boss in every phase on the shared engine. The damage it reports is the
 * credit those accounts would get, so the pool is sized on measured strength, not on an assumed Impact.
 *
 * It connects to nothing. The sample file holds whole saves: keep it local and delete it afterwards. The
 * output holds averages only and names no account or character.
 *
 * Build with tsconfig.online.json, then from `backend`:
 *   node dist/online/backend/online/world-boss-measure-strength-v112.js --boss sunscar --saves sample.json --out strength.json
 *     [--also hollowroot]   (the previous event's boss, so its real turnout can be compared with this measurement)
 */
import {readFileSync,writeFileSync} from 'node:fs';
import type {GameState} from '../../apps/mobile/src/core/types';
import {WORLD_BOSS_IMPACT_CAP_V108,worldBossCreditedDamageV108,worldBossRosterBenchmarkV108,
 type WorldBossRoleV108} from '../src/server/combat/v2/world-boss-balance-v108';
import {playWorldBossAttemptV112} from '../src/server/combat/v2/world-boss-fight-v112';
import {WORLD_BOSS_ROTATION_V108,type WorldBossIdV108,type WorldBossPhaseV108} from '../src/server/combat/v2/world-boss-season-v108';
import {WORLD_BOSS_SIZING_STRENGTH_SCHEMA_V112,type WorldBossSizingBossStrengthV112,
 type WorldBossSizingStrengthV112} from '../src/server/combat/v2/world-boss-sizing-v112';
import {worldBossPartyFromStateV112,worldBossPartyIdsV112} from './world-boss-live-v112';

const PHASES:readonly WorldBossPhaseV108[]=['armored','exposed','enraged'];
const ACCOUNT='00000000-0000-4000-8000-000000000000';
const mean=(xs:readonly number[])=>xs.length?xs.reduce((n,x)=>n+x,0)/xs.length:0;
/** Nearest-rank percentile of an ascending list. */
const at=(sorted:readonly number[],p:number)=>sorted.length?sorted[Math.min(sorted.length-1,Math.max(0,Math.ceil(p*sorted.length)-1))]:0;

/** A sample as the query saves it: an array of saves, or of rows `{state}` (the state may still be JSON text). */
export function readWorldBossSaveSampleV112(raw:unknown):GameState[]{
 const value:unknown=typeof raw==='string'?JSON.parse(raw):raw;
 if(!Array.isArray(value))throw Error('world_boss_v112_sizing_unreadable_saves');
 return value.map(row=>{
  let state:unknown=row&&typeof row==='object'&&'state' in row?(row as {state:unknown}).state:row;
  if(typeof state==='string')state=JSON.parse(state);
  return state as GameState;
 });
}

export interface WorldBossMeasureOptionsV112{
 readonly bossIds:readonly WorldBossIdV108[];
 readonly saves:readonly GameState[];
 /** Called after each save, for progress. */
 readonly onSave?:(done:number,total:number)=>void;
}
export function measureWorldBossStrengthV112(options:WorldBossMeasureOptionsV112):WorldBossSizingStrengthV112{
 const bossIds=[...new Set(options.bossIds)];
 if(!bossIds.length||bossIds.some(id=>!WORLD_BOSS_ROTATION_V108.includes(id))||!Array.isArray(options.saves))throw Error('world_boss_v112_sizing_invalid_measure');
 const rows=bossIds.map(()=>({damage:{armored:[] as number[],exposed:[] as number[],enraged:[] as number[]},impact:[] as number[]}));
 const partySizes:number[]=[],powers:number[]=[],levels:number[]=[];
 let skipped=0,single=0;
 options.saves.forEach((state,index)=>{
  try{
   if(!state?.character)throw Error('no_character');
   const ids=worldBossPartyIdsV112(state);
   // World Boss needs two characters; a single-character save is outside the audience, not a failure.
   if(ids.length<2){single++;return;}
   const fighters=worldBossPartyFromStateV112(ACCOUNT,state,1,ids);
   const roles=fighters.map(f=>f.role as WorldBossRoleV108);
   // Fight everything first: a save that fails halfway must not leave half a measurement behind.
   const measured=bossIds.map(bossId=>PHASES.map(phase=>{
    const result=playWorldBossAttemptV112({bossId,phase,fighters,tonicItemId:null,seed:'WB_SIZING_'+index+'_'+phase,eventId:'WB_SIZING'}).result;
    const credited=worldBossCreditedDamageV108(result.localBossHpLoss,result.matchedSubsetMaximum);
    return {phase,credited,impact:Math.min(WORLD_BOSS_IMPACT_CAP_V108,credited/worldBossRosterBenchmarkV108(bossId,phase,roles))};
   }));
   measured.forEach((phases,b)=>{
    for(const m of phases)rows[b].damage[m.phase].push(m.credited);
    rows[b].impact.push(mean(phases.map(m=>m.impact)));
   });
   partySizes.push(fighters.length);powers.push(mean(fighters.map(f=>f.combatPower)));levels.push(mean(fighters.map(f=>f.level)));
  }catch{skipped++;}
  finally{options.onSave?.(index+1,options.saves.length);}
 });
 const bosses=Object.fromEntries(bossIds.map((bossId,b):[WorldBossIdV108,WorldBossSizingBossStrengthV112]=>{
  const phase=(p:WorldBossPhaseV108)=>{
   const sorted=[...rows[b].damage[p]].sort((x,y)=>x-y);
   return {mean:Math.round(mean(sorted)),p10:at(sorted,.1),median:at(sorted,.5),p90:at(sorted,.9)};
  };
  return [bossId,{damagePerAttempt:{armored:phase('armored'),exposed:phase('exposed'),enraged:phase('enraged')},
   averageImpact:Math.round(mean(rows[b].impact)*100)/100}];
 })) as WorldBossSizingStrengthV112['bosses'];
 return {schema:WORLD_BOSS_SIZING_STRENGTH_SCHEMA_V112,measuredParties:partySizes.length,skippedSaves:skipped,singleCharacterSaves:single,
  averagePartySize:Math.round(mean(partySizes)*100)/100,averageCombatPower:Math.round(mean(powers)),averageLevel:Math.round(mean(levels)*10)/10,bosses};
}

function main(argv:readonly string[]):void{
 const flag=(name:string)=>{const i=argv.indexOf('--'+name);return i>=0?argv[i+1]:undefined;};
 const bossIds=[flag('boss'),flag('also')].filter((id):id is WorldBossIdV108=>!!id&&WORLD_BOSS_ROTATION_V108.includes(id as WorldBossIdV108));
 const savesFile=flag('saves'),out=flag('out');
 if(!flag('boss')||bossIds.length<(flag('also')?2:1)||!savesFile||!out){
  console.error('usage: world-boss-measure-strength-v112 --boss <'+WORLD_BOSS_ROTATION_V108.join('|')+'> --saves <file> --out <file> [--also <previous boss>]');
  process.exitCode=2;return;
 }
 const saves=readWorldBossSaveSampleV112(readFileSync(savesFile,'utf8'));
 const strength=measureWorldBossStrengthV112({bossIds,saves,onSave:(done,total)=>{if(done%10===0||done===total)console.error(`fought ${done} of ${total} saves`);}});
 writeFileSync(out,JSON.stringify(strength,null,1)+'\n');
 console.log(`Measured ${strength.measuredParties} parties (${strength.skippedSaves} saves could not be read, ${strength.singleCharacterSaves} have one character). `+
  `Average party: ${strength.averagePartySize} characters, level ${strength.averageLevel}, combat power ${strength.averageCombatPower}.`);
 for(const bossId of bossIds){
  const b=strength.bosses[bossId]!;
  console.log(`${bossId}: Impact ${b.averageImpact}; damage per attempt `+PHASES.map(p=>`${p} ${b.damagePerAttempt[p].mean.toLocaleString('en-US')}`).join(', '));
 }
 console.log('Wrote '+out+'. Delete the saves file now; pass the strength file to world-boss-size-event-v112 with --strength.');
}
if(require.main===module)main(process.argv.slice(2));
