import {localizedNumeral,type RowReader} from './gap-patterns';
import type {Language} from './languages';

/** Sentences the game or server composes from names and numbers. Each is one gap row, keyed by the template itself;
 * captured names go through the caller's translator, captured numbers get the separators of the language. */
export const CODEX_TEMPLATES=[
 '{source} in {region} · {count}/action.','{source} in {region} · {percent}% drop · {count} on hit.','{name} · makes {count} per craft · {skill} Lv {level}.','{name} · {percent}% boss reward chance.',
 '{name} is a rare secondary find from Herbalism in {region}. Careful Harvest improves the chance.','Rare {name} from Mining at {source} in {region} · {percent}% base chance per completed action.',
 'Dismantle spare refined gems in Inventory → Gem Pouch to obtain Gem Dust ({amounts} Dust per gem). Socketed gems cannot be dismantled.',
 'Requires Level {level}.','Requires {skill} {level}.','Travel to {region} first.','Find {name} first.','Only {class} characters can use this recipe.','{name} (rotation-dependent).','{name} (chance-based).',
] as const;
export const CODEX_USE_TEMPLATES=['{name} ascensions','{name} Ascension {level}','{name} Mastery','{name} upgrade'] as const;
export const GUILD_TEMPLATES=[
 'Reach Level {level} to join or create a Guild.','Reach Level {level} to join this Guild.','Your account meets the Level {level} requirement.',
 'Highest character: Level {level} · {count} level to go before you can join this Guild.','Highest character: Level {level} · {count} levels to go before you can join this Guild.',
 'Highest character: Level {level} · {count} level to go before you can join or create a Guild.','Highest character: Level {level} · {count} levels to go before you can join or create a Guild.',
 'This Guild requires a Level {level} character.','Reach Level {level} on a character before joining or creating a Guild.','{tag} is available','Use at least {count} characters.','Use no more than {count} characters.',
] as const;
export const SHOP_TEMPLATES=['+{percent}% combat xp · {hours}h','+{percent}% skill xp · {hours}h','+{percent}% gathering speed · {hours}h','{count} × {item} · Shared Bank','Clear a {region} dungeon first.'] as const;
/** Reasons an action was refused. Thrown by the shared game core, so both the app and the game server send them. */
export const ERROR_TEMPLATES=[
 '{region} is still in development','Action queue is full ({count}/{capacity}).','Complete {source} before scouting {region}','Contribute at least {count} event currency to qualify for community rewards.','Craft {item} first',
 'Equipment copy limit reached ({count}/{limit}); enable Keep Best {limit} or manage copies','Equipment crafting backlog is full ({count}/{limit})','Forge backlog is full ({count}/{limit})',
 'Missing {item} in Inventory, Bank or Equipment Pouch','Missing regional material: {item}.','Missing Sanctuary material: {item}.','Need {count} more {item} from gathering, combat or another external source','Need {count} gold','Need {count} {item}',
 'No {item} available. Brew one in Alchemy.','Reach Bond {level} first.','Reach Exploration level {level} to scout this route','Reach character level {level} to explore this route','Reach level {level} to purchase this offer.',
 'Requires {count} Gold','Requires {count} gold','Requires character level {level}','Requires Level {level}','Requires level {level}','Requires {skill} level {level}','Requires {item}',
 'Travel to {region} before gathering {source}','Travel to {region} before fighting {monster}','Travel to {region} before exploring','{item} is not valid for this loadout.','Cannot craft prerequisite {item}: {reason}',
 'Defeat the Fallen Knight before travelling to {region}',
] as const;
/** Status lines and lock reasons the game core composes, shown through contentText. */
export const COMPOSED_TEMPLATES=[
 // The goal of a queued activity.
 '{count} min',
 'A permanent {name} Party Sigil collectible.',
 'Continue: {name}','{name} is your strongest unlocked target in {region}.','{name} is found in {region}.','{name} in {region} · Level {level}.',
 'Harvest {name}','Mine {name}','Work {name}','Defeat {name}','Visit {region}','View {name}',
 'Mastery grows by repeating {name} in {region}.','Mastery grows by crafting {name}.','Review {name} requirements and progression.','Review {skill} progression.',
 '{name} in {region} is your highest unlocked {skill} node.','{name} in {region} is the next authored {skill} training route.','Reach {skill} level {level} to unlock {name}.','Continue combat in {region} with {name}.',
 '{name} is currently craftable and gives {count} base {skill} XP.','{name} is your strongest unlocked training recipe; open it to resolve its missing requirements.',
 '{name} · character level {level}. Collect hunt rewards on Home to update kill objectives.','{name} · {skill} level {level}. Item objectives count carried Inventory items, not Bank storage.',
 'Produces {count}× {item} · {gold} Gold · {duration}','Produces {count}× {item} · {gold} Gold','Resolve {count}× {item}',
 'Working Toward complete · {item} crafted.','Preparation advanced · Next blocked: {name} · {reason}.','Preparation advanced · Next blocked: {name}.','Preparation advanced · Next: {name}.',
 'Preparation blocked · {name} · {reason}.','Preparation blocked · {name}.','Preparation resumed · Next: {name}.','Preparation changed · Next: {name}.',
 '{sentence} {item} used (one tonic per attempt).','{name} incoming','{name} misses.','{name} Reflection','{name} lifesteal','{name} Bond',
 'Repeat {name} to build action mastery.','Repeat {name} to build recipe mastery.','New {skill} activity','Level {level} + {skill} {count}','blueprint: {item}','Needs {skill} {level}','Unlock: {name}',
 'After refining: {sentence} Possible socket strength: {range}.','{sentence} Possible socket strength: {range}.','Possible socket strength: {range}.','After refining: {value} when socketed.','{value} when socketed','After refining: {value}','{sentence} Socketing is unavailable until combat integration is enabled.',
 '{rarity} {period} quest','{name} is ready here. Each gathering action counts once you collect its rewards.','Character level {level} is reached by collecting combat rewards on Home — you are in {region} now.','Map {name} in Exploration and collect the report.',
 '{name} crafted {item} ({rarity}, Q{count}/100)','Collect {item}','Go to {skill}','Deposited {count}× {item} to Gem Pouch.','Sold {item} · +{gold} Gold.','Salvaged {item} · +{count} {material}.','Salvaged {item}.','{name} discovery','{name} Heroine','{name} Hero','{name} Collection','{name} Set',
 'Oathglass Bounty: {name}','Trouble in {region}','{region} Relief Cache','Combat and gathering in {region} advance this Regional Problem.',
 'Refine with Enchanting to create a {gem}.','{name} gathering equipment from World Boss chests. No combat stats.','Equipment 2.0 crafting material from {region}.',
 'Master blueprint. Crafting any {name} piece learns all {count} pieces for your account and uses this copy.',
 'Guild Level {level}+ · three-minute attempts.','Guild Level {level} required · current {count}.','Guild Level {level}+','{name} Festival Blessing','+{percent}% {currency} currency from skilling.','+{percent}% {currency} currency from bosses.','+{percent}% {currency} currency from {source}.','{name} Signature','{name} reinforces its event identity.','Ascension {tier}',
 'Mastered · {name} reached R50 · +{count} more','Mastered · {name} reached R50','{name} mastery advanced to R{level} · +{count} more','{name} mastery advanced to R{level}',
 'Defeat {name} in the story first.','Discover {name} in {region} first.','Craft {item} first.','Use Latin letters, single spaces, apostrophes, or hyphens for {name}.',
 'TRAINING COMPLETE · {name} reached Level {level}.','ASCENSION COMPLETE · {name} reached Tier {level}. Level cap {limit} is now available.','PRESTIGE MASTERY COMPLETE · {name} reached its final mastery milestone.',
 'BOND REWARD CLAIMED · {name} · Bond {level} · {reward}.','{name} joined your permanent roster.','TECHNIQUE READY · {name}\'s signature technique is active.',
 '{tiers} crafting material','Complete {source} first.',
 '{name}\'s guild-forged technique.',
 'Type "{name}" to confirm.',
 'Your account already has a {role} character. Choose a different role.',
 'Assigned {name} loadout is {reason}. Review its saved equipment before starting.',
 'Complete {name} before queuing {target}.',
 'Level {level} → {limit}',
 '{skill} is already level 100. Choose a duration or resource goal.',
 '{skill} is already level {level}. Choose level {limit} or higher.',
 'Missing {count} {item}.',
 'Risk {level}',
 '{count} event currency collected.',
 '{count} event currency ready to collect.',
 '{count}m left',
 '+{percent}% combat power against bosses',
 '-{percent}% incoming combat damage',
 'Herbalism method set to {name}',
 'Refined {item}',
 'Combined {item}',
 'Gem merge failed: {item}',
 'Check your equipment copies. {reason}',
 '{count} still waiting. {reason}',
 '{count} finished forge job is still waiting. {reason}',
 '{count} finished forge jobs are still waiting. {reason}',
 '{count} gem claim ({limit} failed merge)',
 '{count} gem claims ({limit} failed merge)',
 '{count} gem claim ({limit} failed merges)',
 '{count} gem claims ({limit} failed merges)',
 'Materials returned: {items}',
 '{count} prerequisite batch crafted',
 '{count} prerequisite batches crafted',
 '{count} gem combinations queued',
 '{count} gem refinements queued',
 '{name} activated or queued account-wide.',
 'Cannot travel to {region} yet',
 '{range} less incoming combat damage',
 'Recipe loop detected at {item}.',
 'needs {count}× {item}',
 'Run for {count}× {item}',
 'Acquire {count}× {item}',
 'Starts {time}',
 '{name} Frame',
 '{name} icon',
 '{count} per claim.',
 'This save cannot be imported: {reason}',
 'Reach {skill} level {level}. Current level: {count}.',
 'Reach Level {level} to fight {name}.',
 'Explore {region} to unlock {name}.',
 'Achievement unlocked: {name}',
 'Title unlocked: {name}',
 'You have {count} dungeon charge and {limit} weekly enhanced reward available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 'You have {count} dungeon charge and {limit} weekly enhanced rewards available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 'You have {count} dungeon charges and {limit} weekly enhanced reward available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 'You have {count} dungeon charges and {limit} weekly enhanced rewards available. The weekly enhanced-reward limit resets Monday at 00:00 UTC.',
 'Reach {name} Mastery {level} or earn S grade on {count} {region} scouting assignments',
 'Equipment requires manual review: {value}',
 'Reach Level {level} to travel to {region}',
 'Complete {source} scouting to discover the route to {region}',
 'Unlock {name} before queuing it.',
 'Unlock {name} before continuing.',
] as const;
/** "Open {name}" is a button. "Open Skills and choose Exploration to see available zones." is a sentence that only starts the same way. */
export const verbAroundSentence=(template:string,english:string):boolean=>/^[A-Z][a-z]+ \{\w+\}$/.test(template)&&/ .+[.!?]$/.test(english);
const fixedText=(template:string)=>template.replace(/\{[a-z]+\}/g,'');
/** Every list, the most specific sentence first: "Craft {item} first." before "Craft {item}". */
export const SENTENCE_TEMPLATES:readonly string[]=[...new Set([...COMPOSED_TEMPLATES,...ERROR_TEMPLATES,...CODEX_TEMPLATES,...CODEX_USE_TEMPLATES,...GUILD_TEMPLATES,...SHOP_TEMPLATES])].sort((a,b)=>fixedText(b).length-fixedText(a).length);
/** Sentences that go on after the name. They are asked before the word patterns of a catalog, which would translate
 * only the beginning: "Travel to {region} first." must not become a translated "Travel to {region}" plus " first.".
 * One-word labels such as "{name} Mastery" stay out, because a screen may have a better row for "Prestige Mastery". */
