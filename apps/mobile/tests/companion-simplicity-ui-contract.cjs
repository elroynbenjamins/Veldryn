const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const file=p=>fs.readFileSync(path.join(__dirname,'../src',p),'utf8');
const screen=file('screens/CompanionsScreen.tsx');
const panel=file('components/CombatCompanionPanel.tsx');
const expeditions=file('components/CompanionExpeditionsV50Panel.tsx');
const hub=file('components/CompanionHubV2.tsx');
assert.ok(hub.includes("const legacyReports=view.assignments.filter(row=>row.status==='active'||row.status==='completed')"),'retired expeditions retain active and completed reports');
assert.ok(hub.includes('legacyReports.length>0')&&hub.includes("row.status==='completed'?<GameButton compact title={h('Claim expedition')}"),'claim-only recovery must remain reachable without a scouting flag');
assert.ok(hub.includes("type:'companion_assignment_claim',args:{id:row.assignmentId}")&&!hub.includes("type:'companion_assignment_start'"),'recovery uses original claim identity, never starts retired content');
const tour=file('components/CompanionTutorial.tsx');
const resourceAssets=file('theme/resource-assets.ts');
const resourceIcon=file('components/ResourceIcon.tsx');
const itemArtwork=file('components/ItemArtwork.tsx');
for(const [id,name] of [
 ['essence','companion_essence'],
 ['bondstones','bondstones'],
 ['SUPPLIES','sanctuary_supplies'],
 ['TRIAL_SANCTUARY_MATERIAL','trial_sanctuary_material'],
]){
 assert.ok(resourceAssets.includes(id+":require('../../assets/companion-resources/"+name+".webp')"),id+' needs a registered resource icon');
 assert.ok(fs.existsSync(path.join(__dirname,'../assets/companion-resources',name+'.webp')),name+' icon asset must exist');
}
assert.ok(resourceIcon.includes('resourceIconSource(resourceId)')&&resourceIcon.includes('<Image source={artwork}'), 'Shared resource amounts must use artwork rather than symbol placeholders');
assert.ok(itemArtwork.indexOf('if(hasResourceArtwork(itemId))')<itemArtwork.indexOf('item=itemDef(itemId)'), 'Special companion materials must render without requiring a regular item definition');
assert.ok(panel.includes("const sections=['Collection','Training','Sanctuary','Trials','Expeditions'] as const"),'five primary destinations retained');
assert.ok(panel.includes("section==='Training'"),'Training is a standalone destination');
assert.ok(panel.includes('attentionLabels[0]')&&panel.includes("attentionLabels.join(' · ')"),'one compact attention preview retains full accessibility detail');
assert.ok(!screen.includes('Account roster, exploration, class skills and monster mastery remain available below without crowding'),'no repeated tutorial paragraph in secondary section');
assert.ok(!screen.includes('showOtherProgression')&&!screen.includes('OTHER CHARACTER PROGRESSION'), 'other character progression is absent from the companion screen');
assert.ok(panel.includes('{t("Companion Codex")}'),'unowned discovery still accessible via Codex');
assert.ok(panel.includes('model.equipped?t("EQUIPPED")'), 'roster shows equipped status');
assert.ok(panel.includes("trialSheet==='challenges'"),'challenges sheet retained');
assert.ok(panel.includes('accessibilityLabel={t("Season info")}'), 'monthly Trial details are not lost');
assert.ok(panel.includes("'companion_trial_start'")&&panel.includes("'companion_trial_floor'"), 'Trial start and fight commands preserved');
assert.ok(panel.includes('companionLastBattle?.title!=="Fallen Knight rematch"'), 'battle replay button only shown when appropriate');
assert.ok(expeditions.includes("assignments.filter(row=>row.status==='active'"),'active expedition filtering retained');
assert.ok(!expeditions.includes('<Text style={s.heading}>{t("Sanctuary Missions")}</Text>'),'no repeated Expedition title');
assert.ok(expeditions.includes("borderRightWidth:1"),'mission dropdown uses crisp chevron');
assert.ok(expeditions.includes('GameModalSurface visible={teamPickerOpen}'), 'eligible companion editor retained');
assert.ok(expeditions.includes("'companion_assignment_start'")&&expeditions.includes("'companion_assignment_claim'"), 'send and claim commands preserved');
assert.ok(panel.includes('initialNavigation'),'navigation entry props preserved');
assert.ok(tour.includes('initialNavigation={{section:current.section'),'tour previews destinations via navigation state');
assert.ok(tour.includes("showMore&&<View style={{gap:6}}"),'personalized tutorial hints only appear on request');
assert.ok(!tour.includes("Scroll to look around. Buttons are disabled during the guide."),'do not repeat instructional preview copy');
console.log('PASS: companion progressive disclosure and decision-first layout');
