const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');

const app=read('App.tsx'),screen=read('src/screens/CoopExpeditionScreen.tsx');
const loadout=read('src/components/coop/CoopLoadoutSelection.tsx');
const setup=read('src/components/coop/CoopCombatSetupPanel.tsx');
const picker=read('src/components/coop/CoopDungeonCompanionSelector.tsx');
const commands=read('src/core/game-commands.ts');
const browse=read('src/core/coop-dungeon-browsing.ts');

assert.match(app,/onRunActiveChange=\{setDungeonFlowActive\} onCommand=\{runCompanionCommand\}/,'Dungeon uses the existing trusted command path');
assert.match(screen,/setShowLoadouts\(true\);\s*\};\s*const selectDungeonCompanion=/,'Existing single verified loadout must not bypass companion selection');
assert.match(screen,/onCommand\(id\?\{type:'companion_equip',args:\{id\}\}:\{type:'companion_unequip'\}\)/,'Companion changes use canonical equip and unequip commands');
assert.match(screen,/setEntry\(undefined\);\s*const refreshed=await load\(true\);/,'Companion changes invalidate cached verification and force a fresh server entry');
assert.match(screen,/if\(requestId===loadRequestId\.current\)\{setEntry\(next\);setCachedBrowse\(undefined\);return true;\}/,'Only an accepted server refresh confirms the new verified loadout');
assert.match(screen,/Could not refresh the dungeon loadout\. Refresh before starting\./,'Failed refresh must show a recoverable message, without restoring the old loadout');
assert.match(screen,/const cachedDungeons=cachedBrowse&&cachedBrowse\.characterId===characterId/,'Cached browse previews remain available without being mistaken for verified loadouts');
assert.match(screen,/possibleCounterIds=\{selected\.companionCounterIds\}/,'Matchup hints must come from the server dungeon projection');
assert.match(loadout,/onChooseCompanion=\{onEquipCompanion\?\(\)=>setShowCompanions\(true\):undefined\}/,'The current companion tile is clickable inside preparation');
assert.match(loadout,/CoopDungeonCompanionSelector state=\{state\}/,'Owned companion selector must actually render');
assert.match(setup,/onPress=\{onChooseCompanion\?\?\(\(\)=>toggle\('companion'\)\)\}/,'Read-only setup uses an explicit selector callback when available');
assert.match(picker,/canEquipCompanion\(role,def\.role\)/,'Same-class-role companions cannot be chosen');
assert.match(picker,/companionTrialProgress.*activeRun.*teamCompanionIds/,'Active Trial membership is visible in the dungeon picker');
assert.match(picker,/busy:onExpedition/,'Only Sanctuary Expeditions block dungeon companion selection');
assert.match(commands,/if\(command\.type==='companion_equip'\)assertCompanionIdle\(state,text\(a,'id'\),\{allowActiveTrial:true\}\)/,'Server and local equip command allow active Trial companions');
assert.match(commands,/\['companion_level','companion_ascend','companion_master'\].*assertCompanionIdle/,'Other reserved companion actions keep their existing availability guard');
assert.match(picker,/item\.inTrial\?st\('In Trial · Available'\)/,'Trial companions appear selectable in the dungeon picker');
assert.match(picker,/companionAssignments\?\.some/,'Sanctuary Expeditions reserve companions');
assert.match(picker,/dungeonCompanionOpportunity\(id,possibleCounterIds\)/,'Recommendations reuse the canonical counter matcher');
assert.match(picker,/onSelect\(id\);onClose\(\);/,'Selector closes only after the command resolves');
assert.match(picker,/Number\(b.selected\)-Number\(a.selected\)/,'The equipped companion remains first in the picker');
assert.match(picker,/if\(id&&\(!item\|\|item.busy\|\|item.forbidden\)\)return;/,'Unavailable choices are also guarded in the handler');
assert.match(picker,/<GameModalSurface visible=\{visible\} onClose=\{dismiss\}/,'Android back cannot dismiss a pending change');
assert.match(picker,/if\(!pending&&!busy\)onClose\(\)/,'Companion picker remains open while saving');
for (const guidance of ['Damage assist','Shield assist','Healing assist','Cast interrupt','Damage mitigation','Tactical boost']) {
 assert.ok(picker.includes(guidance),'Companion picker retains localized ability guidance: '+guidance);
}
assert.match(picker,/companionServerDefinition\(item\.id\)\?\.active/,'The selector uses the actual server ability rather than generic class role');
assert.match(setup,/disabled=\{Boolean\(onChooseCompanion&&companionDisabled\)\}/,'The preparation selector is disabled while refreshing');
assert.match(loadout,/companionDisabled=\{refreshing\}/,'The loadout drives the preparation loading state');
assert.match(browse,/companionCounterIds\?:readonly DungeonCompanionCounterId\[\]/);
console.log('PASS dungeon companion selection, server refresh and matchup guidance UI contract');