export const WHOLE_SENTENCES:readonly string[]=SENTENCE_TEMPLATES.filter(template=>{
 const words=(fixedText(template).match(/\p{L}{2,}/gu)??[]).length;
 return words>2||template.startsWith('Guild Level {level}+ · ')||template.startsWith('+{percent}% {currency} currency from ')||/\}[^{]*\p{L}{3,}[^{]*$/u.test(template)&&(words>1||/[.!?]$/.test(template));
});
const NUMBERS=new Set(['count','capacity','limit','level','percent','hours','gold']);
/** Kept exactly as written: tags and coded amounts. */
const VERBATIM=new Set(['tag','amounts','tiers','tier','duration','range']);
type Compiled={template:string;names:readonly string[];pattern:RegExp};
const compile=(template:string):Compiled=>{
 const names:string[]=[];
 const pattern=template.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\{([a-z]+)\}/g,(_,name:string)=>{
  const seen=names.indexOf(name);names.push(name);
  return seen>=0?'\\'+(seen+1):NUMBERS.has(name)?'(\\d(?:[\\d,.–]*\\d)?|\\?)':name==='tag'?'([A-Z]{3})':name==='sentence'?'(.+[.!])':'(.+?)';
 });
 return {template,names:names.filter((name,index)=>names.indexOf(name)===index),pattern:new RegExp('^'+pattern+'$')};
};
const compiled=new Map<readonly string[],readonly Compiled[]>();
const patternsOf=(templates:readonly string[])=>{let rows=compiled.get(templates);if(!rows)compiled.set(templates,rows=templates.map(compile));return rows;};

