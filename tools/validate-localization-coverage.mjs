// Every text a player can see must have a translation in all ten languages.
// The check asks the app's own lookup functions, so it accepts exactly what the app would show.
//   node tools/validate-localization-coverage.mjs                 fails with the rows to add
//   node tools/validate-localization-coverage.mjs --todo <dir>    also writes work lists: todo-<language>.json (texts), gear-<language>.json (halves of
//                                                                 gear names) and sentences-<language>.json (translations with an English name in them)
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {ALLOWED_TEXTS,CONTENT_FIELDS_NOT_SHOWN,KEPT_GEAR_THEMES,MODULES_NOT_SHOWN,contentNames,keptEnglishNames} from './localization-coverage-allowlist.mjs';

const require=createRequire(import.meta.url),{LANGS,SRC,app,inRepo,options,react,root,shown,sourceOf,src,ts}=require('./lib/app-source.cjs');
const todoDir=process.argv.includes('--todo')?path.resolve(process.argv[process.argv.indexOf('--todo')+1]):undefined;

const {knownText}=src('i18n/content-text.ts'),{numeralTemplate,patternRowKeys}=src('i18n/gap-patterns.ts'),{composedText,joinedParts}=src('i18n/gap-fill.ts');
const templates=src('i18n/content-templates.ts'),{GAME_ERROR_CODES,playerSentence}=src('i18n/game-error-text.ts');
const SENTENCES=templates.SENTENCE_TEMPLATES;
const problems=[];
const relative=file=>path.relative(root,file);
/** Every translated text of the repository with its English original where the file has it, for section 10. */
const translations=[];

// ── 1. the rows themselves: no empty text, the same placeholders as the English key ──
const placeholders=text=>[...new Set(text.match(/\{[a-zA-Z]\w*\}/g)??[])].sort().join(' ');
const rows={};
/** Chinese has its whole pack in src/i18n/zh instead of the first two gap files. */
const PACK_FILES=fs.readdirSync(path.join(SRC,'i18n/zh')).filter(file=>/^rows-\d+\.ts$/.test(file)).map(file=>'i18n/zh/'+file);
for(const language of LANGS){
 rows[language]={};
 for(const from of [...(language==='zh'?PACK_FILES:['','-2'].map(suffix=>`i18n/gap-rows/${language}${suffix}.ts`)),`i18n/gap-rows/${language}-names.ts`])for(const table of Object.values(src(from)))for(const [english,text] of Object.entries(table)){
  const file='apps/mobile/src/'+from;
  if(typeof text!=='string'||!text.trim())problems.push(`${file}: the row ${quote(english)} is empty.`);
  else if(placeholders(text)!==placeholders(english))problems.push(`${file}: the row ${quote(english)} must use exactly ${placeholders(english)||'no placeholders'}, but the ${language} text has ${placeholders(text)||'none'}.`);
  if(english in rows[language])problems.push(`${file}: the row ${quote(english)} exists twice for ${language}; keep one.`);
  rows[language][english]=text;
  if(typeof text==='string')translations.push({language,file,key:english,english,text});
 }
}
function quote(text){return "'"+text.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\n/g,'\\n')+"'";}

// ── 2. texts a catalog deliberately keeps in English count as translated ──
const kept=new Set(),keep=(language,english)=>kept.add(language+'\0'+english);
/** The languages with a cell in every nine-column table; Chinese is read from its pack. */
const COLUMNS=LANGS.filter(language=>language!=='zh');
const ORDER={9:[0,COLUMNS],10:[1,COLUMNS],5:[0,LANGS.slice(0,5)],6:[1,LANGS.slice(0,5)],7:[0,LANGS.slice(0,7)],8:[1,LANGS.slice(0,7)],2:[0,['ru','tr']]};
/** Two cells are [Russian, Turkish] under an English key, except in these files: there they are [English, translation]. */
const SOURCE_AND_TRANSLATION=[[/dungeon-shop\.ts$/,'de'],[/companion-combat-names-de\.ts$/,'de'],[/companion-combat-names-ru\.ts$/,'ru']];
const FILE_LANGUAGE=[[/russian|-ru\.ts/,'ru'],[/turkish|-tr\.ts/,'tr'],[/indonesian|-id\.ts/,'id'],[/pt-br|portuguese|-pt\.ts/,'pt'],[/spanish|-es\.ts/,'es'],[/german|-de\.ts/,'de'],[/-nl\.ts/,'nl'],[/-it\.ts/,'it'],[/-fr\.ts/,'fr']];
const bare=node=>{while(node&&(ts.isAsExpression(node)||ts.isParenthesizedExpression(node)||ts.isSatisfiesExpression(node)||ts.isNonNullExpression(node)))node=node.expression;return node;};
const literal=node=>{node=bare(node);return node&&(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))?node.text:undefined;};
const nameOf=node=>node&&(ts.isIdentifier(node)||ts.isStringLiteral(node)||ts.isNumericLiteral(node))?node.text:undefined;
const parse=file=>ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,file.endsWith('x')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
const list=dir=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?list(path.join(dir,entry.name)):/\.tsx?$/.test(entry.name)?[path.join(dir,entry.name)]:[]);
for(const file of list(path.join(SRC,'i18n'))){
 const own=FILE_LANGUAGE.find(([pattern])=>pattern.test(path.basename(file)))?.[1],nested=[],name=path.relative(root,file);
 if(/i18n\/(gap-rows|gear-names|zh)\//.test(file))continue;// read in sections 1 and 9
 const translated=(language,key,english,text)=>translations.push({language,file:name,key,english:/\s/.test(english)||/^\p{Lu}/u.test(english)?english:undefined,text});
 const visit=node=>{
  if(ts.isPropertyAssignment(node)){
   const key=nameOf(node.name),value=bare(node.initializer);
   if(key!==undefined&&ts.isArrayLiteralExpression(value)){
    const cells=value.elements.map(literal),pair=cells.length===2&&SOURCE_AND_TRANSLATION.find(([pattern])=>pattern.test(file)),order=pair?[1,[pair[1]]]:ORDER[cells.length];
    if(order&&cells.every(cell=>cell!==undefined)){const english=order[0]?cells[0]:key;cells.slice(order[0]).forEach((cell,index)=>{if(cell===english)keep(order[1][index],english);translated(order[1][index],key,english,cell);});}
   }
   const text=literal(value);
   if(key!==undefined&&text!==undefined){
    if(own&&text===key)keep(own,key);
    if(own)translated(own,key,key,text);
    const outer=node.parent.parent,outerName=ts.isPropertyAssignment(outer)?nameOf(outer.name):undefined;
    if(outerName==='en'||LANGS.includes(outerName))nested.push([outerName,key,text]);
    if(key==='en'||LANGS.includes(key))nested.push([key,'@'+node.parent.pos,text]);
   }
  }
  ts.forEachChild(node,visit);
 };
 visit(parse(file));
 const english=Object.fromEntries(nested.filter(([language])=>language==='en').map(([,key,text])=>[key,text]));
 for(const [language,key,text] of nested)if(language!=='en'){if((english[key]??key)===text)keep(language,text);translated(language,key,english[key]??key,text);}
}

// ── 3. what counts as a missing translation ──
const names=keptEnglishNames(src),translatedNames=contentNames(src);
/** Gear names are judged by their two halves in section 9, not text by text. */
const gearNames=new Set(translatedNames.filter(row=>row.kinds.includes('gear')).map(row=>row.name));
const ABBREVIATION=/^(XP|HP|ATK|DEF|CP|VIP|LV|Lv|VS|PvE|PvP|PVE|BP|RAW|MAX|OK|AoE|DPS|DR|CC|CD|NPC|AI|FX|UI|ID|UTC|LFG|LFM|Q|T\d+|R\d+|G\d+|I{1,3}|IV|V|VI|h|m|s|x|k|pp)$/;
/** Ids, keys and colours. */
const notText=text=>/^[a-z0-9_:.-]+$|^[a-z]+(?:[A-Z][a-z0-9]*)+$|^#[0-9A-Fa-f]{3,8}$|^[A-Z0-9]+(?:_[A-Z0-9]+)+$/.test(text);
const wordy=text=>(text.replace(/\{[^}]*\}/g,' ').replace(/https?:\S+/g,' ').match(/\p{L}+/gu)??[]).some(word=>word.length>1&&!ABBREVIATION.test(word));
const allowed=text=>!wordy(text)||notText(text)||names.has(text)||names.has(text.trim())||gearNames.has(text.trim())||ALLOWED_TEXTS.has(text.trim())||composedOfNames(text);
/** "Moss Rat · Greenfields": nothing but kept names and numbers. */
function composedOfNames(text){return text.includes(' · ')&&text.split(' · ').every(part=>!wordy(part)||names.has(part)||gearNames.has(part)||ALLOWED_TEXTS.has(part));}
const settled=(language,english)=>english in rows[language]||kept.has(language+'\0'+english);
const missing=new Map(),compositions=[];
/** Party Events, the Player Market and the Class Codex keep their texts in one table of their own, with a cell per language. Their panels hand
 * the lookup on to child components, where this check cannot follow it, so it reads the table instead. */
