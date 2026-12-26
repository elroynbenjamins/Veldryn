import {bonusRollQualityRarity} from '../src/core/bonus-roll-quality';
import {gameplayAccentV2,identityTintV2} from '../src/theme/gameplay-identity-v2';
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}
const read=(path:string)=>fs.readFileSync(path,'utf8');
const character=read('src/screens/CharacterScreen.tsx');
const sockets=read('src/components/GemSocketRows.tsx');
const preview=read('src/components/EquipmentPreview.tsx');
const comparison=read('src/core/equipment-comparison.ts');
const setPanel=read('src/components/EquipmentSetProgressPanel.tsx');
const decision=read('src/core/equipment-decision.ts');
const detailModel=read('src/core/equipment-inspection-detail.ts');
const detailView=read('src/components/EquipmentInspectionDetails.tsx');

ok(character.includes('equipmentDecisionModel'),'Character equipment detail must use the shared decision model');
ok(!character.includes("equipmentFocusModel")&&!character.includes("equipmentTool===")&&!character.includes("NEXT ACTION"),'Approved compact card must not reintroduce the redundant recommendation or exclusive tool tabs');
ok(character.includes('s.itemFocus')&&character.includes('s.inspectStats')&&character.includes('s.focusButtons')&&character.includes('showSets&&'),'Character must present selected equipment, direct actions and expandable sets without oversized tabs');
ok(character.includes('selectedDecision.upgrade.canAfford')&&character.includes('selectedEnhancement?.statGemId')&&character.includes('selectedEnhancement?.effectGemId')&&character.includes('selectedDecision.sockets.filled'),'Equipment card must surface readiness and both socket states');
ok(character.includes("onPress={()=>openEnhancement('upgrade')}")&&character.includes("onPress={()=>openEnhancement('gems')}")&&character.includes('setPickerSlot(selected.slot)'),'Equipment tools must offer actionable enhancement, socketing and gear swap controls');
ok(character.includes('rarityNameColor'),'Selected equipped item names must follow rarity color');
ok(character.includes('rarityMeta(equippedCraftedGearRarity(state,entry.slot)!)'),'Equipped slot borders must use the selected crafted instance rarity');
ok(character.includes('meta&&{borderColor:meta.color,borderWidth:meta.borderWidth,backgroundColor:meta.surface}'),'Every equipped slot must display its rarity-colored border');
ok(character.includes('s.gearSelectedMarker')&&character.includes('gearTileSelected:{backgroundColor:equipmentColors.selected}'),'Selection must be distinct and must not override the rarity border');
ok(character.includes('equippedSetPieceCount(character.equipment,set!)'),'Selected set gear must show equipped set-piece context');
ok(character.includes('selectedDecision.upgrade.canAfford')&&!character.includes('Additional item details')&&read('src/components/EquipmentEnhancementModal.tsx').includes('materialCosts.map('),'Character shows current enhance readiness; exact material counts live in the Enhance sheet');
ok(character.includes('selectedDecision.upgrade.successChance')&&character.includes('selectedDecision.upgrade.targetRank'),'Enhance tool must show the next rank and live success chance');
ok(character.includes("onPress={()=>openEnhancement('upgrade')}")&&character.includes("onPress={()=>openEnhancement('gems')}")&&character.includes('setShowSets(value=>!value)')&&character.includes('setPickerSlot(selected.slot)'),'Direct actions must retain all four equipment workflows');
ok(character.includes('EQUIPMENT_SLOT_ORDER.find')&&character.includes('handoffInspector(()=>{if(onEquip)setPickerSlot(selected.slot);else onInventory()})'),'Character must show equipped gear first and keep swapping available');
ok(!character.includes('showGuidance')&&!character.includes('s.toolTabs')&&character.includes('s.toolDisclosure'),'Equipment guidance must stay compact and progressively disclosed');
ok(character.includes('effectiveTextScale>1.2')&&character.includes('event.nativeEvent.layout.width')&&character.includes('setGearWidth(previous=>'),'Equipment detail must respond to measured width and large text');
ok(character.includes('setEnhancingItemId(itemId)')&&character.includes('itemId={enhancingItemId}')&&character.includes('onUpgrade={()=>onUpgrade(enhancingItemId)}'),'Enhancement operations must target the explicit selected item ID');
ok(character.includes('s.itemFocus')&&character.includes('stackItem&&s.stackedActions')&&character.includes('selected.item?localizedItemName'),'Selected gear detail must remain accessible and actions must stack on narrow devices');
ok(character.includes("const visibleSets=showAllSets?equippedSets:equippedSets.slice(0,2)")&&character.includes('Next bonus at {count} pieces'),'Sets should prioritize visible progress and progressively reveal additional sets');
ok(character.includes('state.character?.id')&&character.includes('setEnhancingItemId(null)'),'Character switching must clear pending equipment modal context');
ok(character.includes('stackItem=width<360||effectiveTextScale>=1.3')&&character.includes('stackedAction:{flex:0,minWidth:0,width:')&&character.includes('effectiveTextScale>1.45'),'Compact action layout must accommodate narrow screens and enlarged text');
ok(character.includes('character.equipmentInstanceIds?.[selected.slot]')&&character.includes('copy.id===selectedCopyId&&copy.itemId===selected.item!.id')&&character.includes('craftedGearDisplayQuality(selectedCopy)')&&character.includes('exactEquipmentRollDetails(selectedCopy)')&&detailModel.includes('selectedCopy?.equipmentBonuses')&&detailModel.includes('selectedCopy?.weaponBonuses'),'Quality and rolls must resolve only the equipped exact copy');
ok(character.includes("gl('Legacy baseline')")&&character.includes('quality!==undefined')&&character.includes('<EquipmentQualityMeter quality={quality}/>')&&detailView.includes('quality===undefined||!Number.isFinite(quality)')&&detailView.includes('s.qualityTrack')&&character.includes('StatHelpDisclosure'),'Quality must retain zero, mark legacy baseline and provide help');
ok(character.includes('activeMilestones=selectedMilestones.filter')&&character.includes('isLiveSixPieceBonus(selectedSet)')&&character.includes('setShowSelectedSet(value=>!value)'),'Selected set details must distinguish live and pending milestones');


