#!/usr/bin/env node
/**
 * Fail-closed merge fence for Veldryn systems that have development foundations
 * on main but are not approved for public activation. Zero external packages.
 *
 * This guards against accidental release in routine consolidation. An actual
 * launch must deliberately update these assertions along with release approval,
 * staged schema/Edge deployment, device QA, and rollback evidence.
 */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const paths={
  flags:'apps/mobile/src/core/release-flags.ts',
  eas:'apps/mobile/eas.json',
  socialGate:'apps/mobile/src/online/social-identity-client-gate.ts',
  routes:'apps/mobile/src/core/feature-hub-routes.ts',
  app:'apps/mobile/App.tsx',
  store:'apps/mobile/src/screens/StoreScreen.tsx',
  worldScreen:'apps/mobile/src/screens/WorldScreen.tsx',
  cosmeticGrant:'backend/src/server/control-center/profile-cosmetic-grant-service-v1.ts',
  worldRead:'backend/online/world-boss-current-read-route-v52.ts',
  worldAction:'backend/online/world-boss-current-action-v62.ts',
  worldGate:'backend/online/world-boss-gate-attestation-v63.ts',
  worldRuntime:'backend/online/world-boss-action-runtime-v64.ts',
  worldMobile:'apps/mobile/src/core/world-boss-action-request-v65.ts',
  worldErasure:'backend/online/world-boss-account-erasure-v56.ts',
  worldPrivacy:'backend/online/world-boss-account-privacy-v58.ts',
  worldTonic:'backend/online/world-boss-tonic-v58.ts',
  worldChest:'backend/src/server/combat/world-boss-chests-v58.ts',
  worldChestProof:'backend/src/server/combat/world-boss-chest-proof-v59.ts',
  worldChestResolution:'backend/src/server/combat/world-boss-chest-resolution-v60.ts',
  worldChestGateway:'backend/src/server/combat/world-boss-chest-settlement-v61.ts',
  worldChestEquipment:'backend/src/server/combat/world-boss-gathering-instance-v62.ts',
  worldChestPg:'backend/src/server/combat/world-boss-chest-private-pg-v63.ts',
  worldChestGathering:'backend/src/server/combat/world-boss-gathering-loot-v64.ts',
  worldChestTier:'backend/src/server/combat/world-boss-tier-policy-v67.ts',
  partyRead:'backend/online/party-event-read-route-v39.ts',
  guildProof:'backend/src/server/combat/guild-pve-reward-proof-v14.ts',
};
const realRead=(p)=>readFileSync(resolve(root,p),'utf8');
const migrationDir='backend/supabase/migrations';
const realMigrations=()=>readdirSync(resolve(root,migrationDir));