const OWN_TABLES=[
 {pattern:/party-event|PartyEvent/,rows:src('i18n/party-events.ts').PARTY_EVENT_TRANSLATIONS},
 {pattern:/\/screens\/Market\w*\.tsx/,rows:src('i18n/market-text.ts').MARKET_TEXT_ROWS},
 {pattern:/ClassCodexScreen\.tsx/,rows:src('i18n/class-codex.ts').CLASS_CODEX_ROWS},
];
const inOwnTable=(english,where)=>OWN_TABLES.some(({pattern,rows:table})=>pattern.test(where)&&Object.prototype.hasOwnProperty.call(table,english)&&table[english].length===COLUMNS.length&&table[english].every(text=>text.trim()));
function report(english,languages,where){
 if(inOwnTable(english,where))languages=languages.filter(language=>!COLUMNS.includes(language));
 if(!languages.length)return;
 const row=missing.get(english)??{languages:new Set(),where:new Set()};
 languages.forEach(language=>row.languages.add(language));row.where.add(where);missing.set(english,row);
}
/** A short template such as "Work {name}" fits half of all labels, so it only counts around a name that stays English. */
const sentenceOf=english=>{const match=templates.templateNames(SENTENCES,english);return match&&(!match.names.length||match.names.every(name=>names.has(name))||match.template.replace(/\{[a-z]+\}/g,'').trim().length>11)?match:undefined;};
/** English function words. One of them left in a translation means that a pattern such as "Open {name}" caught a whole
 * sentence and translated only its first word: "Open Requests to review applications" became "Ouvrir Requests to review…". */
const ENGLISH_WORDS=/(?<![\p{Script=Latin}'’-])(?:the|and|for|with|your|you|this|that|from|of|are|they|their|when|while|cannot|before|after|will|every|to|by|is|not|only|required|next|my)(?![\p{Script=Latin}'’-])/gu;
/** Words of the list that are also words of the language. */
const SAME_WORD={nl:['of','is'],tr:['not']};
/** Titles and event names that stay English inside a sentence. Quest names do not: the Journal shows them translated. */
const KEPT_IN_SENTENCES=['the Veilbreaker'];
const mixed=new Map();
function rejectMixed(language,english,text,where){
 if(!text||text===english)return;
 let rest=text.replace(/\{[^}]*\}/g,' ');for(const name of KEPT_IN_SENTENCES)if(rest.includes(name))rest=rest.split(name).join(' ');
 const words=rest.match(ENGLISH_WORDS)?.filter(word=>!SAME_WORD[language]?.includes(word)&&new RegExp('\\b'+word+'\\b').test(english));
 // "+2% к DoT damage per rank.": a number pattern caught a sentence and left its English standing.
 if(!words?.length&&language!=='id'){
  const run=(rest.match(/(?<![\p{L}'’-])[a-z]{3,}(?: [a-z]{3,})+(?![\p{L}'’-])/gu)??[]).find(run=>new RegExp('\\b'+run+'\\b').test(english)&&(language!=='nl'||run.split(' ').length>2)&&!/^(?:per account|per batch|buff tonic)$/.test(run)&&![...names].some(name=>name.toLowerCase().includes(run)));
  if(run){const row=mixed.get(english)??{where,texts:new Map()};row.texts.set(language,text);mixed.set(english,row);return;}
 }
 if(!words?.length||[...names].some(name=>name.length>4&&words.some(word=>name.includes(word))&&text.includes(name)))return;
 const row=mixed.get(english)??{where,texts:new Map()};row.texts.set(language,text);mixed.set(english,row);
}
const known=new Map();
/** The rows still needed before the languages show this text without English words: the text itself, or the parts it is composed of. */
function gaps(english,depth=0){
 let result=known.get(english);
 if(result)return result;
 known.set(english,result=[]);
 if(allowed(english)||depth>4)return result;
 const joined=joinedParts(english),lines=joined&&(joined.length>1||/×/.test(english)||(knownText('ru',joined[0])??knownText('de',joined[0]))!==undefined)?joined:undefined,sentence=sentenceOf(english),rowKeys=patternRowKeys(english);
 for(const language of LANGS){
  if(settled(language,english))continue;
  const text=knownText(language,english),composed=composedText(language,english);
  if(text!==undefined&&text!==english&&text!==composed&&!(sentence&&templates.WHOLE_SENTENCES.includes(sentence.template)))continue;
  const parts=sentence?[sentence.template,...sentence.names]:rowKeys.length||composed===undefined&&!lines?undefined:lines;
  if(parts&&parts.length)for(const part of parts){
   if(part===english){result.push([english,language]);continue;}
   const capital=/^[a-z]/.test(part)?part.charAt(0).toUpperCase()+part.slice(1):part;
   if(part===sentence?.template){if(!settled(language,part))result.push([part,language]);}
   else if(capital===part||(knownText(language,part)??part)===part)for(const [row,missingIn] of gaps(capital,depth+1))if(missingIn===language)result.push([row,language]);
  }
  else if(text===undefined||text===english)result.push([english,language]);
 }
 return result;
}
/** Judges what a screen really shows: English is a gap, and a composed text is only as complete as its parts. */
function verdict(english,shown,where,done=()=>false){
 for(const language of LANGS)rejectMixed(language,english,shown(language),where);
 const open=LANGS.filter(language=>!settled(language,english)&&!done(language)),byRow=new Map();
 for(const language of open){
  const text=shown(language)??english;
  if(text!==english&&text!==composedText(language,english))continue;
  const rows=gaps(english).filter(([,missingIn])=>missingIn===language).map(([row])=>row);
  for(const row of rows.length?rows:text===english?[english]:[])byRow.set(row,[...(byRow.get(row)??[]),language]);
 }
 for(const [row,languages] of byRow)report(row,languages,where);
}
const check=(english,where)=>{const own=inOwnTable(english,where);if(!own&&!allowed(english))for(const language of LANGS)rejectMixed(language,english,knownText(language,english),where);const byRow=new Map();for(const [row,language] of gaps(english))byRow.set(row,[...(byRow.get(row)??[]),language]);for(const [row,languages] of byRow)report(row,own?languages.filter(language=>!COLUMNS.includes(language)):languages,where);};

