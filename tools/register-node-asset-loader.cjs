// Metro resolves these imports to native asset descriptors. The isolated
// Node-based contract tests only need the import to be loadable; returning the
// source path preserves a useful, deterministic stand-in.
for (const extension of ['.png', '.jpg', '.jpeg', '.webp', '.gif']) {
  require.extensions[extension] = (module, filename) => {
    module.exports = filename;
  };
}
