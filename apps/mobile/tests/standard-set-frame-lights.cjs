const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
const src=path.join(__dirname,'../src');
function load(name){const out=ts.transpileModule(fs.readFileSync(path.join(src,'core',name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const mod={exports:{}};new Function('exports','module','require',out)(mod.exports,mod,r=>load(r.replace('./','')));return mod.exports;}
const l=load('standard-set-frame-lights'),banner=load('standard-set-banner'),layout=load('profile-frame-layout');
const lights=l.STANDARD_SET_FRAME_LIGHTS,ids=Object.keys(banner.STANDARD_SET_BANNER_THEMES);
assert(lights.length>=16&&lights.length<=24,'a small fixed budget of lights');
assert.equal(new Set(lights.map(x=>x.key)).size,lights.length);
for(const x of lights){
 assert.equal(x.phase.length,x.opacity.length);assert.equal(x.phase.length,x.scale.length);
 assert(x.phase[0]===0&&x.phase.at(-1)===1);
 // The loop closes without a jump, and nothing is ever fully blown out.
 assert(Math.abs(x.opacity[0]-x.opacity.at(-1))<1e-6&&Math.abs(x.scale[0]-x.scale.at(-1))<1e-6,x.key);
 assert(x.opacity.every(o=>o>=0&&o<=1)&&x.scale.every(v=>v>.5&&v<=1.001),x.key);
 // Every light sits on the rail, never over the picture.
 assert(Math.min(x.x,1-x.x)<.06||Math.min(x.y,1-x.y)<.1,x.key+' on the frame');
}
// The rail glint visits its stops one after another.
const rail=lights.filter(x=>x.kind==='rail'),peak=x=>x.opacity.indexOf(Math.max(...x.opacity));
for(let i=1;i<rail.length;i++)assert(peak(rail[i])>=peak(rail[i-1]));
assert(rail.every(x=>x.opacity.filter(o=>o>0).length<=6),'a glint is brief');
// Every one of the eight frames has a colour, and lights map onto the drawn frame.
for(const id of ids){
 assert(layout.isStandardWholeFrame(id),id);
 for(const [w,h] of [[356,221],[304,221],[496,286]])for(const x of lights){
  const p=l.standardSetFrameLightPoint(w,h,x.x,x.y,id);assert(p&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h&&p.scale>0);
  if(x.x===.5)assert(Math.abs(p.x-w/2)<1e-6);if(x.y===.5)assert(Math.abs(p.y-h/2)<1e-6);
 }
 assert.equal(l.standardSetFrameLightPoint(104,104,.5,.06,id),null,'no lights on a chip');
}
assert.equal(l.standardSetFrameLightPoint(356,221,.5,.06,'frame_gloamward'),null);
// Both scenes draw these lights instead of the glows calibrated for the previous frame art.
const read=p=>fs.readFileSync(path.join(src,p),'utf8');
for(const file of ['components/PublicProfileScene.tsx','components/ProfileScenePreview.tsx'])assert(read(file).includes('{frameLights?<StandardSetFrameLights borderId={lightsId!}'),file);
assert(read('components/PublicProfileScene.tsx').includes('borderArt?.matte&&!frameLights'));
console.log('standard-set-frame-lights PASS');