// ── 4. the modules a release build can reach ──
const reached=new Set();
(function reach(file){
 if(reached.has(file)||!inRepo(file)||!/\.tsx?$/.test(file)||MODULES_NOT_SHOWN.some(({pattern})=>pattern.test(relative(file))))return;
 reached.add(file);
 for(const match of fs.readFileSync(file,'utf8').matchAll(/^(?:import|export)(?!\s+type\b)[^;]*?from\s*['"](\.[^'"]+)['"]|(?:import|require)\(\s*['"](\.[^'"]+)['"]\s*\)|^import\s*['"](\.[^'"]+)['"]/gm)){
  const target=sourceOf(match[1]??match[2]??match[3],file);if(target)reach(target);
 }
})(path.join(app,'App.tsx'));
const isUi=file=>file===path.join(app,'App.tsx')||/src\/(screens|components)\//.test(file),isI18n=file=>file.includes('/src/i18n/');

// ── 5. screens and components: literals must go through a lookup, and that lookup must know them ──
const TEXT_PROPS=/^(title|label|message|description|placeholder|accessibilityLabel|accessibilityHint|accessibilityRoleDescription|emptyText|confirmLabel|cancelLabel|eyebrow|helper|note|subtitle|summary|detail|body|text|hint|caption|kicker|heading|actionLabel|backLabel|badge|emptyTitle|emptyMessage|trailingLabel|backdropLabel|suffix|prefix|unit|reason|error|notice|copy|empty|loadingLabel|closeLabel|intro|cta|lockedReason|requirement|progressLabel|valueLabel|stateLabel)$/;
const CONTENT_FIELD=/^(name|title|label|description|summary|tagline|detail|effect|benefit|story|objective|lore|subtitle|hint|note|reason|requirement|unlock|unlockHint|source|theme|capstone|capstoneDescription|secondaryDescription|resonance2|resonance3|buildFocus|shortName|currencyName|prestigeCurrencyName|outputName|passive|buff|message|button|sourceTitle|stateLabel|body|copy|text|blurb|flavor|perks|highlights)$/;
const ICONS=/^(UiIcon|ThemedIcon|LineworkIcon|ThemedNavigationIcon|StatIcon|SkillIconV2|CombatGlyph)$/;
const ALERTS=/^(showAlert|gameAlert\.alert|Alert\.alert)$/,SETTERS=/^set\w*(Notice|Error|Message|Feedback|Hint|Warning|Toast)$/;
const TRANSLATOR=/^(t|tr|gt|gl|at|st|pt|ct|it|tx|w|copy|translate|\w*Text|\w*T)$/;
const PLUMBING=/^(toUpperCase|toLowerCase|toLocaleUpperCase|toLocaleLowerCase|trim|replace|replaceAll|slice|join|filter|concat)$/;
/** A helper that is async fails later than the call. */
process.on('unhandledRejection',()=>{});
/** Helpers run without the rest of their component, so what they log about it says nothing. */
const inLanguage=(language,run)=>{const {warn,error}=console;console.warn=console.error=()=>{};shown.language=language;try{return run();}catch{return undefined;}finally{shown.language='en';Object.assign(console,{warn,error});}};
const settingsFor=language=>new Proxy({},{get:(_,key)=>key==='settings'?{language}:key==='current'?language:undefined});
const EVERY=['en',...LANGS];
/** Optional arguments of a lookup: no parameters. */
const FILL=[undefined];
/** Runs a local helper such as `const a=(text)=>accountText(language,text)` with the real lookups in scope. */
function evaluate(text,environments){
 let code;try{code=ts.transpileModule('module.exports=('+text+');',{compilerOptions:options}).outputText;}catch{return undefined;}
 const values=EVERY.map(language=>inLanguage(language,()=>{
  const env={language,lang:language,locale:language,state:settingsFor(language),languageRef:{current:language},...react,...environments[language]},module={exports:undefined};
  delete env.default;// react's default export is no parameter name
  new Function('module','exports','require',...Object.keys(env),code)(module,{},undefined,...Object.values(env));
  return module.exports;
 }));
 return values.every(value=>typeof value==='function'||(value&&typeof value==='object'))?Object.fromEntries(EVERY.map((language,index)=>[language,values[index]])):undefined;
}
/** The literals an expression can evaluate to, and the calls that produce the rest. */
function leaves(node,visitLiteral){
 node=bare(node);if(!node)return;
 if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))visitLiteral(node.text,node);
 else if(ts.isTemplateExpression(node)){visitLiteral([node.head.text,...node.templateSpans.map(span=>'{…}'+span.literal.text)].join(''),node);node.templateSpans.forEach(span=>leaves(span.expression,visitLiteral));}
 else if(ts.isConditionalExpression(node)){leaves(node.whenTrue,visitLiteral);leaves(node.whenFalse,visitLiteral);}
 else if(ts.isBinaryExpression(node)){
  const operator=node.operatorToken.kind;
  if([ts.SyntaxKind.PlusToken,ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(operator)){leaves(node.left,visitLiteral);leaves(node.right,visitLiteral);}
  else if(operator===ts.SyntaxKind.AmpersandAmpersandToken)leaves(node.right,visitLiteral);
 }
 else if(ts.isArrayLiteralExpression(node))node.elements.forEach(element=>leaves(element,visitLiteral));
 else if(ts.isJsxExpression(node)&&node.expression)leaves(node.expression,visitLiteral);
 else if(ts.isCallExpression(node)&&ts.isPropertyAccessExpression(node.expression)&&PLUMBING.test(node.expression.name.text))leaves(node.expression.expression,visitLiteral);
}
const at=(source,node)=>relative(source.fileName)+':'+(source.getLineAndCharacterOfPosition(node.getStart(source)).line+1);