const statHelp=read('src/components/StatHelpDisclosure.tsx');
const gradeRange=[200,600] as const;
for(const [value,expected] of [[200,'common'],[279,'common'],[280,'uncommon'],[359,'uncommon'],[360,'rare'],[439,'rare'],[440,'epic'],[519,'epic'],[520,'legendary'],[599,'legendary'],[600,'mythic']] as const){
 ok(bonusRollQualityRarity(value,gradeRange)===expected,'Affix color boundary: '+value+' must be '+expected);
}
ok(bonusRollQualityRarity(400,undefined)===undefined&&bonusRollQualityRarity(601,gradeRange)===undefined&&bonusRollQualityRarity(199,gradeRange)===undefined&&bonusRollQualityRarity(NaN,gradeRange)===undefined&&bonusRollQualityRarity(400,[600,200])===undefined,'Unknown or invalid ranges must remain ungraded');
ok(bonusRollQualityRarity(400,[200,600])==='rare'&&bonusRollQualityRarity(400,[200,400])==='mythic','Same absolute roll must be graded against its own range');
ok(detailModel.includes('bonusRollQualityRarity(basisPoints,range)')&&detailView.includes('rarityNameColor(roll.rollQuality,C.dark,C.muted)')&&detailView.includes('contentText(language,rarityMeta(roll.rollQuality).label)')&&detailView.includes('accessibilityLabel={label+\': \'+value'),'Character affix value must use independent roll color and accessible localized grade');
ok(character.includes('const headerStatsInline=false')&&character.includes('headerName')&&detailView.includes("baseGrid:{flexDirection:'row',flexWrap:'wrap'"),'Equipment header keeps identity and wrapping full-width stats separate for narrow devices');
ok(character.includes('{baseStatSummary}')&&character.split('<StatHelpDisclosure').length===2,'Base stats must appear once beneath the equipment header');
ok(character.includes('expanded={showBaseHelp} onExpandedChange={setShowBaseHelp} externalContent inline={headerStatsInline}')&&character.includes('<StatHelpContent entries={baseHelpEntries}/>')&&statHelp.includes('expanded&&!externalContent'),'Stat help must remain full width with one shared accessible trigger');
ok(character.includes('setShowBaseHelp(false);')&&character.includes('setShowBaseHelp(false);setShowSelectedSet(false)},[character.id')&&character.includes('headerItemName:{flexShrink:1,minWidth:0}'),'Equipment changes must clear open help and names must remain able to wrap');
ok(detailView.includes("baseCell:{flexDirection:'row'")&&character.includes('moreTrigger:{width:44,minHeight:44')&&character.includes('unequipLink:{minHeight:44'),'Base stats wrap and Unequip stays behind accessible 44 point overflow controls');
ok(character.includes("unequipLink:{minHeight:44,position:'absolute',right:52,top:8")&&character.includes('showMore&&selected.item?<View style={StyleSheet.absoluteFill}')&&character.includes('onPress={()=>setShowMore(false)}')&&character.includes('style={s.unequipLink}'),'Unequip must open to the left of the overflow trigger without adding a stats row');
ok(character.includes('summary={<EquipmentBaseStatStrip rows=')&&character.includes('summaryLabel={')&&statHelp.includes('summary!=null&&s.compactTrigger'),'Base stats must share one inline accessible help trigger');
ok(character.includes('inspectStats:{gap:5}')&&detailView.includes("baseCell:{flexDirection:'row'"),'Base stats must not return to a padded nested card or vertical stat column');
ok(detailModel.includes('selectedCopy?.equipmentBonusRollVersion')&&detailModel.includes('selectedCopy?.weaponBonusRollVersion')&&detailModel.includes('equipmentBonusRange(armorConfig.tier,roll.stat,armorConfig.slot,selectedCopy.rarity,equipmentVersion)')&&detailModel.includes('weaponBonusRange(weaponConfig.tier,roll.stat,weaponVersion,selectedCopy.rarity)'),'Roll ranges must use exact-copy mint version and rarity for both weapon and non-weapon gear');
ok(character.includes('useState(false),[showRollRanges,setShowRollRanges]=useState(false)')&&character.includes('showRanges={showRollRanges}')&&detailView.includes('showRanges&&roll.range&&roll.rollQuality')&&character.includes('setShowRollRanges(false);setShowBaseHelp(false)'),'Roll ranges start collapsed, require a recorded range, and reset on item change');
ok(detailView.includes('details.rollCountLabel')&&detailModel.includes('expectedRollCount>=rows.length'),'Displayed roll capacity must be based on recorded version configuration');
ok(character.includes('<EquipmentInnateTrait trait={selected.item?.passive}/>')&&character.includes('<EquipmentRandomBonusDetails details={rollDetails}')&&detailView.includes('s.innateStrip')&&detailView.includes('borderLeftColor:C.special')&&detailView.includes('rarityNameColor(roll.rollQuality,C.dark,C.muted)')&&detailView.includes('trait?.trim()'),'Innate traits and random bonus values must be visually distinct and conditional');
// The socket rows now live in the shared GemSocketRows, which the inspect sheet renders
// too; the Character screen still decides when they stack.
ok(character.includes('stackSockets=gearWidth-18<270||effectiveTextScale>1.2')&&character.includes('stacked={stackSockets}')
  &&sockets.includes("socketGrid:{flexDirection:'row'")&&sockets.includes("stacked:{flexDirection:'column'}")
  &&sockets.includes('stacked&&s.stacked')&&sockets.includes('stacked&&s.stackedRow'),
  'Sockets must share a row when space permits and stack on narrow or large-text layouts');
