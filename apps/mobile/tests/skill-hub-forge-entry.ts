import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {skillNavigatorCategoryFor,skillNavigatorRouteFor,withForgeSkillRow} from '../src/core/skill-hub-navigator';

// A character made before the Forge existed: eleven skills, none of them the Forge.
const old=['mining','woodcutting','fishing','smithing','cooking','herbalism','alchemy','exploration','tailoring','enchanting','faith'].map(skillId=>({skillId,xp:0,level:1}));
const shown=withForgeSkillRow(old);
assert.equal(shown.length,12);
assert.deepEqual(shown.at(-1),{skillId:'forge',xp:0,level:1});
assert.equal(old.length,11,'the save itself is not changed');
assert.equal(skillNavigatorCategoryFor('forge'),'crafting');
assert.equal(skillNavigatorRouteFor('forge'),'skill');
const trained=[...old,{skillId:'forge',xp:900,level:7}];
assert.deepEqual(withForgeSkillRow(trained),trained,'a trained Forge keeps its level and appears once');
assert.match(readFileSync('src/screens/SkillsScreen.tsx','utf8'),/withForgeSkillRow\(projectExplorationSkillRows\(state\)\)/,'the Skills hub uses it');

// The compact Account utility row must keep Store directly reachable and
// give long translations/large fonts enough space rather than clipping.
const more=readFileSync('src/screens/MoreScreen.tsx','utf8');
assert.match(more,/<Text style=\{s\.utilityLabel\}>\{a\('Store'\)\}<\/Text>/);
assert.match(more,/const compactUtilities=width>=375&&fontScale<1\.2/);
assert.match(more,/!compactUtilities&&s\.utilityHalf/);
assert.match(more,/utilityHalf:\{flexBasis:'46%'/);
assert.match(more,/accountShortcut:\{flex:1,minWidth:0,minHeight:48/);

// The development previews show the real screens, stay out of a release and never act on the account.
const app=readFileSync('App.tsx','utf8'),preview=readFileSync('src/dev/ModePreview.tsx','utf8');
assert.match(app,/=__DEV__\?require\('\.\/src\/dev\/ModePreview'\)\.default:null/);
assert.doesNotMatch(app,/import[^\n]*(ModePreview|FeaturePreviewScreen)/);
for(const screen of ['WorldBossScreen','MarketHubScreen','PartyEventLiveReview'])assert.ok(preview.includes('<'+screen),screen);
const market=readFileSync('src/screens/MarketScreen.tsx','utf8'),gear=readFileSync('src/screens/MarketGearScreen.tsx','utf8'),hub=readFileSync('src/screens/MarketHubScreen.tsx','utf8');
assert.match(market,/const guard=async[^\n]*\n  if\(running\.current\|\|preview\)return;/);
assert.equal(gear.match(/running\.current=true/g)!.length,gear.match(/if\([^)]*running\.current[^)]*preview\)return;/g)!.length,'every Gear action stops in the preview');
assert.match(hub,/<MarketInboxPanel state=\{state\} online=\{online&&!preview\}/);
console.log('PASS: Forge entry for older characters, Store button text, development previews');
