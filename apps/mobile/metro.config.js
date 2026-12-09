require('./scripts/repair-frostfall-currency-images.cjs').repairFrostfallCurrencyImages({verify:true});
const fs = require('node:fs');
const path = require('node:path');
const {getDefaultConfig} = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const backendSource = path.resolve(__dirname, '../../backend/src');
const sharedPackages = path.resolve(__dirname, '../../packages');
const appNodeModules = path.resolve(__dirname, 'node_modules');

// Shared backend source is bundled by the mobile app in some runtime paths.
// EAS does not install backend/node_modules, so any package imported by that
// shared source must resolve from the mobile app's installed dependencies.
config.resolver.nodeModulesPaths = [...new Set([
  ...(config.resolver.nodeModulesPaths || []),
  appNodeModules,
])];

// The mobile bundle imports both backend source and the shared Guild Shop
// catalogue. EAS and Android CI must include those sources in the archive.
// Never watch backend/node_modules or other installed workspaces.
const sharedSources = [backendSource, sharedPackages].filter(folder => fs.existsSync(folder));
if (sharedSources.length) {
  config.watchFolders = [...new Set([
    ...(config.watchFolders || []),
    ...sharedSources,
  ])];
}

// NodeNext requires explicit .js specifiers for dynamic imports. Metro bundles
// the TypeScript sources directly rather than the emitted Node.js files.
// Limit the compatibility alias to the two known lazy native auth imports.
const accountSource = path.resolve(__dirname, 'src/online/account.ts');
const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const name = context.originModulePath === accountSource &&
    (moduleName === './google-signin.js' || moduleName === './apple-signin.js')
    ? moduleName.slice(0, -3) : moduleName;
  return upstreamResolveRequest
    ? upstreamResolveRequest(context, name, platform)
    : context.resolveRequest(context, name, platform);
};

module.exports = config;
