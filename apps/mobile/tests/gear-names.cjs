// Gear names are composed from two halves, "<theme> <item type>", in src/i18n/gear-names/<language>.ts.
// Part 1 checks the wiring with example rows. Part 2 checks the tables themselves: it fails until every type and
// every theme has a row in all nine languages, and lists what is missing.
const assert=require('node:assert/strict');
const {LANGS,src}=require('../../../tools/lib/app-source.cjs');
const {GEAR_NAME_TABLES,GEAR_TYPES,gearName,splitGearName}=src('i18n/gear-names.ts');
const {contentText,knownText}=src('i18n/content-text.ts'),{gapRow}=src('i18n/gap-fill.ts');
const {localizedItemName}=src('i18n/starter-item-names.ts'),{ITEMS}=src('content/items.ts');
const {matchesName}=src('i18n/name-search.ts'),{visibleStacks}=src('core/inventory-view.ts');
const gear=ITEMS.filter(item=>item.type==='gear');

/** Two English names of one slot that may share their localized name, each with its reason. */
const SAME_NAME=[];

// ── 1. splitting and wiring ──
assert.deepEqual(splitGearName('Last Gate Tower Shield'),{theme:'Last Gate',type:'Tower Shield'},'the longest known type wins');
assert.deepEqual(splitGearName('Last Gate tower shield'),{theme:'Last Gate',type:'Tower Shield'},'the type is found whatever its capitals');
assert.equal(splitGearName('Ring'),undefined,'a type alone is no gear name');
assert.equal(splitGearName('Moss Rat'),undefined);
assert.equal(new Set(GEAR_TYPES.map(type=>type.toLowerCase())).size,GEAR_TYPES.length,'no type is listed twice');

const item=gear.find(row=>splitGearName(row.name)?.theme==='Last Gate'&&splitGearName(row.name).type==='Tower Shield')??gear.find(row=>splitGearName(row.name)?.theme==='Last Gate');
assert.ok(item,'the example theme exists');
const half=splitGearName(item.name),EXAMPLES={de:['{type} des Letzten Tores','Turmschild'],tr:['Son Kapı {type}','Kule Kalkanı']},added=[];
const lend=(table,key,text)=>{if(!(key in table)){table[key]=text;added.push(()=>delete table[key]);}};
for(const [language,[theme,type]] of Object.entries(EXAMPLES)){
 const {THEMES,TYPES,FULL}=GEAR_NAME_TABLES[language];
 // A theme without its type, and a type without its theme, leave the whole name in English.
 lend(THEMES,'Zed Harbour','{type} aus Zed');
 assert.equal(gearName(language,'Zed Harbour Zedblade'),undefined,'an unknown type is no gear name');
 lend(TYPES,half.type,type);
 assert.equal(gearName(language,'Zed Nowhere '+half.type),undefined,'a missing theme leaves the name in English, never a mixture');
 assert.equal(contentText(language,'Zed Nowhere '+half.type),'Zed Nowhere '+half.type);
 lend(THEMES,half.theme,theme);
 const expected=FULL[item.name]??THEMES[half.theme].replace('{type}',TYPES[half.type]);
 assert.equal(localizedItemName(language,item.id),expected,'the item name by id');
 assert.equal(contentText(language,item.name),expected,'the item name by its English text');
 const sentence=contentText(language,'Craft {name}');
 if(sentence!=='Craft {name}')assert.equal(contentText(language,'Craft '+item.name),sentence.replace('{name}',expected),'a composed sentence carries the translated name');
 assert.ok(matchesName(language,item.name,expected.slice(0,6)),'search finds the shown name');
 assert.ok(matchesName(language,item.name,'last gate'),'search still finds the English name');
 const stacks=[{itemId:item.id,quantity:1}],shown=id=>localizedItemName(language,id);
 if(visibleStacks(stacks,'','all','name').length)for(const query of [expected.toLowerCase(),item.name])assert.equal(visibleStacks(stacks,query,'all','name',[],[],shown).length,1,`the Inventory finds ${query}`);
}
// A combat line translates the enemy's name, never a player's, even when a player is called like a monster.
const {localizedDungeonPlaybackCue}=src('i18n/dungeon-dynamic-ui.ts'),knight=contentText('de','Fallen Knight');
assert.notEqual(knight,'Fallen Knight');
const cue={type:'action',atMs:0,actorName:'Fallen Knight',actorId:'enemy',targetName:'Fallen Knight',targetId:'player',abilityName:'Basic Attack'};
const line=localizedDungeonPlaybackCue('de',cue,id=>id==='enemy');
assert.ok(line.includes(knight)&&line.includes('Fallen Knight'),line);
assert.equal(contentText('en',item.name),item.name);
assert.equal(gearName('en',item.name),undefined);
added.forEach(remove=>remove());

