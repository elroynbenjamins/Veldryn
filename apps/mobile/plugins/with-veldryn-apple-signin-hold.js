// Expo auto-applies the installed expo-apple-authentication plugin during prebuild.
// A config-level usesAppleSignIn=false alone does not remove its entitlement.
// Register the removal as an entitlement mod on the explicit production config:
// Expo's later auto-registered mods run before this earlier user mod.
const {withEntitlementsPlist}=require('expo/config-plugins');
const {appleSignInHeld}=require('./apple-signin-hold-policy');
const entitlement='com.apple.developer.applesignin';
function removeAppleSignInEntitlement(entitlements){
  const next={...entitlements};
  delete next[entitlement];
  return next;
}
module.exports=function withVeldrynAppleSignInHold(config){
  if(!appleSignInHeld(process.env))return config;
  return withEntitlementsPlist(config,mod=>{
    mod.modResults=removeAppleSignInEntitlement(mod.modResults);
    return mod;
  });
};
module.exports.removeAppleSignInEntitlement=removeAppleSignInEntitlement;
