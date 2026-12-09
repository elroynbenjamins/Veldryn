import {regionalCombatAvailabilityV1,regionalGemIntelV1,SUNSCAR_REGIONAL_ENCOUNTERS_V1} from '../src/core/regional-combat-catalog-v1';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
function equal(actual:unknown,expected:unknown,message:string){if(actual!==expected)throw new Error(`${message}: expected ${String(expected)}, got ${String(actual)}`)}
function deepEqual(actual:unknown,expected:unknown,message:string){if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`)}

equal(SUNSCAR_REGIONAL_ENCOUNTERS_V1.length,5,'Five Sunscar regional combat lanes should be exposed');
equal(new Set(SUNSCAR_REGIONAL_ENCOUNTERS_V1.map(row=>row.id)).size,5,'Regional combat encounter IDs must be unique');
deepEqual(SUNSCAR_REGIONAL_ENCOUNTERS_V1.map(row=>row.zoneId),['ZONE_006','ZONE_007','ZONE_008','ZONE_009','ZONE_010'],'Regional combat lanes must follow Sunscar zone order');
equal(SUNSCAR_REGIONAL_ENCOUNTERS_V1.filter(row=>row.kind==='regional_boss').length,1,'Exactly one Sunscar regional boss should be exposed');
equal(SUNSCAR_REGIONAL_ENCOUNTERS_V1.find(row=>row.kind==='regional_boss')?.contentId,'BOSS_002','The regional boss lane must target the Sand Tyrant');
ok(SUNSCAR_REGIONAL_ENCOUNTERS_V1.every(row=>row.level>=25&&row.level<=45),'Regional encounter level gates must stay inside Sunscar');
ok(SUNSCAR_REGIONAL_ENCOUNTERS_V1.filter(row=>row.kind==='elite').every(row=>row.zoneId!=='ZONE_006'&&row.zoneId!=='ZONE_010'),'Elite lanes must remain isolated from standard and boss pity sources');
const patrol=SUNSCAR_REGIONAL_ENCOUNTERS_V1[0],elite=SUNSCAR_REGIONAL_ENCOUNTERS_V1[1],boss=SUNSCAR_REGIONAL_ENCOUNTERS_V1[4];
equal(patrol.gemGrade,1,'Standard Sunscar combat should award Grade I gems');
equal(patrol.gemChance,.00046875,'Standard Sunscar gem chance must match backend acquisition tuning');
equal(elite.pityAt,240,'Sunscar elite pity threshold must match backend settlement');
equal(boss.gemGrade,3,'Sand Tyrant should award Grade III gems');
equal(boss.pityAt,100,'Sand Tyrant pity threshold must match backend settlement');
equal(boss.recipeChance,.02,'Sand Tyrant recipe chance must match backend settlement');
equal(boss.catalystChance,.05,'Sand Tyrant catalyst chance must match backend settlement');
const eliteIntel=regionalGemIntelV1(elite,{ZONE_007:239});
equal(eliteIntel.misses,239,'Regional pity UI should read persisted account misses');
equal(eliteIntel.remaining,1,'239/240 elite pity must guarantee the next eligible victory');
equal(eliteIntel.progress,239/240,'Regional pity progress should be proportional to source threshold');
for(const lane of SUNSCAR_REGIONAL_ENCOUNTERS_V1.filter(row=>row.kind==='elite')){
 equal(lane.gemChance,.00375,'Existing elite gem chance must remain unchanged');
 equal(lane.pityAt,240,'Existing elite pity threshold must remain unchanged');
 const capped=regionalGemIntelV1(lane,{[lane.zoneId]:240});
 equal(capped.misses,239,'Elite pity progress must cap at one eligible victory remaining');
 equal(capped.remaining,1,'Elite pity guarantee must be preserved');
}
equal(boss.gemChance,.0075,'Existing regional boss gem chance must remain unchanged');
equal(regionalGemIntelV1(boss,{ZONE_010:99}).remaining,1,'Regional boss pity guarantee must be preserved');
const noPity=regionalGemIntelV1(patrol,{ZONE_006:99});
equal(noPity.pityAt,undefined,'Standard encounter must remain independent-roll only');
equal(noPity.remaining,undefined,'Standard encounter must not show a fake guarantee');
equal(patrol.cooldownSeconds,30,'Standard regional combat cadence should be 30 seconds');
equal(elite.cooldownSeconds,90,'Elite regional combat cadence should be 90 seconds');
equal(boss.cooldownSeconds,300,'Sand Tyrant cadence should be five minutes');
equal(boss.dailyVictoryCap,3,'Sand Tyrant should allow at most three successful clears per UTC day');
const cadenceNow=Date.UTC(2026,8,22,12,0,0);
const cooldownAvailability=regionalCombatAvailabilityV1(elite,{encounterId:elite.id,cooldownSeconds:90,readyAtMs:cadenceNow+45_000,dailyWins:0},cadenceNow);
equal(cooldownAvailability.coolingDown,true,'Authoritative readyAt should lock an encounter before the button is pressed');
equal(cooldownAvailability.readyInMs,45_000,'Cooldown countdown must use the server-projected ready time');
const bossAvailability=regionalCombatAvailabilityV1(boss,{encounterId:boss.id,cooldownSeconds:300,readyAtMs:null,dailyWins:3,dailyCap:3,dailyResetAtMs:cadenceNow+12*60*60*1000},cadenceNow);
equal(bossAvailability.dailyCapped,true,'Sand Tyrant should be disabled after the third verified daily victory');
equal(bossAvailability.dailyRemaining,0,'Daily remaining should reach zero at the authoritative cap');
equal(bossAvailability.resetInMs,12*60*60*1000,'Daily reset countdown should use the server UTC reset projection');

console.log('PASS: Sunscar regional combat mobile catalog matches server encounter lanes');