ok(character.includes('minHeight:44')&&character.includes("accessibilityLabel:name+': '+equippedGemLabel(id,kind)")
  &&sockets.includes('minHeight:44')&&sockets.includes("accessibilityLabel={row.accessibilityLabel??row.name+': '+row.label}"),
  'Socket targets and full gem accessibility labels must be preserved');
ok(character.includes('<SetStripes count={setCount}')&&character.includes('activeMilestones.length')&&character.includes('showSelectedSet?selectedMilestones.map'),'The item always shows slim progress stripes while bonus descriptions remain expandable');
const stripes=read('src/components/EquipmentSetStripes.tsx');
const quickInspect=read('src/components/ItemQuickInspect.tsx');
ok(stripes.includes('Array.from({length:size}')&&stripes.includes('next===index+1?marker')&&stripes.includes('accessibilityRole="progressbar"')&&!stripes.includes('Pressable')&&(character.match(/<SetStripes /g)||[]).length===3&&!character.includes('s.setMilestones'),'Overview, inspector and expanded equipped sets share one passive stripe per piece, never milestone buttons');
ok(quickInspect.includes('<EquipmentSetStripes count={canPreviewGear?gearDecision.set.previewPieces:gearDecision.set.currentPieces}')&&read('src/components/EquipmentPouchPanel.tsx').includes('<ItemQuickInspect')&&read('src/screens/InventoryScreen.tsx').includes('<ItemQuickInspect'),'Stored gear uses the same stripes without confusing actual and preview counts');
ok(detailView.includes('<StatIcon kind={kind} size={20}/>')&&!character.includes('<Text style={s.detailStats}>{label}</Text><Text style={[s.baseValue')&&character.includes("gl(icon==='health'?'Max HP':icon==='attack'?'Attack':'Defense')"),'Base stats use large icons and values with localized spoken stat names');
ok(character.includes('s.enhancementGroup')&&character.includes('identityButton(craftAccent)')&&character.includes('selectedDecision.upgrade.canAfford?s.toolSuccess:s.toolWarning'),'Enhancement identity is copper; success remains a separate status');
ok(quickInspect.includes('<EquipmentBaseStatStrip rows=')&&detailView.includes('size={20}')&&quickInspect.includes('accent={gemAccent}'),'Inventory and pouch share icon-first stats and gem identity');


