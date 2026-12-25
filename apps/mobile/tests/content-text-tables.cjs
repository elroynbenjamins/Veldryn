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
assert.deepEqual(problems,[],'texts of data tables without a whole translation');
assert.ok(asked>1200&&tables.size>90,`the tables were read: ${asked} texts of ${tables.size} tables`);
console.log(`PASS: ${asked} texts of ${tables.size} data tables are translated in ${LANGS.length} languages`);