function check(read,migrations){
  const failures=[];
  const loaded=new Map();
  for(const [key,path] of Object.entries(paths)){
    try{loaded.set(key,read(path));}
    catch{failures.push('Missing release fence source: '+path);}
  }
  const source=(key)=>loaded.get(key)??'';
  const requireExportFalse=(key,name)=>{
    const re=new RegExp('(?:^|\\n)\\s*export\\s+const\\s+'+name+'\\s*=\\s*false(?:\\s+as\\s+const)?\\s*;','m');
    if(!re.test(source(key)))failures.push(name+' must be explicitly exported as false');
  };
  for(const name of ['PLAYER_MARKET_RELEASED','MARKET_AUTHENTICATED_SERVICE_READY'])
    requireExportFalse('flags',name);
  // Shared gameplay and backend bundles remain immutable and disabled.
  requireExportFalse('flags','ACCOUNT_SOCIAL_IDENTITY_RELEASED');
  requireExportFalse('flags','PROFILE_ANIMATED_COSMETICS_RELEASED');
  // PROFILE_COSMETICS_STORE_RELEASED is true since 2.0.6 — no longer fenced.
  // Owner-requested UI pause: keep the optional encounters behind an explicit false gate.
  if(!/const\s+OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE\s*=\s*false\s*;/.test(source('worldScreen')))
    failures.push('Optional regional encounters must remain hidden');
  if(!/\{OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE&&sunscar&&onRegionalRewardsChanged\?\s*<RegionalCombatPanel\b/.test(source('worldScreen')))
    failures.push('Optional regional encounter render must remain gated');
  if(!/const\s+extraContent\s*=\s*!!storyRegion\|\|\(OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE&&sunscar&&!!onRegionalRewardsChanged\)\|\|frostmarch\s*;/.test(source('worldScreen')))
    failures.push('Regional story and Frostmarch progress must remain accessible independently of optional encounters');
  requireExportFalse('cosmeticGrant','PROFILE_COSMETIC_COMMERCE_GRANTS_LIVE');
  const store=source('store');
  if(!/const\s+STORE_COSMETICS_VISIBLE\s*=\s*PROFILE_COSMETICS_STORE_RELEASED\s*;/.test(store))
    failures.push('Cosmetics Store tab must remain bound to its explicit release flag');
  if(!/STORE_COSMETICS_VISIBLE&&section==='Cosmetics'\?\s*<StoreCosmeticsCatalog\s+state=\{state\}/.test(store))
    failures.push('Cosmetics catalog render must remain behind the store release fence');
  // Client-only Social Names gate supports staged QA and a deliberate later
  // production build. Both paths must match channel, backend and explicit opt-in.
  // The shared gameplay/Edge flag remains false irrespective of build profile.
  const gate=source('socialGate');
  const socialStagingFlag=/const\s+STAGING_SOCIAL_IDENTITY_PREVIEW\s*=\s*\(\s*process\.env\.EXPO_PUBLIC_RELEASE_CHANNEL==='staging'&&\s*process\.env\.EXPO_PUBLIC_SUPABASE_URL==='https:\/\/iqfmmpvwanvvmxcftfxw\.supabase\.co'&&\s*process\.env\.EXPO_PUBLIC_SOCIAL_NAMES_STAGING_PREVIEW==='true'\s*\);/;
  const socialProductionFlag=/const\s+PRODUCTION_SOCIAL_NAME_LAUNCH\s*=\s*\(\s*process\.env\.EXPO_PUBLIC_RELEASE_CHANNEL==='production'&&\s*process\.env\.EXPO_PUBLIC_SUPABASE_URL==='https:\/\/nyjwigipamnvpdvpauuv\.supabase\.co'&&\s*process\.env\.EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED==='true'\s*\);/;
  const socialExport=/export\s+const\s+ACCOUNT_SOCIAL_IDENTITY_RELEASED\s*=\s*STAGING_SOCIAL_IDENTITY_PREVIEW\|\|PRODUCTION_SOCIAL_NAME_LAUNCH\s*;/;
  if(!socialStagingFlag.test(gate)||!socialProductionFlag.test(gate)||!socialExport.test(gate)||
     /from\s+['"]\.\.\/core\/release-flags['"]/.test(gate))
    failures.push('Mobile Social Names must require isolated staging and production channel, project and opt-in checks');
  try{
    const builds=JSON.parse(source('eas')).build;
    if(builds?.staging?.distribution!=='internal'||
       builds?.staging?.env?.EXPO_PUBLIC_RELEASE_CHANNEL!=='staging'||
       builds?.staging?.env?.EXPO_PUBLIC_SUPABASE_URL!=='https://iqfmmpvwanvvmxcftfxw.supabase.co'||
       builds?.staging?.env?.EXPO_PUBLIC_SOCIAL_NAMES_STAGING_PREVIEW!=='true'||
       builds?.production?.env?.EXPO_PUBLIC_RELEASE_CHANNEL!=='production'||
       builds?.production?.env?.EXPO_PUBLIC_SUPABASE_URL!=='https://nyjwigipamnvpdvpauuv.supabase.co'||
       builds?.production?.env?.EXPO_PUBLIC_SOCIAL_NAMES_STAGING_PREVIEW!=='false'||
       builds?.production?.env?.EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED!=='true')
      failures.push('Social Names staging/production EAS build-profile isolation drift');
  }catch{failures.push('EAS release profiles are missing or invalid');}
  requireExportFalse('worldRead','WORLD_BOSS_V52_READ_ROUTE_LIVE');
  requireExportFalse('worldAction','WORLD_BOSS_V62_ACTION_HTTP_LIVE');
  requireExportFalse('worldGate','WORLD_BOSS_V63_GATE_ATTESTATION_LIVE');
  requireExportFalse('worldRuntime','WORLD_BOSS_V64_PRIVATE_COMPOSITION_LIVE');
  requireExportFalse('worldMobile','WORLD_BOSS_V65_MOBILE_ACTIONS_LIVE');
  requireExportFalse('worldErasure','WORLD_BOSS_V56_ERASURE_LIVE');
  requireExportFalse('worldPrivacy','WORLD_BOSS_V58_PRIVATE_READ_LIVE');
  requireExportFalse('worldTonic','WORLD_BOSS_V58_TONIC_LIVE');
  requireExportFalse('worldChest','WORLD_BOSS_CHESTS_V58_RELEASED');
  requireExportFalse('worldChestProof','WORLD_BOSS_CHEST_PROOF_V59_LIVE');
  requireExportFalse('worldChestResolution','WORLD_BOSS_CHEST_RESOLUTION_V60_LIVE');
  requireExportFalse('worldChestGateway','WORLD_BOSS_CHEST_GATEWAY_V61_LIVE');
  requireExportFalse('worldChestEquipment','WORLD_BOSS_GATHERING_INSTANCE_V62_LIVE');
  requireExportFalse('worldChestPg','WORLD_BOSS_CHEST_PRIVATE_PG_V63_LIVE');
  requireExportFalse('worldChestGathering','WORLD_BOSS_GATHERING_LOOT_V64_LIVE');
  requireExportFalse('worldChestTier','WORLD_BOSS_TIER_POLICY_V67_LIVE');
  requireExportFalse('partyRead','PARTY_EVENT_READ_ROUTE_V39_MOUNTED');
  requireExportFalse('guildProof','GUILD_PVE_V14_LIVE');

  if(!/export\s+const\s+FEATURE_HUB_QA_ENABLED\s*=\s*typeof\s+__DEV__\s*!==\s*['"]undefined['"]\s*&&\s*__DEV__\s*===\s*true\s*;/.test(source('routes')))
    failures.push('Feature hub preview navigation must remain __DEV__ only');
  const app=source('app');
  if(!/if\s*\(\s*isFeatureHubPreviewRoute\(destination\)\s*&&\s*!FEATURE_HUB_QA_ENABLED\s*\)\s*return\s*;/.test(app))
    failures.push('Feature hub navigation must reject non-QA routes');
  if(!/\{\s*FEATURE_HUB_QA_ENABLED\s*&&\s*isFeatureHubPreviewRoute\(tab\)\s*&&\s*ModePreview\s*\?\s*<ModePreview\b/.test(app))
    failures.push('ModePreview render must retain the QA and route guards');
  // The preview shows the real screens on sample data. Only a development build may contain it.
  if(!/=\s*__DEV__\s*\?\s*require\(['"]\.\/src\/dev\/ModePreview['"]\)\.default\s*:\s*null\s*;/.test(app)||(app.match(/dev\/ModePreview['"]/g)||[]).length!==1)
    failures.push('ModePreview must be loaded in development builds only');
  if((app.match(/<ModePreview\b/g)||[]).length>1)failures.push('ModePreview must be shown in one guarded place only');
  const component=app.match(/<ModePreview\b([\s\S]*?)\/>/);
  if(!component)failures.push('ModePreview usage missing');
  else if(/\{\s*\.\.\./.test(component[1])||/\b(?:partyEventReadCurrent|partyEventAccountId|partyEventStatus|worldBossReadCurrent|worldBossAccountId|worldBossStatus)\s*=/.test(component[1]))
    failures.push('Live provider/account/status props must not be bound to hidden feature previews');

  if(!/if\s*\(\s*!\s*WORLD_BOSS_V56_ERASURE_LIVE\s*\)/.test(source('worldErasure'))||
     !/throw\s+Error\(['"]world_boss_v56_runtime_disabled['"]\)/.test(source('worldErasure')))
    failures.push('World Boss account erasure must fail closed before execution');
  if(!/canClaim\s*:\s*false\s*,\s*proposedTokenAmount\s*:\s*null/.test(source('guildProof')))
    failures.push('Guild PvE entitlement proof must remain nonpaying');

  // These draft migration vintages were reviewed as documentation/rollback-only.
  // Never silently promote them to the executable Supabase migrations directory.
  if(migrations.some(name=>/^202611(?:13|15)\d{6}_party_event_/i.test(name)))
    failures.push('Hidden Party Event migrations must not be executable');
  if(migrations.some(name=>/^202611(?:17|18|19)\d{6}_world_boss_/i.test(name)))
    failures.push('Hidden World Boss migrations must not be executable');
  return failures;
}

function selfTest(){
  const fixtures=new Map(Object.values(paths).map(path=>[path,realRead(path)]));
  const read=(p)=>fixtures.get(p);
  const migrations=realMigrations();
  assert.deepEqual(check(read,migrations),[],'Current main must pass baseline guard');
  const mutations=[
    ['regional-combat-reenabled',paths.worldScreen,'OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE=false','OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE=true'],
    ['regional-combat-gate-bypass',paths.worldScreen,'{OPTIONAL_REGIONAL_ENCOUNTERS_VISIBLE&&sunscar&&onRegionalRewardsChanged?','{sunscar&&onRegionalRewardsChanged?'],
    ['regional-story-container-hidden',paths.worldScreen,'||frostmarch;',';'],
    ['market-auth-release',paths.flags,'MARKET_AUTHENTICATED_SERVICE_READY=false','MARKET_AUTHENTICATED_SERVICE_READY=true'],
    ['social-name-shared-flag-bypass',paths.flags,'ACCOUNT_SOCIAL_IDENTITY_RELEASED=false','ACCOUNT_SOCIAL_IDENTITY_RELEASED=true'],
    ['profile-cosmetics-render-release',paths.flags,'PROFILE_ANIMATED_COSMETICS_RELEASED=false','PROFILE_ANIMATED_COSMETICS_RELEASED=true'],
    ['profile-cosmetics-store-bypass',paths.store,'const STORE_COSMETICS_VISIBLE=PROFILE_COSMETICS_STORE_RELEASED;','const STORE_COSMETICS_VISIBLE=true;'],
    ['profile-cosmetics-grant-release',paths.cosmeticGrant,'PROFILE_COSMETIC_COMMERCE_GRANTS_LIVE=false','PROFILE_COSMETIC_COMMERCE_GRANTS_LIVE=true'],
    ['social-name-production-bypass',paths.socialGate,"process.env.EXPO_PUBLIC_RELEASE_CHANNEL==='staging'","true"],
    ['social-name-project-bypass',paths.socialGate,"process.env.EXPO_PUBLIC_SUPABASE_URL==='https://iqfmmpvwanvvmxcftfxw.supabase.co'","true"],
    ['social-name-eas-prod-bypass',paths.eas,'"EXPO_PUBLIC_SOCIAL_NAMES_STAGING_PREVIEW": "false"','"EXPO_PUBLIC_SOCIAL_NAMES_STAGING_PREVIEW": "true"'],
    ['social-name-prod-channel-bypass',paths.socialGate,"process.env.EXPO_PUBLIC_RELEASE_CHANNEL==='production'","true"],
    ['social-name-prod-project-bypass',paths.socialGate,"process.env.EXPO_PUBLIC_SUPABASE_URL==='https://nyjwigipamnvpdvpauuv.supabase.co'","true"],
    ['social-name-prod-optin-bypass',paths.socialGate,"process.env.EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED==='true'","true"],
    ['social-name-eas-activation-disabled',paths.eas,'"EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED": "true"','"EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED": "false"'],
    ['preview-release',paths.routes,"typeof __DEV__!=='undefined'&&__DEV__===true",'true'],
    ['erasure-release',paths.worldErasure,'WORLD_BOSS_V56_ERASURE_LIVE=false','WORLD_BOSS_V56_ERASURE_LIVE=true'],
    ['read-endpoint-release',paths.worldRead,'WORLD_BOSS_V52_READ_ROUTE_LIVE=false','WORLD_BOSS_V52_READ_ROUTE_LIVE=true'],
    ['world-action-release',paths.worldAction,'WORLD_BOSS_V62_ACTION_HTTP_LIVE=false','WORLD_BOSS_V62_ACTION_HTTP_LIVE=true'],
    ['world-private-reader-release',paths.worldPrivacy,'WORLD_BOSS_V58_PRIVATE_READ_LIVE=false','WORLD_BOSS_V58_PRIVATE_READ_LIVE=true'],
    ['world-tonic-release',paths.worldTonic,'WORLD_BOSS_V58_TONIC_LIVE=false','WORLD_BOSS_V58_TONIC_LIVE=true'],
    ['world-chest-claim-release',paths.worldChestGateway,'WORLD_BOSS_CHEST_GATEWAY_V61_LIVE=false','WORLD_BOSS_CHEST_GATEWAY_V61_LIVE=true'],
    ['world-chest-pg-release',paths.worldChestPg,'WORLD_BOSS_CHEST_PRIVATE_PG_V63_LIVE=false','WORLD_BOSS_CHEST_PRIVATE_PG_V63_LIVE=true'],
    ['world-chest-gear-release',paths.worldChestEquipment,'WORLD_BOSS_GATHERING_INSTANCE_V62_LIVE=false','WORLD_BOSS_GATHERING_INSTANCE_V62_LIVE=true'],
    ['world-chest-tier-release',paths.worldChestTier,'WORLD_BOSS_TIER_POLICY_V67_LIVE=false','WORLD_BOSS_TIER_POLICY_V67_LIVE=true'],
    ['world-gate-release',paths.worldGate,'WORLD_BOSS_V63_GATE_ATTESTATION_LIVE=false','WORLD_BOSS_V63_GATE_ATTESTATION_LIVE=true'],
    ['world-runtime-release',paths.worldRuntime,'WORLD_BOSS_V64_PRIVATE_COMPOSITION_LIVE=false','WORLD_BOSS_V64_PRIVATE_COMPOSITION_LIVE=true'],
    ['world-mobile-release',paths.worldMobile,'WORLD_BOSS_V65_MOBILE_ACTIONS_LIVE=false','WORLD_BOSS_V65_MOBILE_ACTIONS_LIVE=true'],
    ['guild-claim-release',paths.guildProof,'canClaim:false,proposedTokenAmount:null','canClaim:true,proposedTokenAmount:5'],
    ['provider-wiring',paths.app,'<ModePreview route={tab}','<ModePreview worldBossReadCurrent={readWorldBoss} route={tab}'],
    ['spread-wiring',paths.app,'<ModePreview route={tab}','<ModePreview {...provider} route={tab}'],
    ['preview-in-release-bundle',paths.app,"=__DEV__?require('./src/dev/ModePreview').default:null;","=require('./src/dev/ModePreview').default;"],
    ['preview-render-bypass',paths.app,'FEATURE_HUB_QA_ENABLED&&isFeatureHubPreviewRoute(tab)&&ModePreview?','isFeatureHubPreviewRoute(tab)&&ModePreview?'],
    ['preview-nav-bypass',paths.app,'if(isFeatureHubPreviewRoute(destination)&&!FEATURE_HUB_QA_ENABLED)return;','if(isFeatureHubPreviewRoute(destination))return;'],
  ];
  for(const [label,path,before,after] of mutations){
    const original=fixtures.get(path);
    assert.ok(original.includes(before),'Missing expected mutation anchor: '+label);
    fixtures.set(path,original.replace(before,after));
    assert.ok(check(read,migrations).length>0,'Guard did not detect: '+label);
    fixtures.set(path,original);
  }
  assert.ok(check(read,[...migrations,'20261113041500_party_event_receipt_ledger_v11.sql']).length>0,
    'Guard did not detect Party Event migration promotion');
  assert.ok(check(read,[...migrations,'20261118140000_world_boss_public_raid.sql']).length>0,
    'Guard did not detect World Boss migration promotion');
  console.log('PASS: hidden feature fence enforces approved production Social Names opt-in and catches unsafe release regressions');
}
const failures=check(realRead,realMigrations());
if(failures.length){
  for(const problem of failures)console.error('HIDDEN RELEASE FENCE: '+problem);
  process.exitCode=1;
}else{
  console.log('PASS: production Social Names requires exact build opt-in; World Boss, Party Events, Guild PvE and Market remain release-disabled');
  if(process.argv.includes('--self-test'))selfTest();
}