ok(preview.includes('useGameTheme'),'Equipment comparison must use the active theme');
ok(preview.includes('GameModalSurface'),'Equipment comparison must use the shared modal surface');
ok(!preview.includes("import {C,")&&!preview.includes('equipmentColors}'),'Equipment comparison must not use the legacy static palette');
ok(preview.includes('SET PROGRESS')&&preview.includes('sets.some(row=>row.after!==row.before)'),'Equipment comparison must surface authoritative set-piece progress changes');
ok(preview.includes('equipmentComparison')&&comparison.includes('equippedSetPieceCount')&&comparison.includes('equipmentSetDef'),'Both equipment views must derive set counts and effects from their projected runtime state');
ok(preview.includes('previewEquipment'),'Comparison copy must not imply unimplemented V33 set effects are active');

ok(setPanel.includes('useGameTheme'),'V33 set-progress presentation must be theme-aware');
ok(setPanel.includes('progress.thresholds.map')&&setPanel.includes('t.active?gt("REACHED"):gt("LOCKED")')&&setPanel.includes('thresholdReached'),'Set collection UI must accurately distinguish reached from locked piece thresholds');
ok(decision.includes('upgradeQuote'),'Decision model must reuse authoritative enhancement quote rules');
ok(decision.includes('equipmentSetDef'),'Decision model must reuse the V33 set catalog');

console.log('PASS: equipment decision surfaces are compact, rarity-aware, set-aware and theme-safe');