/** The first template that fits, whether or not it is translated yet. */
export function matchTemplate(templates:readonly string[],english:string):{template:string;values:Readonly<Record<string,string>>}|undefined{
 for(const {template,names,pattern} of patternsOf(templates)){
  const match=pattern.exec(english);
  if(match)return {template,values:Object.fromEntries(names.map((name,index)=>[name,match[index+1]]))};
 }
 return undefined;
}
/** Fills the row of the first template that fits; undefined when none fits or its row is missing. */
export function applyTemplate(language:Language,templates:readonly string[],english:string,row:RowReader,translateName:(name:string)=>string):string|undefined{
 const match=language==='en'?undefined:matchTemplate(templates,english),text=match?row(match.template):undefined;
 if(!match||text===undefined)return undefined;
 let whole=true;
 const filled=text.replace(/\{([a-z]+)\}/g,(placeholder,name:string)=>{
  const value=match.values[name];
  if(value===undefined)return placeholder;
  if(NUMBERS.has(name))return localizedNumeral(language,value);
  const translated=VERBATIM.has(name)?value:translateName(value);
  // "Defeat 5 enemies in any region." is a sentence of its own, not "Defeat {name}" around a name.
  if(translated===value&&!VERBATIM.has(name)&&!/^[\p{Lu}“‘]/u.test(value)&&name!=='value')whole=false;
  return translated;
 });
 return whole?filled:undefined;
}
/** The names a composed text needs besides its template row; the coverage check asks for them one by one. */
export function templateNames(templates:readonly string[],english:string):{template:string;names:readonly string[]}|undefined{
 const match=matchTemplate(templates,english);
 return match&&{template:match.template,names:Object.entries(match.values).filter(([name])=>!NUMBERS.has(name)&&!VERBATIM.has(name)).map(([,value])=>value)};
}
