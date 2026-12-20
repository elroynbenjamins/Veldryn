const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
const src=path.join(__dirname,'../src');
function load(name){const out=ts.transpileModule(fs.readFileSync(path.join(src,'core',name+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;const mod={exports:{}};new Function('exports','module','require',out)(mod.exports,mod,r=>load(r.replace('./','')));return mod.exports;}
const f=load('profile-frame-layout'),rework=load('profile-standard-rework');
const ids=rework.STANDARD_REWORK_TARGET_SETS.map(r=>r.borderId),A=16/9,near=(a,b)=>Math.abs(a-b)<1e-6;
// Exactly the eight standard animated frames are drawn at their painted proportions.
assert.equal(ids.length,8);
for(const id of ids)assert(f.isStandardWholeFrame(id),id);
for(const id of ['frame_gloamward','guild-border-silver','ascendant-sakura-blossom-crown',null,undefined]){assert(!f.isStandardWholeFrame(id));assert.equal(f.profileStandardFramePieces(356,221,A,id),null);}
// Luxe frames keep their own whole-frame rule.
assert(!f.profileSceneUsesWholeFrame(356,221,A,ids[0]));
for(const [w,h] of [[356,200.25],[356,221],[304,221],[276,190],[496,286],[420,200],[360,260]]){
 const p=f.profileStandardFramePieces(w,h,A,ids[0]);assert(p&&p.length===5,w+'x'+h);
 const tall=w/h<=A;
 // The pieces tile the card with no gap or overlap.
 let at=0;for(const q of p){assert(near(tall?q.y:q.x,at));assert(near(tall?q.width:q.height,tall?w:h));at+=tall?q.height:q.width;}
 assert(near(at,tall?h:w));
 // Corners and the centre ornament keep one uniform scale; only plain rail lengthens.
 for(const i of [0,2,4])assert(near(p[i].imageWidth/p[i].imageHeight,A),'undistorted band '+i);
 const stretch=tall?p[1].imageHeight/(p[1].imageWidth/A):p[1].imageWidth/(p[1].imageHeight*A);
 assert(stretch>=1-1e-9&&stretch<1.9,'rail stretch '+stretch);
 assert(near(p[1].imageHeight,p[3].imageHeight)&&near(p[1].imageWidth,p[3].imageWidth));
 // The frame's centre ornament stays on the card's centre line.
 const mid=p[2];assert(near(tall?mid.y+mid.height/2:mid.x+mid.width/2,(tall?h:w)/2));
 // Ornament lights land on the artwork they were calibrated against.
 for(const [x,y] of [[.5,.04],[.03,.5],[.97,.5],[.5,.96],[.02,.03],[.98,.97]]){
  const box=f.profileSceneArtworkGlowBounds(w,h,x,y,8,A,ids[0]);assert(box&&box.width===8);
  assert(box.x>=0&&box.y>=0&&box.x+8<=w+1e-6&&box.y+8<=h+1e-6);
  if(x===.5)assert(near(box.x+4,w/2));if(y===.5)assert(near(box.y+4,h/2));
 }
}
// Chips, tiles and extreme shapes keep the generic renderer.
for(const [w,h] of [[104,104],[300,150],[200,400],[900,200]])assert.equal(f.profileStandardFramePieces(w,h,A,ids[0]),null);
assert(f.profileSceneFramePieces(104,104,A,ids[0]).length>5);
assert.equal(f.profileSceneFramePieces(356,221,A,ids[0]).length,5);
// Both renderers and the lights read the same pieces.
const read=p=>fs.readFileSync(path.join(src,p),'utf8');
assert(read('components/ProfileFrameOverlay.tsx').includes('profileStandardFramePieces(size.width,size.height,aspect,borderId)'));
const motion=read('components/ProfileCosmeticMotion.tsx');
assert(motion.includes('profileSceneFramePieces(size.width,size.height,16/9,art.borderId)')&&motion.includes('g.x,g.y,diameter,16/9,runtime.borderId)')&&motion.includes('profileStandardFramePieces(size.width,size.height,16/9,borderId)'));
console.log('standard-set-frame PASS');
