import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
function audit(d,b,e,s){
const errors=[],check=(v,m)=>{if(!v)errors.push(m);};
const unique=(xs,key)=>new Set(xs.map(x=>x[key])).size===xs.length;
const items=new Map(b.items.map(x=>[x.id,x])),stats=new Map(s.items.map(x=>[x.id,x])),materials=new Map(b.materials.map(x=>[x.id,x])),variants=new Map(d.items.map(x=>[x.id,x])),sets=new Map(d.sets.map(x=>[x.id,x]));
const classes={IRONWARDEN:'tank',BASTION:'tank',DREADGUARD:'tank',WAYFINDER:'damage',RAVAGER:'damage',HEXWEAVER:'damage',KNIFE_DANCER:'damage',DAWNKEEPER:'support',STONECALLER:'support'};
const grip={IRONWARDEN:'one',BASTION:'one',DREADGUARD:'two',WAYFINDER:'two',RAVAGER:'two',HEXWEAVER:'one',KNIFE_DANCER:'dual',DAWNKEEPER:'one',STONECALLER:'two'};
const baseKeys=new Set(['maxHp','attackPower','healingPower','defense']);
const pos=n=>Number.isSafeInteger(n)&&n>0;
check(d.policy.releaseActivation===false&&d.policy.marketEnabled===false&&d.policy.engineCurrentlyRejectsT6===true&&d.policy.extraRandomRolls===false,'gates');
check(d.items.length===24&&unique(d.items,'id')&&unique(d.items.map(x=>x.recipe),'id')&&d.sets.length===3&&unique(d.sets,'id'),'counts');
check(d.items.filter(x=>x.slot==='weapon').length===9&&d.items.filter(x=>x.category==='rare_standalone').length===12&&d.items.filter(x=>x.category==='rare_combo_accessory').length===3,'category count');
for(const cl of Object.keys(classes))check(d.items.filter(x=>x.slot==='weapon'&&x.classRestriction===cl).length===1,'weapon coverage '+cl);
for(const role of ['tank','damage','support'])check(d.items.filter(x=>x.category==='rare_standalone'&&x.role===role).length===4,'role coverage '+role);
for(const x of d.items){
 const ref=items.get(x.referenceStandardT6Id),r=x.recipe,st=stats.get(x.referenceStandardT6Id);
 check(!b.items.some(y=>y.name.toLowerCase()===x.name.toLowerCase())&&d.items.filter(y=>y.name.toLowerCase()===x.name.toLowerCase()).length===1,'display name '+x.id);
 check(!items.has(x.id)&&!e.equipmentRecipes.some(y=>y.id===r.id||y.outputId===x.id),'collision '+x.id);
 check(x.tier===6&&x.region==='ASHLANDS'&&x.acquisition==='rare_blueprint_craft_candidate'&&x.sourceId===null&&x.wearLevel===null,'identity '+x.id);
 check(['mayMint','mayCraft','mayDrop','mayEquip','mayTrade','releaseApproved'].every(k=>x[k]===false)&&r.registered===false,'authority '+x.id);
 check(ref?.role===x.role&&ref?.slot===x.slot&&ref?.acquisition==='craft_candidate'&&st?.baseBudgetIndex===118,'reference '+x.id);
 check(x.baseBudgetIndex===(x.setId?110:112)&&x.baseBudgetIndex<st?.baseBudgetIndex&&x.baseValues===null&&x.randomAffixCount===null&&[1,2].includes(x.baseProfile.length)&&unique(x.baseProfile.map(k=>({k})),'k')&&x.baseProfile.every(k=>baseKeys.has(k)),'base '+x.id);
 check(pos(x.innate.bps)&&x.innate.bps<=300&&!/tenacity|resolute/i.test(x.innate.stat)&&x.innate.unit===(x.innate.stat.endsWith('_pp')?'percentage_points':'relative_percent'),'innate '+x.id);
 check(r.outputId===x.id&&r.outputQuantity===1&&r.combatLevelRequiredForCraft===null&&r.professionLevel===null&&['smithing','tailoring'].includes(r.profession)&&pos(r.gold)&&pos(r.seconds)&&pos(r.xp),'recipe '+x.id);
 check(r.inputs.length===4&&unique(r.inputs,'materialId')&&r.inputs.every(i=>materials.has(i.materialId)&&pos(i.quantity))&&r.inputs.filter(i=>materials.get(i.materialId)?.kind==='rare').length===1,'ingredients '+x.id);
 if(x.classRestriction)check(classes[x.classRestriction]===x.role,'class '+x.id);
 if(x.slot==='weapon'){const p=x.physicalProfile;check(p&&p.family===st?.physicalProfile?.family&&JSON.stringify(p.weights)===JSON.stringify(st?.physicalProfile?.weights)&&p.grip===grip[x.classRestriction]&&p.offhandAllowed===(p.grip==='one')&&p.spellDamageUnchanged,'physical '+x.id);}
 else check(x.physicalProfile===null,'nonweapon '+x.id);
 if(x.elementSynergy)check(x.elementSynergy.conversion===false&&x.elementSynergy.extraAffix===false,'element '+x.id);
 if(x.setId)check(sets.get(x.setId)?.pieceIds.includes(x.id)&&sets.get(x.setId)?.blueprintId===x.blueprintId,'membership '+x.id);
}
for(const t of d.sets){
 check(!b.sets.some(x=>x.id===t.id)&&t.releaseApproved===false&&t.pieceIds.length===2&&new Set(t.pieceIds).size===2,'set '+t.id);
 const ps=t.pieceIds.map(id=>variants.get(id));check(ps.every(x=>x?.setId===t.id&&x?.classRestriction===t.classRestriction&&x?.role===t.role&&x?.blueprintId===t.blueprintId)&&ps.filter(x=>x?.slot==='weapon').length===1&&ps.filter(x=>['amulet','ring'].includes(x?.slot)).length===1,'members '+t.id);
 check(t.thresholds.length===1&&t.thresholds[0].pieces===2&&t.thresholds[0].effect.kind==='static_review'&&t.thresholds[0].effect.bps===150,'bonus '+t.id);
}
const blueprints=new Map();for(const x of d.items){const a=blueprints.get(x.blueprintId)??[];a.push(x);blueprints.set(x.blueprintId,a);}
check(blueprints.size===21&&[...blueprints.values()].every(xs=>xs.length===1?!xs[0].setId:xs.length===2&&xs[0].setId&&xs[0].setId===xs[1].setId),'blueprint ownership');
check(d.summary.combinedItems===b.items.length+d.items.length&&d.summary.combinedSets===b.sets.length+d.sets.length&&d.summary.combinedCraftCandidates===e.equipmentRecipes.length+d.items.length&&d.summary.combinedDungeonOnly===29,'summary');
return errors;
}
const load=p=>JSON.parse(readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const data=load('docs/equipment-2-0/t6-ashlands-specialized-variants-review-v1.json');
assert.deepEqual(audit(data,...data.pins.map(x=>load(x.path))),[]);
console.log('PASS Ashlands specialized variants: 24 items, 3 sets, no authority');
