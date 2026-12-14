// Release hold overlay. Keep the opt-in native QA capability in app.json.
// Expo auto-applies installed native package plugins during prebuild, even
// when absent from the explicit plugins array. The production-only mod
// removes that auto-injected entitlement from the actual native project.
const HOLD_PLUGIN='./plugins/with-veldryn-apple-signin-hold';
function appleSignInHeld(env) {
  // The runtime hard-disables production Apple linking until revocation is ready.
  // Never allow an environment flag to accidentally diverge from that policy.
  return env.EXPO_PUBLIC_RELEASE_CHANNEL === 'production' || env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED === 'false';
}
function applyAppleSignInHold(config, env) {
  if (!appleSignInHeld(env)) return config;
  const plugins = (config.plugins ?? []).filter(
    plugin => !['expo-apple-authentication',HOLD_PLUGIN].includes(Array.isArray(plugin) ? plugin[0] : plugin));
  const ios={...config.ios,usesAppleSignIn:false};
  if(ios.entitlements){
    ios.entitlements={...ios.entitlements};
    delete ios.entitlements['com.apple.developer.applesignin'];
  }
  return {...config,ios,plugins:[...plugins,HOLD_PLUGIN]};
}
module.exports = ({config}) => applyAppleSignInHold(config, process.env);
module.exports.applyAppleSignInHold = applyAppleSignInHold;
