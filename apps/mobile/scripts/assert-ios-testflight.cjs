// Run during the EAS post-install hook, before Metro bundles the app.
const assert = require('node:assert/strict');
const config = require('../eas.json');

function assertIosTestflightEnvironment(env) {
  if (env.EAS_BUILD_PROFILE !== 'ios-testflight') return;
  assert.equal(env.EAS_BUILD_PLATFORM, 'ios', 'ios-testflight is iOS only');
  const stage = config.build.staging.env;
  const expected = {...stage, ...config.build['ios-testflight'].env};
  assert.equal(expected.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED, 'false', 'Apple sign-in is held for TestFlight');
  assert.equal(expected.EXPO_PUBLIC_SUPABASE_URL, 'https://iqfmmpvwanvvmxcftfxw.supabase.co');
  assert.equal(expected.EXPO_PUBLIC_COOP_API_URL, 'https://iqfmmpvwanvvmxcftfxw.supabase.co/functions/v1/coop');
  assert.equal(expected.EXPO_PUBLIC_RELEASE_CHANNEL, 'staging');
  assert.notEqual(expected.EXPO_PUBLIC_SUPABASE_ANON_KEY, config.build.production.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(env[key] === value, 'Invalid TestFlight environment: ' + key);
  }
  assert.ok(!env.EXPO_PUBLIC_IOS_SMOKE_RUN_ID, 'CI smoke marker must not be used by human testers');
}
// The generic production profile also serves Android. Never change its behavior.
function assertIosProductionEnvironment(env) {
  if (env.EAS_BUILD_PROFILE !== 'production' || env.EAS_BUILD_PLATFORM !== 'ios') return;
  const expected = config.build.production.env;
  assert.equal(expected.EXPO_PUBLIC_SUPABASE_URL, 'https://nyjwigipamnvpdvpauuv.supabase.co');
  assert.equal(expected.EXPO_PUBLIC_COOP_API_URL, 'https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/coop');
  assert.equal(expected.EXPO_PUBLIC_RELEASE_CHANNEL, 'production');
  assert.equal(expected.EXPO_PUBLIC_SOCIAL_NAMES_STAGING_PREVIEW, 'false');
  assert.notEqual(env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED, 'true', 'Production Apple sign-in is held back for 2.0');
  assert.notEqual(expected.EXPO_PUBLIC_SUPABASE_ANON_KEY, config.build.staging.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(env[key] === value, 'Invalid iOS production environment: ' + key);
  }
  assert.ok(!env.EXPO_PUBLIC_IOS_SMOKE_RUN_ID, 'CI smoke marker must not enter production');
}
module.exports = {assertIosTestflightEnvironment, assertIosProductionEnvironment};
