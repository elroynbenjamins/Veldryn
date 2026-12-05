/**
 * Run the mobile hunt roster through the hidden 2.0 combat engine with
 * Launch60 candidate classes and equipment. Read-only: no app, no database.
 * Output is JSON on stdout, diagnostics on stderr.
 *
 * Usage:
 *   node tools/combat-v2-hunt-sim.mjs > combat-v2-hunt-sim.json
 *   node tools/combat-v2-hunt-sim.mjs --check        (small deterministic self-test)
 *
 * Optional environment:
 *   VELDRYN_V2_SIM_SEEDS=3            seeds per case (1-20)
 *   VELDRYN_V2_SIM_MONSTERS=ID,ID     restrict hunts
 *   VELDRYN_V2_SIM_CLASSES=ID,ID      restrict classes
 *   VELDRYN_V2_SIM_ARMS=unallocated,offense,defense,utility
 *   VELDRYN_V2_SIM_LEVEL_OFFSET=-2    player level relative to hunt level
 *   VELDRYN_V2_SIM_DETAIL=1           include every case row
 *   VELDRYN_V2_SIM_PROFILE=candidate  candidate (default: tuned 2.0 hunt balance) or baseline (untuned, shipped monster stats)
 */
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(join(root,'backend/package.json'));
const {build}=require('esbuild');
const result=await build({
 absWorkingDir:root,entryPoints:[join(root,'tools/combat-v2-hunt-sim-entry.ts')],
 bundle:true,platform:'node',format:'cjs',target:'es2022',
 write:false,logLevel:'silent',legalComments:'none',
});
if(result.outputFiles?.length!==1)throw new Error('combat_v2_hunt_sim_bundle_failed');
const run=extra=>{
 const executed=spawnSync(process.execPath,['-'],{
  cwd:root,input:result.outputFiles[0].text,encoding:'utf8',
  env:{...process.env,...extra},timeout:1800000,maxBuffer:256*1024*1024,
 });
 if(executed.stderr)process.stderr.write(executed.stderr);
 if(executed.error)throw executed.error;
 if(executed.status!==0)throw new Error('combat_v2_hunt_sim_exit_'+executed.status);
 return executed.stdout;
};
if(process.argv.includes('--check')){
 const scope={VELDRYN_V2_SIM_SEEDS:'2',VELDRYN_V2_SIM_MONSTERS:'MOSS_RAT,SUNSCAR_SCORPION,STORMGLASS_COLOSSUS',VELDRYN_V2_SIM_CLASSES:'IRONWARDEN,RAVAGER,DAWNKEEPER',VELDRYN_V2_SIM_ARMS:'unallocated,offense',VELDRYN_V2_SIM_DETAIL:'1',VELDRYN_V2_SIM_LEVEL_OFFSET:'0',VELDRYN_V2_SIM_PROFILE:'baseline',VELDRYN_V2_SIM_KNOBS:''};
 const first=run(scope),second=run(scope),out=JSON.parse(first);
 const fail=m=>{throw new Error('combat_v2_hunt_sim_check: '+m);};
 if(first!==second)fail('not deterministic');
 if(out.totals.failures!==0)fail('engine rejected a case: '+out.failures[0]);
 if(out.totals.hunts!==3||out.totals.specs!==6||out.cases.length!==3*6*3*2)fail('unexpected case count '+out.cases.length);
 if(out.releaseBalanceApproved!==false)fail('must stay labelled as unapproved');
 const tiers=Object.fromEntries(out.monsters.map(m=>[m.id,[m.playerLevel,m.gearTier]]));
 if(String(tiers.MOSS_RAT)!=='1,1'||String(tiers.SUNSCAR_SCORPION)!=='26,3'||String(tiers.STORMGLASS_COLOSSUS)!=='59,5')fail('launch levels or gear tiers drifted '+JSON.stringify(tiers));
 for(const c of out.cases)for(const k of ['fightSeconds','killsPerHour','hpLostPctPerKill','dps','xpPerHour'])if(!Number.isFinite(c[k])||c[k]<0)fail(k+' invalid in '+c.monsterId+'/'+c.spec);
 if(!out.cases.some(c=>c.winRate===1&&c.dps>0))fail('no winning fight at all');
 // The frozen candidate must keep every spec winning the sampled at-level hunts in ordinary gear.
 const tuned=JSON.parse(run({...scope,VELDRYN_V2_SIM_PROFILE:'candidate',VELDRYN_V2_SIM_CLASSES:'',VELDRYN_V2_SIM_GEAR:'q75-common',VELDRYN_V2_SIM_ARMS:'unallocated,offense,defense'}));
 if(tuned.totals.failures!==0)fail('candidate rejected: '+tuned.failures[0]);
 for(const m of tuned.monsters){const g=m.gear['q75-common'];
  if(g.specsWinningAllSeeds!==18)fail('candidate: '+m.id+' only '+g.specsWinningAllSeeds+'/18 specs win');
  if(g.medianFightSeconds<10)fail('candidate: '+m.id+' median fight only '+g.medianFightSeconds+'s');
  for(const role of ['tank','support']){const ratio=g.byRole[role].killsPerHour/g.byRole.damage.killsPerHour;
   if(!(ratio>=.6&&ratio<=1.1))fail('candidate: '+m.id+' '+role+' clears at '+ratio.toFixed(2)+'x damage classes');}
  if(g.medianHpLostPctPerKill>20)fail('candidate: '+m.id+' costs '+g.medianHpLostPctPerKill+'% HP per kill');}
 console.log('PASS: combat-v2-hunt-sim deterministic over '+out.totals.fights+' real-engine fights; candidate wins all sampled hunts.');
}else process.stdout.write(run({}));
