// Run during the EAS post-install hook, before Metro bundles the app.
const assert = require('node:assert/strict');
const config = require('../eas.json');

function assertIosTestflightEnvironment(env) {
  if (!['ios-testflight', 'ios-development'].includes(env.EAS_BUILD_PROFILE)) return;
  assert.equal(env.EAS_BUILD_PLATFORM, 'ios', 'Selected iOS staging profile is iOS only');
  const stage = config.build.staging.env;
  const expected = {...stage, ...config.build[env.EAS_BUILD_PROFILE].env};
  assert.equal(expected.EXPO_PUBLIC_SUPABASE_URL, 'https://iqfmmpvwanvvmxcftfxw.supabase.co');
  assert.equal(expected.EXPO_PUBLIC_COOP_API_URL, 'https://iqfmmpvwanvvmxcftfxw.supabase.co/functions/v1/coop');
  assert.equal(expected.EXPO_PUBLIC_RELEASE_CHANNEL, 'staging');
  assert.notEqual(expected.EXPO_PUBLIC_SUPABASE_ANON_KEY, config.build.production.env.EXPO_PUBLIC_SUPABASE_ANON_KEY);
  for (const [key, value] of Object.entries(expected)) {
    assert.ok(env[key] === value, 'Invalid TestFlight environment: ' + key);
  }
  assert.ok(!env.EXPO_PUBLIC_IOS_SMOKE_RUN_ID, 'CI smoke marker must not be used by human testers');
}
module.exports = {assertIosTestflightEnvironment};
