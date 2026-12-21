/** Raid Hall copy for a hardened weekly boss: rendered from the server's own
 * multiplier, and translated in every supported language. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('../node_modules/typescript');
const compile=(module,filename)=>module._compile(
 ts.transpileModule(fs.readFileSync(filename,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}
 }).outputText,filename);
require.extensions['.ts']=compile;
require.extensions['.tsx']=compile;

const {SUPPORTED_LANGUAGES}=require('../src/i18n/languages.ts');
const {socialTranslationRows,socialText}=require('../src/i18n/social.ts');
const {socialEarlyRows}=require('../src/i18n/social-early-coverage.ts');
const card=fs.readFileSync(path.resolve(__dirname,'../src/components/GuildRaidEncounter.tsx'),'utf8');

const KEYS=[
 'Hardened +{percent}% HP',
 'Hardened +{percent}%',
 'Hardened threat',
 'Your guild has been clearing this boss with attempts to spare, so this week it has {percent}% more health. Needing every attempt brings it back down.',
 'Clearing weeks with attempts to spare raises this boss’s health, up to 75%. Needing every attempt lowers it again.',
];
const placeholders=value=>[...value.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(m=>m[1]).sort();

// The card must read the server's frozen multiplier and never invent one.
assert.ok(card.includes('guildPveHardening(row)'),'Hardened copy comes from the shared core helper');
assert.ok(!/hpMultiplier\s*[*/]/.test(card),'The card must never recompute boss health');
for(const key of KEYS){
 assert.ok(card.includes(`st('${key}'`),'Raid Hall must render the hardened key: '+key);
 assert.ok(Object.hasOwn(socialTranslationRows,key),'Missing DE/ES/NL/IT/FR copy: '+key);
 assert.ok(Object.hasOwn(socialEarlyRows,key),'Missing RU/TR copy: '+key);
 assert.equal(socialTranslationRows[key].length,5,'Five translated columns: '+key);
 assert.equal(socialEarlyRows[key].length,2,'Russian and Turkish columns: '+key);
 for(const value of [...socialTranslationRows[key],...socialEarlyRows[key]]){
  assert.ok(value&&value.trim(),'Empty hardened translation: '+key);
  assert.deepEqual(placeholders(value),placeholders(key),'Placeholder mismatch: '+key);
 }
 for(const language of SUPPORTED_LANGUAGES){
  const rendered=socialText(language,key,{percent:75});
  assert.ok(rendered&&rendered.trim(),language+' renders nothing: '+key);
  if(placeholders(key).length)assert.ok(rendered.includes('75'),language+' dropped the percentage: '+key);
  assert.ok(!rendered.includes('{percent}'),language+' left the placeholder unresolved: '+key);
 }
}
// Every hardened string is shown only when the encounter really carries extra health.
for(const guard of ["{hardened?<View style={[s.mechanic","{hardened?` · ${st('Hardened +{percent}%'"])
 assert.ok(card.includes(guard),'Hardened copy must stay behind the hardened guard: '+guard);
assert.ok(card.includes("{hardened?<View style={[s.duration,s.hardenedPill]}>"),'Hero badge stays behind the guard');

console.log('PASS hardened Guild Boss Raid Hall copy: 5 strings, 8 languages, server-sourced multiplier');
