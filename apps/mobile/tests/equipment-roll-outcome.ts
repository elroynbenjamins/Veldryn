import {EQUIPMENT_SETS} from '../src/content/equipment-sets';
import {itemDef} from '../src/content/items';
import {craftedGearRarityOutcomes,craftedRarityStatMultiplier,EQ2_RARITY_ROLLS,isEq2GearId} from '../src/core/crafted-gear-rarity';
import {craftedGearQualityMultiplier} from '../src/core/crafted-gear-instances';
import {isRollQuality,rollQualityAtMost,rollOutcomeMultiplier,rollOutcomeRibbon,
        rollQualityLuck,rollMultiplierStack} from '../src/core/equipment-roll-outcome';
import {workshopCodexV2,workshopQualityChanceV2} from '../src/core/workshop-v2';

function ok(value:unknown,message:string){if(!value)throw new Error(message)}
function close(actual:number,expected:number,message:string,tolerance=1e-9){
  if(!(Math.abs(actual-expected)<=tolerance))throw new Error(message+' · expected '+expected+', got '+actual);
}

// A real Workshop piece: the Sunscar T3 smithing sets the craft screen actually lists.
const codex=workshopCodexV2(3,'smithing','IRONWARDEN');
const chest=codex.sets.flatMap(set=>set.pieces).find(piece=>piece.slot==='chest')?.id;
ok(chest,'Expected a craftable chest piece in the T3 smithing codex');
ok(isEq2GearId(chest!),'The Workshop lists Equipment 2.0 pieces, which use the EQ2 rarity table');

// The legacy V33 sets roll from a different table, and the ribbon must handle both.
const legacy=EQUIPMENT_SETS.flatMap(set=>set.itemIds).find(id=>{
  const item=itemDef(id);return item.type==='gear'&&item.slot==='chest'&&!isEq2GearId(id);
});
ok(legacy,'Expected a legacy (non-EQ2) chest piece to test the other rarity table');
ok(craftedGearRarityOutcomes(legacy!).some((row,i)=>row.chance!==craftedGearRarityOutcomes(chest!)[i].chance),
  'The two tables really do differ, so covering both is not redundant');

// --- quality ---------------------------------------------------------------
ok(isRollQuality(0)&&isRollQuality(100)&&isRollQuality(50),'Q0, Q50 and Q100 are qualities');
ok(!isRollQuality(-1)&&!isRollQuality(101)&&!isRollQuality(50.5)&&!isRollQuality(NaN),
  'A quality outside 0-100, or not an integer, is not a quality');

// rollQualityAtMost must be the exact complement of the Workshop's own published
// "Q75+ 21%" figure, or the inspect ribbon and the craft odds would disagree.
for(const q of [0,1,25,50,74,75,99,100]){
  close(rollQualityAtMost(q),1-workshopQualityChanceV2(q+1),'P(Q<='+q+') must complement the published P(Q>='+(q+1)+')',1e-12);
}
close(rollQualityAtMost(74),1-workshopQualityChanceV2(75),'Q75+ must stay the published 21% tail',1e-12);
close(rollQualityAtMost(100),1,'Every roll is at most Q100');
close(rollQualityAtMost(-5),0,'No roll is below Q0');
ok(rollQualityAtMost(5)>rollQualityAtMost(100)-rollQualityAtMost(94),
  'Quality leans low: the bottom band holds more mass than the top band');

// --- the two multipliers ---------------------------------------------------
// This is the whole contract: the ribbon must report exactly what the Forge mints.
for(const rarity of EQ2_RARITY_ROLLS.map(row=>row.rarity))
  for(const quality of [0,37,50,100]){
    close(rollOutcomeMultiplier(chest!,rarity,quality),
      craftedRarityStatMultiplier(chest!,rarity)*craftedGearQualityMultiplier(quality),
      'Outcome multiplier must equal what craftedGearInstances stamps on the receipt');
  }
let threw=false;
try{rollOutcomeMultiplier(chest!,'common',50.5)}catch{threw=true}
ok(threw,'A fractional quality must be refused, not silently floored');

// --- the ribbon ------------------------------------------------------------
const ribbon=rollOutcomeRibbon(chest!);
const outcomes=craftedGearRarityOutcomes(chest!);
ok(ribbon.lanes.length===outcomes.length,'Every rarity this recipe can roll gets a lane');
close(ribbon.lanes.reduce((n,lane)=>n+lane.chance,0),1,'The lanes must account for every craft',1e-9);
close(ribbon.floor,Math.min(...outcomes.map(r=>r.statMultiplier))*.75,'The floor is the worst rarity at Q0');
close(ribbon.ceiling,Math.max(...outcomes.map(r=>r.statMultiplier))*1.25,'The ceiling is the best rarity at Q100');
close(ribbon.position(ribbon.floor),0,'The floor sits at the far left');
close(ribbon.position(ribbon.ceiling),1,'The ceiling sits at the far right');
close(ribbon.position(ribbon.ceiling*2),1,'A total beyond the ceiling is clamped, never drawn off the rail');
close(ribbon.position(0),0,'A total below the floor is clamped');
for(const lane of ribbon.lanes){
  ok(lane.end>lane.start,lane.label+' must span a real window');
  close(lane.start,ribbon.position(lane.statMultiplier*.75),lane.label+' starts at its own Q0');
  close(lane.end,ribbon.position(lane.statMultiplier*1.25),lane.label+' ends at its own Q100');
  ok(lane.color&&lane.label,lane.label+' needs a label and a colour to draw');
}
// The overlap is the point of the chart: a perfect Rare must beat a poor Epic.
const rare=ribbon.lanes.find(l=>l.rarity==='rare')!,epic=ribbon.lanes.find(l=>l.rarity==='epic')!;
ok(rare.end>epic.start,'Rare at Q100 must reach past Epic at Q0, or the lanes teach nothing');
ok(epic.start>rare.start&&epic.end>rare.end,'A better rarity still sits further right');

