const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const content=fs.readFileSync(path.join(root,'src/content/skills-v2-preview.ts'),'utf8');
const screen=fs.readFileSync(path.join(root,'src/screens/SkillsV2PreviewScreen.tsx'),'utf8');
const meter=fs.readFileSync(path.join(root,'src/components/ClassResourceMeterV2.tsx'),'utf8');
const gear=fs.readFileSync(path.join(root,'src/components/EquipmentPowerBreakdownV2.tsx'),'utf8');
const detail=fs.readFileSync(path.join(root,'src/content/skills-v2-preview-descriptions.ts'),'utf8');
const app=fs.readFileSync(path.join(root,'App.tsx'),'utf8');
const statScreen=fs.readFileSync(path.join(root,'src/screens/StatTreeScreen.tsx'),'utf8');
const hub=fs.readFileSync(path.join(root,'src/screens/SkillsScreen.tsx'),'utf8');
assert.match(content,/SKILLS_V2_PUBLIC_ENABLED=true/,'Skills 2.0 ships in 2.0.2');
// Equipment 2.0 routes the combat build and stat tree screens in the live app on
// purpose, so the old "never routed" guard is replaced by one that pins the
// routing that is meant to exist. Everything the preview must still keep out of
// the live app is guarded by name in the suites below.
assert.match(app,/import \{SkillsV2PreviewScreen,type SkillsV2Tab\} from '\.\/src\/screens\/SkillsV2PreviewScreen';/,'the combat build screen is routed in the live app');
assert.match(app,/import \{StatTreeScreen\} from '\.\/src\/screens\/StatTreeScreen';/,'the stat tree screen is routed in the live app');
assert.match(app,/combatBuildsTab==='stats'/,'the CombatBuilds route sends stats to the stat tree screen');
assert.doesNotMatch(screen,/Preview · choices here are not saved|preview values are design targets/i,'the combat build screen no longer calls itself a preview to the player');
assert.match(screen,/useGameTheme/);
assert.match(screen,/<TabsV2<Tab>/);
assert.match(fs.readFileSync(path.join(root,'src/components/GameUiV2.tsx'),'utf8'),/accessibilityRole="tablist"/);
assert.match(screen,/minHeight:44/);
assert.match(screen,/signatureIds/,'Signature slots must be represented');
assert.match(content,/CLASS_STYLE_V2/,'18 specialization effects must be explained');
assert.match(content,/CLASS_META_V2/,'Each class must have a role and early resource spender');
assert.match(screen,/Core skill change \(provisional\):/);
assert.match(screen,/Early spender:/,'Resource loop cannot feel locked until endgame');
assert.match(screen,/ClassResourceMeterV2/,'Use one reusable read-only combat resource component');
assert.match(meter,/accessibilityRole="progressbar"/,'Resource meter must be accessible');
assert.match(meter,/projectServerResourceV2/,'Resource meter must offer server-replay projection');
assert.match(meter,/current<=value.max/,'Never render out-of-bounds resource meters');
assert.match(gear,/evidence:GearEvidenceUiV2\|null/,'Gear UI must require server evidence');
assert.match(gear,/Set thresholds/,'Read-only gear UI should distinguish set thresholds');
assert.match(gear,/Roll:/,'Random affix must not be confused with base item stats');
assert.match(gear,/Nothing is rerolled here/,'Preview must preserve existing items');
assert.doesNotMatch(gear,/\bfetch\(|\bonCommand\b|\bAsyncStorage\b|supabase\./,
 'Read-only equipment UI must not send live commands');
assert.match(screen,/Base .*cooldown/,'Cooldowns must not be presented as final variant values');
assert.match(screen,/\[classId,characterId,characterLabel,level\]/,'Preview draft must reset for new level or character');

const loadoutManager=fs.readFileSync(path.join(root,'src/screens/LoadoutManagerScreen.tsx'),'utf8');
assert.match(loadoutManager,/GEAR_GUIDANCE_V2/,'the Loadout Manager should explain class weapon and role-set choices beside the equipment it lists');
assert.match(loadoutManager,/Actual gear eligibility and owned item instances are checked by the server/);
assert.match(screen,/talentRanks/);
assert.match(screen,/skill\.variantEffects/);
assert.match(screen,/branch\.nodeDescriptions/);
assert.match(screen,/setDraft/,'Skill and talent edits remain in component state');
assert.doesNotMatch(screen,/\bonCommand\b|\bfetch\(|\bAsyncStorage\b|supabase\./,'No live writes or API access from the preview');
const match=content.match(/export const SKILLS_V2_DESIGN_CATALOGUE=([\s\S]*?) as const;/);
assert.ok(match,'Expected embedded server-matched design catalogue');
const data=JSON.parse(match[1]),classes=Object.values(data);
assert.equal(classes.length,9);
assert.equal(classes.reduce((sum,cls)=>sum+cls.s.length,0),18);
assert.equal(classes.reduce((sum,cls)=>sum+cls.a.length,0),54);
assert.equal(classes.reduce((sum,cls)=>sum+cls.a.reduce((n,skill)=>n+skill[2].length,0),0),162);
assert.equal(classes.reduce((sum,cls)=>sum+cls.p.reduce((n,b)=>n+b.length,0),0),81);
for(const [name,cls] of Object.entries(data)){
 assert.equal(cls.s.length,2,name+' has two specializations');
 assert.equal(cls.a.length,6,name+' has six active skills');
 assert.equal(cls.p.length,3,name+' has three passive branches');
 assert.ok(cls.p.every(nodes=>nodes.length===3),name+' has three nodes per branch');
 assert.ok(cls.a.every(skill=>skill[2].length===3),name+' has three variants per skill');
}
const copyMatch=detail.match(/export const SKILLS_V2_PREVIEW_DESCRIPTIONS=([\s\S]*?) as const;/);
assert.ok(copyMatch,'Detailed design copy is required for UX validation');
const copy=JSON.parse(copyMatch[1]);
assert.equal(Object.keys(copy).length,9);

// Retired character-stat vocabulary must not leak back into active skill,
// variant, specialization, capstone or talent descriptions. Dodge chance is
// an encounter-specific defensive effect, NOT a second permanent stat.
const retired=/\b(?:haste|evasion|potency|tenacity|healing power|shield strength)\b/i;
for(const [name,row] of Object.entries(copy)){
 const descriptions=[...row.specializations.flatMap(s=>[s.theme,s.capstone]),...row.skills.flatMap(s=>[s.description,...s.variantEffects]),...row.passiveBranches.flatMap(b=>b.descriptions)];
 for(const text of descriptions)assert.doesNotMatch(text,retired,name+': '+text);
}
const styles=content.match(/const CLASS_STYLE_V2:[\s\S]*?=\{([\s\S]*?)\n\};/);
assert.ok(styles,'Specialization style copy must be present');
assert.doesNotMatch(styles[1],retired);
for(const [name,branch,node] of [['Wayfinder',1,0],['Wayfinder',2,0],['Hexweaver',2,1],['Knife Dancer',0,0],['Knife Dancer',2,0]]){
 assert.equal(copy[name].passiveBranches[branch].descriptions[node],'+2% Speed per rank.',name+' permanent speed alias');
}
assert.match(copy['Knife Dancer'].skills[1].variantEffects[0],/2 percentage points of dodge chance for 4.5s/);
assert.match(copy.Ravager.skills[2].description,/6% temporary Speed for 6s/);
assert.match(copy.Ravager.passiveBranches[1].descriptions[0],/2% temporary Speed per rank/);
assert.match(copy.Stonecaller.passiveBranches[1].descriptions[2],/1.6% temporary Speed per rank/);

assert.equal(Object.values(copy).reduce((n,row)=>n+row.skills.reduce((m,skill)=>m+skill.variantEffects.length,0),0),162);
assert.equal(Object.values(copy).reduce((n,row)=>n+row.passiveBranches.reduce((m,branch)=>m+branch.descriptions.length,0),0),81);
console.log('PASS: hidden Skills 2.0 preview has nine classes, 162 variants, 81 passives, accessible UI and no live writes');

const mastery=fs.readFileSync(path.join(root,'src/components/CombinedClassMasteryV2.tsx'),'utf8');
const masteryProjection=fs.readFileSync(path.join(root,'src/core/combined-class-mastery-preview-v2.ts'),'utf8');
assert.doesNotMatch(screen,/CLASS TRAINING \(UNCHANGED\)|classSkillsFor|discipline\[|trainingFocus/);
assert.match(screen,/initialTabProp==='overview'\?'skills'/,'older callers asking for the overview land on Skills');
assert.match(screen,/skills:'Skills',talents:'Talents'\}/,'the combat build screen keeps Skills and Talents once Stats and Builds move out');
assert.doesNotMatch(screen,/'builds'|renderBuilds/,'saved builds live in the Loadout Manager, not a tab here');
assert.doesNotMatch(screen,/const renderStats=|StatTreeBoardV2|statTreePointsV2/,'the stat tree is no longer a tab of the combat build screen');
assert.match(statScreen,/export function StatTreeScreen/,'stat growth is its own screen');
assert.match(hub,/if\(initialSkill==='combat-stats'\)return <StatTreeScreen/,'the hub Stats button opens the stat tree screen');
assert.match(hub,/if\(initialSkill==='combat-abilities'\)return <SkillsV2PreviewScreen/,'the hub Skills button opens the combat build screen');
assert.doesNotMatch(statScreen,/<TabsV2/,'the stat tree screen carries no tab bar of its own');
assert.doesNotMatch(screen,/tab==='overview'\?<>[\s\S]{0,400}Open stat tree/,'the stat tree is no longer tucked into the overview');
assert.equal((screen.match(/<CombinedClassMasteryV2 /g)||[]).length,1,'the combat build screen shows one mastery card');
assert.match(mastery,/One class skill · All earned class XP/);
assert.match(mastery,/accessibilityRole="progressbar"/);
assert.match(mastery,/Mastery progress unavailable until verified migration data is supplied/);
assert.match(masteryProjection,/evidence.characterId!==characterId/);
assert.match(masteryProjection,/evidence.classId!==classId/);
assert.doesNotMatch(mastery,/\bonCommand\b|\bfetch\(|\bAsyncStorage\b|supabase\./);
assert.doesNotMatch(app,/CombinedClassMasteryV2|combined-class-mastery-preview-v2/);
console.log('PASS: hidden single mastery UI, unchanged tab IDs, exact scope and unavailable evidence guard');

assert.match(statScreen,/<StatTreeBoardV2 classId=\{classId\} level=\{level\}/,'without a server tree the Stats screen shows the local constellation');
assert.doesNotMatch(statScreen,/\bonCommand\b|\bfetch\(|\bAsyncStorage\b|supabase\./,'no live writes from the stat tree screen');
assert.doesNotMatch(statScreen,/Preview · choices here are not saved|Practice tree only/i,'the Stats screen no longer calls itself a practice or preview tree');
assert.match(screen,/<SkillIconV2 classId=\{classId\} name=\{skill.name\} variant=\{variant\}/,'variants show their own skill icon');
assert.match(screen,/<TabsV2<Tab> options=\{tabOptions\}/);
const account=fs.readFileSync(path.join(root,'src/screens/MoreScreen.tsx'),'utf8');
assert.match(account,/const accountDomains:Record<MoreDestination,GameplayDomainV2>/);
assert.match(account,/tint=tintOverride\?\?gameplayAccentV2\(C,accountDomains\[id\]\)/);
assert.doesNotMatch(account,/items:\[[^\]]*'Arena'/);
console.log('PASS: combat build tabs, local stat tree and Account semantic identity contract');

// Run the actual server bridge and mounted persistence regression suite.
require('./skills-v2-persistence.cjs');
