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
const detailModel=src('core/equipment-inspection-detail.ts');
const detailView=src('components/EquipmentInspectionDetails.tsx');
const character=src('screens/CharacterScreen.tsx');

// Base stats, authored innate trait, and authenticated rolled bonuses must stay distinct.
const base=sheet.indexOf('gt("BASE STATS")');
const innate=sheet.indexOf('<EquipmentInnateTrait trait={traitLine}/>');
const rolls=sheet.indexOf('<EquipmentRandomBonusDetails details={rollDetails} showRanges={showRollRanges}');
const summary=sheet.indexOf('canPreviewGear&&gearDecision?');
const vendor=sheet.indexOf("Sell value · {gold} gold each");
const details=sheet.indexOf("accessibilityLabel={item.type==='gear'?gt(\"HOW TO GET\"):ui('Details & sources')}");
assert(summary>=0&&base<summary&&summary<rolls&&rolls<innate&&innate<vendor&&vendor<details,
  'An equipment copy must show distinct stats, verified impact, affixes, innate trait, value and collapsed details');
assert(sheet.includes("const isBonusRoll=(line:string)=>line.startsWith('Equipment roll · ')||line.startsWith('Weapon roll · ')"),
  'Only authenticated weapon/equipment roll lines become random affixes');
assert(detailView.includes('bonusRows.map(roll=>')&&detailView.includes('rarityNameColor(roll.rollQuality,C.dark,C.muted)')&&detailModel.includes('bonusRollQualityRarity(basisPoints,range)'),
  'Accent actual rolled bonus values by their own mint-time range, never mock stats');