for(const file of reached){
 if(!isUi(file))continue;
 const source=parse(file),environments=Object.fromEntries(EVERY.map(language=>[language,{}])),locals=[];
 const define=(name,perLanguage,node)=>{for(const language of EVERY)environments[language][name]=perLanguage[language];let scope=node.parent;while(scope&&!ts.isBlock(scope)&&!ts.isSourceFile(scope)&&!ts.isFunctionLike(scope))scope=scope.parent;locals.push({name,perLanguage,scope});};
 const imported=new Set();
 for(const statement of source.statements)if(ts.isImportDeclaration(statement)&&statement.importClause?.namedBindings&&ts.isNamedImports(statement.importClause.namedBindings)&&literal(statement.moduleSpecifier)?.startsWith('.')){
  const target=sourceOf(statement.moduleSpecifier.text,file);if(!target||!isI18n(target))continue;
  let module;try{module=require(target);}catch{continue;}
  for(const element of statement.importClause.namedBindings.elements){const value=module[(element.propertyName??element.name).text];if(value!==undefined){imported.add(element.name.text);define(element.name.text,Object.fromEntries(EVERY.map(language=>[language,value])),element);}}
 }
 const helpers=node=>{
  if(ts.isFunctionDeclaration(node)&&node.name&&node.getWidth(source)<900&&usesLookup(node.getText(source))){const value=evaluate(node.getText(source).replace(/^export\s+(default\s+)?/,''),environments);if(value)define(node.name.text,value,node);}
  if(ts.isVariableDeclaration(node)&&node.initializer){
   const initializer=bare(node.initializer),text=initializer.getText(source);
   if(text.length<900&&usesLookup(text)&&(ts.isArrowFunction(initializer)||ts.isFunctionExpression(initializer)||(ts.isCallExpression(initializer)&&/^(use[A-Z]\w*|React\.useCallback|\w*[tT]ranslator)$/.test(initializer.expression.getText(source))))){
    const value=evaluate(text,environments);
    if(value&&ts.isIdentifier(node.name))define(node.name.text,value,node);
    else if(value&&ts.isObjectBindingPattern(node.name))for(const element of node.name.elements){const key=(element.propertyName??element.name).getText(source),perLanguage=Object.fromEntries(EVERY.map(language=>[language,value[language]?.[key]]));if(typeof perLanguage.en==='function')define(element.name.getText(source),perLanguage,node);}
   }
  }
  ts.forEachChild(node,helpers);
 };
 function usesLookup(text){return locals.some(({name})=>text.includes(name+'(')||text.includes(name+',')||text.includes(name+')'));}
 helpers(source);
 const resolve=(name,node)=>{let best;for(const local of locals)if(local.name===name&&local.scope.pos<=node.pos&&local.scope.end>=node.end&&(!best||local.scope.pos>=best.scope.pos))best=local;return best;};
 const languageBranch=node=>{for(let child=node,parent=node.parent;parent&&!ts.isSourceFile(parent);child=parent,parent=parent.parent){const condition=ts.isConditionalExpression(parent)&&child!==parent.condition?parent.condition:ts.isIfStatement(parent)&&child!==parent.expression?parent.expression:undefined;if(condition&&/\b(?:language|lang)\b\s*(===|!==)\s*'\w\w'/.test(condition.getText(source)))return true;}return false;};
 const raw=(text,node)=>{
  if(!wordy(text.replace(/\{…\}/g,' '))||allowed(text)||allowed(text.replace(/\s*\{…\}\s*/g,' ').trim())||languageBranch(node)&&/^(St|Std|Min|Teile|Rezept|Ressource)/.test(text.trim()))return;
  problems.push(`${at(source,node)}: ${quote(text)} is shown without a translation lookup. Use contentText(language,…) from src/i18n/content-text, with {placeholders} for names and numbers.`);
 };
 const lookup=call=>{
  const callee=bare(call.expression),name=callee.getText(source),local=ts.isIdentifier(callee)?resolve(name,call):undefined;
  if(!local&&!TRANSLATOR.test(name))return;
  let args=[...call.arguments];const direct=args[0]&&/(^|\.)(language|lang|locale)\b|^languageRef\.current$|^'\w\w'$/.test(args[0].getText(source));
  if(direct)args=args.slice(1);
  if(!args[0])return;
  leaves(args[0],(key,node)=>{
   if(key.includes('{…}')||ts.isBinaryExpression(node.parent)&&node.parent.operatorToken.kind===ts.SyntaxKind.PlusToken)return;// built at run time from names the content check knows
   const where=at(source,node);
   let english,texts;
   if(local){
    const call=language=>inLanguage(language,()=>{const fn=local.perLanguage[language];const answer=direct?fn(language,key,...FILL):fn(key,...FILL);return typeof answer==='string'?answer:undefined;});
    english=call('en');texts=LANGS.map(call);
   }
   if(english===undefined||texts.some(text=>text===undefined)){if(playerSentence(key)||/^[A-Z][a-z]+$/.test(key)||/\s/.test(key))check(key,where);return;}
   if(allowed(english)||allowed(key))return;
   verdict(english,language=>texts[LANGS.indexOf(language)],where,language=>settled(language,key));
  });
 };
 /** A component of the same file that translates this prop itself: title:GameplayKey … gt(title). */
 const translatedInside=(tag,prop)=>{const start=source.text.search(new RegExp('function '+tag+'\\b'));return start>=0&&new RegExp('\\b\\w*[tTaexl]\\w*\\((?:language,)?'+prop+'[,)]').test(source.text.slice(start,source.text.indexOf('\n}',start)));};
 /** Arguments and markup are judged by the call or element they belong to. */
 const inCall=node=>{for(let child=node,parent=node.parent;parent;child=parent,parent=parent.parent){if((ts.isCallExpression(parent)||ts.isNewExpression(parent))&&parent.arguments?.includes(child)||ts.isJsxAttribute(parent)||ts.isJsxExpression(parent)||ts.isImportDeclaration(parent)||ts.isLiteralTypeNode(parent)||ts.isThrowStatement(parent)||ts.isBinaryExpression(parent)&&/^[!=]=/.test(parent.operatorToken.getText(source)))return true;if(ts.isStatement(parent)||ts.isFunctionLike(parent))return false;}return false;};
 const visit=node=>{
  if(ts.isJsxText(node)&&!node.containsOnlyTriviaWhiteSpaces)raw(node.text.replace(/\s+/g,' ').trim(),node);
  else if(ts.isJsxExpression(node)&&node.expression&&(ts.isJsxElement(node.parent)||ts.isJsxFragment(node.parent)))leaves(node.expression,raw);
  else if(ts.isJsxAttribute(node)&&TEXT_PROPS.test(node.name.getText(source))&&node.initializer&&!ICONS.test(node.parent.parent.tagName.getText(source)))leaves(node.initializer,translatedInside(node.parent.parent.tagName.getText(source),node.name.getText(source))?(text,literalNode)=>check(text,at(source,literalNode)):raw);
  else if(ts.isCallExpression(node)){
   const name=node.expression.getText(source);
   if(name==='gameAlert.alert'||name==='Alert.alert'){
    node.arguments.slice(0,2).forEach(argument=>leaves(argument,raw));
    const buttons=bare(node.arguments[2]);
    if(buttons&&ts.isArrayLiteralExpression(buttons))for(const button of buttons.elements)if(ts.isObjectLiteralExpression(bare(button)))for(const property of bare(button).properties)if(ts.isPropertyAssignment(property)&&nameOf(property.name)==='text')leaves(property.initializer,raw);
   }
   else if(name==='showAlert')node.arguments.slice(0,2).forEach(argument=>leaves(argument,(text,literalNode)=>{if(!text.includes('{…}'))check(text,at(source,literalNode));}));
   else if(SETTERS.test(name)&&node.arguments[0])leaves(node.arguments[0],(text,literalNode)=>{if(!text.includes('{…}')&&playerSentence(text))check(text,at(source,literalNode));});
   else lookup(node);
  }
  // tables and variables that a lookup reads later: {id:'open',label:'Open'}, const reason=full?'Guild Full':…
  if((ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))&&!inCall(node)&&(ts.isPropertyAssignment(node.parent)&&node.parent.initializer===node?CONTENT_FIELD.test(nameOf(node.parent.name)??'')&&/^\p{Lu}/u.test(node.text):playerSentence(node.text)))check(node.text,at(source,node));
  ts.forEachChild(node,visit);
 };
 visit(source);
}

