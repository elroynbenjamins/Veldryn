const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=relative=>fs.readFileSync(path.join(__dirname,'../src',relative),'utf8');
const screen=read('screens/CompanionsScreen.tsx');
const panel=read('components/CombatCompanionPanel.tsx');
const index=read('components/CompanionIndex.tsx');
const i18n=read('i18n/companions.ts');

const hub=read('components/CompanionHubV2.tsx');
assert(screen.includes('<CompanionHubV2'),'Companion screen opens on the 2.0 hub');
assert(hub.includes('<CombatCompanionPanel'),'The hub must still reach the owning panel for special challenges');
assert(panel.includes('<CompanionIndex'),'Collection must use the index');
assert(panel.includes('onOpen={id=>{setSelection(id);setDetailOpen(true)}}'),'Companion detail sheet must stay wired');
assert(panel.includes("onTrain={id=>{setSelection(id);setOpenBondOnEntry(false);setSection('Training')}}"),'Training route must stay wired');
assert(panel.includes("onBond={id=>{setSelection(id);setOpenBondOnEntry(true);setSection('Training')}}"),'Claimable Bond rewards must open their modal directly');
assert(index.includes('onPress={()=>onOpen(def.id)}')&&index.includes('onPress={event=>{event.stopPropagation();onBond(def.id)}}'),'Claim-ready tiles must deep-link to Bond while other tiles open the detail sheet');
assert(panel.includes("onCodex={()=>setSection('Codex')}"),'Codex navigation must remain available');

for(const key of ['My companions','Unlock','Past events','Your companions','Companions to unlock','Previously released companions','Overview','Progression','Filter roles']){
 assert(i18n.includes('"'+key+'":'),'Index localization missing '+key);
}
for(const needle of [
 '<SearchField',
 "type IndexTab='owned'|'unlock'|'event'",
 "useState<IndexTab>(()=>(state.account.unlockedCombatCompanionIds?.length??0)>0?'owned':'unlock')",
 "tab==='owned'&&!owned",
 "tab==='unlock'&&(owned||group!=='available')",
 "tab==='event'&&group!=='event'",
 "group==='comingSoon'",
 "groupFor(def)!=='comingSoon'",
 "const publicTotal=inIndex.length",
 "accessibilityRole=\"tab\"",
 "accessibilityState={{selected:tab===item.id}}",
 "setRoleMenuOpen(open=>!open)",
 "setRole(id);setRoleMenuOpen(false)",
 "roleOrder.map",
 "accessibilityLabel={t('Filter roles')}",
 "tab==='unlock'&&role==='all'&&!query.trim()&&candidate",
 "NEXT TO UNLOCK",
 "companionNextUnlockTargets",
 "hidden?'Unknown Prestige Companion':def.name",
 "hidden?'Unknown Prestige Companion':def.name).toLocaleLowerCase(language)",
 "companionUnlockCompletion",
 "companionRarityBorder",
 "companionArtSource(def.id)",
 "GUILD_SHOP_CATALOGUE",
 "formatLocalizedNumber(language,guildShopEntry.tokenCost)",
 "accessibilityHint={requirementHint}",
 "tileWidth=wide?'15.4%':'31.5%'",
 "style={[s.tilePortrait,",
 "s.rarityPip",
 "s.roleBadge",
 "numberOfLines={2} style={[s.tileName",
 "companionContent(language,status)",
 "onOpen(def.id)",
 "onTrain(first)",
 "onCodex",
 "useWindowDimensions"
])assert(index.includes(needle),'Index missing '+needle);

// 2.0.6: the index is a tile grid of identity only; the detail sheet carries the
// full unlock list. The entire set of requirements must still be visible there:
// no first-unfinished-only summary, no truncation, no "show steps" toggle.
assert(panel.includes("const [detailTab,setDetailTab]=useState<'overview'|'skills'|'unlock'>('overview')"),'The detail sheet must be tabbed');
assert(panel.includes("useEffect(()=>{setDetailTab('overview')},[selection,detailOpen])"),'Each companion must open on Overview');
assert(panel.includes('model.def.unlockRequirements.map((req,i)=>{'),'Every authored unlock requirement must render in the sheet');
assert(panel.includes('UiIcon name={requirementIcon[req.type]}'),'Each requirement keeps its own source icon');
assert(panel.includes('<Text style={[s.requirementLabel,p.complete&&s.requirementLabelDone]}>'),'Requirement descriptions may wrap naturally; never truncate or hide a second goal');
assert(!panel.includes('numberOfLines={2} style={[s.requirementLabel'),'Requirement text must not be clipped');
assert(!index.includes('setExpanded')&&!index.includes('Next step'),'Requirements must not be replaced by next-step accordion');
assert(panel.includes("p.complete?'✓':amount(p.current)"),'Full requirements must show real progress and checkmarks');
// Costs are the other half of "what do I still need": every one carries its icon.
assert(panel.includes('<CompanionCostBreakdown rows={costRows(model.nextLevelCost)}/>')&&panel.includes('<CompanionCostBreakdown rows={costRows(model.nextAscensionCost)}/>'),'Level and Ascension costs must render with their resource icons');
assert(panel.includes("{resourceId:'gold'")&&panel.includes("{resourceId:'bondstones'")&&panel.includes('resourceId:cost.materialId'),'Cost rows must name real resource IDs so ResourceIcon can draw them');
assert(panel.includes('<ResourceIcon resourceId={model.def.ascensionMaterialId} size={26}/>'),'The ascension material must show its own icon');
assert(panel.includes('companionSignatureTechnique(model.def.id)')&&panel.includes("techniqueActive?t('ACTIVE'):t('LOCKED')"),'The Skills tab must show the signature technique and whether it is active');

// Released event companions remain viewable; Ashlands and unreleased events stay private.
assert(index.includes("group==='comingSoon')return false"),'Future companions must never render in any index tab');
assert(!index.includes("t('Coming soon')")&&!index.includes('UNRELEASED_SEASONAL_COMPANION_COUNT'),'No future tab or teaser');
assert(index.includes("tab==='event'&&group!=='event'"),'Past-event tab is limited to released event companions');
assert(index.includes("tab==='owned'&&!owned"),'Owned tab must include acquired past-event companions');
assert(index.includes('setRole(\'all\');setQuery(\'\');setRoleMenuOpen(false);'),'Switching tabs must clear stale filters');
assert(index.includes('companionBondProgress')&&index.includes('bondRewardReady'),'Owned companion tiles must show Bond progression and rewards ready to claim');
assert(panel.includes('companionBondProgress(progress.bondLevel,progress.bondXp)')&&panel.includes('xpPct'),'The sheet header must show both Level XP and Bond progress');
assert(index.includes("tab==='owned'&&unlocked===0"),'Empty owned roster must suggest recruiting instead of showing an unhelpful reset');
assert(index.includes("tab==='unlock'&&unlockCount===0"),'Fully collected roster must offer owned companions');
assert(index.includes("tab==='owned'&&unlocked>0"),'Training shortcut belongs to owned tab');
console.log('PASS: Companion Index intent tabs, full unlock requirements, spoiler privacy and detail/training paths');

assert(index.includes('visibleCombatCompanions(state.account,now)'), 'Seasonal roster visibility must be account and time scoped');
assert(panel.includes('<CompanionIndex state={state} now={now}'), 'Roster must receive the current presentation clock');