// --- luck, measured within the copy's own rarity ---------------------------
// "Better than N%" counts only copies strictly worse, so the floor reads exactly 0
// and the ceiling just short of 1: the best roll does not beat its own ties.
close(rollQualityLuck(0),0,'The worst possible roll beats nothing',1e-12);
const bestLuck=rollQualityLuck(100);
ok(bestLuck>.99&&bestLuck<1,'The best possible roll beats all but its ties, got '+bestLuck);
ok(rollQualityLuck(1)>0,'One point above the floor must already beat something');

// The figure is exactly the complement of the craft odds the Workshop publishes:
// "beats N% of Epic crafts" and "N% reach Q or better" must never disagree.
for(let q=0;q<=100;q++)
  close(rollQualityLuck(q),1-workshopQualityChanceV2(q),
    'Luck must be the exact complement of the published Q'+q+'+ chance');

let last=-1;
for(let q=0;q<=100;q++){
  const luck=rollQualityLuck(q);
  ok(luck>=-1e-9&&luck<=1+1e-9,'Luck must be a probability, got '+luck);
  ok(luck>last,'Every extra point of quality must beat strictly more copies, at Q'+q);
  last=luck;
}

// Collapsing the figure to quality alone is only sound because, holding rarity
// fixed, a copy's total multiplier rises with quality and nothing else. Check that
// against the real multipliers rather than trusting the algebra: within each lane,
// ranking by quality must agree with ranking by what the Forge actually mints.
for(const lane of ribbon.lanes){
  let previous=-Infinity;
  for(let q=0;q<=100;q++){
    const total=rollOutcomeMultiplier(chest!,lane.rarity,q);
    ok(total>previous,'Within '+lane.label+', Q'+q+' must out-roll Q'+(q-1)+
      ', or luck cannot be read off quality alone');
    previous=total;
  }
}

// Quality is skewed low, so a Q50 beats rather more than half of its own rarity.
const median=rollQualityLuck(50);
ok(median>.5&&median<.65,'A Q50 should beat a little over half its rarity, got '+median);

// Unlike the cross-rarity reading it replaced, this keeps discriminating at the top,
// where a player actually cares: Q90 and Q99 must not both round to the same wall.
ok(rollQualityLuck(99)-rollQualityLuck(90)>.02,
  'The top of the range must stay legible, not saturate at 99%');

for(const bad of [-1,101,4.5,NaN]){
  let threw=false;
  try{rollQualityLuck(bad)}catch{threw=true}
  ok(threw,'A quality that cannot be rolled must be rejected: '+bad);
}

// --- the multiplier stack --------------------------------------------------
const stack=rollMultiplierStack(chest!,100,'epic',80);
close(stack.base,100,'The stack reports the base it was given');
close(stack.qualityMultiplier,craftedGearQualityMultiplier(80),'Quality leg must match the mint');
close(stack.rarityMultiplier,craftedRarityStatMultiplier(chest!,'epic'),'Rarity leg must match the mint');
close(stack.total,stack.qualityMultiplier*stack.rarityMultiplier,'The total is the two legs multiplied');
close(stack.value,stack.base*stack.total,'The value is the base times the total');
const neutral=rollMultiplierStack(chest!,100,'common',50);
close(neutral.total,1,'A Q50 Common craft is the neutral roll: exactly x1');
close(neutral.value,100,'The neutral roll leaves the base untouched');
let stackThrew=false;
try{rollMultiplierStack(chest!,Number.NaN,'common',50)}catch{stackThrew=true}
ok(stackThrew,'A non-finite base must be refused');

// --- the other rarity table ------------------------------------------------
// Legacy pieces have their own odds and their own multipliers. Nothing above may
// have hard-coded the EQ2 table by accident.
{
  const legacyRibbon=rollOutcomeRibbon(legacy!);
  const legacyOutcomes=craftedGearRarityOutcomes(legacy!);
  close(legacyRibbon.lanes.reduce((n,lane)=>n+lane.chance,0),1,'Legacy lanes must account for every craft',1e-9);
  for(const lane of legacyRibbon.lanes){
    const row=legacyOutcomes.find(o=>o.rarity===lane.rarity)!;
    close(lane.statMultiplier,row.statMultiplier,'Legacy '+lane.label+' must carry its own multiplier');
    close(lane.chance,row.chance,'Legacy '+lane.label+' must carry its own odds');
  }
  close(legacyRibbon.position(legacyRibbon.floor),0,'Legacy floor sits at the far left');
  close(legacyRibbon.position(legacyRibbon.ceiling),1,'Legacy ceiling sits at the far right');
}

console.log('PASS: roll outcome ribbon, luck and multiplier stack match what the Forge mints');
