const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const src=relative=>fs.readFileSync(path.resolve(__dirname,'../src',relative),'utf8');
const sheet=src('components/ItemQuickInspect.tsx');
const model=src('core/item-inspect.ts');
const compare=src('components/EquipmentPreview.tsx');
const inventory=src('screens/InventoryScreen.tsx');
const pouch=src('components/EquipmentPouchPanel.tsx');
const language=src('i18n/equipment-pouch-ui.ts');

// Base stats, authored innate trait, and authenticated rolled bonuses must stay distinct.
const base=sheet.indexOf('gt("BASE STATS")');
const innate=sheet.indexOf("ui('INNATE TRAIT')");
const rolls=sheet.indexOf("ui('RANDOM BONUS ROLLS')");
const summary=sheet.indexOf('canPreviewGear&&gearDecision?');
const vendor=sheet.indexOf("Sell value · {gold} gold each");
const details=sheet.indexOf("accessibilityLabel={item.type==='gear'?gt(\"HOW TO GET\"):ui('Details & sources')}");
assert(summary>=0&&summary<base&&base<innate&&innate<rolls&&rolls<vendor&&vendor<details,
  'An equipment copy must show its verified impact first, then distinct stats, innate trait, affixes, value and collapsed details');
assert(sheet.includes("const isBonusRoll=(line:string)=>line.startsWith('Equipment roll · ')||line.startsWith('Weapon roll · ')"),
  'Only authenticated weapon/equipment roll lines become random affixes');
assert(sheet.includes('bonusRows.map(roll=>')&&sheet.includes('rarityNameColor(roll.rollQuality,C.dark,C.muted)')&&sheet.includes('bonusRollQualityRarity(basisPoints,range)'),
  'Accent actual rolled bonus values by their own mint-time range, never mock stats');
assert(sheet.includes("item.type==='gear'?ui('INNATE TRAIT'):gt(\"TRAIT\")"),
  'An authored passive stays separate from immutable physical-copy bonus rolls');

// Exact-copy status and comparison must never guess which receipt owns an affix.
assert(sheet.includes("isExactEquippedGear=item.type==='gear'&&source!=='bank'&&!!gearDecision?.alreadyEquipped"),
  'Equipped badge requires a real matching active copy; Bank-only stock never claims equipped');
assert(sheet.includes('!!gearDecision.previewAvailable')&&sheet.includes('(!!instanceId||model.craftedCopies===0)'),
  'A forged item without a selected receipt cannot present a fabricated power delta');
assert(sheet.includes("model.craftedCopies>0&&!instanceId?<Text style={s.gearSummaryHint}"),
  'Inspector must also fail closed for unspecified physical copies');
assert(model.includes('previewEquipment(state,itemId,selectedCopy?.id,source)'),
  'Compact impact must reuse the canonical equip projection with the exact receipt');
assert(sheet.includes('signedCombatPower(gearDecision.combatPower.delta,language)')&&!sheet.includes('displayStat(gearDecision.combatPower.delta)'),
  'Displayed CP uses the canonical integer rating without legacy stat scaling');
assert(sheet.includes('gearDecision.set.currentPieces')&&sheet.includes('gearDecision.set.previewPieces'),
  'Set progress uses real before/after equipped piece counts');
assert(sheet.includes("gearDecision.alreadyEquipped?<Text style={s.gearSummaryNote}>{gt('Currently equipped · loadout change is zero.')"),
  'Already-equipped items cannot say the effect requires equipping');
assert(sheet.includes('visibleStatDeltas.map('),'Show nonzero ATK/DEF/HP tradeoffs, not only power');
assert(inventory.includes("const inspectedGearReceiptId=inspected?.type==='gear'"),'Bind exact receipts only for real gear');
assert(inventory.includes("exactCopies.some(row=>row.id===selectedInstanceId)?selectedInstanceId:exactCopies.length===1?exactCopies[0].id:null"),
  'A sole verified copy must preview immediately; multiple copies require an explicit receipt');
assert(inventory.includes('instanceId={inspectedGearReceiptId} source={location}'),
  'Inventory passes the resolved unique receipt to the authoritative inspector');
assert(sheet.includes("item.type==='gear'&&source==='bank'?<Text style={s.gearSummaryNote}>{ui('Withdraw to compare & equip.')}</Text>"),
  'Bank inspection explains why equip deltas cannot be shown');

assert(sheet.includes('gearSummaryMetrics:{flexDirection:')&&sheet.includes('flexWrap:\'wrap\''),
  'Keep comparison metrics responsive on narrow phones');

// The existing full comparison and fixed action permissions remain authoritative.
assert(compare.includes('weaponBonusComparisonRows(')&&compare.includes('equipmentBonusCompactLine('),
  'Full Compare & Swap must still show all weapon and armor rolls');
assert(compare.includes('disabled={alreadyEquipped||!!blocked||busy}'),
  'Already equipped and incompatible pieces remain protected from redundant equip');
assert(inventory.includes('equipmentCopyDisposalDecision(')&&inventory.includes('<EquipmentActionRow scope='),
  'Inventory disposal still follows exact-copy authorization');
assert(pouch.includes('equipmentPouchSalvageCandidates(')&&pouch.includes('<EquipmentActionRow scope='),
  'Gear Pouch disposal keeps exact-copy authorization in the shared action row');
