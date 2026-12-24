import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),ts=require('../apps/mobile/node_modules/typescript');
const root=path.resolve('apps/mobile/src/i18n');
const placeholders=text=>[...new Set([...text.matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)].map(match=>match[1]))].sort().join(',');
let count=0;const errors=[];
for(const file of fs.readdirSync(root).filter(name=>name.endsWith('.ts'))){
 const sf=ts.createSourceFile(file,fs.readFileSync(path.join(root,file),'utf8'),ts.ScriptTarget.Latest,true);
 function visit(node){
  if(ts.isPropertyAssignment(node)&&ts.isStringLiteral(node.name)&&ts.isArrayLiteralExpression(node.initializer)&&[5,6].includes(node.initializer.elements.length)&&node.initializer.elements.every(ts.isStringLiteral)){
   count++;const expected=placeholders(node.initializer.elements.length===6?node.initializer.elements[0].text:node.name.text);
   node.initializer.elements.forEach((value,index)=>{if(!value.text.trim())errors.push(`${file}: empty translation ${node.name.text} [${index}]`);if(placeholders(value.text)!==expected)errors.push(`${file}: placeholder mismatch ${node.name.text} [${index}]`);});
  }
  ts.forEachChild(node,visit);
 }
 visit(sf);
}

// German-only source catalogs are not tuple rows. Validate their placeholders,
 // duplicates and nonempty values separately so new German coverage cannot silently
 // overwrite earlier translations or lose interpolation variables.
let germanCount=0;
for(const [filename,variable] of [
 ['german-coverage.ts','germanGameplayCoverage'],
 ['social-management-de.ts','germanSocialManagementCopy'],
 ['companion-guidance.ts','germanCollectionGuidance'],
 ['profile.ts','germanCosmeticStoreCopy'],
]){
 const sf=ts.createSourceFile(filename,fs.readFileSync(path.join(root,filename),'utf8'),ts.ScriptTarget.Latest,true);
 let found=false;
 function visitGerman(node){
  if(ts.isVariableDeclaration(node)&&node.name.getText(sf)===variable&&node.initializer){
   found=true;
   let initializer=node.initializer;
   while(ts.isAsExpression(initializer)||ts.isSatisfiesExpression(initializer)||ts.isParenthesizedExpression(initializer))initializer=initializer.expression;
   if(!ts.isObjectLiteralExpression(initializer)){errors.push(filename+': expected static German source catalog');return;}
   const seen=new Set();
   for(const entry of initializer.properties){
    if(!ts.isPropertyAssignment(entry)||!ts.isStringLiteral(entry.name)||!ts.isStringLiteral(entry.initializer)){errors.push(filename+': expected literal German source and translation');continue;}
    const source=entry.name.text,translated=entry.initializer.text;
    germanCount++;
    if(seen.has(source))errors.push(filename+': duplicate German source '+source);
    seen.add(source);
    if(!translated.trim())errors.push(filename+': empty German translation '+source);
    if(placeholders(source)!==placeholders(translated))errors.push(filename+': German placeholder mismatch '+source);
   }
  }
  ts.forEachChild(node,visitGerman);
 }
 visitGerman(sf);
 if(!found)errors.push(filename+': missing German source catalog '+variable);
}

