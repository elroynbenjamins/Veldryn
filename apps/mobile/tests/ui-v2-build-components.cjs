const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const ui=read('src/components/GameUiV2.tsx'),skills=read('src/screens/SkillsV2PreviewScreen.tsx'),editor=read('src/components/ChoiceLoadoutSkillsV2.tsx'),loadout=read('src/components/ChoiceLoadoutV2Preview.tsx');
assert.match(ui,/accessibilityRole="tablist"/);assert.match(ui,/accessibilityRole="tab"/);
assert.match(ui,/accessibilityState=\{\{selected,disabled:/);
assert.match(ui,/accessibilityState=\{\{expanded\}\}/);
assert.match(ui,/minHeight:touchTargetMin/);assert.match(ui,/responsiveColumnsV2\(width,options.length,maxColumns>3\?76:88,spacing.xs,fontScale,maxColumns\)/);assert.match(ui,/option.badge\?<View style=\{\[s.tabBadge/);assert.match(read('src/ui/responsive-layout-v2.ts'),/minCell\*scale/);
assert.match(ui,/expanded\?<View style=\{s.details\}>/);
// Two tabs since the builds moved to the Loadout Manager, so two columns.
assert.match(skills,/maxColumns=\{2\}/);assert.match(skills,/badge:id==='talents'&&available>0/);assert.match(skills,/<TabsV2<Tab>/);
assert.match(skills,/<DisclosureV2 title=\{tx\('How the resource works'\)\}/);
assert.match(skills,/setResourceOpen\(false\)/);assert.match(skills,/compact&&s.talentStack/);
assert.match(skills,/hint=\{tx\('Refund \{name\}',\{name:say\(node\)\}\)\}/);assert.match(skills,/hint=\{tx\('Add \{name\}',\{name:say\(node\)\}\)\}/);
assert.match(skills,/const renderSkills=\(\)=><View style=\{s.section\}>\s*\{renderActionBar\(\)\}/,'the action bar and class resource lead the Skills tab');
assert.match(editor,/<TabsV2<'skills'\|'talents'>/);assert.match(editor,/<DisclosureV2 title="Variants"/);
assert.match(editor,/const dirty=JSON\.stringify\(draft\)!==JSON\.stringify\(initial\),blocked=busy\|\|locked\|\|needsRecovery/);
assert.match(editor,/disabled=\{blocked\|\|\(!creating&&!dirty\)\|\|issues\.length>0\}/,'existing builds require changes; new builds may use valid defaults; both respect locks and validation');
assert.match(editor,/onSave\(draft\)/);assert.match(editor,/onRecover/);
assert.match(loadout,/accessibilityRole="progressbar"/);assert.match(loadout,/expectedRevision:view.revision/);
// SkillsV2PreviewScreen is routed live by Equipment 2.0; the rest stay out.
assert.doesNotMatch(read('App.tsx'),/GameUiV2|ChoiceLoadoutV2Preview/);
console.log('PASS: shared UI and build hierarchy with private scope and save guards');
