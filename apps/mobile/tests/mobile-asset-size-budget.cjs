const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const files = directory => fs.existsSync(directory)
  ? fs.readdirSync(directory, {withFileTypes: true}).flatMap(entry => {
      const target = path.join(directory, entry.name);
      return entry.isDirectory() ? files(target) : [target];
    })
  : [];
const bytes = directory => files(directory).reduce((total, file) => total + fs.statSync(file).size, 0);

const cards = path.join(root, 'assets/card-backgrounds');
const masterPortraits = path.join(root, 'assets/master_roster/pets/portraits_512');
const guildPortraits = path.join(root, 'assets/guild-token-shop/pets/portraits');

assert.ok(bytes(cards) <= 32_000_000, 'card backgrounds exceeded the reviewed 32 MB runtime budget');
assert.ok(bytes(masterPortraits) <= 3_500_000, 'master pet portraits exceeded the reviewed 3.5 MB runtime budget');
assert.ok(bytes(guildPortraits) <= 1_000_000, 'Guild pet portraits exceeded the reviewed 1 MB runtime budget');
assert.equal(files(masterPortraits).filter(file => file.endsWith('.webp')).length, 42, 'all 42 master pet portraits must remain WebP');
assert.equal(files(guildPortraits).filter(file => file.endsWith('.webp')).length, 2, 'both Guild pet portraits must remain WebP');
assert.equal(files(masterPortraits).some(file => file.endsWith('.png')), false, 'master pet PNG portraits must not return to the runtime bundle');
assert.equal(files(guildPortraits).some(file => file.endsWith('.png')), false, 'Guild pet PNG portraits must not return to the runtime bundle');
for (const name of ['veilbreak_portrait.png', 'veilbreak_square_v2.png', 'veilbreak_wide_v2.png']) {
  assert.equal(fs.existsSync(path.join(cards, name)), false, `${name} is a superseded duplicate`);
}
assert.equal(fs.existsSync(path.join(root, 'assets/classes')), false, 'superseded 1024px class portraits must not return');
assert.equal(fs.existsSync(path.join(root, '.expo-helmet-check')), false, 'generated Expo bundle output must not be tracked');

console.log('PASS: mobile runtime artwork stays within the reviewed size budgets');
