// Every sentence that stands in a data table of the game (guides, achievements, companions, events, skills, …) is translated by the
// function that shows it, in every language. The tables are read from the loaded modules, so a new row or a new table without
// translations fails here. tools/validate-localization-coverage.mjs reads the same texts from the source.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {LANGS,SRC,src}=require('../../../tools/lib/app-source.cjs');
const {knownText}=src('i18n/content-text.ts'),{partyEventText}=src('i18n/party-events.ts'),{localizedQuestStoryText}=src('i18n/quest-story-copy.ts');
const {localizedGuildDetailedGuide}=src('i18n/guild-detailed-guide-locales.ts');
const guideTexts=[src('i18n/account.ts').accountText,src('i18n/dungeon-home-guide.ts').dungeonGuideText,src('i18n/upgrade-guide.ts').upgradeGuideText,src('i18n/guild-guide-library.ts').guildGuideFollowupText,src('i18n/companion-tutorial.ts').companionTutorialText];
/** GuideTopicModal asks these one after the other. */
const guide=(language,text)=>guideTexts.map(ask=>ask(language,text)).find(shown=>shown&&shown!==text)??knownText(language,text);
/** Tables with a function of their own; all others are shown through contentText. */
const SHOWN_BY=[
 ['core/onboarding.ts',/^GAME_GUIDE/,guide],
 ['content/party-event-content.ts',/./,partyEventText],
];
/** Tables and fields that no player reads, or that carry their languages themselves. */
const NOT_ASKED=[
 [/./,/./,/^closedBody$/,'the old event page, which no screen reads'],
 [/^content\/world-map\.ts/,/./,/^developmentNote$/,'only of a region that no player can select'],
 [/^content\/asterfall\.ts/,/^(ASTERFALL_LEVEL_BANDS|V1_BALANCE_TARGETS)$/,/^/,'planning notes'],
 [/^content\/event-collectible-(content|metadata)\.ts/,/./,/^/,'the whole plan; the app reads event-collectible-content-active.ts'],
 [/^content\/rotating-event-catalog-v50\.ts/,/./,/^/,'planning table that no screen reads'],
 [/^content\/quests\.ts/,/^QUESTS$/,/^/,'asked below by quest'],
 [/^core\/story-chronicle\.ts/,/./,/^/,'each discovery carries its languages itself'],
 [/^core\/guild-detailed-guides\.ts/,/./,/^/,'asked below by section'],
 [/^core\/contextual-guidance-v2\.ts/,/./,/^/,'of a review page for developers'],
 [/^core\/equipment-crafting-v2-output-labels\.ts/,/DESCRIPTIONS_V2$/,/^/,'no released screen shows them'],
 [/^core\/exploration-scouting-(content|tutorial)-review\.ts/,/./,/^/,'the scouting tests ask for these'],
 [/^core\/party-social\.ts/,/^PARTY_SOCIAL_TUTORIAL_STEPS$/,/^/,'no screen reads them'],
 [/^core\/rankings\.ts/,/./,/^/,'unreleased; rankings-localization.mjs asks for these'],
];
/** English that a language took over: a row of small words of the source left inside the translation. */
const small=text=>new Set(text.match(/[a-z]+(?: [a-z]+){2}/g)??[]);
const leftover=(english,shown)=>{
 const words=english.match(/[A-Za-z’']+/g)??[],runs=[];
 for(let index=0;index+2<words.length;index++){const run=words.slice(index,index+3);if(run.every(word=>/^[a-z]{2,}$/.test(word)))runs.push(run.join(' '));}
 const found=small(shown).size?runs.find(run=>shown.includes(run)):undefined;
 return found;
};
const problems=[];let asked=0;
const ask=(where,text,show)=>{
 asked++;
 const missing=[],mixed=[];
 for(const language of LANGS){
  const shown=show(language,text);
  if(shown===undefined||shown===''||shown===text)missing.push(language);
  else if(leftover(text,shown))mixed.push(language+' "'+shown+'"');
 }
 if(missing.length)problems.push(`${where}: "${text}" stays English in ${missing.join(', ')}`);
 if(mixed.length)problems.push(`${where}: "${text}" is only partly translated: ${mixed.join(', ')}`);
};
/** Two words or more, a capital in front, a full stop, question or exclamation mark behind. */
const SENTENCE=/^[A-Z“+].* .*[.!?]$/;
/** The sentences of a table with the name of the field that holds them. */
function sentences(table){
 const found=[],seen=new Set();
 (function walk(value,field,depth){
  if(typeof value==='string'){if(SENTENCE.test(value))found.push([field,value]);return;}
  if(!value||typeof value!=='object'||depth>7||seen.has(value))return;
  seen.add(value);
  if(value instanceof Map||value instanceof Set||Array.isArray(value)){for(const row of value)walk(row,field,depth+1);return;}
  for(const [key,row] of Object.entries(value))walk(row,key,depth+1);
 })(table,'',0);
 return found;
}
const done=new Set(),tables=new Set();
for(const folder of ['content','core'])for(const name of fs.readdirSync(path.join(SRC,folder)).filter(name=>name.endsWith('.ts'))){
 const file=folder+'/'+name;let module;
 try{module=src(file);}catch{continue;}// a module that needs the device holds no table
 for(const [table,value] of Object.entries(module)){
  if(!value||typeof value!=='object')continue;
  const show=SHOWN_BY.find(([from,names])=>from===file&&names.test(table))?.[2]??knownText;
  for(const [field,text] of sentences(value)){
   if(NOT_ASKED.some(([files,names,fields])=>files.test(file)&&names.test(table)&&fields.test(field)))continue;
   tables.add(file+' '+table);
   if(show===knownText&&done.has(text))continue;
   if(show===knownText)done.add(text);
   ask(`${file} ${table}${field?'.'+field:''}`,text,show);
  }
 }
}
for(const quest of src('content/quests.ts').QUESTS)for(const field of ['description','story'])ask('content/quests.ts '+quest.id,quest[field],language=>localizedQuestStoryText(language,quest,field));
const guides=src('core/guild-detailed-guides.ts').GUILD_DETAILED_GUIDES;
for(const section of Array.isArray(guides)?guides.map(row=>row.section??row.id):Object.keys(guides)){
 const english=localizedGuildDetailedGuide('en',section);if(!english)continue;
 ask('core/guild-detailed-guides.ts '+section,english.body,language=>localizedGuildDetailedGuide(language,section).body);
 english.topics.forEach((topic,index)=>ask('core/guild-detailed-guides.ts '+section,topic.body,language=>localizedGuildDetailedGuide(language,section).topics[index].body));
}

/** Sentences that the core puts together, with the names and numbers of a real game. */
const COMPOSED=[
 'Complete Into Ironwood and claim its quest reward to unlock the Contract Board.','Reach Level 25 to travel to Sunscar','Cannot travel to Frostmarch yet',
 'Chain · 1 craft step · needs 4× Copper Ore','Chain · 3 craft steps · needs 4× Copper Ore','2–4% less incoming combat damage','+3–5% combat power against bosses',
 'You have 1 dungeon charge and 1 weekly enhanced reward available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 'You have 2 dungeon charges and 3 weekly enhanced rewards available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 'You have 0 dungeon charges and 1 weekly enhanced reward available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 'You have 1 dungeon charge and 2 weekly enhanced rewards available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 ...['Stat Gem','Effect Gem'].flatMap(gem=>['socketed','replaced safely','roll improved','extracted safely'].map(end=>`${gem} ${end}.`)),
 'Complete 2,500 profession actions.','Complete 20 Weekly Orders.','Unlock character slot #2','Bond 10 trait active','Select 1–100 legacy gem stacks',
 'Achievement unlocked: First Blood','2 gem claims (1 failed merge)','3 finished forge jobs are still waiting. Not enough Gold.','Reach Level 12 to fight Barkfang.','Mining is already level 40. Choose level 41 or higher.',
 'Reach Cinder Titan Mastery 20 or earn S grade on 2 Ashlands scouting assignments','Materials returned: 4× Copper Ore',
];
for(const text of COMPOSED)ask('composed in core',text,knownText);

/** Short names have no full stop, so the walk above passes them by. SAME holds the words that a language writes as English does. */
const SAME={Tank:'de nl fr tr id',Sentinel:'id',Provocation:'fr',Control:'es',Damage:'id',Focus:'nl it',Escape:'es',Momentum:'de nl id',Berserker:'de es nl it fr id pt',Brutal:'de es fr id pt',Wild:'de nl',Adrenaline:'nl',Rupture:'fr',
 Corruption:'fr',Affliction:'fr',Void:'id',Assassin:'fr',Tempo:'de nl tr id',Support:'id',Resonance:'id','Artisan — Novice':'fr'};
let names=0;
const askName=(where,text,show=knownText)=>{
 names++;
 const missing=LANGS.filter(language=>[undefined,'',text].includes(show(language,text))&&!SAME[text]?.split(' ').includes(language));
 if(missing.length)problems.push(`${where}: "${text}" stays English in ${missing.join(', ')}`);
};
const {SKILLS_V2_CLASS_NAMES,skillsV2PreviewFor}=src('content/skills-v2-preview.ts'),asked2=new Set();
for(const classId of Object.keys(SKILLS_V2_CLASS_NAMES))(function walk(value){
 if(value&&typeof value==='object'){for(const row of Object.values(value))walk(row);return;}
 // Class names stay English everywhere.
 if(typeof value!=='string'||!value||asked2.has(value)||Object.values(SKILLS_V2_CLASS_NAMES).includes(value))return;
 asked2.add(value);askName('skill catalogue '+classId,value);
})(skillsV2PreviewFor(classId));
for(const row of src('core/adventurers-journal-v42.ts').JOURNAL_ACHIEVEMENTS_V42)askName('achievement title',row.title);
const {gemGradeText,gemTitleText}=src('i18n/gem-grade-text.ts'),{GEM_GRADE_LABEL_V2}=src('content/gems-v2.ts');
for(const [grade,label] of Object.entries(GEM_GRADE_LABEL_V2)){
 askName('gem grade',label,language=>gemGradeText(language,Number(grade)));
 askName('gem title',label+' Might Gem',language=>gemTitleText(language,Number(grade),'Might'));
}
const {setFocusText}=src('i18n/set-focus-text.ts');
for(const set of src('content/equipment-sets.ts').EQUIPMENT_SETS)askName('set focus',set.buildFocus,language=>{const shown=setFocusText(language,set.buildFocus);return shown===setFocusText('en',set.buildFocus)?undefined:shown;});
const {companionCombatAbilityName,companionCombatBondName}=src('i18n/companion-combat-names-de.ts');
for(const companion of src('content/combat-companions.ts').COMBAT_COMPANIONS){
 askName('companion',companion.name);
 askName('companion ability',companion.activeAbility.name,language=>companionCombatAbilityName(language,companion.id,companion.activeAbility.name));
 askName('companion bond',companion.bondTrait.name,language=>companionCombatBondName(language,companion.id,companion.bondTrait.name));
}
const {COMPANION_WEEKLY_CHALLENGES}=require('../../../backend/src/server/companions/content.ts');
for(const challenge of COMPANION_WEEKLY_CHALLENGES)askName('companion challenge',challenge.name);
// The lines of a stat gem: every part has its own number and its own name, in the order of the language.
const {nativeGemStatDisplayV2}=src('content/gems-v2.ts');
for(const family of ['stat2_might','stat2_vitality','stat2_fortitude','stat2_ferocity','stat2_sharpness','stat2_swift','stat2_potent']){
 for(const row of nativeGemStatDisplayV2(family,2))askName('gem stat',row.label);
 const lines=nativeGemStatDisplayV2(family,2).map((row,index)=>`+${index+1}% ${row.label}`);
 for(const language of LANGS)if(lines.length>1){
  const shown=(knownText(language,lines.join(' · '))??'').split(' · ');
  if(shown.length!==lines.length||shown.some((part,index)=>!part.includes(String(index+1))||part!==knownText(language,lines[index])))problems.push(`gem stat line "${lines.join(' · ')}" is mixed up in ${language}: ${shown.join(' · ')}`);
 }
}
// A small word is a label, never the explanation of the skill with the same id.
const {socialLabel}=src('i18n/social.ts');
for(const word of ['combat','skilling','mixed','tank','damage','support'])for(const language of LANGS)if(socialLabel(language,word).length>25)problems.push(`social label "${word}" is a sentence in ${language}: ${socialLabel(language,word)}`);
assert.deepEqual(problems,[],'texts of data tables without a whole translation');
assert.ok(asked>1200&&tables.size>90,`the tables were read: ${asked} texts of ${tables.size} tables`);
assert.ok(names>700,`the names were read: ${names}`);
console.log(`PASS: ${asked} texts of ${tables.size} data tables and ${names} names are translated in ${LANGS.length} languages`);
