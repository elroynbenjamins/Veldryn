// Load exactly the same staging environment for Metro as the EAS iOS development build.
const assert = require('node:assert/strict');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const config = require('../eas.json');
const {assertIosTestflightEnvironment} = require('./assert-ios-testflight.cjs');

function stagingMetroEnv(base = process.env) {
  const env = {...base, ...config.build.staging.env, ...config.build['ios-development'].env};
  delete env.EXPO_PUBLIC_IOS_SMOKE_RUN_ID;
  assertIosTestflightEnvironment({...env,EAS_BUILD_PROFILE:'ios-development',EAS_BUILD_PLATFORM:'ios'});
  return env;
}
function main() {
  const args = process.argv.slice(2);
  assert.ok(args.length === 0 || (args.length === 1 && args[0] === '--tunnel'), 'Usage: node scripts/start-ios-development.cjs [--tunnel]');
  const root = path.resolve(__dirname,'..');
  try { require.resolve('expo-dev-client/package.json',{paths:[root]}); }
  catch { throw new Error('Install SDK-matched expo-dev-client first: pnpm exec expo install expo-dev-client --pnpm'); }
  const expoCli = path.join(path.dirname(require.resolve('expo/package.json',{paths:[root]})),'bin','cli');
  const result = spawnSync(process.execPath,[expoCli,'start','--dev-client',...args],{cwd:root,env:stagingMetroEnv(),stdio:'inherit'});
  if(result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
if(require.main === module) main();
module.exports = {stagingMetroEnv};
