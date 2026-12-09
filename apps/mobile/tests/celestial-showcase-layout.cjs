const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const modulePath=path.join(__dirname,'../src/core/celestial-showcase-layout.ts');
const compiled=ts.transpileModule(fs.readFileSync(modulePath,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};new Function('exports','module',compiled)(mod.exports,mod);
const {celestialStageSupported,CELESTIAL_STAGE:S,CELESTIAL_PET_BOX:B,CELESTIAL_IDENTITY_BOX:I}=mod.exports;
for(const w of [300,340,480])assert(celestialStageSupported(w,1));
for(const w of [0,260,299,481,Infinity,NaN])assert(!celestialStageSupported(w,1));
for(const f of [0,1.21,2,NaN,Infinity])assert(!celestialStageSupported(340,f));
assert(celestialStageSupported(340,1.2));
for(const box of Object.values(B)){
 assert(box.x>=234&&box.x+box.width<=S.width-18);
 assert(box.y>=24&&box.y+box.height<=S.height-24);
}
assert.equal(B.alternate.y,101);
assert.equal(B.alternate.width,46);
assert.equal(I.guild.x,I.plate.x);
assert.equal(I.guild.width,I.plate.width);
assert(I.guild.y>=I.plate.y+I.plate.height);
assert(I.guild.y+I.guild.height<=S.height-24);
console.log('Celestial ordinary pet slot, safe geometry and responsive fallback assertions passed.');

assert(I.identity.x>=I.portrait.x+I.portrait.width);
assert(I.identity.x+I.identity.width<=I.plate.width);
assert(I.identity.y+I.identity.height<=I.plate.height);
assert(!celestialStageSupported(300,1.2),'use readable ordinary layout when text and featured badges cannot fit');
assert(celestialStageSupported(340,1.2));
assert(I.guild.y>I.plate.y+I.plate.height);
