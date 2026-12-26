/** Explicit production-only candidate build. The standard deployment scripts
 * deliberately do not call this tool or deploy this function. No credentials
 * or network access are needed to build or verify the exact artifact. */
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(path.join(root,'backend/package.json'));
export const PARTY_FORMATION_PRODUCTION_ACK='I_UNDERSTAND_PARTY_FORMATION_PRODUCTION_CANDIDATE_ONLY';
export const productionOrigin='https://nyjwigipamnvpdvpauuv.supabase.co';
const requiredInputs=['/online/party-formation-production-edge.ts','/online/party-formation-production.ts','/src/server/combat/v2/skill-build-compiler.ts','/src/server/combat/v2/resource-runtime.ts','/src/server/combat/v2/party-event-target-authority-v1.ts','/src/server/party/party-event-mitigation-v1.ts'];
const forbiddenInputs=['/online/coop-edge.ts','/online/coop.ts','/online/live-runtime.ts','/online/qmode-runtime.ts','/online/live-queue.ts'];
// Real Party combat uses the shared V2 engine, but not the private choice
// encounter issuer. Neutral only when no token is supplied; every attempt
// to introduce a choice authority or multiplier is denied. Unlike the
// canonical legacy shim this deliberately permits ordinary Party V2 actors.
export function partyFormationChoiceIsolationPlugin(){
 const namespace='party-formation-choice-disabled',pathId='party-formation-choice-disabled';
 return {name:'party-formation-choice-isolation',setup(build){
  build.onResolve({filter:/choice-progression-engine-authority/},args=>{
   const importer=args.importer.replaceAll(String.fromCharCode(92),'/');
   if(args.path!=='./v2/choice-progression-engine-authority'||!importer.endsWith('/src/server/combat/engine.ts'))
    throw Error('party_formation_unexpected_private_choice_import:'+args.path);
   return {namespace,path:pathId};
  });
  build.onLoad({filter:/.*/,namespace},args=>{
   if(args.path!==pathId)throw Error('party_formation_unexpected_choice_shim');
   return {loader:'js',contents:`export function authorizeChoiceEngineV2(_input,token){
    if(token!==undefined)throw Error('choice_authority_disabled_for_party_formation');
    return new Map();
   }
   export function choiceDamageMultiplierV2(){
    throw Error('choice_authority_disabled_for_party_formation');
   }`};
  });
 }};
}
const privateChoiceModules=/choice-progression-engine-authority|choice-allocation-service|choice-allocation-sql-store|choice-allocation-api|choice-loadout-review|choice-loadout-sql-review|choice-loadout-api-review|choice-loadout-view-review|choice-loadout-extras-review|choice-loadout-skills-review|choice-loadout-gear-review/;
export async function buildPartyFormationProductionArtifact({ack,check=false,write=false}={}){
 if(ack!==PARTY_FORMATION_PRODUCTION_ACK)throw Error('party_formation_production_candidate_opt_in_required');
 const prior=readFileSync(path.join(root,'backend/deploy-supabase.sh'),'utf8');
 if(!prior.includes('PRODUCTION_REF="nyjwigipamnvpdvpauuv"')||prior.includes('FUNCTIONS+=("party-formation")'))throw Error('party_formation_production_project_or_deploy_contract');
 const outfile=path.join(root,'backend/supabase/functions/party-formation/index.ts');
 const result=await require('esbuild').build({absWorkingDir:path.join(root,'backend'),entryPoints:[path.join(root,'backend/online/party-formation-production-edge.ts')],outfile,bundle:true,format:'esm',platform:'neutral',external:['node:crypto'],target:'es2022',legalComments:'none',banner:{js:'// GENERATED dedicated Party formation production candidate. NOT the canonical co-op Edge. Do not edit.'},logLevel:'silent',write:false,metafile:true,plugins:[partyFormationChoiceIsolationPlugin()]});
 const inputs=Object.keys(result.metafile.inputs).map(i=>'/'+i.replaceAll('\\','/'));
 for(const name of requiredInputs)if(!inputs.some(i=>i.endsWith(name)))throw Error('party_formation_missing_real_input:'+name);
 for(const name of forbiddenInputs)if(inputs.some(i=>i.endsWith(name)))throw Error('party_formation_unrelated_coop_route_in_bundle:'+name);
 if(inputs.some(i=>i.includes('live-edge-v2-disabled'))||result.outputFiles.length!==1)throw Error('party_formation_production_unexpected_shim');
 if(inputs.some(i=>privateChoiceModules.test(i))||!inputs.some(i=>i.includes('party-formation-choice-disabled:party-formation-choice-disabled')))throw Error('party_formation_private_choice_isolation_failed');
 const file=result.outputFiles[0],text=file.text.replace(/^\/\/ .*?node_modules\/\.pnpm\//gm,'// node_modules/.pnpm/');
 if(privateChoiceModules.test(text)||text.includes('prepareChoiceEncounterV2')||!text.includes('choice_authority_disabled_for_party_formation'))throw Error('party_formation_private_choice_output_isolation_failed');
 if(!text.includes(productionOrigin)||!text.includes('party_formation_production_origin_required')||!text.includes('PARTY_FORMATION_AUTHORITY_V1')||!text.includes('party_formation_rpc_not_allowed'))throw Error('party_formation_missing_production_fence');
 if(check&&readFileSync(outfile,'utf8')!==text)throw Error('party_formation_production_bundle_stale');
 if(write){mkdirSync(path.dirname(outfile),{recursive:true});writeFileSync(outfile,text);}
 return {content:text,manifest:{kind:'party-formation-production-v1',productionOrigin,canonicalCoop:false,partyOnly:true,sha256:createHash('sha256').update(text).digest('hex'),bytes:Buffer.byteLength(text)}};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const args=process.argv.slice(2),check=args.includes('--check');
 if(args.length!==(check?2:1)||args[0]!==PARTY_FORMATION_PRODUCTION_ACK)throw Error('Usage: node tools/build-party-formation-production.mjs '+PARTY_FORMATION_PRODUCTION_ACK+' [--check]');
 console.log(JSON.stringify((await buildPartyFormationProductionArtifact({ack:args[0],check,write:!check})).manifest,null,2));
}