// The Spanish catch-up catalog intentionally supplies exact-source UI copy only.
// Validate its tokens and make new English-only literals in these screens visible in CI.
const gapSource=fs.readFileSync(path.join(root,'spanish-ui-gaps.ts'),'utf8');
const gapMatch=/export const SPANISH_UI_GAPS = (\{[\s\S]*?\}) as const satisfies Record<string,string>;/.exec(gapSource);
let spanishGaps={};
if(!gapMatch)errors.push('spanish-ui-gaps.ts: missing parseable source catalog');
else{
 spanishGaps=JSON.parse(gapMatch[1]);
 for(const [source,translated] of Object.entries(spanishGaps)){
  if(typeof translated!=='string'||!translated.trim())errors.push('spanish-ui-gaps.ts: empty '+source);
  if(placeholders(source)!==placeholders(translated))errors.push('spanish-ui-gaps.ts: placeholder mismatch '+source);
 }
}
const accountSource=ts.createSourceFile('account.ts',fs.readFileSync(path.join(root,'account.ts'),'utf8'),ts.ScriptTarget.Latest,true);
const accountKeys=new Set();
function collectAccountKeys(node){
 if(ts.isVariableDeclaration(node)&&node.name.getText(accountSource)==='accountTranslationRows'&&node.initializer){
  let initializer=node.initializer;
  while(ts.isAsExpression(initializer)||ts.isSatisfiesExpression(initializer)||ts.isParenthesizedExpression(initializer))initializer=initializer.expression;
  if(ts.isObjectLiteralExpression(initializer))
   for(const entry of initializer.properties)if(ts.isPropertyAssignment(entry)&&ts.isStringLiteral(entry.name))accountKeys.add(entry.name.text);
 }
 ts.forEachChild(node,collectAccountKeys);
}
collectAccountKeys(accountSource);
// Screen-authored translations are equally valid for newly introduced Settings copy.
// They contain reviewed Spanish (and DE/NL/IT/FR/RU/TR) rather than the legacy account table.
const recentSource=ts.createSourceFile('recent-screens.ts',fs.readFileSync(path.join(root,'recent-screens.ts'),'utf8'),ts.ScriptTarget.Latest,true);
function collectRecentKeys(node){
 if(ts.isVariableDeclaration(node)&&node.name.getText(recentSource)==='recentScreenTranslationRows'&&node.initializer){
  let initializer=node.initializer;
  while(ts.isAsExpression(initializer)||ts.isSatisfiesExpression(initializer)||ts.isParenthesizedExpression(initializer))initializer=initializer.expression;
  if(ts.isObjectLiteralExpression(initializer))
   for(const entry of initializer.properties)if(ts.isPropertyAssignment(entry)&&ts.isStringLiteral(entry.name))accountKeys.add(entry.name.text);
 }
 ts.forEachChild(node,collectRecentKeys);
}
collectRecentKeys(recentSource);
// The Market looks in its own catalog first; apps/mobile/tests/market-text.cjs checks all nine columns of it.
const marketKeys=new Set([...fs.readFileSync(path.join(root,'market-text.ts'),'utf8').matchAll(/^ ("(?:[^"\\]|\\.)*"):\["/gm)].map(match=>JSON.parse(match[1])));
if(marketKeys.size<150)errors.push('market-text.ts: missing parseable source catalog');
const checkedScreens=[
 'ResourceCodexScreen','MarketInboxPanel','MoreScreen','SettingsScreen',
 'CommunityRoadmapScreen','HomeScreen','RewardsInboxScreen','StoreScreen',
 'SkillsScreen','EventScreen'
];
for(const screen of checkedScreens){
 const filename=path.join(root,'..','screens',screen+'.tsx');
 const file=ts.createSourceFile(screen+'.tsx',fs.readFileSync(filename,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 function check(node){
  if(ts.isCallExpression(node)&&ts.isIdentifier(node.expression)){
   const name=node.expression.text,index=name==='a'?0:name==='accountText'?1:-1;
   const key=index>=0?node.arguments[index]:undefined;
   if(key&&(ts.isStringLiteral(key)||ts.isNoSubstitutionTemplateLiteral(key))&&!accountKeys.has(key.text)&&!(screen==='MarketInboxPanel'&&marketKeys.has(key.text))&&!Object.prototype.hasOwnProperty.call(spanishGaps,key.text))
    errors.push(screen+': missing Spanish UI string '+JSON.stringify(key.text));
  }
  ts.forEachChild(node,check);
 }
 check(file);
}

if(errors.length){console.error(errors.join('\n'));process.exitCode=1;}
else console.log(`PASS: ${count} catalog rows have five nonempty translations with matching placeholders. ${germanCount} German exact-source rows validated. Typed keyed catalogs are additionally checked by TypeScript and their domain tests.`);