// Character 2.0.2: preserve actions and precise item data in the new modal presentation.
ok(character.includes('visible={showInspector}')&&character.includes('onDismiss={finishInspectorHandoff}')&&character.includes("Platform.OS!=='ios'")&&character.includes('pendingInspectorAction.current=null'),'Inspector must hand off to another native modal only after dismissal and clear stale work');
ok(detailView.includes('roll.rollProgress!==undefined')&&detailModel.includes('basisPoints-range[0]')&&detailModel.includes('range[1]-range[0]'),'Affix progress must be computed from the owned roll range');
ok(character.includes('TutorialBeacon id="character-equipment"')&&character.includes('visible={showPower||showStats}'),'Equipment tutorial and separate detail sheets must remain accessible');
const quickLoadouts=read('src/components/SavedLoadoutsPanel.tsx');
ok(quickLoadouts.includes('preset.equipmentInstanceIds?.[key]===character.equipmentInstanceIds?.[key]')&&quickLoadouts.includes('preset.petId!==undefined')&&quickLoadouts.includes('preset.faithSelections!==undefined'),'Equipped preset indicators must use actual copy identities and recorded selections');
ok(quickLoadouts.includes('commandPending.current')&&quickLoadouts.includes('deletePending===selected.id')&&quickLoadouts.includes('disabled={busy||combatLocked}'),'Loadout actions must guard duplicate submissions, confirm deletion and respect combat lock');

ok(character.includes('current?.id!==owner||current.equipment[slot]!==itemId||current.equipmentInstanceIds?.[slot]!==copyId'),'Deferred equipment actions must not target changed characters, items or owned copies');
ok(character.includes('if(gearActionPending.current)return')&&character.includes('if(latestCharacter.current?.id===owner)setMessage'),'Rapid duplicate gear actions and stale character feedback must be guarded');
ok(detailModel.includes('rollProgress:range&&rollQuality!==undefined'),'Unknown or inconsistent historical roll ranges must not show a fabricated progress bar');

// Character accents use the established 2.0 identities, independent of rarity or feedback.
const characterHero=read('src/components/CharacterIdentityHero.tsx');
ok(identityTintV2('#000000','#FFFFFF',.1)==='#1a1a1a'&&identityTintV2('#123456','#ffffff',0)==='#123456','Identity surface tint must be a subtle opaque color mix');
ok(identityTintV2('#123456','transparent')==='#123456'&&identityTintV2('#123456','#ffffff',NaN)==='#123456','Invalid tint inputs must preserve the neutral surface');
ok(gameplayAccentV2({dark:true},'combat')!==gameplayAccentV2({dark:false},'combat'),'Domain accents must respect the theme');
ok(characterHero.includes('borderLeftColor:combatAccent')&&characterHero.includes('backgroundColor:identityTintV2(C.panel,combatAccent,.12)')&&characterHero.includes('backgroundColor:goldAccent'),'Character identity and combat progression must use distinct accents');
ok(character.includes('statIdentityColor(C,icon)')&&character.includes('borderTopColor:statIdentityColor(C,icon)'),'Stat tiles must retain canonical stat colors');
ok(character.includes('identityCard(combatAccent)')&&character.includes('identityCard(gearAccent)')&&character.includes('identityCard(companionAccent)')&&character.includes('identityCard(petAccent)')&&character.includes('identityCard(statsAccent)'),'Character categories must use distinct domain accents on neutral surfaces');
// The standalone Gem Codex row was removed from the equipment panel by request;
// the codex is still reached from an item's Gems tab, via onOpenCodex on the
// enhancement modal, which is asserted below. Only the enhancement shortcut
// carries an identity colour here now.
ok(character.includes('identityButton(craftAccent)'),'Enhancement shortcut must retain its crafting identity');
ok(character.includes('onOpenCodex={()=>{')&&character.includes('setGemCodexOpen(true)'),'Gem codex must stay reachable from the enhancement modal');
ok(quickLoadouts.includes("quickAction:{...typography.bodyStrong,color:gameplayAccentV2(C,'combat')}")&&quickLoadouts.includes('quickActionMatched:{color:C.good}')&&quickLoadouts.includes('matched&&s.quickActionMatched'),'Loadout identity must not misrepresent unapplied setups as successful');
