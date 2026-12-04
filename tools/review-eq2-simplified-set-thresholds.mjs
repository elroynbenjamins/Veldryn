/** New-policy set audit only. Pinned old report and templates stay unchanged. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [auditPath,templatePath,outputPath]=process.argv.slice(2);
assert(outputPath);
const old=JSON.parse(readFileSync(auditPath,'utf8')),templates=JSON.parse(readFileSync(templatePath,'utf8'));
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const {templateCatalogueDigest,...body}=templates;
assert.equal(digest(body),templateCatalogueDigest);
assert.equal(templates.rollPolicy,'eq2-core-roll-candidate-v2');
assert.equal(templates.previousTemplateCatalogueDigest,old.templateCatalogueDigest);
assert.equal(templates.recipeCandidateDigest,old.recipeCatalogueDigest);
assert.equal(old.releaseEnabled,false);assert.equal(old.sets,86);
const staticRules={
 'eq2_t5_snowveil:2':['+2 percentage points Evasion','+2% Speed','speed',.02],
 'eq2_t5_whitefang:2':['+3% Haste','+3% Speed','speed',.03],
 'eq2_t5_nightglass:2':['+3% direct class-ability damage','+3% Ability Power','abilityPower',.03],
 'eq2_t5_dawnweave:2':['+3% Healing Power','+3% Ability Power','abilityPower',.03],
 'eq2_t5_stormthread:2':['+3% Haste','+3% Speed','speed',.03],
 'eq2_rare_t5_shardrunner:2':['+3% Attack and +2 percentage points Evasion','+3% Attack and +2% Speed','speed',.02,{stat:'attackPower',mode:'relative',value:.03}],
 'eq2_rare_t5_dawnspire:2':['+4% Healing Power and +2% Defense','+4% Ability Power and +2% Defense','abilityPower',.04,{stat:'defense',mode:'relative',value:.02}],
};
const timedRules={
 'eq2_t5_nightglass:4':['+4% Haste','+4% Speed'],
 'eq2_combo_t5_runeforge_link:2':['+2% Haste','+2% Speed'],
};
const changed=[],templateById=new Map(templates.templates.map(t=>[t.template.id,t]));
const rows=old.rows.map(s=>({...s,members:s.members.map(m=>({...m,innate:templateById.get(m.id)?.innate??m.innate})),thresholds:s.thresholds.map(t=>{
 const key=s.setId+':'+t.pieces,rule=staticRules[key],timed=timedRules[key];
 if(rule){
  const [expected,effect,stat,value,base]=rule;
  assert.equal(t.original.effect,expected,key);
  const simplifiedStatCandidate=[{thresholdId:key,stat,value}];
  changed.push({key,from:expected,to:effect,kind:'STATIC',balanceReview:expected.includes('Evasion')?'2% Speed grants 0.5 pp evasion plus cadence':null});
  return {...t,kind:'SIMPLIFIED_STATIC_STAT_CANDIDATE',originalAuthored:t.original,original:{...t.original,effect},statCandidate:base?[base]:[],simplifiedStatCandidate,reauthored:{original:t.original,proposed:{effect,simplifiedStatCandidate},mayActivate:false}};
 }
 if(timed){
  assert(t.original.effect.includes(timed[0]),key);
  const effect=t.original.effect.replace(timed[0],timed[1]);
  changed.push({key,from:t.original.effect,to:effect,kind:'TIMED_RUNTIME_PENDING'});
  return {...t,originalAuthored:t.original,original:{...t.original,effect},reauthored:{original:t.original,proposed:{effect,requiresSharedSpeedProjection:true},mayActivate:false}};
 }
 // Trigger-specific healing and shield effects are not general Ability
 // Power: keep their event restrictions, original durations and cooldowns.
 // Unauthored/historical rows do not gain numeric rules by inference.
 return t;
})}));
assert.equal(changed.filter(r=>r.kind==='STATIC').length,7);
assert.equal(changed.filter(r=>r.kind==='TIMED_RUNTIME_PENDING').length,2);
assert.equal(rows.reduce((n,s)=>n+s.thresholds.length,0),old.thresholdCount);
const thresholds=rows.flatMap(s=>s.thresholds);
const counts=Object.fromEntries([...new Set(thresholds.map(t=>t.kind))].map(k=>[k,thresholds.filter(t=>t.kind===k).length]));
const innate=rows.flatMap(s=>s.members.flatMap(m=>m.innate.map(i=>({itemId:m.id,dungeonExclusive:m.dungeonExclusive,...i}))));
writeFileSync(outputPath,JSON.stringify({...old,counts,innate,innateCount:innate.length,rollPolicy:templates.rollPolicy,templateCatalogueDigest,previousTemplateCatalogueDigest:old.templateCatalogueDigest,rows,simplifiedReauthoring:{changed,releaseEnabled:false,limitations:'Static candidates only; timed effects require shared Speed runtime. Original scoped heal/barrier effects unchanged; structural and historical drafts pending.'}},null,2)+'\n');
