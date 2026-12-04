/** Compare only exact matched private engine runs; not release authorization. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const expected=['none','riverheart1','riverheart2','riverheart3','oathbloom1','oathbloom2','oathbloom3'];
const key=r=>[r.classId,r.spec,r.role,r.quality,r.rarity,r.arm].join('|');
export function summarize(reports){
 const byProfile=new Map(reports.map(r=>[r.potionProfile,r]));
 assert.equal(reports.length,expected.length);
 assert.equal(byProfile.size,expected.length);
 const base=byProfile.get('none');assert(base);assert.equal(base.pressureBps,10000);
 const baseline=base.rows.map(key).sort();assert.equal(baseline.length,162);assert.equal(new Set(baseline).size,162);
 const classes=[...new Set(base.rows.map(r=>r.classId))].sort();assert.equal(classes.length,9);
 assert.equal(new Set(base.rows.map(r=>r.spec)).size,18);
 for(const p of expected){
  const r=byProfile.get(p);assert(r,'Missing profile '+p);
  assert.equal(r.boss,base.boss);assert.equal(r.pressureBps,10000);
  assert.deepEqual(r.rows.map(key).sort(),baseline);
  const allowance=p==='none'?0:Number(p.at(-1));
  assert.equal(r.potionConfig?.quantity??0,allowance);
  if(p!=='none'){assert.equal(r.potionConfig.thresholdPct,50);assert.equal(r.potionConfig.itemId,p.startsWith('riverheart')?'RIVERHEART_DRAUGHT':'OATHBLOOM_DRAUGHT');}
  assert(r.rows.every(x=>Number.isSafeInteger(x.potionsUsed)&&x.potionsUsed>=0&&x.potionsUsed<=allowance));
 }
 const results=classes.map(classId=>{
  const role=base.rows.find(r=>r.classId===classId).role;
  const profiles=expected.map(p=>{
   const rows=byProfile.get(p).rows.filter(r=>r.classId===classId);
   const profile=(quality,rarity)=>{
    const g=rows.filter(r=>r.quality===quality&&r.rarity===rarity);
    assert.equal(g.length,6);
    const wins=g.filter(r=>r.victory).sort((a,b)=>a.durationMs-b.durationMs);
    return {cases:g.length,wins:wins.length,wipes:g.filter(r=>r.reason==='wipe').length,timeouts:g.filter(r=>r.reason==='timeout').length,
      best: wins.length?{spec:wins[0].spec,arm:wins[0].arm,durationMs:wins[0].durationMs,potionsUsed:wins[0].potionsUsed,hpRemaining:wins[0].hpRemaining}:null};
   };
   return {potionProfile:p,commonQ25:profile(25,'common'),commonQ75:profile(75,'common'),rareQ75:profile(75,'rare')};
  });
  const minStock=prefix=>{
   for(let n=0;n<=3;n++){const p=profiles.find(r=>r.potionProfile===(n===0?'none':prefix+n));if(p.commonQ75.wins>0)return n;}
   return null;
  };
  return {classId,role,minimumCommonQ75Stock:{riverheart:minStock('riverheart'),oathbloom:minStock('oathbloom')},profiles};
 });
 const commonGaps=results.filter(r=>r.minimumCommonQ75Stock.riverheart===null&&r.minimumCommonQ75Stock.oathbloom===null).map(r=>r.classId);
 return {boss:base.boss,pressureBps:10000,profiles:expected,matchedAllocatedEncounters:reports.length*baseline.length,results,
  commonQ75ClassesWithoutAnyWin:commonGaps,commonQ75CandidateGate:commonGaps.length===0?'ALL_CLASSES_HAVE_A_WIN':'NEEDS_BALANCE',
  sourceAuthorityVerified:false,releaseBalanceApproved:false,limits:'Matched synthetic class baselines and source-linked candidate gear. One seed per specialization; no inventory debit, acquisition or release proof. A failed gate is reported, not automatically tuned.'};
}
if(process.argv.length>2){
 const reports=process.argv.slice(2).map(p=>{
  const rows=readFileSync(p,'utf8').split(/\r?\n/).filter(l=>l.startsWith('REGIONAL_LAUNCH_PREPARATION '));assert.equal(rows.length,1,'Expected one report in '+p);return JSON.parse(rows[0].slice('REGIONAL_LAUNCH_PREPARATION '.length));
 });
 console.log(JSON.stringify(summarize(reports),null,2));
}
