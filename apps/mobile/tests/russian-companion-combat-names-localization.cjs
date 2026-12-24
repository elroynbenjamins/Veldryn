const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');

require.extensions['.ts']=(module,filename)=>module._compile(
 ts.transpileModule(fs.readFileSync(filename,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
 }).outputText,filename
);

const {
 russianCompanionCombatNames,russianCompanionTechniqueNames,
 russianCompanionTrialAbilities,russianCompanionCombatDescriptions
}=require('../src/i18n/companion-combat-names-ru.ts');
const {
 germanCompanionCombatNames,germanCompanionTechniqueNames,
 germanCompanionTrialAbilities,germanCompanionCombatDescriptions,
 germanCompanionLegacySignatures,
 companionCombatAbilityName,companionCombatBondName,
 companionTechniqueName,companionTrialAbilityName,companionCombatDescriptionText
}=require('../src/i18n/companion-combat-names-de.ts');
const {companionContent}=require('../src/i18n/companions.ts');
const pairs=[];

assert.equal(Object.keys(russianCompanionCombatNames).length,41,'The Frostfall and Party Sigil companion abilities and bond traits require Russian names');
// New Frostfall combat descriptions have real player-facing copy in each
// supported language rather than silently showing the English fallback.
const frostfallDescriptions=[
 "Heals the lowest-HP ally below 80% HP and reduces damage taken by 2.5% for 4s.",
 "Winter Cadence: 12% shorter base cooldown; +1% companion Speed in standalone combat.",
 "Grand Bell: +4% Frostbell Cycle healing.",
 "Claw strike; the target takes 2.5% more damage for 5s.",
 "Aurora Pursuit: +1% companion Speed in standalone combat.",
 "Shattering Trail: +3% Rimeshard Mark damage.",
 "Shields the owner (self in standalone combat) and reflects 10% of absorbed damage.",
 "Woolen Bulwark: +1% companion defense in standalone combat.",
 "Hearthbound Vow: +4% shield strength and +5 percentage points of absorbed-damage reflection.",
];
for(const key of frostfallDescriptions){
 assert.equal(companionContent('en',key),key,'English source copy must remain canonical');
 for(const lang of ['de','es','nl','it','fr','ru','tr']){
  const translated=companionContent(lang,key);
  assert.ok(translated&&translated!==key,'Missing '+lang+' translation for '+key);
 }
}

assert.deepEqual(Object.keys(russianCompanionCombatNames).sort(),Object.keys(germanCompanionCombatNames).sort(),
 'Russian ability/trait names must match the source-verified German companion IDs');
for(const [id,entry] of Object.entries(russianCompanionCombatNames)){
 const verified=germanCompanionCombatNames[id];
 for(const type of ['active','bond']){
  assert.equal(entry[type][0],verified[type][0],'Authored source drift: '+id+' '+type);
  assert.ok(entry[type][1]!==entry[type][0]&&/[А-Яа-яЁё]/u.test(entry[type][1]),'Untranslated Russian '+id+' '+type);
 }
 assert.equal(companionCombatAbilityName('ru',id,entry.active[0]),entry.active[1]);
 assert.equal(companionCombatBondName('ru',id,entry.bond[0]),entry.bond[1]);
 assert.equal(companionCombatAbilityName('de',id,entry.active[0]),verified.active[1]);
 assert.equal(companionCombatBondName('de',id,entry.bond[0]),verified.bond[1]);
 pairs.push([id,entry.active[0],entry.bond[0]]);
 assert.equal(companionCombatAbilityName('ru',id,'Renamed server skill $&'),'Renamed server skill $&');
 assert.equal(companionCombatBondName('ru',id,'Renamed server bond $&'),'Renamed server bond $&');
}
assert.equal(companionCombatAbilityName('ru','UNKNOWN_COMPANION','Player skill $&'),'Player skill $&');
for(const [id,name] of Object.entries(germanCompanionLegacySignatures)){
 assert.equal(companionCombatAbilityName('ru',id,name+' Signature'),'Особый приём: '+name,
  'Legacy Signature type must translate while preserving the canonical name');
 // A renamed companion keeps its new name; only the generic word around it is translated.
 assert.equal(companionCombatAbilityName('ru',id,name+' Edited Signature'),'Особый приём: '+name+' Edited');
}
assert.equal(Object.keys(germanCompanionLegacySignatures).length,12);

