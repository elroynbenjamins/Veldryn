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

// NodeNext compilation requires explicit .js specifiers for these dynamic
// imports, while Metro bundles their TypeScript source. Restrict the alias
// to the two auth modules and their actual importing file.
const upstreamResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const accountSource = path.resolve(__dirname, 'src/online/account.ts');
  const nativeAuthSource = moduleName === './google-signin.js' || moduleName === './apple-signin.js';
  const request = context.originModulePath === accountSource && nativeAuthSource
    ? moduleName.slice(0, -3) : moduleName;
  return upstreamResolveRequest
    ? upstreamResolveRequest(context, request, platform)
    : context.resolveRequest(context, request, platform);
};

// The public browser review is one file, and its host refuses files over 25 MiB. By default the minifier writes every
// Russian or Chinese letter as \\uXXXX. Only that web page gets the letters themselves; builds of the app stay as they are.
if (process.env.EXPO_PUBLIC_BROWSER_REVIEW === '1') {
  const minifier = config.transformer.minifierConfig ?? {};
  config.transformer.minifierConfig = {...minifier, output: {...minifier.output, ascii_only: false}};
}

module.exports = config;
