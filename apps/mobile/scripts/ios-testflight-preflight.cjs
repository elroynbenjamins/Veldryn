#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const app = require('../app.json').expo;
const mobile = require('../package.json');
const eas = require('../eas.json');
const {assertIosTestflightEnvironment} = require('./assert-ios-testflight.cjs');

function versionParts(label, value) {
  assert.ok(typeof value === 'string' && /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.test(value),
    label + ' must be a three-part numeric version');
  return value.split('.').map(BigInt);
}

function verify({nativeVersion, packageVersion, stagingMinimum, config = eas}) {
  const version = versionParts('Expo version', nativeVersion);
  const minimum = versionParts('Verified staging iOS minimum', stagingMinimum);
  assert.equal(nativeVersion, packageVersion, 'Expo and mobile package versions differ');
  const firstDifference = version.findIndex((part, i) => part !== minimum[i]);
  assert.ok(firstDifference === -1 || version[firstDifference] > minimum[firstDifference],
    'Candidate ' + nativeVersion + ' is below the verified staging iOS minimum ' + stagingMinimum);

  const profile = config.build['ios-testflight'];
  assert.equal(app.ios.bundleIdentifier, 'com.elroybenjamins.veldryn');
  const resolvedApp = require('../app.config.js').applyAppleSignInHold(app, {...config.build.staging.env,...profile.env});
  assert.equal(resolvedApp.ios.usesAppleSignIn, false, 'Apple sign-in is held for distributed builds');
  assert.equal(config.cli.appVersionSource, 'remote');
  assert.equal(profile.extends, 'staging');
  assert.equal(profile.distribution, 'store');
  assert.equal(profile.environment, 'preview');
  assert.equal(profile.autoIncrement, true);
  assert.equal(profile.ios.simulator, false);
  assert.equal(profile.env.EXPO_NO_DOTENV, '1');
  assert.equal(profile.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED, 'false');
  assert.equal(profile.env.EXPO_PUBLIC_GOOGLE_ACCOUNT_LINKING_ENABLED, 'false');
  assert.equal(profile.env.EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED, 'false');
  assert.ok(config.submit['ios-testflight'].ios, 'Missing iOS TestFlight submit profile');
  assertIosTestflightEnvironment({
    ...config.build.staging.env,
    ...profile.env,
    EAS_BUILD_PROFILE: 'ios-testflight',
    EAS_BUILD_PLATFORM: 'ios',
  });
}

if (require.main === module) {
  try {
    assert.equal(process.argv.length, 3,
      'Usage: node scripts/ios-testflight-preflight.cjs <verified-staging-ios-minimum>');
    verify({nativeVersion: app.version, packageVersion: mobile.version, stagingMinimum: process.argv[2]});
    console.log('Read-only TestFlight preflight passed for ' + app.version + ' against supplied staging minimum ' + process.argv[2]);
    console.log('No remote policy, signing, upload, App Store processing or physical-device checks were performed.');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = {verify};