assert(sheet.includes("disposalActions&&(item.type!=='gear'||disposalOpen)?<View style={s.footerDisposal}"),
  'Sell and Salvage controls remain in the footer overflow');
assert(sheet.includes('equipmentBonusRange(armorConfig.tier,roll.stat,armorConfig.slot,selectedCopy.rarity,equipmentVersion)')&&sheet.includes('weaponBonusRange(weaponConfig.tier,roll.stat,weaponVersion,selectedCopy.rarity)'),'Use both exact mint-time range providers');
assert(sheet.includes('equipmentVersion!==undefined')&&sheet.includes('weaponVersion!==undefined'),'Unknown historical versions must not default to current ranges');
// The set block now carries a gear-identity tint, so its style is an array rather
// than the bare s.setDecision. The ordering is what this guards, so match the
// opening of the block instead of its exact style expression.
const setBlock=sheet.indexOf('gearDecision?.set?<View style={[s.setDecision');
assert(setBlock>-1&&rolls<setBlock&&sheet.includes('<EquipmentSetStripes count='),'Show set progress below bonus rolls');
assert(!sheet.includes('gt("GEAR CHECK")')&&sheet.includes('!canPreviewGear||gearDecision?.alreadyEquipped'),'No duplicate gear check; show actual base stats when comparison is unavailable or already equipped');

// All new player-facing labels have seven non-English equivalents.
for(const key of ['INNATE TRAIT','RANDOM BONUS ROLLS','EQUIPMENT IMPACT','POWER CHANGE',
                  'SET PIECES','Replacing equipped item','Withdraw to compare & equip.']){
  const marker='"'+key+'": [';
  const start=language.indexOf(marker);
  assert(start>=0,'Missing new equipment translation: '+key);
  const row=language.slice(start,language.indexOf('],',start)+2);
  assert((row.match(/","/g)||[]).length>=6,'Incomplete DE/ES/NL/IT/FR/RU/TR row: '+key);
}
console.log('PASS equipment inspect: innate vs random, exact receipts, summary, responsive layout, permissions and translations');

const picker=src('components/EquipmentSlotPicker.tsx');
assert(picker.includes('itemPanel(state,old,oldInstance??undefined')&&picker.includes('itemPanel(selected.projected,selected.item,selected.instanceId'),
  'Both sides must use the exact equipped or projected copy, never another matching item');
assert(picker.includes('record.itemId===item.id&&record.ownerCharacterId===snapshot.character?.id'),
  'Item detail receipts must match item identity and owning character');
assert(picker.includes('enhancedGearStats(snapshot,item.id)')&&picker.includes('gemSocketState(snapshot,item.id)'),
  'Each card uses its own quality/enhancement-adjusted stats and sockets');
assert(picker.includes("ui('INNATE TRAIT')")&&picker.includes("ui('RANDOM BONUS ROLLS')")&&picker.includes('item.passive'),
  'Keep authored innate effects separate from random rolls on both cards');
assert(picker.includes('rollChanges.map(row=>')&&picker.includes('row.before/100')&&picker.includes('row.after/100'),
  'List explicit rolled percentage gains and losses, including missing stats');
assert(picker.includes('previewEquipmentForComparison(state,choice.itemId,choice.instanceId,choice.source)')&&picker.includes('equipmentComparison(state,selected.projected)'),
  'Final character impact must use the canonical read-only equip projection');
assert(picker.includes("const selected=selectedKey===null?choices[0]:choices.find")&&picker.includes('if(!selected||same||pending.current||choosing)return;')&&!picker.includes("const blocked=state.activity?.kind==='combat'"),
  'Stale selections must not silently equip a different copy; choosing mode cannot equip');
assert(picker.indexOf('style={s.pickerToggle}')<picker.indexOf('itemPanel(state,old,oldInstance??undefined'),
  'The chooser must remain before the detailed comparison, not below the list');
assert(picker.includes('stacked&&s.compareStack')&&picker.includes("sort==='quality'")&&picker.includes("sort==='rarity'"),
  'Narrow screens stack and the equipment chooser supports explicit sorting');
assert(picker.includes("return n>=0?'+'+n:String(n)")&&picker.includes("m.status==='pending'"),
  'Distinguish true zero power change from missing values and use actual set milestone status');
for(const key of ['Selected equipment','Choose equipment','Character power']){
  const marker='"'+key+'": [';
  const start=language.indexOf(marker);
  assert(start>=0&&((language.slice(start,language.indexOf('],',start)+2).match(/","/g)||[]).length>=6),'Missing localized comparison label: '+key);
}
assert(picker.includes('combatPowerRating(projected).total')&&picker.includes('powerDelta:afterCP-beforeCP')&&picker.includes('signedCombatPower(choice.powerDelta,language)'),
  'Slot picker must sort and display the canonical CP delta, unscaled');
assert(compare.includes('combatPowerRating(projected).total')&&compare.includes('signedCombatPower(afterCP-beforeCP,language)'),
  'Inventory and pouch comparison must use identical CP logic');
assert(model.includes('combatPower:{before:beforeCP,after:afterCP,delta:afterCP-beforeCP,maxGain:maxCP-afterCP}'),
  'Inspector and max-rank preview must use CP on each actual projection');
console.log('PASS Compare & Swap exact-copy item details, responsive selection, explicit affix losses and projected character impact');