/** Plausible texts of a composed literal: numbers where the code counts, a name elsewhere, both endings of a plural. */
const COUNTS=/count|level|quantity|length|target|amount|need|owned|percent|chance|total|rank|tier|grade|seconds|gold|xp|yield|remaining|stacks|units|limit|bought|duration|cap|number|index|hours|expected|bonus|dust|dropped|pieces|produced|slots|max|quality|ready|rewards|attention|carried|missing|required|floor|points|cost\.|Math\.|toFixed|\+1|\*/i;
function samplesOf(node){
 node=bare(node);
 if(!node)return ['Zed'];
 if(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node))return [node.text];
 if(ts.isConditionalExpression(node))return [...new Set([...samplesOf(node.whenTrue),...samplesOf(node.whenFalse)])];
 if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken&&concatenated(node)!=='{…}{…}')return samplesOf(node.left).flatMap(left=>samplesOf(node.right).map(right=>left+right)).slice(0,16);
 if(ts.isTemplateExpression(node))return node.templateSpans.reduce((texts,span)=>samplesOf(span.expression).flatMap(value=>texts.map(text=>text+value+span.literal.text)),[node.head.text]).slice(0,16);
 const code=node.getText();
 if(/timing$/i.test(code))return ['',' · 5m'];
 if(/yieldText$/.test(code))return ['7/action'];
 if(/\.(message|description)$/.test(code))return ['Zed done.'];
 return [/(?:pct|percent\w*|chance\w*)\(/i.test(code)?'7%':/name|label\(|pretty\(/i.test(code)||!COUNTS.test(code)?'Zed':'7'];
}

/** The literals of game content. "Requires "+name+"." is one composed sentence, not two fragments. */
function contentLeaves(node,visitLiteral){
 node=bare(node);if(!node)return;
 if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken)visitLiteral(concatenated(node),node);
 else if(ts.isTemplateExpression(node))visitLiteral([node.head.text,...node.templateSpans.map(span=>'{…}'+span.literal.text)].join(''),node);
 else if(ts.isConditionalExpression(node)){contentLeaves(node.whenTrue,visitLiteral);contentLeaves(node.whenFalse,visitLiteral);}
 else if(ts.isBinaryExpression(node)&&[ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)){contentLeaves(node.left,visitLiteral);contentLeaves(node.right,visitLiteral);}
 else if(ts.isArrayLiteralExpression(node))node.elements.forEach(element=>contentLeaves(element,visitLiteral));
 else leaves(node,visitLiteral);
}
const concatenated=node=>{node=bare(node);return ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken?concatenated(node.left)+concatenated(node.right):literal(node)??'{…}';};

/** The top-level declarations that App.tsx can reach by name, so that tables and functions nobody reads any more need no translation. */
const live=new Set();
{
 const files=new Map();
 const fileOf=file=>{
  let entry=files.get(file);if(entry)return entry;
  const source=parse(file),declared=new Map(),imports=new Map(),stars=[],loose=[];files.set(file,entry={source,declared,imports,stars});
  const put=(name,node)=>declared.set(name,[...(declared.get(name)??[]),node]);
  const names=(binding,node)=>{if(ts.isIdentifier(binding))put(binding.text,node);else for(const element of binding.elements)if(ts.isBindingElement(element))names(element.name,node);};
  for(const statement of source.statements){
   const spec=(ts.isImportDeclaration(statement)||ts.isExportDeclaration(statement))&&statement.moduleSpecifier?literal(statement.moduleSpecifier):undefined,target=spec?.startsWith('.')?sourceOf(spec,file):undefined;
   if(ts.isImportDeclaration(statement)){
    const clause=statement.importClause,bindings=clause?.namedBindings;if(!target||!clause)continue;
    if(clause.name)imports.set(clause.name.text,[target,'default']);
    if(bindings&&ts.isNamespaceImport(bindings))imports.set(bindings.name.text,[target,'*']);
    else if(bindings)for(const element of bindings.elements)imports.set(element.name.text,[target,(element.propertyName??element.name).text]);
   }
   else if(ts.isExportDeclaration(statement)){
    if(!statement.exportClause){if(target)stars.push(target);}
    else if(ts.isNamedExports(statement.exportClause))for(const element of statement.exportClause.elements){const from=(element.propertyName??element.name).text;if(target)imports.set(element.name.text,[target,from]);else if(from!==element.name.text)imports.set(element.name.text,[file,from]);}
   }
   else if(ts.isVariableStatement(statement))for(const row of statement.declarationList.declarations)names(row.name,row);
   else if(ts.isExportAssignment(statement))put('default',statement);
   else if((ts.isFunctionDeclaration(statement)||ts.isClassDeclaration(statement))){if(statement.name)put(statement.name.text,statement);if(statement.modifiers?.some(modifier=>modifier.kind===ts.SyntaxKind.DefaultKeyword))put('default',statement);}
   else if(!ts.isInterfaceDeclaration(statement)&&!ts.isTypeAliasDeclaration(statement))loose.push(statement);
  }
  entry.loose=loose;loose.forEach(node=>walk(node,file));
  return entry;
 };
 const queue=[];
 /** Imported lazily: import('../screens/X').then(m=>…), require('./x'). Everything the module exports counts. */
 const whole=file=>{if(!reached.has(file))return;const {declared,stars,imports}=fileOf(file);for(const name of [...declared.keys(),...imports.keys()])reach(file,name);stars.forEach(whole);};
 const asked=new Set();
 function reach(file,name){
  if(!reached.has(file)||asked.has(file+'\0'+name))return;asked.add(file+'\0'+name);
  if(name==='*'){whole(file);return;}
  const {declared,imports,stars}=fileOf(file);
  if(declared.has(name))for(const node of declared.get(name)){if(!live.has(node.pos+file)){live.add(node.pos+file);queue.push([node,file]);}}
  else if(imports.has(name))reach(...imports.get(name));
  else stars.forEach(star=>reach(star,name));
 }
 function walk(node,file){
  if(ts.isTypeNode(node)&&!ts.isExpressionWithTypeArguments(node))return;
  if(ts.isIdentifier(node)&&!(ts.isPropertyAccessExpression(node.parent)&&node.parent.name===node)&&!(ts.isPropertyAssignment(node.parent)&&node.parent.name===node))reach(file,node.text);
  if(ts.isCallExpression(node)&&(node.expression.kind===ts.SyntaxKind.ImportKeyword||node.expression.getText()==='require')){const spec=literal(node.arguments[0]),target=spec?.startsWith('.')?sourceOf(spec,file):undefined;if(target)whole(target);}
  ts.forEachChild(node,child=>walk(child,file));
 }
 whole(path.join(app,'App.tsx'));
 while(queue.length)walk(...queue.pop());
}
/** Whether the declaration around a node is one of them. Statements that belong to no declaration always run. */
function isLive(node,file){
 let top=node;while(top.parent&&!ts.isSourceFile(top.parent)&&!(ts.isVariableDeclaration(top)&&ts.isVariableStatement(top.parent.parent)&&ts.isSourceFile(top.parent.parent.parent)))top=top.parent;
 return !(ts.isVariableDeclaration(top)||ts.isFunctionDeclaration(top)||ts.isClassDeclaration(top)||ts.isExportAssignment(top))||live.has(top.pos+file);
}
const TABLE=new Set(translations.filter(r=>r.english!==undefined||r.key).map(r=>r.language+'\0'+(r.english??r.key)));
const inSomeTable=(l,t)=>TABLE.has(l+'\0'+t);
// ── 6. game content and refusals from the shared core ──
for(const file of reached){
 if(isUi(file)||isI18n(file))continue;
 const source=parse(file),name=relative(file),skip=CONTENT_FIELDS_NOT_SHOWN.filter(rule=>rule.pattern.test(name));
 const text=(value,node,sentencesOnly)=>{
  if(value.includes('{…}')){if(!sentencesOnly&&playerSentence(value.replace(/\{…\}/g,'7')))composed(value,node);return;}
  if(notText(value)||sentencesOnly&&!playerSentence(value))return;
  if(skip.some(rule=>rule.text?.test(value)))return;
  check(value,at(source,node));
 };
 /** A sample cannot always tell a number from a name, so a sentence may hold a number where the sample says Zed. */
 const readings=part=>{const spots=Math.min(part.split('Zed').length-1,4);return Array.from({length:1<<spots},(_,mask)=>{let spot=0;return part.replace(/Zed/g,()=>mask>>spot++&1?'7':'Zed');});};
 const fitting=part=>{for(const reading of readings(part)){const match=templates.templateNames(SENTENCES,reading);if(match)return match;}return undefined;};
 const composed=(value,node)=>{
  if(skip.some(rule=>rule.text?.test(value)))return;
  for(const sample of samplesOf(node))for(const part of sentenceOf(sample)||!sample.includes(' · ')?[sample]:sample.split(' · ')){
   if(LANGS.every(language=>{const text=knownText(language,sample);return text!==undefined&&text!==sample&&text!==composedText(language,sample);}))break;
   const where=at(source,node),match=fitting(part);
   if(!wordy(part.replace(/Zed/g,'')))continue;
   if(match){report(match.template,LANGS.filter(language=>!settled(language,match.template)),where);continue;}
   if(patternRowKeys(part).length){for(const key of patternRowKeys(part))if(key.includes('{'))report(key,LANGS.filter(language=>!settled(language,key)),where);continue;}
   if(!part.includes('Zed')){const template=numeralTemplate(part)?.template;if(template)report(template,LANGS.filter(language=>!settled(language,template)&&(knownText(language,part)??part)===part),where);else check(part,where);continue;}
   if(part!=='Zed done.'&&!readings(part).some(reading=>LANGS.every(language=>{const text=knownText(language,reading);return text!==undefined&&text!==reading;})))compositions.push([part.replace(/Zed/g,'{…}').replace(/\b7\b/g,'{…}'),where]);
  }
 };
 /** Any other sentence of the module: steps:['…'], intro:'…', a label handed on in a variable. A screen passes it to a lookup out of sight of section 5. */
 const loose=node=>{
  if(!(ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)||ts.isTemplateExpression(node)||ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.PlusToken)||!isLive(node,file))return false;
  const parent=node.parent;
  if(ts.isImportDeclaration(parent)||ts.isExportDeclaration(parent)||ts.isLiteralTypeNode(parent)||ts.isTemplateSpan(parent)&&ts.isTemplateExpression(parent.parent)&&concatenated(node)==='{…}'||ts.isPropertyAssignment(parent)&&parent.name===node||ts.isPropertySignature(parent)||ts.isElementAccessExpression(parent)||ts.isCaseClause(parent)||ts.isTaggedTemplateExpression(parent)||ts.isBinaryExpression(parent)&&(parent.operatorToken.kind===ts.SyntaxKind.PlusToken||/^[!=]=/.test(parent.operatorToken.getText(source))))return false;
  for(let at=parent,child=node;at&&!ts.isStatement(at);child=at,at=at.parent){
   const field=ts.isPropertyAssignment(at)?nameOf(at.name):undefined;
   if(field&&(/^(Authorization|accessibilityRole|testID)$/.test(field)||LANGS.includes(field)||skip.some(rule=>rule.fields?.test(field))))return false;
   if(ts.isCallExpression(at)&&/^console\.|\.(?:startsWith|endsWith|includes|indexOf|split|replace|replaceAll|match|test|has|get|set|getItem|setItem|rpc|invoke|from|select)$/.test(at.expression.getText(source))&&at.arguments.includes(child))return false;
   if(ts.isNewExpression(at)&&/Error$/.test(at.expression.getText(source))&&!playerSentence(value(node).replace(/\{…\}/g,'7')))return false;
  }
  return !skip.some(rule=>!rule.text&&!rule.fields);
 };
 const value=node=>ts.isTemplateExpression(node)?[node.head.text,...node.templateSpans.map(span=>'{…}'+span.literal.text)].join(''):concatenated(node);
 /** A text with a table of its own (src/i18n/quest-story-copy.ts, …) is shown through the function of that table. */
 const anywhere=node=>{
  const english=value(node);
  if(!playerSentence(english.replace(/\{…\}/g,'7').replace(/<(?=\d)/g,''))||/^Bearer /.test(english))return;
  if(english.includes('{…}')){composed(english,node);return;}
  if(notText(english)||allowed(english)||skip.some(rule=>rule.text?.test(english)))return;
  const where=at(source,node),open=LANGS.filter(language=>!inSomeTable(language,english));
  for(const [row,language] of open.length?gaps(english):[])if(open.includes(language))report(row,[language],where);
  for(const language of open)rejectMixed(language,english,knownText(language,english),where);
 };
 const visit=node=>{
  if(ts.isPropertyAssignment(node)&&LANGS.includes(nameOf(node.name)))return;// {de:'…',es:'…'}: translations written next to the English text
  if(ts.isPropertyAssignment(node)&&CONTENT_FIELD.test(nameOf(node.name)??'')&&!skip.some(rule=>!rule.text&&(!rule.fields||rule.fields.test(nameOf(node.name)))))contentLeaves(node.initializer,(value,literalNode)=>text(value,literalNode,false));
  else if(ts.isThrowStatement(node)&&node.expression&&ts.isNewExpression(node.expression)&&node.expression.arguments?.[0])contentLeaves(node.expression.arguments[0],(value,literalNode)=>text(value,literalNode,true));
  else if(ts.isReturnStatement(node)&&node.expression&&!skip.some(rule=>!rule.text&&!rule.fields))contentLeaves(node.expression,(value,literalNode)=>text(value,literalNode,true));
  if(loose(node))anywhere(node);
  ts.forEachChild(node,visit);
 };
 visit(source);
}

