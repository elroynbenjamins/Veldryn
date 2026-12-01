// Expo's Android namespace is expo.core, but its ReactPackage class lives in
// expo.modules. Keep autolinking explicit when resolving pnpm package symlinks.
module.exports = {
  dependencies: {
    // Native Google sign-in is Android-only in VELDRYN. Do not bring its
    // unused GoogleSignIn/AppCheck CocoaPods dependency chain into iOS.
    'react-native-nitro-google-signin': { platforms: { ios: null } },
    expo: {
      platforms: {
        android: { packageImportPath: 'import expo.modules.ExpoModulesPackage;' },
      },
    },
  },
};
