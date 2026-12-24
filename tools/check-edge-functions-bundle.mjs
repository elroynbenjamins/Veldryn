/**
 * Bundle every Supabase Edge Function in memory and fail on any error, such as an
 * import that the shared module does not export. A function that only breaks when it
 * is deployed took VIP+ purchase restores down once.
 *
 *   node tools/check-edge-functions-bundle.mjs
 *   node tools/check-edge-functions-bundle.mjs --self-test
 */
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,mkdtempSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const {build}=createRequire(path.join(root,'backend/package.json'))('esbuild');
const functionsDir=path.join(root,'backend/supabase/functions');
// Entries that are built from backend/online and never committed as a function folder.
const builtElsewhere=['backend/online/scouting-production-edge.mjs','backend/online/scouting-production-migrate.mjs'];
// Resolved by the Edge runtime at run time, not by a bundler.
const remote={name:'remote-imports',setup(api){api.onResolve({filter:/^(npm:|jsr:|node:|https?:|@)/},args=>({path:args.path,external:true}))}};

export function entries(dir=functionsDir){
 const found=[];
 for(const name of readdirSync(dir,{withFileTypes:true})){
  if(!name.isDirectory()||name.name.startsWith('_'))continue;
  // The hand-written source of a generated function is checked as well as the committed output.
  for(const file of ['index.ts','index.source.ts'])if(existsSync(path.join(dir,name.name,file)))found.push(path.join(dir,name.name,file));
 }
 return found;
}

export async function bundleErrors(entry){
 try{
  await build({absWorkingDir:path.join(root,'backend'),entryPoints:[entry],bundle:true,write:false,format:'esm',platform:'neutral',target:'es2022',logLevel:'silent',plugins:[remote]});
  return [];
 }catch(error){return (error.errors??[{text:String(error)}]).map(item=>item.text+(item.location?` (${item.location.file}:${item.location.line})`:''))}
}

async function selfTest(){
 const dir=mkdtempSync(path.join(os.tmpdir(),'edge-bundle-'));
 try{
  for(const folder of ['_shared','good','broken'])mkdirSync(path.join(dir,folder));
  writeFileSync(path.join(dir,'_shared/policy.ts'),'export const isKnownSku=(sku:string)=>sku.length>0;\n');
  writeFileSync(path.join(dir,'good/index.ts'),"import {createClient} from 'npm:@supabase/supabase-js@2';import {isKnownSku} from '../_shared/policy.ts';console.log(createClient,isKnownSku('a'));\n");
  writeFileSync(path.join(dir,'broken/index.ts'),"import {isCosmeticSetSku} from '../_shared/policy.ts';console.log(isCosmeticSetSku('a'));\n");
  const list=entries(dir);
  if(list.length!==2)throw Error('SELF-TEST: function discovery is wrong');
  if((await bundleErrors(path.join(dir,'good/index.ts'))).length)throw Error('SELF-TEST: a healthy function was refused');
  if(!(await bundleErrors(path.join(dir,'broken/index.ts'))).some(text=>text.includes('No matching export')))throw Error('SELF-TEST: a missing export was not reported');
  console.log('PASS: Edge bundle self-test (a missing export fails the check).');
 }finally{rmSync(dir,{recursive:true,force:true})}
}

if(process.argv.includes('--self-test'))await selfTest();
else{
 const list=[...entries(),...builtElsewhere.map(file=>path.join(root,file))];let failed=0;
 for(const entry of list){
  const errors=await bundleErrors(entry);
  if(errors.length){failed++;console.error(`FAIL: ${path.relative(root,entry)} does not bundle:\n  ${errors.join('\n  ')}`)}
 }
 if(failed)process.exitCode=1;
 else console.log(`PASS: ${list.length} Edge Function entries bundle without errors.`);
}