// ── 7. texts that only exist at run time, asked through the function the screens use ──
const ask=(english,where,translate)=>{if(english&&!allowed(english))verdict(english,language=>{const text=inLanguage(language,()=>translate(language));return text===undefined||text===english?knownText(language,english):text;},where);};
const {ITEMS}=src('content/items.ts'),{localizedItemName}=src('i18n/starter-item-names.ts');
for(const item of ITEMS)ask(item.name,`item ${item.id}`,language=>localizedItemName(language,item.id));
for(const row of translatedNames)if(!row.kinds.includes('gear'))check(row.name,`${row.kinds[0]} name`);
const {localizedRecipeName}=src('i18n/crafting-recipe-names.ts');
for(const recipe of Object.values(src('content/skills.ts')).filter(Array.isArray).flat())if(recipe?.id&&recipe.name)ask(recipe.name,`recipe ${recipe.id}`,language=>localizedRecipeName(language,recipe));
const {localizedQuestStoryText}=src('i18n/quest-story-copy.ts');
for(const quest of Object.values(src('content/quests.ts').QUESTS))for(const field of ['name','description','story'])ask(quest[field],`quest ${quest.id} ${field}`,language=>localizedQuestStoryText(language,quest,field));
for(const set of Object.values(src('content/equipment-sets.ts').EQUIPMENT_SETS))for(const field of ['twoPiece','fourPiece','sixPiece','eightPiece','tenPiece'])ask(set[field],`equipment set ${set.name} ${field}`,()=>undefined);
/** Guides that carry their own translations: whatever they still answer in English needs a row. */
const {guildHallSectionGuide}=src('core/guild-hall-guide.ts'),{GUILD_DETAILED_GUIDES}=src('core/guild-detailed-guides.ts'),{localizedGuildDetailedGuide}=src('i18n/guild-detailed-guide-locales.ts');
const guide=(where,localized)=>{const texts=language=>[localized(language)].flatMap(row=>row?[row.title,row.body,row.detail,...(row.topics??[]).flatMap(topic=>[topic.title,topic.body])]:[]);texts('en').forEach((english,index)=>ask(english,where,language=>texts(language)[index]));};
for(const section of ['Overview','Construction','Bank','Skills','Legacy','Shop','Facilities','Trophies'])guide(`guild guide ${section}`,language=>guildHallSectionGuide(language,section));
for(const section of Object.keys(GUILD_DETAILED_GUIDES))guide(`guild guide ${section} details`,language=>localizedGuildDetailedGuide(language,section));
/** Companion abilities and Trial phases: the server sends the names, their screens translate them by id. */
/** Only what the screen's own lookup returns counts: these functions once kept English for every language without a table. */
const askScreen=(english,where,translate)=>allowed(english)||verdict(english,language=>inLanguage(language,()=>translate(language)),where,language=>inLanguage(language,()=>translate(language))!==english);
const companionNames=src('i18n/companion-combat-names-de.ts');
for(const [id,{active,bond}] of Object.entries(companionNames.germanCompanionCombatNames)){
 askScreen(active[0],`companion ${id} ability`,language=>companionNames.companionCombatAbilityName(language,id,active[0]));
 askScreen(bond[0],`companion ${id} bond trait`,language=>companionNames.companionCombatBondName(language,id,bond[0]));
}
for(const name of Object.keys(companionNames.germanCompanionTechniqueNames))askScreen(name,'companion technique',language=>companionNames.companionTechniqueName(language,'UNIT_013_EXECUTIONER',name));
for(const name of Object.keys(companionNames.germanCompanionTrialAbilities))askScreen(name,'companion trial ability',language=>companionNames.companionTrialAbilityName(language,name));
const guildBank=src('i18n/guild-bank-ui.ts'),dungeonShop=src('i18n/dungeon-shop.ts');
for(const [id,{source}] of Object.entries(guildBank.germanGuildBankResources)){
 askScreen(source,`guild bank resource ${id}`,language=>guildBank.guildBankResourceName(language,id,source));
 askScreen(guildBank.guildBankResourceShortName('en',id,source),`guild bank resource ${id} short`,language=>guildBank.guildBankResourceShortName(language,id,guildBank.guildBankResourceName(language,id,source)));
}
for(const [id,[source]] of Object.entries(dungeonShop.germanDungeonShopOfferNames))askScreen(source,`dungeon shop offer ${id}`,language=>dungeonShop.dungeonShopOfferName(language,id,source));
const {STORY_DISCOVERIES,storyDiscoveryText}=src('core/story-chronicle.ts');
for(const {questId,text} of STORY_DISCOVERIES)ask(text[0],`quest ${questId} discovery`,language=>storyDiscoveryText(language,questId));
{
 const skills=src('content/skills-v2-preview.ts'),seen=new Set();
 const walk=(value,classId,depth)=>{if(!value||typeof value!=='object'||depth>8)return;for(const [field,entry] of Object.entries(value)){if(typeof entry!=='string')walk(entry,classId,depth+1);else if(CONTENT_FIELD.test(field)&&!seen.has(entry)&&!/^[a-z0-9_:.-]+$/.test(entry)){seen.add(entry);ask(entry,`class skills ${classId} ${field}`,()=>undefined);}}};
 for(const classId of Object.keys(skills.SKILLS_V2_CLASS_NAMES))walk(skills.skillsV2PreviewFor(classId),classId,0);
}
{
 // The Class Codex shows names and advice it takes from the game, so read them the way the screen does.
 const guide=src('content/class-codex-guide.ts'),codex=src('i18n/class-codex.ts'),selection=src('core/class-selection.ts'),{statTreeV2}=src('core/stat-tree-concept-v2.ts');
 const shown=(text,where,translate=codex.classCodexText)=>ask(text,where,language=>{const result=translate(language,text);return result===text?undefined:result;});
 for(const text of Object.keys(codex.CLASS_CODEX_ROWS))shown(text,'class codex');
 for(const classId of Object.keys(selection.CLASS_PLAYSTYLE)){
  const equipment=guide.codexEquipment(classId);
  for(const build of guide.codexBuilds(classId))for(const text of [build.name,build.keystone,...build.skills])shown(text,`class codex ${classId} build`);
  for(const item of [...equipment.weapons,...equipment.offhands])shown(item.name,`class codex ${classId} equipment`);
  for(const skill of guide.codexClassSkills(classId))for(const text of [skill.name,...skill.bonuses.map(row=>row.label)])shown(text,`class codex ${classId} class skill`);
  shown(selection.classSelectionDetails(classId).style.name,`class codex ${classId} hunting style`);
  for(const node of statTreeV2(classId).nodes)shown(node.name,`stat tree ${classId}`,codex.statTreePathText);
 }
}
for(const [code,english] of Object.entries(GAME_ERROR_CODES))check(english,`refusal ${code}`);
for(const template of SENTENCES)report(template,LANGS.filter(language=>!settled(language,template)),'sentence template in apps/mobile/src/i18n/content-templates.ts');
for(const [text,where] of compositions)problems.push(`${where}: ${quote(text)} is composed in code and matches no sentence template. Add it to COMPOSED_TEMPLATES in src/i18n/content-templates.ts, or translate it on screen with {placeholders}.`);

