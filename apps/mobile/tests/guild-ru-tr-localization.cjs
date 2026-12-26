const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
require.extensions['.ts']=(module,filename)=>module._compile(
 ts.transpileModule(fs.readFileSync(filename,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}
 }).outputText,filename);
const {GUILD_TUTORIAL_STEPS,guildTutorialContext}=require('../src/core/guild-tutorial.ts');
const {guildTutorialText}=require('../src/i18n/guild-tutorial.ts');
const {guildNavigationText}=require('../src/i18n/guild-navigation-ui.ts');
const {guildTutorialEarlyRows,guildTutorialEarlySteps}=require('../src/i18n/guild-tutorial-early-locales.ts');
const fields=['title','body','tip','action'];
assert.equal(GUILD_TUTORIAL_STEPS.length,5,'Current Guild onboarding has five destinations');
assert.equal(guildTutorialEarlySteps.length,7,'Retain legacy seven-step translations for the compact tour mapping');
const legacyStepIndices=[0,2,4,5,6];
const redesigned=new Set(['0/action','2/body','3/body','4/body','4/tip','4/action']);
assert.equal(Object.keys(guildTutorialEarlyRows).length,25,'All Guild guide controls and context should be translated');
for(const [index,step] of GUILD_TUTORIAL_STEPS.entries()){
 for(const [localeIndex,language] of ['ru','tr'].entries()){
  for(const [fieldIndex,field] of fields.entries()){
   const updated=redesigned.has(index+'/'+field);
   const expected=updated?guildNavigationText(language,step[field]):guildTutorialEarlySteps[legacyStepIndices[index]][localeIndex][fieldIndex];
   assert.ok(expected&&expected.trim(),language+' empty Guild '+index+' '+field);
   assert.equal(guildTutorialText(language,step[field]),expected,language+' Guild '+index+' '+field);
   if(updated)assert.notEqual(expected,step[field],language+' redesigned Guild route still uses English');
  }
 }
}
for(const [key,values] of Object.entries(guildTutorialEarlyRows)){
 for(const [index,language] of ['ru','tr'].entries()){
  assert.ok(values[index].trim(),language+' missing Guild guide control: '+key);
  assert.equal(guildTutorialText(language,key),values[index],language+' Guild guide control: '+key);
 }
}
for(const destination of ['Home','Muster','Projects','PvE','Hall']){
 for(const role of ['member','officer','leader']){
  const message=guildTutorialContext(destination,role);
  for(const language of ['ru','tr'])assert.notEqual(guildTutorialText(language,message),message,language+' untranslated context: '+destination+'/'+role);
 }
}
assert.equal(guildTutorialText('en',GUILD_TUTORIAL_STEPS[0].title),GUILD_TUTORIAL_STEPS[0].title,'English source unchanged');
assert.equal(guildTutorialText('ru','PLAYER_CUSTOM_GUILD'),'PLAYER_CUSTOM_GUILD','Never translate player-entered text');
assert.equal(guildTutorialText('tr','PLAYER_CUSTOM_GUILD'),'PLAYER_CUSTOM_GUILD','Never translate player-entered text');
assert.notEqual(guildTutorialText('de',GUILD_TUTORIAL_STEPS[0].title),GUILD_TUTORIAL_STEPS[0].title,'Preserve the existing German tutorial');
console.log('PASS: 5 Guild tutorial steps and 25 controls/context labels in Russian and Turkish');
