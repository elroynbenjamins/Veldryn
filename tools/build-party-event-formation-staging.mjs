/** Private, explicit Party Event B build. Never used by build-online.mjs,
 * canonical production bundles, deployment scripts, or public request flags.
 * No network calls, credentials, deploy command, or output under the repo. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(path.join(root,'backend/package.json'));
const {build}=require('esbuild');
export const PRIVATE_PARTY_STAGING_ACK='I_UNDERSTAND_PRIVATE_PARTY_STAGING_ONLY';
export const PRIVATE_PARTY_STAGING_ORIGIN='https://iqfmmpvwanvvmxcftfxw.supabase.co';
const productionOrigin='https://nyjwigipamnvpdvpauuv.supabase.co';
const entry=path.join(root,'backend/online/coop-edge.ts');
const requiredInputs=[
 '/online/coop-loadout.ts','/src/server/combat/v2/skill-build-compiler.ts',
 '/src/server/combat/v2/resource-runtime.ts','/src/server/combat/v2/party-event-target-authority-v1.ts',
 '/src/server/party/weekly-party-formation-v1.ts',
];
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const replaceOnce=(source,anchor,replacement)=>{
 if(source.split(anchor).length!==2)throw Error('party_event_private_staging_entry_changed');
 return source.replace(anchor,replacement);
};
/** Literal server-service attestation only in this separately invoked build.
 * Existing release-gate, Auth verifier, environment tree/skill timestamps and
 * RPC service-key boundary are preserved verbatim. */
function stagingEntryPlugin(){
 return {name:'private-party-staging-entry-only',setup(esbuild){
  esbuild.onLoad({filter:/coop-edge\.ts$/},async args=>{
   if(path.resolve(args.path)!==entry)throw Error('party_event_private_staging_wrong_entry');
   let source=await readFile(args.path,'utf8');
   if(source.includes('partyEventFormationAuthority:'))throw Error('party_event_private_staging_entry_changed');
   const configured="if(!url||!serviceKey||!anonKey)throw new Error('server_configuration_missing');";
   source=replaceOnce(source,configured,configured+"\nif(url!=="+JSON.stringify(PRIVATE_PARTY_STAGING_ORIGIN)+")throw Error('party_event_private_staging_origin_required');");
   const serve='Deno.serve(withReleaseGate(coopHandler({';
   source=replaceOnce(source,serve,'const privatePartyEventGatedHandler=withReleaseGate(coopHandler({\n partyEventFormationAuthority:true, // private build-time attestation; not a request option');
   // The private real compiler is not a generic co-op release. Only the
   // exact Party Event routes reach the existing authenticated/release gate.
   const close='}),releasePolicyLoader(url,anonKey)));';
   source=replaceOnce(source,close,`}),releasePolicyLoader(url,anonKey));
Deno.serve(async(request:Request)=>{
 const path=new URL(request.url).pathname;
 if(!/\\/coop\\/party-event(?:\\/(?:start|enroll|donate|path|loadout|strategy|reward|test|rankings|shop))?$/.test(path))
   return new Response(JSON.stringify({error:'party_event_private_staging_route_only'}),{status:404,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
 return privatePartyEventGatedHandler(request);
});`);
   return {contents:source,loader:'ts',resolveDir:path.dirname(args.path)};
  });
 }};
}
export async function buildPartyEventFormationStagingArtifact(acknowledgement){
 if(acknowledgement!==PRIVATE_PARTY_STAGING_ACK)throw Error('party_event_private_staging_opt_in_required');
 const pinned=JSON.parse(await readFile(path.join(root,'tools/staging-project.json'),'utf8'));
 if('https://'+pinned.id+'.supabase.co'!==PRIVATE_PARTY_STAGING_ORIGIN||pinned.name!=='Veldryn Staging 20260924'||PRIVATE_PARTY_STAGING_ORIGIN===productionOrigin)
  throw Error('party_event_private_staging_project_pin_mismatch');
 const route=await readFile(path.join(root,'backend/online/party-events.ts'),'utf8');
 const services=await readFile(path.join(root,'backend/online/gameplay.ts'),'utf8');
 // Engine-only branches can build an isolated rehearsal artifact while the
 // route gate is developed; manifest says wire absent, not a release claim.
 const normalizedRoute=route.replace(/\s+/g,'');
 const routeAttestationWired=normalizedRoute.includes('services.partyEventFormationAuthority===true&&coopSavedSkillCompilerAvailableV2()&&encounterTreeAuthorityActiveV2(services,Date.now())&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:services.coopSkillTreeAuthorityFromMs},Date.now())')&&services.replace(/\s+/g,'').includes('partyEventFormationAuthority?:boolean');
 const directory=await mkdtemp(path.join(tmpdir(),'veldryn-party-b-private-staging-'));
 const artifact=path.join(directory,'coop-party-b-staging.private.mjs');
 const result=await build({absWorkingDir:path.join(root,'backend'),entryPoints:[entry],outfile:artifact,
  bundle:true,format:'esm',platform:'neutral',external:['node:crypto'],target:'es2022',legalComments:'none',
  banner:{js:'// PRIVATE STAGING REHEARSAL ONLY — NOT THE CANONICAL CO-OP EDGE ARTIFACT.'},logLevel:'silent',write:false,metafile:true,
  // Deliberately do not use or alter the production isolation plugin.
  plugins:[stagingEntryPlugin()]});
 const inputs=Object.keys(result.metafile.inputs).map(i=>'/'+i.replaceAll('\\','/'));
 for(const required of requiredInputs)if(!inputs.some(input=>input.endsWith(required)))throw Error('party_event_private_staging_missing_real_input:'+required);
 if(inputs.some(input=>input.includes('live-edge-v2-disabled'))||result.outputFiles.length!==1)throw Error('party_event_private_staging_unexpected_shim');
 const file=result.outputFiles[0];
 if(!/partyEventFormationAuthority:\s*true\b/.test(file.text)||!file.text.includes('party_event_private_staging_origin_required')||!file.text.includes(PRIVATE_PARTY_STAGING_ORIGIN)||!file.text.includes('party_event_private_staging_route_only'))
  throw Error('party_event_private_staging_attestation_missing');
 await writeFile(artifact,file.contents,{flag:'wx',mode:0o600});
 const manifest={kind:'private-party-event-formation-staging-v1',stagingOrigin:PRIVATE_PARTY_STAGING_ORIGIN,
  canonicalProduction:false,partyEventOnly:true,routeAttestationWired,artifact:path.basename(artifact),sha256:sha(file.contents),bytes:file.contents.length,realV2Inputs:requiredInputs};
 await writeFile(path.join(directory,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600});
 return {directory,artifact,manifest};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 // No path override, production origin, or implicit flag. A human must opt in.
 assert.equal(process.argv.length,3,'Usage: node tools/build-party-event-formation-staging.mjs '+PRIVATE_PARTY_STAGING_ACK);
 const result=await buildPartyEventFormationStagingArtifact(process.argv[2]);
 console.log(JSON.stringify(result,null,2));
 if(!result.manifest.routeAttestationWired)console.log('PRIVATE ENGINE ONLY: route gate is not wired in this checkout; no B service availability claimed.');
}