assert.equal(Object.keys(russianCompanionTechniqueNames).length,47,'One signature technique per companion plus six defaults');
assert.deepEqual(Object.keys(russianCompanionTechniqueNames).sort(),Object.keys(germanCompanionTechniqueNames).sort());
for(const [english,russian] of Object.entries(russianCompanionTechniqueNames)){
 assert.ok(russian!==english&&/[А-Яа-яЁё]/u.test(russian),'Missing Russian technique: '+english);
 assert.equal(companionTechniqueName('ru','UNIT_013_EXECUTIONER',english),russian);
 assert.equal(companionTechniqueName('de','UNIT_013_EXECUTIONER',english),germanCompanionTechniqueNames[english]);
 assert.equal(companionTechniqueName('en','UNIT_013_EXECUTIONER',english),english);
}
assert.equal(companionTechniqueName('ru','UNKNOWN_PLAYER_ID','Venom Ambush'),'Venom Ambush');
assert.equal(companionTechniqueName('ru','UNIT_013_EXECUTIONER','Unknown server technique $&'),'Unknown server technique $&');

assert.equal(Object.keys(russianCompanionTrialAbilities).length,22);
assert.deepEqual(Object.keys(russianCompanionTrialAbilities).sort(),Object.keys(germanCompanionTrialAbilities).sort());
for(const [english,russian] of Object.entries(russianCompanionTrialAbilities)){
 assert.ok(russian!==english&&/[А-Яа-яЁё]/u.test(russian));
 assert.equal(companionTrialAbilityName('ru',english),russian);
 assert.equal(companionTrialAbilityName('de',english),germanCompanionTrialAbilities[english]);
 assert.equal(companionTrialAbilityName('en',english),english);
}
assert.equal(companionTrialAbilityName('ru','Unknown player boss spell'),'Unknown player boss spell');

assert.equal(Object.keys(russianCompanionCombatDescriptions).length,11);
assert.deepEqual(Object.keys(russianCompanionCombatDescriptions).sort(),Object.keys(germanCompanionCombatDescriptions).sort());
for(const [english,russian] of Object.entries(russianCompanionCombatDescriptions)){
 assert.ok(russian.length>20&&russian!==english&&/[А-Яа-яЁё]/u.test(russian));
 assert.equal(companionCombatDescriptionText('ru',english),russian);
 assert.equal(companionContent('ru',english),russian,'Russian companion UI missing authored description');
 assert.equal(companionCombatDescriptionText('de',english),germanCompanionCombatDescriptions[english]);
 assert.equal(companionCombatDescriptionText('en',english),undefined);
}
assert.equal(companionCombatDescriptionText('ru','User-authored unknown combat $&'),undefined);

// These are the production call sites shared with the existing German localization.
const componentRoot=path.resolve(__dirname,'../src/components');
const panels=[
 fs.readFileSync(path.join(componentRoot,'CompanionTrainingV50Panel.tsx'),'utf8'),
 fs.readFileSync(path.join(componentRoot,'CombatCompanionPanel.tsx'),'utf8'),
 fs.readFileSync(path.join(componentRoot,'CompanionTrialStage.tsx'),'utf8')
].join('\n');
for(const marker of ['companionCombatAbilityName(language','companionCombatBondName(language',
 'companionTechniqueName(language','companionTrialAbilityName(language'])
 assert.ok(panels.includes(marker),'Companion display wiring missing '+marker);
// The app always loads content-text, which lets a name reach the catalog that holds it.
require.extensions['.tsx']=(module,filename)=>{module.exports=filename.endsWith('GameLanguageProvider.tsx')?{useGameLanguage:()=>'en'}:{};};
require('../src/i18n/content-text.ts');
/** The name in this language, read straight from the battle catalog or the language's own rows, never another language's. */
const ownRow=(language,english)=>{const battle=require('../src/i18n/battle.ts').battleText(language,english);if(battle!==english)return battle;for(const file of [language+'-2',language])for(const rows of Object.values(require('../src/i18n/gap-rows/'+file+'.ts')))if(Object.hasOwn(rows,english))return rows[english];assert.fail('No '+language+' row for '+english);};
for(const [id,active,bond] of pairs)for(const language of ['en','es','nl','it','fr','tr']){
 assert.equal(companionCombatAbilityName(language,id,active),language==='en'?active:ownRow(language,active),'Wrong '+language+' ability: '+id);
 assert.equal(companionCombatBondName(language,id,bond),language==='en'?bond:ownRow(language,bond),'Wrong '+language+' Bond trait: '+id);
}
assert.equal(pairs.length,41);
console.log('PASS: 41 Russian companion ability/Bond pairs, 47 techniques, 12 safe legacy Signatures, 22 Trial abilities, 11 descriptions and shared UI wiring');
