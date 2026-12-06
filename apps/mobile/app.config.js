// Dynamic layer over app.json. app.json stays the single source for every
// shared value; this file only removes the Sign in with Apple capability from
// production builds while Apple sign-in is held back (Veldryn 2.0 ships with
// email/password and guest accounts on iOS).
//
// The capability comes from two places: `ios.usesAppleSignIn` and the
// `expo-apple-authentication` config plugin. Both add the
// com.apple.developer.applesignin entitlement, so both are removed together.
// Staging, TestFlight, simulator and local builds are untouched.
function appleSignInHeld(env) {
  return env.EXPO_PUBLIC_RELEASE_CHANNEL === 'production'
    && env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED !== 'true';
}
function applyAppleSignInHold(config, env) {
  if (!appleSignInHeld(env)) return config;
  const plugins = (config.plugins ?? []).filter(
    plugin => (Array.isArray(plugin) ? plugin[0] : plugin) !== 'expo-apple-authentication');
  return {...config, ios: {...config.ios, usesAppleSignIn: false}, plugins};
}
module.exports = ({config}) => applyAppleSignInHold(config, process.env);
module.exports.applyAppleSignInHold = applyAppleSignInHold;
