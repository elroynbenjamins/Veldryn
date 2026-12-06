// Copy the reviewed Apple server library (backend/apple-signed-data) next to the
// Edge functions so `supabase functions deploy` can bundle it. Supabase only
// bundles files under supabase/functions, and the library lives outside it.
//
//   node tools/build-apple-edge.mjs          write the copies
//   node tools/build-apple-edge.mjs --check  fail if a copy differs from its source
//
// The copy is the source file with one mechanical change: imports of
// `../supabase/functions/_shared/x` become `../x`. Nothing else is rewritten,
// so every reviewed guard (staging project, Apple Sandbox) is carried as is.
// Line endings are normalised before comparing because this checkout is CRLF.
import {readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const source = join(root, 'backend', 'apple-signed-data');
const target = join(root, 'backend', 'supabase', 'functions', '_shared', 'apple-signed-data');
const lf = text => text.replace(/\r\n/g, '\n');
const OLD = "'../supabase/functions/_shared/";

export function sourceFiles() {
  return readdirSync(source).filter(name => name.endsWith('.mjs') && !name.endsWith('.test.mjs')).sort();
}
export function render(name) {
  const text = lf(readFileSync(join(source, name), 'utf8'));
  const header = `// GENERATED COPY of backend/apple-signed-data/${name}. Do not edit here.\n`
    + '// Regenerate with: node tools/build-apple-edge.mjs\n';
  return header + text.split(OLD).join("'../");
}

function main() {
  const check = process.argv.includes('--check');
  const names = sourceFiles();
  let stale = 0;
  if (!check) mkdirSync(target, {recursive: true});
  for (const name of names) {
    const expected = render(name);
    const file = join(target, name);
    if (!check) { writeFileSync(file, expected); continue; }
    if (!existsSync(file) || lf(readFileSync(file, 'utf8')) !== expected) { stale++; console.error('stale or missing: ' + name); }
  }
  if (existsSync(target)) {
    for (const extra of readdirSync(target).filter(name => !names.includes(name))) { stale++; console.error('unexpected file: ' + extra); }
  }
  if (stale) { console.error(`${stale} Apple Edge library file(s) out of date`); process.exit(1); }
  console.log(`${check ? 'verified' : 'wrote'} ${names.length} Apple Edge library files`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
