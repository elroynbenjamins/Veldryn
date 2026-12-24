const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
const read=relative=>fs.readFileSync(path.join(__dirname,'../src',relative),'utf8');
const screen=read('screens/CompanionsScreen.tsx');
const hub=read('components/CompanionHubV2.tsx');

// One scrolling hub: no section tabs, Trials stay retired, Expeditions live in Exploration.
assert(screen.includes('<CompanionHubV2'),'Companions opens on the 2.0 hub');
assert(!/['"]Trials['"]/.test(hub),'The hub never offers Companion Trials');
assert(!hub.includes('CompanionExpeditionsV50Panel'),'Expeditions are not rendered inside Companions');
assert(hub.includes("h('Open Exploration missions')")&&hub.includes('onOpenScouting?<View style={s.footer}>'),'Expeditions link to Exploration only when it can open');

// Header rows must stay independent: the SectionGuide owns title/help only.
assert.equal((hub.match(/<View style=\{s\.titleRow\}>\{sectionGuide\(/g)??[]).length,2,'Hub and subpages each isolate title/help');
assert(/s\.titleRow[^]*?Companions[^]*?\{wallet\(false\)\}[^]*?<View style=\{s\.headerActions\}>/.test(hub),'Collection renders title, wallet and actions in separate rows');
assert(hub.includes('{wallet(true)}')&&hub.includes("...(includeGold?[{id:'gold'"),'Exact gold is retained on spending pages only');
assert(hub.includes('title:{...typography.hero,color:C.text}')&&!hub.includes('marginTop:-spacing.xs')&&!hub.includes('s.walletInline'),'Header has no competing title flex or negative wallet margin');
assert(hub.includes("headerActions:{flexDirection:'row',flexWrap:'wrap'")&&hub.includes("wallet:{flexDirection:'row',flexWrap:'wrap'"),'Actions and wallet wrap on narrow screens');
assert(hub.includes('headerChip:{flexGrow:1,flexBasis:120,minWidth:0,minHeight:44')&&hub.includes('flexShrink:1,textAlign:'),'Navigation buttons retain accessible sizing and wrap their text');
assert(hub.includes('name="sanctuary"')&&hub.includes('name="codex"'),'Navigation uses existing linework icons');

// Collect all only sends real claim commands, and only for rewards that are due.
for(const type of ['companion_essence','companion_training','companion_bond_reward','companion_codex'])assert(hub.includes(`type:'${type}'`),`Ready now collects ${type}`);
assert(hub.includes('now-last)/WEEK')&&hub.includes('now-last)/DAY'),'Sanctuary claims respect their timers');
assert(hub.includes('pending.current={before:state,finished:false}')&&hub.includes('collectedBetween(run.before,state)'),'The collected summary reads confirmed state, never a preview');
assert(hub.includes('if(lock.current||!commands.length)return'),'Collect all cannot double-submit');

// Training reuses the canonical panel; the ascension moment only follows a real tier change.
assert(hub.includes('<CompanionTrainingV50Panel')&&hub.includes('showPicker={false}'),'Train sheet reuses the training panel for one companion');
assert(hub.includes('next[key]>previous[key]')&&hub.includes('if(!previous)return'),'Ascension moment never fires on first render');
assert(hub.includes('MODAL_SWAP_MS'),'Sheets close before the next one opens (iOS modal stacking)');
assert(hub.includes('if(!moment||reduceMotion)'),'Ascension animation respects Reduce Motion');

// Codex and Sanctuary are native 2.0 pages; only the Challenges popup still comes from the owning panel.
const pages=read('components/CompanionHubPagesV2.tsx');
assert(hub.includes('<CompanionSanctuaryV2')&&hub.includes('<CompanionCodexV2'),'Codex and Sanctuary render as hub pages');
assert(!hub.includes('initialNavigation={{section:'),'The hub no longer falls back to the legacy panel');
assert(hub.includes('challengesOnly={{onClose:()=>setChallenges(false)}}'),'Special challenges stay reachable from Sanctuary');
assert(hub.includes('onClaim={command=>run([command])}'),'Sanctuary claims feed the Collected summary');
for(const type of ['companion_housing_upgrade','companion_upgrade','companion_showcase','companion_codex'])assert(pages.includes(`type:'${type}'`),`Pages send ${type}`);
assert(pages.includes('companionSanctuaryUpgradeCost(state,id)')&&pages.includes('companionHousingUpgradeAffordability(clean,selected)'),'Costs come from the live game rules');
assert(!/['"]Trials['"]/.test(pages)&&!pages.includes('Expedition'),'Pages never offer Trials or Expeditions');

// Resource artwork uses canonical IDs rather than localized names.
const training=read('components/CompanionTrainingV50Panel.tsx');
const bond=read('components/CompanionBondProgressPanel.tsx');
const costPresentation=read('components/CompanionUpgradePresentation.tsx');
assert(training.includes('<ResourceIcon resourceId="gold" size={24}/>')&&training.includes('<ResourceIcon resourceId={item.itemId} size={24}/>'),'Training quarters show gold and actual material artwork');
assert(training.includes('<ResourceIcon resourceId={ascensionResourceId} size={26}/>'),'Ascension source card shows the actual required resource');
assert(bond.includes('upcoming&&upcoming!==10?<ResourceIcon resourceId="essence"')&&bond.includes('!isTrait?<ResourceIcon resourceId="essence"'),'Bond reward artwork appears for Essence, not trait rewards');
assert(pages.includes('<ResourceIcon resourceId={item.itemId} size={24}/>')&&pages.includes('<ResourceIcon resourceId="essence" size={20}/>'),'Sanctuary and Codex render resource artwork');
assert(costPresentation.includes('<ResourceIcon resourceId={row.resourceId??row.label.toLowerCase()}'),'Shared training and facility cost rows retain resource artwork');

// Every hub string is translated for all seven non-English languages.
require.extensions['.ts']=(module,filename)=>module._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,filename);
const {COMPANION_HUB_ROWS,companionHubText}=require('../src/i18n/companion-hub-v2.ts');
for(const [key,row] of Object.entries(COMPANION_HUB_ROWS)){
 assert.equal(row.length,7,`${key} needs seven translations`);
 const holes=(key.match(/\{\w+\}/g)??[]).sort().join();
 for(const text of row)assert.equal((text.match(/\{\w+\}/g)??[]).sort().join(),holes,`${key} keeps its placeholders in "${text}"`);
}
const used=[...(hub+pages).matchAll(/\bh\('([^']+)'/g)].map(match=>match[1]);
for(const key of used)assert(Object.prototype.hasOwnProperty.call(COMPANION_HUB_ROWS,key),`Missing hub copy: ${key}`);
assert.equal(companionHubText('de','{name} reached Lv {level}',{name:'Dawnwing',level:7}),'Dawnwing hat Stufe 7 erreicht');

// Current tutorial copy must describe available features and have authored locale coverage.
const guideSource=read('core/companion-tutorial.ts');
const guideCopy=read('i18n/companion-tutorial.ts');
const currentRows=JSON.parse(guideCopy.match(/const currentGuideRows:Record<string,readonly string\[\]>=([\s\S]+?);\n(?:export )?function/)[1]);
for(const [source,translations] of Object.entries(currentRows)){
 assert(guideSource.includes(source),'Guide translation must have a current source: '+source);
 assert.equal(translations.length,7,'Current guide copy requires seven translations');
 assert(translations.every(value=>typeof value==='string'&&value.trim()&&value!==source),'Current guide copy must not fall back to English');
}
assert(!guideSource.includes('trial-locked')&&!guideSource.includes('Expeditions have moved'),'Retired activities must not appear in current guide hints');
assert(guideSource.includes('Skills → Exploration')&&guideSource.includes('original rewards'),'Exploration navigation and legacy report rewards remain explained');
console.log('companion hub v2 ui contract ok');
