import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {combatSustainProjection} from '../src/core/game';
import {regionalCombatFixture,type RegionalCombatFixtureDef} from '../src/core/regional-combat-fixtures';
import type {ClassId} from '../src/core/types';

/**
 * 2.0 launch gate: a Tank must not out-farm a Damage class on ordinary hunts.
 *
 * Player report (December 2026): a level 19 Dreadguard in Tier 2 gear killed
 * Drowned Pilgrim slightly faster than a level 41 Wayfinder in Tier 2 gear
 * with higher Combat Power. Cause: the solo-hunt role conversion in
 * class-combat.ts (Dreadguard +60% damage, +5% tempo) fully closes the gap on
 * Silverbrook's Tier 2 band. solo-role-hunt-parity.ts does not cover this
 * region, where Ironwarden and Dreadguard exceed the Damage-class average.
 *
 * EXPECTED TO FAIL until the 2.0 ordinary-hunt balance
 * (backend/src/server/combat/v2/hunt-balance-candidate.ts, Tank ~80% and
 * Support ~85% of Damage) or an equivalent retune is mounted. Do not loosen
 * the bands to make it pass; fix the balance.
 */
const MONSTER='DROWNED_PILGRIM';
const silverbrook=(level:number):RegionalCombatFixtureDef=>
 ({regionId:'SILVERBROOK',regionName:'Silverbrook',monsterId:MONSTER,level,tier:'T2',foodId:'COOKED_SILVERFIN'});
const killsPerHour=(classId:ClassId,level:number)=>{
 const projected=combatSustainProjection(regionalCombatFixture(silverbrook(level),'prepared',classId),MONSTER);
 if(!projected)throw new Error(classId+' has no ordinary hunt projection for '+MONSTER);
 assert.ok(projected.killsPerHour>0&&Number.isFinite(projected.killsPerHour),classId+' must simulate real ordinary hunts');
 return projected.killsPerHour;
};
const average=(values:number[])=>values.reduce((sum,value)=>sum+value,0)/values.length;
const round=(value:number)=>Number(value.toFixed(3));
const violations:string[]=[];

// 1. The reported matchup: same gear tier, Damage class 22 levels ahead.
const tankL19=killsPerHour('DREADGUARD',19),damageL41=killsPerHour('WAYFINDER',41);
const reportedRatio=tankL19/damageL41;
// At equal progression the Tank target is ~80%; 22 levels behind it must sit clearly below 90%.
if(reportedRatio>.90)violations.push('level 19 Dreadguard clears at '+round(reportedRatio)+' of a level 41 Wayfinder (max 0.90)');

// 2. Level must matter for a Damage class inside one gear tier.
const damageL22=killsPerHour('WAYFINDER',22);
const levelGain=damageL41/damageL22;
if(levelGain<1.05)violations.push('Wayfinder gains only '+round(levelGain)+'x from level 22 to 41 in Tier 2 (min 1.05)');

// 3. Equal progression (level 22, Tier 2): no Tank or Support above the Damage average.
const rows=CLASSES.map(cls=>({id:cls.id,role:cls.role,killsPerHour:killsPerHour(cls.id,22)}));
const reference=average(rows.filter(row=>row.role==='Damage').map(row=>row.killsPerHour));
const classRates=Object.fromEntries(rows.map(row=>[row.id,round(row.killsPerHour/reference)]));
const tankPct=average(rows.filter(row=>row.role==='Tank').map(row=>row.killsPerHour))/reference;
const supportPct=average(rows.filter(row=>row.role==='Support').map(row=>row.killsPerHour))/reference;
// Same upper bands as solo-role-hunt-parity.ts.
if(tankPct>.99)violations.push('Tank average at '+round(tankPct)+' of Damage (max 0.99)');
if(supportPct>.95)violations.push('Support average at '+round(supportPct)+' of Damage (max 0.95)');
for(const row of rows)if(row.role!=='Damage'&&row.killsPerHour>reference)
 violations.push(row.id+' ('+row.role+') at '+round(row.killsPerHour/reference)+' of the Damage average (max 1.0)');

console.log('SOLO_HUNT_ROLE_INVERSION_REPORT '+JSON.stringify({monster:MONSTER,
 reported:{dreadguardL19:round(tankL19),wayfinderL41:round(damageL41),ratio:round(reportedRatio)},
 wayfinderLevelGainL22toL41:round(levelGain),
 equalProgressionL22:{tankPct:round(tankPct),supportPct:round(supportPct),classRates}}));
assert.equal(violations.length,0,'Silverbrook Tier 2 solo-hunt role inversion: '+violations.join('; '));
console.log('PASS: no Tank or Support out-farms Damage classes on Silverbrook Tier 2 ordinary hunts');