assert(detailView.includes("equipmentPouchText(language,'INNATE TRAIT')")&&sheet.includes('<EquipmentInnateTrait trait={traitLine}/>'),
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
assert(compare.includes('weaponBonusComparisonRows(')&&compare.includes('equipmentBonusDisplayText('),
  'Full Compare & Swap must still show all weapon and armor rolls');
assert(compare.includes('disabled={alreadyEquipped||!!blocked||busy}'),
  'Already equipped and incompatible pieces remain protected from redundant equip');
assert(inventory.includes('equipmentCopyDisposalDecision(')&&inventory.includes('<EquipmentActionRow scope='),
  'Inventory disposal still follows exact-copy authorization');
assert(pouch.includes('equipmentPouchSalvageCandidates(')&&pouch.includes('<EquipmentActionRow scope='),
  'Gear Pouch disposal keeps exact-copy authorization in the shared action row');
assert(sheet.includes("disposalActions&&(item.type!=='gear'||disposalOpen)?<View style={s.footerDisposal}"),
  'Sell and Salvage controls remain in the footer overflow');
assert(detailModel.includes('equipmentBonusRange(armorConfig.tier,roll.stat,armorConfig.slot,selectedCopy.rarity,equipmentVersion)')&&detailModel.includes('weaponBonusRange(weaponConfig.tier,roll.stat,weaponVersion,selectedCopy.rarity)'),'Use both exact mint-time range providers');
assert(detailModel.includes('equipmentVersion!==undefined')&&detailModel.includes('weaponVersion!==undefined'),'Unknown historical versions must not default to current ranges');
// The set block now carries a gear-identity tint, so its style is an array rather
// than the bare s.setDecision. The ordering is what this guards, so match the
// opening of the block instead of its exact style expression.
const setBlock=sheet.indexOf('gearDecision?.set?<View style={[s.setDecision');
assert(setBlock>-1&&rolls<innate&&innate<sheet.indexOf('<GemSocketRows')&&sheet.indexOf('<GemSocketRows')<setBlock&&sheet.includes('<EquipmentSetStripes count='),'Show set progress below bonus rolls');
assert(!sheet.includes('gt("GEAR CHECK")')&&sheet.includes("item.type==='gear'&&model.stats"),'No duplicate gear check; show actual base stats even when comparison is available');

// All new player-facing labels have seven non-English equivalents.
for(const key of ['INNATE TRAIT','RANDOM BONUS ROLLS','EQUIPMENT IMPACT','POWER CHANGE',
                  'SET PIECES','Replacing equipped item','Withdraw to compare & equip.']){
  const marker='"'+key+'": [';
  const start=language.indexOf(marker);
  assert(start>=0,'Missing new equipment translation: '+key);
  const row=language.slice(start,language.indexOf('],',start)+2);
  assert((row.match(/","/g)||[]).length>=6,'Incomplete DE/ES/NL/IT/FR/RU/TR row: '+key);
}
assert(character.includes('<EquipmentQualityMeter quality={quality}/>')&&sheet.includes('<EquipmentQualityMeter quality={gearQuality}/>')&&character.includes('<EquipmentRandomBonusDetails details={rollDetails}')&&sheet.includes('<EquipmentRandomBonusDetails details={rollDetails} showRanges={showRollRanges}')&&character.includes('exactEquipmentRollDetails(selectedCopy)')&&sheet.includes('exactEquipmentRollDetails(selectedCopy)'),
 'Equipped and stored item details must share quality, exact-roll model and rendering without substituting receipts');
assert(character.includes('onDismiss={finishInspectorHandoff}')&&character.includes('current.equipmentInstanceIds?.[slot]!==copyId'),'Equipped inspector remains responsible for guarded modal handoff');
console.log('PASS equipment inspect: innate vs random, exact receipts, summary, responsive layout, permissions and translations');

const picker=src('components/EquipmentSlotPicker.tsx');
assert(picker.includes('<EquipmentPreview key={selected.key} state={state} itemId={selected.itemId} instanceId={selected.instanceId} source={selected.source}'),
  'Character slot comparisons must use the exact same shared sheet and selected receipt/source as Inventory');
assert(inventory.includes('<EquipmentPreview state={state}')&&pouch.includes('<EquipmentPreview'),
  'Inventory and Gear Pouch continue to mount the same comparison sheet');
assert(compare.includes('row.id===instanceId&&row.itemId===itemId')&&compare.includes('row.id===oldInstanceId&&row.itemId===oldId'),
  'Match both candidate and actually equipped receipts by exact identity, never an arbitrary copy');
assert(compare.includes('itemDetails(state,old,')&&compare.includes('itemDetails(projected,item,')&&compare.includes('enhancedGearStats(snapshot,gear.id)')&&compare.includes('gemSocketState(snapshot,gear.id)'),
  'Per-item base/trait/enhancement/socket details remain inspectable on the unified comparison');
assert(compare.includes("gearText('INNATE TRAIT')")&&compare.includes("gear.passive?contentText(language,gear.passive)")&&compare.includes('EquipmentSetStripes count='),
  'Separate authored trait, exact rolled bonuses and set stripes');
assert(picker.includes('previewEquipmentForComparison(state,choice.itemId,choice.instanceId,choice.source)')&&compare.includes('equipmentComparison(state,projected)'),
  'The chooser ranks the same canonical pure projection and the shared sheet computes final impact');
assert(picker.includes("const selected=selectedKey===null?choices[0]:choices.find")&&picker.includes('if(!selected||same||pending.current||choosing)return;')&&!picker.includes("const blocked=state.activity?.kind==='combat'"),
  'Stale selections must not silently equip a different copy; choosing mode cannot equip');
assert(picker.includes('onChooseEquipment={()=>{if(!pending.current)setChoosing(true)}}')&&compare.includes('onPress={onChooseEquipment}')&&compare.indexOf('onPress={onChooseEquipment}')<compare.indexOf('style={[s.verdict'),
  'Return from comparison directly to the existing chooser above the detailed comparison');
assert(picker.includes("sort==='quality'")&&picker.includes("sort==='rarity'")&&picker.includes("setSelectedKey(choice.key);setChoosing(false)"),
  'The chooser retains sorting and exact candidate selection');
assert(compare.includes('stackGearCards=width<350||Math.max(fontScale,state.settings.textScale)>=1.3')&&compare.includes('stackGearCards&&s.pairStack'),'Narrow or enlarged-text comparisons stack item cards on the shared sheet');
assert(picker.includes('await onEquipInstance!(selected.instanceId)')&&picker.includes('await onEquipPouch(selected.itemId)')&&picker.includes('await onEquip(selected.itemId)')&&picker.includes('onClose();\n  }finally{pending.current=false}'),
  'Preserve the exact copy, pouch and legacy actions, closing only after successful dispatch');
assert(picker.includes('onClose={close}')&&picker.includes('if(selected.instanceId&&!onEquipInstance){onInventory?.();return;}')&&compare.includes('await onEquip()'),
  'Preserve close, unavailable instance fallback and canonical equip submission');
assert(!picker.includes('function itemPanel(')&&!picker.includes('equipmentComparison(state,selected.projected)'),
  'Do not reintroduce duplicate character comparison rendering');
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

assert(!sheet.includes("rollOutcomeRibbon")&&!sheet.includes("WHERE THIS ROLL LANDED")&&sheet.includes("setShowRollRanges(false)")&&sheet.includes("setShowSetDetails(false)"),'No rarity-lane visualization; compact affix and set disclosures reset for the exact inspected item');
assert(sheet.includes('<EquipmentBaseStatStrip rows=')&&character.includes('<EquipmentBaseStatStrip rows=')&&detailView.includes('<StatIcon kind={kind} size={20}/>'),'Both equipped and stored detail use the same compact icon base-stat strip');
assert(character.indexOf('<EquipmentRandomBonusDetails details={rollDetails}')<character.indexOf('<EquipmentInnateTrait trait={selected.item?.passive}/>'),'A layout preserves random rolled bonuses before innate and set bonuses');
