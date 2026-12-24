#!/usr/bin/env node
/** Every ingredient list a recipe has ever been released with.
 *
 * A running brew or craft keeps the ingredients that were paid when it started. When a recipe changes, the
 * old list must stay readable for as long as someone may still have it running, so the file is add-only.
 *   node tools/released-recipes.mjs            adds today's lists (run this after changing a recipe)
 *   node tools/released-recipes.mjs --check    fails when today's lists are not recorded yet
 *   node tools/released-recipes.mjs --history [git directory]   also adds every list found on main */
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const ts=createRequire(path.join(root,'backend/package.json'))('typescript');
export const releasedRecipesFile=path.join(root,'backend/online/tests/fixtures/released-recipes.json');
const entry='apps/mobile/src/content/skills.ts';
const compiled=new Map();
/** Evaluates RECIPES from any set of sources: the working tree, or one commit. */
function recipesFrom(read){
 const modules=new Map();
 const load=file=>{
  if(modules.has(file))return modules.get(file).exports;
  const module={exports:{}};modules.set(file,module);
  const source=read(file);
  if(file.endsWith('.json')){module.exports=JSON.parse(source);return module.exports;}
  let run=compiled.get(source);
  if(!run)compiled.set(source,run=new Function('require','module','exports',ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText));
  run(request=>{
   if(!request.startsWith('.'))return {};
   const base=path.posix.join(path.posix.dirname(file),request);
   const found=[base+'.ts',base,base+'/index.ts',base+'.tsx'].find(candidate=>/\.(?:tsx?|json)$/.test(candidate)&&read(candidate)!==undefined);
   if(!found)return {};
   return load(found);
  },module,module.exports);
  return module.exports;
 };
 return {recipes:load(entry).RECIPES,files:[...modules.keys()]};
}
export const recipeKey=inputs=>inputs.map(row=>row.itemId+':'+row.quantity).sort().join(',');
export function currentRecipes(){
 return recipesFrom(file=>existsSync(path.join(root,file))?readFileSync(path.join(root,file),'utf8'):undefined).recipes;
}
export function readReleased(){return existsSync(releasedRecipesFile)?JSON.parse(readFileSync(releasedRecipesFile,'utf8')):{};}
/** Adds lists that are not recorded yet, newest last. Returns how many were new. */
export function append(released,recipes){
 let added=0;
 for(const recipe of recipes){
  // Only these reserve their ingredients in the running activity; a gear craft keeps whatever it paid.
  if(recipe.skillId!=='alchemy'&&(!recipe.repeatableTraining||recipe.noviceSetId))continue;
  const lists=released[recipe.id]??=[],key=recipeKey(recipe.inputs);
  if(!lists.includes(key)){lists.push(key);added++;}
 }
 return added;
}
const save=released=>writeFileSync(releasedRecipesFile,'{\n'+Object.keys(released).sort().map(id=>JSON.stringify(id)+':'+JSON.stringify(released[id])).join(',\n')+'\n}\n');

function history(released,repository){
 const git=(...args)=>execFileSync('git',['-C',repository,...args],{encoding:'utf8',maxBuffer:1<<28});
 // Follow the files that feed the recipes today and any that did before.
 const watched=new Set(recipesFrom(file=>existsSync(path.join(root,file))?readFileSync(path.join(root,file),'utf8'):undefined).files);
 const seen=new Set(),blobs=new Map();let evaluated=0,failed=[];
 for(let grew=true;grew;){
  grew=false;
  for(const commit of git('log','--first-parent','--reverse','--format=%H','--',...watched).trim().split('\n')){
   if(!commit||seen.has(commit))continue;seen.add(commit);
   const tree=new Map(git('ls-tree','-r',commit,'apps/mobile/src/content','apps/mobile/src/core').trim().split('\n').map(line=>{const [meta,file]=line.split('\t');return [file,meta.split(' ')[2]];}));
   const read=file=>{
    const id=tree.get(file);if(!id)return undefined;
    if(!blobs.has(id))blobs.set(id,git('cat-file','blob',id));
    return blobs.get(id);
   };
   try{
    const {recipes,files}=recipesFrom(read);append(released,recipes);evaluated++;
    for(const file of files)if(!watched.has(file)){watched.add(file);grew=true;}
   }catch(error){failed.push(commit.slice(0,9)+' '+error.message.split('\n')[0]);}
  }
 }
 console.log(`${evaluated} commits read`+(failed.length?`, ${failed.length} not readable:\n  ${failed.join('\n  ')}`:''));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2),released=readReleased();
 if(args[0]==='--history')history(released,args[1]??root);
 const added=append(released,currentRecipes());
 if(args[0]==='--check'){
  if(added){console.error(`${added} recipe(s) changed without recording the new ingredients. Run: node tools/released-recipes.mjs`);process.exit(1);}
  console.log('released recipes ok: '+Object.keys(released).length);
 }else{save(released);console.log(`${Object.keys(released).length} recipes recorded`);}
}
