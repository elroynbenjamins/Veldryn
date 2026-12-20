const assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),ts=require('typescript');
const root=path.join(__dirname,'..');
const out=ts.transpileModule(fs.readFileSync(path.join(root,'src/core/standard-set-ambience.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};new Function('exports','module',out)(mod.exports,mod);const a=mod.exports;
assert.equal(a.STANDARD_SET_AMBIENCE_KEYS.length,8);
assert.equal(a.standardSetAmbienceKey('frostbound'),'frostbound');assert.equal(a.standardSetAmbienceKey('gloamward'),undefined);assert.equal(a.standardSetAmbienceKey(undefined),undefined);
for(const key of a.STANDARD_SET_AMBIENCE_KEYS){
 const tracks=a.standardSetAmbienceTracks(key);
 assert.equal(a.standardSetAmbienceTracks(key),tracks,'tracks are built once');
 assert(tracks.length>=50&&tracks.length<=64,key+' sprite budget: '+tracks.length);
 assert.equal(new Set(tracks.map(t=>t.key)).size,tracks.length);
 const moving=tracks.filter(t=>t.sprite==='a'||t.sprite==='b');
 assert(moving.length>=34,key+' has a full field of its own sprites');
 assert(moving.some(t=>t.sprite==='a')&&moving.some(t=>t.sprite==='b'));
 for(const t of tracks){
  const n=t.phase.length;assert(n>=25&&n<=200,key+' '+t.key+' keyframes');
  for(const ch of ['x','y','opacity','rotate','scale','flip'])assert.equal(t[ch].length,n);
  assert.equal(t.phase[0],0);assert.equal(t.phase[n-1],1);
  for(let i=1;i<n;i++)assert(t.phase[i]>t.phase[i-1]);
  for(const ch of ['x','y','opacity','scale','flip'])assert(Math.abs(t[ch][0]-t[ch][n-1])<1e-9,key+' '+t.key+' '+ch+' loop closes');
  for(const o of t.opacity)assert(o>=0&&o<=1);
  // A sprite only jumps back to its start while fully transparent.
  for(let i=1;i<n;i++)if(Math.abs(t.y[i]-t.y[i-1])>.5)assert(t.opacity[i]<1e-9&&t.opacity[i-1]<1e-9,key+' '+t.key+' visible return leg');
  if(t.sprite==='glow'||t.sprite==='ray')assert(Math.max(...t.opacity)<=.36,key+' '+t.key+' light stays soft');
  if(t.key.startsWith('glint'))assert(t.x[0]<=.31||t.x[0]>=.69,'glints stay off the banner');
 }
 // The field is never empty: at any sampled moment a good share of the sprites is on screen.
 for(const at of [0,.1,.25,.4,.55,.7,.85]){
  const seen=moving.filter(t=>{const i=Math.round((t.phase.length-1)*at);return t.opacity[i]>.3&&t.x[i]>0&&t.x[i]<1&&t.y[i]>0&&t.y[i]<1;}).length;
  assert(seen>=9,key+' only '+seen+' sprites at '+at);
 }
 const gust=tracks.filter(t=>t.key.startsWith('gust'));assert(gust.length>=10);
 for(const t of gust)assert(t.opacity[0]===0&&t.opacity[Math.round((t.phase.length-1)*.3)]===0,'gust is hidden outside its window');
 const file=key.replace(/-/g,'_');
 for(const v of ['a','b']){const p=path.join(root,'assets/profile-cosmetics-standard',file+'_'+v+'.webp');assert(fs.statSync(p).size<12000,p);}
}
const comp=fs.readFileSync(path.join(root,'src/components/profile/StandardSetAmbience.tsx'),'utf8');
assert(comp.includes('useCosmeticMotionPolicy(active,reduceMotion)')&&comp.includes('useLoopProgress(STANDARD_SET_AMBIENCE_LOOP_MS'),'one clock, shared motion policy');
assert(comp.includes('key={set+":"+t.key}'),'nodes are not reused across sets');
for(const f of ['PublicProfileScene.tsx','ProfileScenePreview.tsx']){const s=fs.readFileSync(path.join(root,'src/components',f),'utf8');assert(s.includes('ambience?<StandardSetAmbience set={ambience}')&&s.includes('<ProfileSceneEffect art={effectArt}'),f);}
console.log('PASS: standard set ambience tracks, loop safety, density, sprites and scene wiring');