// ── 2. every gear name in every language ──
const failures=[],missing=new Map();
const note=(language,table,key)=>{const id=language+' '+table;missing.set(id,(missing.get(id)??new Set()).add(key));};
const rowOf=new Map(gear.map(row=>[row.name,row]));
const names=new Map();for(const row of gear)names.set(row.name,(names.get(row.name)??new Set()).add(row.slot));
const wordIn=(text,word)=>new RegExp('(?<![\\p{L}\\p{N}])'+word.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','u').test(text);
for(const language of LANGS){
 const {TYPES,THEMES,FULL}=GEAR_NAME_TABLES[language],bySlot=new Map();
 for(const [name,slots] of names){
  const own=gapRow(language,name),split=splitGearName(name);
  let expected=FULL[name];
  if(expected===undefined&&split){
   if(TYPES[split.type]!==undefined&&THEMES[split.theme]!==undefined)expected=THEMES[split.theme].replace('{type}',()=>TYPES[split.type]);
   else if(own===undefined&&localizedItemName(language,rowOf.get(name).id)===name){
    if(TYPES[split.type]===undefined)note(language,'TYPES',split.type);
    if(THEMES[split.theme]===undefined)note(language,'THEMES',split.theme);
    continue;
   }
  }
  else if(expected===undefined&&own===undefined&&knownText(language,name)===undefined){note(language,'FULL',name);continue;}
  const shown=localizedItemName(language,rowOf.get(name).id);
  if(own===undefined&&expected!==undefined&&gearName(language,name)===shown&&shown!==expected)failures.push(`${language}: ${name} is shown as ${shown}, not as ${expected}`);
  if(split&&shown!==name&&gearName(language,name)===shown){
   if(TYPES[split.type]!==undefined&&TYPES[split.type]!==split.type&&!THEMES[split.theme]?.includes(split.type)&&wordIn(shown,split.type)&&!TYPES[split.type].includes(split.type))failures.push(`${language}: ${shown} mixes the English type ${split.type} with a translated theme`);
   if(/\s/.test(split.theme)&&!THEMES[split.theme]?.includes(split.theme)&&wordIn(shown,split.theme))failures.push(`${language}: ${shown} mixes the English theme ${split.theme} with a translated type`);
  }
  for(const slot of slots){const key=slot+'\0'+shown;bySlot.set(key,[...(bySlot.get(key)??[]),name]);}
 }
 for(const [key,english] of bySlot){
  const [slot,shown]=key.split('\0');
  if(english.length>1&&!SAME_NAME.some(row=>row.languages.includes(language)&&english.every(name=>row.names.includes(name))))failures.push(`${language}: ${english.join(' and ')} (${slot}) are both called ${shown}`);
 }
}
for(const [id,keys] of missing)failures.push(`${id}: ${keys.size} rows missing, for example ${[...keys].slice(0,4).join(', ')}`);
if(failures.length){console.error(`gear-names: ${names.size} gear names, ${failures.length} problems\n`+failures.slice(0,60).join('\n')+(failures.length>60?`\n… and ${failures.length-60} more`:''));process.exit(1);}
console.log(`gear-names passed: ${names.size} gear names in ${LANGS.length} languages`);
