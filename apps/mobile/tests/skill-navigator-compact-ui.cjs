const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('../node_modules/typescript');
const read=path=>fs.readFileSync(path,'utf8');
const screen=read('src/screens/SkillsScreen.tsx');
const core=read('src/core/skill-hub-navigator.ts');
// Indonesian is added by a wrapper; these checks read the eight authored columns.
const copy=read('src/i18n/skill-navigator.ts').replace(/withIndonesian\(/g,'').replace(/\}\)(?=[,;\r\n])/g,'}');

const ast=ts.createSourceFile('SkillsScreen.tsx',screen,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
assert.equal(ast.parseDiagnostics.length,0,'Skill Navigator JSX parses');
assert.match(screen,/navigatorToolbar:\{flexDirection:'row'/,'search keeps its own toolbar row');
assert.doesNotMatch(screen,/categoryPickerOpen|categoryOptions|navigatorFilter|setCategory\(/,'no category filter: the collapsible sections already group the skills');
assert.match(screen,/<SearchField style=\{hubStyles.navigatorSearch\}/,'search is always inline and accessible');
assert.doesNotMatch(screen,/TRAINING FOCUS · RECOMMENDED|skillTrainingFocus\(state\)|Recommended Next/i,'no recommended training card');
assert.match(screen,/navigatorRow:\{width:'48%',minWidth:138,minHeight:122/,'skill cards restore the compact two-column layout');
assert.match(screen,/cardGrid:\{flexDirection:'row',flexWrap:'wrap'/,'skill groups display cards in a wrapping grid');
assert.match(screen,/stackCards=width<350\|\|fontScale>=1\.25\|\|state\.settings\.textScale>=1\.25/,'small screens and larger text stack full-width skill cards');
assert.match(screen,/<Text style=\{hubStyles\.navigatorTotal\}>\{gt\('SKILL TOTAL'\)\}/,'existing Skills header and total remain unchanged');
assert.doesNotMatch(screen,/<View style=\{hubStyles\.summary\}>/,'do not introduce extra summary content');
assert.match(screen,/accessibilityRole="button"/,'rows and filters use accessible button roles');
assert.match(screen,/title=\{sharedText\(language,'Clear search'\)\} tone="secondary" onPress=\{\(\)=>setSearchQuery\(''\)\}/,'empty state clears the search');
assert.match(screen,/skillMilestoneOverview\(state,skillRow\.skillId\)/,'per-profession upcoming milestones retained');
assert.match(screen,/classCombatSkillProgressWithinLevel\(entry\.xp,level\)/,'class discipline XP curve preserved');
assert.match(screen,/skillProgressWithinLevel\(entry\.id as SkillId,entry\.xp,level\)/,'each profession keeps its own XP curve');
for(const route of ["case 'combat'","case 'discipline'","case 'companion-mastery'","case 'sanctuary'"]){
 assert.ok(screen.includes(route),'missing existing skill route '+route);
}
assert.match(screen,/default:onSelect\(entry\.id\)/,'profession detail routing retained');
assert.match(screen,/skillNavigatorCategoryFor\(row\.skillId\)/,'future trainable skills use the category registry');
assert.match(screen,/route:skillNavigatorRouteFor\(row\.skillId\)/,'real skills with missing views use safe fallback');
assert.match(screen,/case 'overview':setOverviewSkillId\(entry\.id\)/,'fallback opens a real progress overview');
assert.match(screen,/<GameModalSurface visible=\{!!overviewSkill\}/,'fallback overview stays separate from live crafting or combat commands');
assert.match(core,/return 'other';/,'unknown profession ids stay visible in Other rather than disappearing');
assert.doesNotMatch(core,/talents?.*?:.*?profession|abilities?.*?:.*?profession/i,'2.0 abilities are not masquerading as XP professions');
assert.match(screen,/onCommand\(\{type:'companion_training'\}\)/,'Companion Training claim preserved');
assert.match(screen,/codexClassPassives\(state.character.classId\)/,'unified class passive detail remains available');
assert.doesNotMatch(screen,/AT LEVEL 100|class-discipline-/,'no obsolete separate discipline levels');
for(const label of ['Filter','Other','No matching skills','Account-wide companion skill','Sanctuary facility','Skill overview','This skill has no dedicated activity screen. Its earned XP and levels are still tracked.']){
 const start=copy.indexOf("'"+label+"':{");
 assert.ok(start>=0,'Missing localized navigator label '+label);
 const row=copy.slice(start,copy.indexOf('}',start)+1);
 for(const language of ['en','de','es','nl','it','fr','ru','tr'])assert.ok(row.includes(language+':'),'Missing '+language+' for '+label);
}
console.log('PASS: Skills restores compact two-column cards only; existing header, toolbar, routes and 2.0 boundaries preserved');

assert.match(core,/OTHER_ROUTED_SKILLS=new Set\(\['faith','exploration'\]\)/,'Faith and Exploration belong to Other while preserving detail routes');
assert.match(core,/OTHER_ROUTED_SKILLS\.has\(id\)\?'skill':'overview'/);
assert.match(screen,/SKILL_CATEGORY_DOMAINS:Record<SkillNavigatorCategory,GameplayDomainV2>/);
assert.match(screen,/name=\{SKILL_CATEGORY_GLYPHS\[group\.id\]\}/,'each section uses its matching glyph');
assert.match(screen,/SKILL_CATEGORY_GLYPHS=\{combat:'skillCombat',gathering:'skillGathering',crafting:'skillCrafting',other:'skillOther'\}/,'sections use their own category glyphs, not borrowed navigation ones');
const linework=read('src/components/NavigationLinework.tsx');
for(const glyph of ['skillCombat','skillGathering','skillCrafting','skillOther'])assert.ok(linework.includes(' '+glyph+':{'),'missing category glyph '+glyph);
assert.match(screen,/entry\.id==='exploration'\?'gathering':entry\.id==='faith'\?'magic'/,'Other keeps distinct functional accents');
console.log('PASS: Other skill routing and shared gameplay category accents');

assert.match(screen,/forceGroupsOpen=searchQuery\.trim\(\)\.length>0/,'search reveals matching groups');
assert.match(screen,/expanded=forceGroupsOpen\|\|!collapsedGroups\[group\.id\]/);
assert.match(screen,/accessibilityState=\{\{expanded,disabled:forceGroupsOpen\}\}/);
assert.doesNotMatch(screen,/classRows|characterClassSkills/,'all hosts suppress obsolete discipline levels');
assert.match(screen,/combatV2&&!combinedCombat\?'—':total\.toLocaleString/,'unverified migration never invents a total');
assert.match(screen,/if\(scope\)action\.open\?\.\(scope\)/,'tree actions carry current scope');
assert.match(screen,/disabled=!scope\|\|!action\.open/,'unverified or unwired tree actions are disabled');
console.log('PASS: collapsible groups and explicit verified combat host cutover');

const world=read('src/screens/WorldScreen.tsx');
assert.match(world,/storyAccent=gameplayAccentV2\(C,'quests'\)/);
assert.doesNotMatch(world,/ExplorationScoutingOnlineReview|scoutingReview/);
assert.match(screen,/<ExplorationScoutingOnlineReview/);
assert.match(screen,/initialSkill===\x27exploration\x27/);
assert.match(world,/name="journal" size=\{24\} tint=\{storyAccent\}/);
console.log('PASS: Exploration owns its Skills detail; World retains story identity');

assert.match(core,/SKILL_NAVIGATOR_CATEGORIES:readonly SkillNavigatorCategory\[\]=\['combat','gathering','crafting','other'\]/,'only four skill categories');
assert.match(screen,/category:'other',route:'companion-mastery'/,'Companion Mastery belongs to Other');
assert.match(screen,/entry\.route==='companion-mastery'\|\|entry\.route==='sanctuary'\?'companions'/,'companion cards retain their own palette');
assert.doesNotMatch(screen,/category:'companions'/,'no separate companion skill section');
console.log('PASS: Companion Mastery consolidated into Other without losing its route or palette');
