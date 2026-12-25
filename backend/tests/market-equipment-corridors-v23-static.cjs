#!/usr/bin/env node
'use strict';
// The equipment corridors must never drift from the catalogue they were
// derived from.
//
// WHY THIS EXISTS. Every equipment floor is the lowest price whose seller,
// after the 10% fee, still clears what a vendor pays for the same piece. That
// vendor payout is itemVendorSellGold() over the live EQ2 catalogue -- not a
// number anyone chose. Two things can move it without anyone touching the
// Market: a catalogue edit, and flipping EQUIPMENT_RESALE_UPLIFT_RELEASED,
// which doubles the payout of every EQ2 piece because none has a Forge recipe
// in the V33 map. Either would leave floors quietly below the vendor price --
// the hole the V20 guard exists to close, reopened by an unrelated change.
//
// So this regenerates the migration and fails if the committed SQL differs by
// a byte. A red run here does not mean the generator is broken; it means the
// corridors are stale and must be regenerated and reviewed.
const assert=require('assert');
const path=require('path');

async function main(){
 const tool=await import('file://'+path.resolve(__dirname,
  '../../tools/generate-market-equipment-corridors-v23.mjs').replace(/\\/g,'/'));
 const fs=require('fs');
 const committed=fs.readFileSync(tool.MIGRATION,'utf8').replace(/\r\n/g,'\n');
 const gear=tool.loadLiveGear();
 assert.ok(gear.length>0,'the live gear catalogue came back empty');

 // The derivation itself, checked independently of the rendered SQL.
 let dropAnchored=0;
 for(const piece of gear){
  const basis=tool.recoveryBasis(piece);
  const floor=tool.floorFor(basis);
  const net=floor-Math.ceil(floor*tool.EQUIPMENT_FEE_BASIS_POINTS/10000);
  // A seller at the floor gets their costs back, and nothing for the trouble.
  assert.ok(net>=basis,
   piece.itemId+': a floor of '+floor+' nets '+net+', below its cost basis '+basis);
  // And not a Gold more than it takes, so the floor is a floor and not a price.
  assert.ok(floor-1-Math.ceil((floor-1)*tool.EQUIPMENT_FEE_BASIS_POINTS/10000)<basis,
   piece.itemId+': the floor '+floor+' is higher than it needs to be');
  // The V20 promise still holds underneath, by a wide margin now.
  assert.ok(net>=piece.vendorGold,
   piece.itemId+': a floor of '+floor+' nets less than its vendor payout');
  if(!piece.craftPriced)dropAnchored++;
 }
 console.log('ok: '+gear.length+' equipment floors return exactly their cost basis');

 // Every piece must have a basis. A zero would mean a recipe went missing and
 // the floor silently fell back to the salvage price this rule exists to
 // replace -- the failure that would look like nothing at all.
 for(const piece of gear)assert.ok(tool.recoveryBasis(piece)>0,
  piece.itemId+': no cost basis, so its floor would be salvage-priced');
 assert.ok(dropAnchored>0&&dropAnchored<gear.length,
  'expected some, not all, pieces to be dungeon drops anchored to their tier');
 console.log('ok: '+dropAnchored+' dungeon drops are anchored to their tier, none unpriced');

 assert.equal(committed,tool.renderCorridorSql(gear),
  'the committed equipment catalogue migration is stale; regenerate it with\n'+
  '  node tools/generate-market-equipment-corridors-v23.mjs\n'+
  'and review what moved before committing');
 assert.ok(!committed.includes('EQ2_PARTY_'),'Party Event pieces are earned, never traded');
 console.log('ok: the committed V23 catalogue matches the live game catalogue');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
