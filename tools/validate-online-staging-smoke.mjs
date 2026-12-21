import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import path from 'node:path';

const root=path.resolve(import.meta.dirname,'..');
const smoke=fs.readFileSync(path.join(root,'tools','online-staging-smoke.mjs'),'utf8');
const syntax=spawnSync(process.execPath,['--check',path.join(root,'tools','online-staging-smoke.mjs')],{encoding:'utf8'});
if(syntax.status!==0)throw new Error(`Staging smoke script syntax check failed: ${syntax.stderr||syntax.error||'unknown error'}`);
const mobilePackage=JSON.parse(fs.readFileSync(path.join(root,'apps','mobile','package.json'),'utf8'));
function need(value,label){if(!smoke.includes(value))throw new Error(`online staging smoke contract missing ${label}: ${value}`);}

for(const [value,label] of [
 ['ONLINE_SMOKE_CONFIRM','explicit write confirmation'],
 ['I_UNDERSTAND_STAGING_WRITES','write confirmation value'],
 ['ONLINE_SMOKE_EMAIL','dedicated test account configuration'],
 ['/auth/v1/token?grant_type=password','Supabase password authentication'],
 ['${base}/functions/v1/${candidateEndpoint(endpoint)}','authenticated Edge endpoint builder'],
 ["const gameplay=(method,body)=>edge('gameplay',method,body)",'authoritative gameplay endpoint binding'],
 ["gameplay('GET')",'authenticated snapshot read'],
 ["type:'settings'",'safe no-op mutation'],
 ['expectedVersion:before.version','optimistic version contract'],
 ['Dedicated smoke account must be idle','idle staging-account guard'],
 ['Repeated gameplay receipt was not idempotent','idempotent retry assertion'],
 ['await repairSelectedBuildFixture(before.state.character.id)','authoritative QA build fixture repair'],
 ['/functions/v1/choice-loadouts-staging','fixture repair through the staging choice endpoint'],
 ["new URL('../apps/mobile/eas.json'",'configured staging origin verification'],
 ["configuredUrl.origin!==expectedStagingUrl.origin",'production URL rejection'],
 ["'x-app-version':appVersion",'version header for mandatory-update gate'],
 ["'x-app-platform':'android'",'Android platform header for mandatory-update gate'],
 ["new URL('../apps/mobile/app.json'",'version sourced from mobile build metadata'],
 ["edge('coop/entry','GET')",'authenticated co-op dungeon entry read'],
 ["Array.isArray(entry.dungeons)",'co-op dungeon projection verification'],
])need(value,label);
if(mobilePackage.scripts?.['test:online-staging-smoke']!=='node ../../tools/online-staging-smoke.mjs')throw new Error('mobile package must expose the staging smoke command');
console.log('PASS: opt-in staging gameplay smoke contract');

const eas=JSON.parse(fs.readFileSync(path.join(root,'apps','mobile','eas.json'),'utf8')).build;
if(eas.staging.env.EXPO_PUBLIC_REMEMBRANCE_2026!=='true')throw Error('Staging must compile the Remembrance client');
// Remembrance was approved for production builds on 2026-12-21; preview and development stay off.
if(eas.production.env?.EXPO_PUBLIC_REMEMBRANCE_2026!=='true')throw Error('Production must compile the approved Remembrance client');
for(const p of ['preview','development'])if(eas[p].env?.EXPO_PUBLIC_REMEMBRANCE_2026==='true')throw Error('Remembrance client flag must remain off in preview and development builds');
for(const [value,label] of [['ONLINE_SMOKE_REMEMBRANCE_SEALED','explicit sealed-route check'],["['remembrance','remembrance-archive']",'both private routes'],['payload.accountId!==session.user.id||payload.view!==null','authenticated scoped null view'],["get('cache-control')",'private no-store response'],['denied.status!==405','GET-only contract']])need(value,label);
console.log('PASS: staging and production Remembrance flag and optional private-route smoke contract');

for(const [value,label] of [
 ['ONLINE_SMOKE_CANDIDATE_SUFFIX','isolated alias mode'],
 ['ONLINE_SMOKE_ACCOUNT_ID','dedicated account identity'],
 ['session.user.id!==process.env.ONLINE_SMOKE_ACCOUNT_ID','account fence'],
 ["base!=='https://iqfmmpvwanvvmxcftfxw.supabase.co'",'explicit staging pin'],
 ['coop-qa-${candidateSuffix}/${endpoint}','canonical co-op route suffix'],
 ['denied.status!==401','unauthenticated route rejection'],
 ['gameplayGetSamplesMs','bounded GET latency comparison'],
])need(value,label);
console.log('PASS: isolated candidate alias and account-fence contract');

for(const [value,label] of [
 ["const iosHeaders={...gameplayHeaders,'x-app-platform':'ios'}",'iOS version header overrides platform only'],
 ["await probeIosCandidateRead({accountId:session.user.id",'iOS dedicated account binding'],
 ["await read('gameplay')",'iOS authenticated gameplay read'],
 ["await read('coop/entry')",'iOS authenticated co-op read'],
 ["method:'GET',headers:iosHeaders",'read-only iOS probe'],
 ["ios_version_headers_authenticated_reads",'iOS evidence in success summary'],
])need(value,label);
// The snapshot is re-read after a stale rehearsal is recovered, so the
// binding is a let; match the first read, which is still the one the
// read-only iOS probe has to come before.
if(smoke.indexOf('await probeIosCandidateRead({accountId:session.user.id')>=smoke.indexOf("before=await gameplay('GET');"))throw Error('iOS probe must precede settings mutation');
console.log('PASS: isolated iOS candidate read probe before Android write');

need('if(candidateSuffix)await preflightIndependentIosPolicy','independent iOS policy preflight before auth');
if(smoke.indexOf('if(candidateSuffix)await preflightIndependentIosPolicy')>=smoke.indexOf('/auth/v1/token?grant_type=password'))throw Error('Policy preflight must precede authentication');
const policyTest=spawnSync(process.execPath,[path.join(root,'tools','validate-ios-staging-policy-preflight.mjs')],{encoding:'utf8'});
if(policyTest.status!==0)throw Error(policyTest.stderr||policyTest.error||'iOS preflight tests failed');
console.log(policyTest.stdout.trim());
