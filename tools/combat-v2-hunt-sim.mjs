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
 *   VELDRYN_V2_SIM_BOSS_AIDS=0        story bosses without the tonic and companion (candidate profile)
 *   VELDRYN_V2_SIM_PARTY=0            skip the four-player dungeon rows (candidate profile)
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
if(process.argv.includes('--mastery')){
 if(process.argv.includes('--check'))throw Error('mastery mode and historical check are separate');
 const all=process.argv.includes('--all');
 process.stdout.write(run({
  VELDRYN_V2_SIM_MASTERY:'1',
  VELDRYN_V2_SIM_PROFILE:'candidate',
  VELDRYN_V2_SIM_MONSTERS:process.env.VELDRYN_V2_SIM_MONSTERS??'THORNLING,ANCIENT_TREANT,SUNSCAR_SCORPION,DUSTVEIL_RUNNER,STORMGLASS_COLOSSUS,FALLEN_KNIGHT,BOSS_002,BOSS_003,PARTY',
  VELDRYN_V2_SIM_CLASSES:process.env.VELDRYN_V2_SIM_CLASSES??(all?'':'IRONWARDEN,RAVAGER,DAWNKEEPER'),
  VELDRYN_V2_SIM_GEAR:process.env.VELDRYN_V2_SIM_GEAR??'q75-common',
  VELDRYN_V2_SIM_SEEDS:process.env.VELDRYN_V2_SIM_SEEDS??'1',
  VELDRYN_V2_SIM_MASTERY_PARTIES:process.env.VELDRYN_V2_SIM_MASTERY_PARTIES??(all?'all':'representative'),
 }));
}else if(process.argv.includes('--check')){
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
 const tuned=JSON.parse(run({...scope,VELDRYN_V2_SIM_MONSTERS:scope.VELDRYN_V2_SIM_MONSTERS+',FALLEN_KNIGHT,BOSS_003,PARTY',VELDRYN_V2_SIM_PARTY_TIERS:'1,5',VELDRYN_V2_SIM_PROFILE:'candidate',VELDRYN_V2_SIM_CLASSES:'',VELDRYN_V2_SIM_GEAR:'q25-common,q75-common',VELDRYN_V2_SIM_ARMS:'unallocated,offense,defense'}));
 if(tuned.totals.failures!==0)fail('candidate rejected: '+tuned.failures[0]);
 for(const m of tuned.monsters){const g=m.gear['q75-common'];
  if(g.specsWinningAllSeeds!==18)fail('candidate: '+m.id+' only '+g.specsWinningAllSeeds+'/18 specs win');
  if(g.medianFightSeconds<10)fail('candidate: '+m.id+' median fight only '+g.medianFightSeconds+'s');
  for(const role of ['tank','support']){const ratio=g.byRole[role].killsPerHour/g.byRole.damage.killsPerHour;
   if(!(ratio>=.6&&ratio<=1.1))fail('candidate: '+m.id+' '+role+' clears at '+ratio.toFixed(2)+'x damage classes');}
  if(g.medianHpLostPctPerKill>20)fail('candidate: '+m.id+' costs '+g.medianHpLostPctPerKill+'% HP per kill');}
 if(tuned.storyBosses.length!==2)fail('candidate: story bosses missing');
 for(const b of tuned.storyBosses){const g=b.gear['q75-common'];
  if(g.specsWinningAllSeeds!==18)fail('candidate: '+b.id+' only '+g.specsWinningAllSeeds+'/18 specs win');
  if(g.medianFightSeconds<50||g.medianFightSeconds>130)fail('candidate: '+b.id+' median fight '+g.medianFightSeconds+'s');
  // A wall, not a formality: no healing potion (tonic and companion only), weak gear does not carry every spec, yet no role is shut out.
  if(g.bySpec.some(c=>c.potions>0))fail('candidate: '+b.id+' still drinks a healing potion');
  if(!g.bySpec.some(c=>c.companionDamageSharePct>0))fail('candidate: '+b.id+' companion unused');
  for(const role of ['tank','damage','support']){const q=g.bySpec.filter(c=>c.role===role),low=Math.min(...q.map(c=>c.hpLeftPct));if(low>50)fail('candidate: '+b.id+' never threatens a '+role+' ('+low+'% health left)');}
  const weak=b.gear['q25-common'];
  if(weak.specsWinningAllSeeds>=18)fail('candidate: '+b.id+' is no wall in weak gear');
  if(weak.specsWinningAllSeeds<6)fail('candidate: '+b.id+' shuts out weak gear ('+weak.specsWinningAllSeeds+'/18)');}
 const partyRows=tuned.partyDungeons.filter(r=>r.comp==='standard'&&r.gear==='q75-common');
 if(tuned.partyDungeons.some(r=>r.comp!=='standard'||r.runs!==72))fail('candidate: dungeons must be the 36 tank + two damage + healer parties');
 if(partyRows.length!==4)fail('candidate: party dungeon rows missing');
 for(const r of partyRows){const where='T'+r.tier+' '+r.encounter;
  if(r.wins!==r.runs||r.deathsPerRun>.1)fail('candidate: party '+where+' wins '+r.wins+'/'+r.runs+', deaths '+r.deathsPerRun);
  const [lo,hi]=r.encounter==='pack'?[20,55]:[60,130];
  if(r.medianSeconds<lo||r.medianSeconds>hi)fail('candidate: party '+where+' lasts '+r.medianSeconds+'s');}
 console.log('PASS: combat-v2-hunt-sim deterministic over '+out.totals.fights+' real-engine fights; candidate wins all sampled hunts, story bosses and party dungeons.');
}else process.stdout.write(run({}));
