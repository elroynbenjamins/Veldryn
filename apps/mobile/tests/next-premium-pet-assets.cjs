const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const repo=path.resolve(__dirname,'../../..');
const files=["celestial/celestial_fallback_glow.webp","draconic/awakening_flames.webp","draconic/fallback_glow.webp","celestial/aetherion_runtime.webp","celestial/celestial_pet_showcase.webp","celestial/aetherion_smooth_pose_atlas.webp","draconic/vharaxis_showcase.webp","draconic/vharaxis_smooth_pose_atlas.webp","draconic/vharaxis_96.webp","draconic/vharaxis_512.webp","abyssal/nhalzuun_showcase.webp","abyssal/nhalzuun_idle_atlas.webp","abyssal/nhalzuun_96.webp","abyssal/nhalzuun_512.webp","paradox/aeon_showcase.webp","paradox/aeon_idle_atlas.webp","paradox/aeon_96.webp","paradox/aeon_512.webp","sakura/spirit_fox_512.webp","sakura/spirit_fox_96.webp","sakura/spirit_fox_showcase.webp","sakura/spirit_fox_idle_atlas.webp","stormforged/direwolf_512.webp","stormforged/direwolf_96.webp","stormforged/direwolf_showcase.webp","stormforged/direwolf_idle_atlas.webp"];
for(const file of files)assert(!fs.existsSync(path.join(repo,'apps/mobile/assets/ascendant',file)),'retired pet artwork exists: '+file);
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const file of walk(path.join(repo,'apps/mobile/src'))){
 if(!/\.[jt]sx?$/.test(file))continue;
 const source=fs.readFileSync(file,'utf8');
 for(const name of files)assert(!source.includes('ascendant/'+name),'retired pet artwork reference: '+file+' '+name);
}
console.log('PASS: all 26 retired Deluxe pet runtime artwork files and static source references absent');
