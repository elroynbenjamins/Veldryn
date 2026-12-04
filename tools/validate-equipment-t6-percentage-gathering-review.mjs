import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(p,g,s,v,b){
 const errors=[],check=(x,m)=>{if(!x)errors.push(m);};const unique=(xs,k)=>new Set(xs.map(x=>x[k])).size===xs.length;
 check(!p.policy.releaseActivation&&!g.policy.releaseActivation&&p.policy.doNotMultiplyT6OverrideAgain&&p.policy.existingInstancesUnchanged&&p.policy.affixCountUnchanged,'activation');
 check(p.tierTargets.length===9&&p.tierTargets.every((x,i,a)=>x.tier===i+1&&(!i||x.relativeIndex>a[i-1].relativeIndex&&x.percentagePointIndex>a[i-1].percentagePointIndex))&&p.tierTargets[4].relativeIndex===100,'tier progression');
 const innates=[...s.items,...v.items].filter(x=>x.innate);
 check(p.innateOverrides.length===73&&unique(p.innateOverrides,'id')&&innates.every(x=>p.innateOverrides.some(y=>y.id===x.id&&y.stat===x.innate.stat&&y.unit===x.innate.unit&&y.previousBps===x.innate.bps&&y.proposedBps===Math.round(y.previousBps*(y.unit==='percentage_points'?1.2:1.4)/5)*5&&y.fixedNotScaledByRarityQuality)),'innate overrides');
 const sets=[...s.sets,...v.sets];check(p.setEffectOverrides.length===29&&unique(p.setEffectOverrides,'id')&&p.setEffectOverrides.reduce((n,x)=>n+x.thresholds.length,0)===51,'threshold count');
 for(const x of sets){const y=p.setEffectOverrides.find(z=>z.id===x.id);check(y?.thresholds.length===x.thresholds.length&&x.thresholds.every(t=>y.thresholds.some(q=>q.pieces===t.pieces&&q.stat===t.effect.stat&&q.unit===t.effect.unit&&q.previousBps===t.effect.bps&&q.proposedBps>q.previousBps&&q.proposedBps<=Math.ceil(q.previousBps*1.2/5)*5&&q.durationSeconds===(t.effect.durationSeconds??null)&&q.internalCooldownSeconds===(t.effect.internalCooldownSeconds??null))),'threshold '+x.id);}
 const skills=['mining','woodcutting','fishing','herbalism'];const material=new Set(b.materials.map(x=>x.id));
 check(g.policy.gearTierPolicy==='universal_untiered_world_boss_only'&&g.policy.gearTier===null&&g.policy.gearTierScaling===false&&g.policy.gearReplacementPerRegion===false&&g.policy.gearExistingWorldBossIdentitiesPreserved&&g.policy.gearChestOnlyPreserved&&g.policy.gearNewSetRegistrationAllowed===false,'universal world boss gear');
 check(g.sets.length===0&&g.pieces.length===0&&g.retiredDraftGatheringGear.registrationAllowed===false&&g.retiredDraftGatheringGear.setIds.length===4&&g.retiredDraftGatheringGear.pieceIds.length===40,'retired tiered gear');
 check(g.tools.length===4&&unique([...b.items,...v.items,...g.tools],'id')&&g.summary.totalAshlandsEquipmentAndTools===153,'catalogue count');
 for(const skill of skills){const tool=g.tools.find(x=>x.skill===skill);check(tool&&tool.randomAffixCount===1&&tool.tier===6&&tool.craftProfession==='smithing'&&tool.combatLevelRequiredToCraft===null&&tool.combatLevelRequiredToEquip===null&&tool.recipe.registered===false&&tool.recipe.blueprintSourceId===null&&tool.recipe.inputs.every(i=>material.has(i.materialId)&&Number.isSafeInteger(i.quantity)&&i.quantity>0)&&unique(tool.recipe.inputs,'materialId')&&['mayMint','mayCraft','mayEquip','mayTrade'].every(k=>tool[k]===false),'tool '+skill);}
 check(g.policy.toolXpCapBps===6000&&g.policy.toolTimeReductionCapBps===8000&&g.policy.herbalismToolRequiresEngineExtension&&g.policy.rareChanceStackCapPending,'tool guardrails');
 return errors;
}
const load=p=>JSON.parse(readFileSync(new URL('../docs/equipment-2-0/'+p,import.meta.url),'utf8'));
assert.deepEqual(audit(...["t6-ashlands-percentage-progression-review-v1.json","t6-ashlands-gathering-review-v1.json","t6-ashlands-stat-review-v1.json","t6-ashlands-specialized-variants-review-v1.json","t6-catalogue-foundation-review-v1.json"].map(load)),[]);
console.log('PASS Ashlands percentage progression and gathering review');