// ── 9. gear names: a missing half leaves the whole name in English, so every type and every theme needs a row ──
const {GEAR_NAME_TABLES,GEAR_TYPES,gearName,splitGearName}=src('i18n/gear-names.ts'),gearFile=language=>`apps/mobile/src/i18n/gear-names/${language}.ts`;
const gearWork=Object.fromEntries(LANGS.map(language=>[language,{types:new Map(),themes:new Map(),full:new Map()}]));
{
 const themes=new Set(),types=new Set(),lowerTypes=new Map(GEAR_TYPES.map(type=>[type.toLowerCase(),type])),has=(table,key)=>Object.prototype.hasOwnProperty.call(table,key);
 for(const name of gearNames){const split=splitGearName(name);if(split){themes.add(split.theme);types.add(split.type);}}
 for(const type of lowerTypes.values())if(!types.has(type))problems.push(`apps/mobile/src/i18n/gear-names.ts: no gear name ends in the type ${quote(type)}. Remove it from GEAR_TYPES and from every table.`);
 for(const language of LANGS){
  const file=gearFile(language),{TYPES,THEMES,FULL}=GEAR_NAME_TABLES[language],work=gearWork[language];
  const bad=(table,key,why)=>problems.push(`${file}: ${table}[${quote(key)}] ${why}`);
  for(const [table,rowsOf,known] of [['TYPES',TYPES,types],['THEMES',THEMES,themes],['FULL',FULL,gearNames]])for(const [key,text] of Object.entries(rowsOf)){
   if(typeof text!=='string'||!text.trim()){bad(table,key,'is empty.');continue;}
   if(!known.has(key))bad(table,key,`is not a ${table==='TYPES'?'type':table==='THEMES'?'theme':'gear name'} of the game; keys are written exactly as in English.`);
   if(text!==text.trim()||/\s\s/.test(text))bad(table,key,'has a space too many.');
   if(table==='THEMES'){
    if(text.split('{type}').length!==2||/[{}]/.test(text.replace('{type}','')))bad(table,key,'must contain {type} exactly once and no other placeholder.');
    else if(text.replace('{type}','').trim()===key&&/\s/.test(key)&&!names.has(key)&&!KEPT_GEAR_THEMES.has(key))bad(table,key,'is still English. Translate it, or add it to KEPT_GEAR_THEMES in tools/localization-coverage-allowlist.mjs with a reason.');
   }
   else if(/[{}]/.test(text))bad(table,key,'must not contain a placeholder.');
  }
  for(const name of gearNames){
   if(gearName(language,name)!==undefined||settled(language,name)||(knownText(language,name)??name)!==name)continue;
   const split=splitGearName(name),want=(map,key)=>map.set(key,[...(map.get(key)??[]),name]);
   if(!split)want(work.full,name);
   else{if(!has(TYPES,split.type))want(work.types,split.type);if(!has(THEMES,split.theme))want(work.themes,split.theme);}
  }
 }
}

