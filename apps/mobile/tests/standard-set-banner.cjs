const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
const src=path.join(__dirname,'../src');
function load(name){const out=ts.transpileModule(fs.readFileSync(path.join(src,'core',name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const mod={exports:{}};new Function('exports','module','require',out)(mod.exports,mod,r=>load(r.replace('./','')));return mod.exports;}
const b=load('standard-set-banner'),rework=load('profile-standard-rework');
// Exactly the eight target sets carry the banner, keyed by their frame.
assert.deepEqual(Object.keys(b.STANDARD_SET_BANNER_THEMES).sort(),rework.STANDARD_REWORK_TARGET_SETS.map(r=>r.borderId).sort());
for(const t of Object.values(b.STANDARD_SET_BANNER_THEMES))assert(/^#[0-9a-f]{6}$/.test(t.accent)&&/^#[0-9a-f]{6}$/.test(t.rim)&&t.fill.startsWith('rgba('));
const id='cosmetic:frostbound:chime-frame';
assert(b.standardSetBannerTheme(id,189));assert.equal(b.standardSetBannerTheme(id,158),undefined,'compact scenes keep the classic layout');
assert.equal(b.standardSetBannerTheme('frame_gloamward',205),undefined);assert.equal(b.standardSetBannerTheme(undefined,205),undefined);
// At every supported scene size the banner is centred, inside the scene, and its slots stack without overlap.
for(const [w,h] of [[304,189],[324,189],[374,189],[464,189],[340,205],[456,275]]){
 const l=b.standardSetBannerLayout(w,h),p=l.plate;
 assert(Math.abs(p.x*2+p.w-w)<1e-6&&Math.abs(p.y*2+p.h-h)<1e-6,'centred');
 assert(p.x>=60&&p.y>=14&&p.y+p.h<=h-14,'clear of the frame band and of the side landmarks: '+w+'x'+h);
 for(const r of [l.portrait,l.identity,l.rule,l.power,l.guild])assert(r.x>=p.x&&r.x+r.w<=p.x+p.w+1e-6&&r.y>=p.y&&r.y+r.h<=p.y+p.h+1e-6);
 assert(l.portrait.y+l.portrait.h<=l.identity.y&&l.identity.y+l.identity.h<=l.rule.y&&l.rule.y+l.rule.h<=l.power.y&&l.power.y+l.power.h<=l.guild.y+1e-6);
 assert(l.identity.h/l.k>=38.5,'three text lines (15+12+11.5) fit the identity slot');
}
assert.equal(b.STANDARD_SET_BANNER_SHEEN.phase.length,b.STANDARD_SET_BANNER_SHEEN.opacity.length);
assert.equal(b.STANDARD_SET_BANNER_RIM[0].toFixed(6),b.STANDARD_SET_BANNER_RIM.at(-1).toFixed(6),'rim loop closes');
assert(Math.max(...b.STANDARD_SET_BANNER_SHEEN.opacity)<=.5&&b.STANDARD_SET_BANNER_SHEEN.opacity[0]===0&&b.STANDARD_SET_BANNER_SHEEN.opacity.at(-1)===0);
// Both profile scenes use the one shared banner and keep the classic layout as the fallback.
const read=f=>fs.readFileSync(path.join(src,'components',f),'utf8');
for(const f of ['PublicProfileScene.tsx','ProfileScenePreview.tsx']){const s=read(f);assert(s.includes('<StandardSetBanner theme={banner}')&&s.includes('standardSetBannerTheme(')&&s.includes('s.identityPlate'),f);}
const comp=read('profile/StandardSetBanner.tsx');
assert(comp.includes('useCosmeticMotionPolicy(active,reduceMotion)')&&comp.includes('useLoopProgress(STANDARD_SET_BANNER_LOOP_MS,running)'),'motion follows the shared cosmetic policy');
assert(!/Animated\.Text/.test(comp),'identity text never animates');
console.log('PASS: standard set centre banner themes, layout, loop and scene wiring');
