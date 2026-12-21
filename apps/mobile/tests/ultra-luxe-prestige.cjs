const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'../src');
const code=ts.transpileModule(fs.readFileSync(path.join(root,'core/ultra-luxe-prestige.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const mod={exports:{}};new Function('exports','module',code)(mod.exports,mod);
const p=mod.exports;
assert.deepEqual(p.ownedUltraLuxeIcons({account:{}}),[]);
for(const row of p.ULTRA_LUXE_ICONS){
 assert.deepEqual(p.ownedUltraLuxeIcons({account:{unlockedProfileIconIds:[row.id]}}),[row]);
}
assert.equal(p.ULTRA_LUXE_ICONS.length,4);assert(!p.ULTRA_LUXE_ICONS.some(row=>/celestial|abyssal/.test(row.id)),'deleted Luxe icons are gone');
assert.deepEqual(p.ownedUltraLuxeIcons({account:{unlockedProfileIconIds:['ascendant-celestial-crown-icon']}}),[]);
for(const gone of ['ULTRA_LUXE_NAME_PRESETS','ownedUltraLuxeNamePresets','verifiedUltraLuxeNameStyle','normalizeUltraLuxeNameSelection'])assert.equal(p[gone],undefined,'the Celestial-only name preset path is removed: '+gone);
const picker=fs.readFileSync(path.join(root,'components/profile/UltraLuxeNameStylePicker.tsx'),'utf8');
assert(picker.includes('if(!presets.length)return null'));
assert(!picker.includes('onSaveNameStyle'));
console.log('Private icon ownership passed; the deleted Celestial name preset path is gone.');