// ── 10. a translated sentence must use the translated name: "Besiege 5 Moss Rats" next to "Moosratte" is a gap ──
const sentenceWork=Object.fromEntries(LANGS.map(language=>[language,[]]));
{
 const byFirstWord=new Map(),WORD=/[\p{L}\p{N}]+/uy;
 const first=text=>{WORD.lastIndex=0;return WORD.exec(text)?.[0].toLowerCase()??'';};
 for(const name of new Set([...names,...translatedNames.map(row=>row.name)]))if(wordy(name)){const key=first(name);byFirstWord.set(key,[...(byFirstWord.get(key)??[]),name]);}
 for(const list of byFirstWord.values())list.sort((a,b)=>b.length-a.length);
 /** Longest name first, also in capitals and in the English plural. */
 const namesIn=text=>{
  const found=new Map();
  for(let at=0;at<text.length;){
   WORD.lastIndex=at;const word=WORD.exec(text)?.[0];if(!word){at++;continue;}
   const name=(byFirstWord.get(word.toLowerCase())??byFirstWord.get(word.toLowerCase().replace(/s$/,''))??[]).find(name=>[name,name.toUpperCase()].some(form=>text.startsWith(form,at)&&/^(?:e?s|E?S)?(?![\p{L}\p{N}])/u.test(text.slice(at+form.length))));
   if(name)found.set(name,name);
   at+=name?name.length:word.length;
  }
  return found;
 };
 /** Chinese writes an English name without a space around it. */
 const spaced=text=>text.replace(/(?<=\p{Script=Han})(?=[A-Za-z0-9])|(?<=[A-Za-z0-9])(?=\p{Script=Han})/gu,' ');
 const answers=new Map(),nameIn=(language,name)=>{const key=language+'\0'+name;if(!answers.has(key))answers.set(key,knownText(language,name)??name);return answers.get(key);};
 for(const {language,file,key,english,text} of translations){
  const inText=namesIn(language==='zh'?spaced(text):text);if(!inText.size)continue;
  const inEnglish=english===undefined?undefined:namesIn(english);
  for(const name of inText.keys()){
   if(names.has(name)||name===english||(inEnglish?!inEnglish.has(name):!/\s/.test(name)))continue;
   const own=nameIn(language,name);
   sentenceWork[language].push({name,translation:own===name?null:own,file,key,english,text});
   if(own!==name&&!own.includes(name)&&!text.includes(own))problems.push(`${file}: the ${language} text ${quote(text)} (row ${quote(key)}) says ${quote(name)}, but its name in this language is ${quote(own)}.`);
  }
 }
}

// ── 8. one row can cover many texts: number templates, gem families and sentences around a name ──
const byNumber=new Map();
for(const english of missing.keys()){const template=numeralTemplate(english)?.template;if(template)byNumber.set(template,[...(byNumber.get(template)??[]),english]);}
const needed=new Map();
for(const [english,row] of missing){
 const keys=patternRowKeys(english).filter(key=>key),shared=numeralTemplate(english)?.template;
 const targets=keys.length?keys:shared&&byNumber.get(shared).length>1?[shared]:[english];
 for(const text of targets){
  const languages=[...row.languages].filter(language=>!settled(language,text));if(!languages.length)continue;
  const entry=needed.get(text)??{languages:new Set(),where:new Set(),examples:new Set()};
  languages.forEach(language=>entry.languages.add(language));row.where.forEach(where=>entry.where.add(where));if(text!==english)entry.examples.add(english);
  needed.set(text,entry);
 }
}
const area=where=>/^(item|recipe|quest|equipment set|class skills|guild guide|refusal|sentence template)/.exec(where)?.[0]??where.replace(/:\d+$/,'');
/** Work lists start with what players meet every day and end with events of later seasons. */
const urgency=where=>/^(sentence template|refusal)/.test(where)?0:/apps\/mobile\/(App\.tsx|src\/(screens|components)\/)/.test(where)?1:/annual-events-v[34]\.ts/.test(where)?3:2;
const work=[...needed].map(([text,{languages,where,examples}])=>({text,languages:LANGS.filter(language=>languages.has(language)),where:[...where],examples:[...examples]}))
 .sort((a,b)=>urgency(a.where[0])-urgency(b.where[0])||area(a.where[0]).localeCompare(area(b.where[0]))||Number(/:(\d+)$/.exec(a.where[0])?.[1]??0)-Number(/:(\d+)$/.exec(b.where[0])?.[1]??0)||a.text.localeCompare(b.text));
if(todoDir){
 fs.mkdirSync(todoDir,{recursive:true});
 for(const language of LANGS){
  const half=map=>[...map].map(([english,used])=>({english,examples:used.slice(0,2)}));
  fs.writeFileSync(path.join(todoDir,`gear-${language}.json`),JSON.stringify({types:half(gearWork[language].types),themes:half(gearWork[language].themes),full:[...gearWork[language].full.keys()]},null,1)+'\n');
  fs.writeFileSync(path.join(todoDir,`sentences-${language}.json`),JSON.stringify(sentenceWork[language],null,1)+'\n');
  const entries=work.filter(row=>row.languages.includes(language)).map(row=>{
   const elsewhere=knownText(language,row.text),notes=[];
   if(row.examples.length)notes.push('Covers '+row.examples.length+(row.examples.length===1?' text':' texts')+', for example: '+row.examples.slice(0,2).join(' | '));
   if(placeholders(row.text))notes.push('Keep '+placeholders(row.text)+' exactly');
   if(elsewhere&&elsewhere!==row.text)notes.push('Another catalog already says: '+elsewhere);
   return {text:row.text,where:row.where.slice(0,3).join(', '),note:notes.join('. ')};
  });
  fs.writeFileSync(path.join(todoDir,`todo-${language}.json`),JSON.stringify(entries,null,1)+'\n');
 }
}
const counts=LANGS.map(language=>language+' '+work.filter(row=>row.languages.includes(language)).length).join(', ');
for(const [english,{where,texts}] of mixed)problems.push(`${where}: ${quote(english)} is only partly translated: ${[...texts].map(([language,text])=>language+' '+quote(text)).join(', ')}. Add a row for the whole sentence to apps/mobile/src/i18n/gap-rows/<language>-2.ts.`);
if(problems.length)console.error(`\n${problems.length} texts or rows need a code change:\n`+problems.join('\n'));
if(work.length){
 const shown=process.argv.includes('--all')?work:work.slice(0,40);
 console.error(`\n${work.length} texts have no translation (${counts}).\nAdd names to apps/mobile/src/i18n/gap-rows/<language>-names.ts and everything else to <language>-2.ts. Repeat the English text as the value when a language keeps it on purpose.`);
 for(const row of shown)console.error(`  ${quote(row.text)}:'…',   // ${row.languages.length===LANGS.length?'all languages':row.languages.join(' ')} · ${row.where[0]}`);
 if(shown.length<work.length)console.error(`  … and ${work.length-shown.length} more. Run with --all, or with --todo <dir> for one work list per language.`);
}
const gearGaps=LANGS.filter(language=>Object.values(gearWork[language]).some(map=>map.size));
if(gearGaps.length){
 console.error('\nGear names that stay English because a half of them has no row:');
 const all=process.argv.includes('--all');
 for(const language of gearGaps)for(const [table,map] of [['TYPES',gearWork[language].types],['THEMES',gearWork[language].themes],['FULL',gearWork[language].full]])if(map.size){
  const keys=[...map.keys()],shown=all?keys:keys.slice(0,8);
  console.error(`  ${gearFile(language)} ${table}: ${keys.length} missing: ${shown.map(quote).join(', ')}${shown.length<keys.length?', … (all with --all or --todo <dir>)':''}`);
 }
}
if(problems.length||work.length||gearGaps.length)process.exitCode=1;
else console.log(`PASS localization coverage: ${reached.size} modules, every player-visible text is translated in ${LANGS.length} languages.`);
