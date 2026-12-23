import {assert} from './test-assert';
import {CLASSES} from '../src/content/classes';
import {classSelectionDetails,CLASS_PLAYSTYLE,CLASS_COMBAT_TRAITS} from '../src/core/class-selection';
import {launchPlayer} from '../../../backend/src/server/combat/content/launch-combat';
import {playerBaseAbilityV2} from '../../../backend/src/server/combat/v2/extra-active-skills';
import {classCombatStyle} from '../src/core/class-combat';
import {SUPPORTED_LANGUAGES,LANGUAGE_NAMES} from '../src/i18n/languages';
const {readFileSync}=require('fs') as {readFileSync(path:string,encoding:'utf8'):string};
const registry=readFileSync('src/theme/class-skill-assets.ts','utf8');
for(const definition of CLASSES){
 const details=classSelectionDetails(definition.id),kit=launchPlayer(definition.name),style=classCombatStyle(definition.id);
 assert.ok(CLASS_PLAYSTYLE[definition.id].length>20);
 assert.ok(CLASS_COMBAT_TRAITS[definition.id].length>10);
 assert.equal(details.abilities.length,kit.abilities.length);
 for(const ability of details.abilities){
  // Players equip their own authored skills, not launchPlayer()'s synthetic kit.
  const engine=playerBaseAbilityV2(ability.name,definition.id,kit.abilities)!;
  assert.ok(engine,`${ability.name} needs a player definition`);
  assert.equal(ability.id,engine.id);
  assert.equal(ability.name,engine.name);
  assert.equal(ability.cooldownSeconds,engine.cooldownMs/1000);
  assert.equal(ability.castSeconds,engine.castTimeMs/1000);
  assert.ok(ability.summary?.length>20,`${ability.id} needs an accurate summary`);
  assert.ok(registry.includes(`${ability.icon}:`),`${ability.id} icon must exist`);
 }
 assert.equal(details.speedPercent,Math.round((style.speedMultiplier-1)*100));
 assert.equal(details.damageTakenPercent,Math.round((style.damageTakenMultiplier-1)*100));
 assert.equal(details.skills.length,2);
}
assert.equal(classSelectionDetails('DREADGUARD').speedPercent,4);
assert.equal(classSelectionDetails('RAVAGER').damageTakenPercent,9);
assert.equal(classSelectionDetails('BASTION').damageTakenPercent,-16);
const screen=readFileSync('src/screens/ClassSelectScreen.tsx','utf8');
const overview=readFileSync('src/components/creation/ClassCombatOverview.tsx','utf8');
const picker=readFileSync('src/components/creation/CreationLanguagePicker.tsx','utf8');
assert.ok(screen.includes('classSelectionDetails(selected.id)'),'selected class drives the displayed abilities');
assert.ok(screen.includes("section==='Overview'&&<View style={s.detailsPanel}>")&&screen.includes("section==='Abilities'&&")&&screen.includes("section==='Builds'&&"),'overview, abilities and builds sit behind section tabs');
assert.ok(screen.includes('candidate.skills.slice(0,allSkills?candidate.skills.length:3).map((ability,i)=>')&&screen.includes('accessibilityState={{expanded:allSkills}}'),'the abilities tab shows three abilities and expands to the full kit on demand');
assert.ok(screen.includes('<SkillIconV2 classId={selected.id} name={ability.name} size={42}/>'),'abilities use their real 2.0 class skill icons');
assert.ok(screen.includes('CLASS_COMBAT_TRAITS[selected.id]')&&screen.includes('CLASS_PLAYSTYLE[selected.id]'),'class playstyle and idle behavior stay accessible');
assert.ok(screen.includes("{currentSkill.cooldownSeconds}s {creationText(language,'base cooldown')}")&&screen.includes('ROLE_SOLO[selected.role]')&&screen.includes('ROLE_PARTY[selected.role]'),'ability cooldowns and solo/party behaviour stay explained');
assert.ok(screen.includes('CLASSES.map((item,i)'),'selection offers all classes without a filter');
assert.ok(overview.includes('ability.cooldownSeconds')&&overview.includes('ability.castSeconds'),'legacy detailed overview retains its combat catalog if reused elsewhere');
assert.ok(picker.includes('accessibilityRole="radio"')&&picker.includes('checked:language===id'));
assert.ok(picker.includes('onChange(id);setOpen(false)'));
assert.ok(picker.includes('visible={open&&!disabled}'));
assert.ok(!screen.includes('showLanguages&&'),'language options must not reflow the creation screen');
for(const language of SUPPORTED_LANGUAGES)assert.ok(LANGUAGE_NAMES[language].length>0);
console.log('PASS class selection: all nine combat kits, idle modifiers, artwork coverage and language selector contracts');
