// One gate for the Apple sign-in release hold.
//
// app.config.js decides whether to strip the capability from the Expo config, and
// with-veldryn-apple-signin-hold decides whether to strip the entitlement Expo
// auto-injects into the native project. Both must answer the same question. They
// used to carry the condition separately, and the mod's copy stayed narrower --
// production channel only -- so a TestFlight build with Apple linking disabled
// shipped the auto-injected entitlement while every config-level check passed.
//
// The runtime hard-disables production Apple linking until revocation is ready, so
// an environment flag must never be able to diverge from that policy: production is
// held whatever the flag says.
function appleSignInHeld(env){
  return env.EXPO_PUBLIC_RELEASE_CHANNEL==='production'||env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED==='false';
}
module.exports={appleSignInHeld};
