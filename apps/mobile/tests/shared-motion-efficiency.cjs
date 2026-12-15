const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'../src/components',p),'utf8');
const motion=read('anim/motion.ts'),name=read('PlayerStyledName.tsx'),art=read('GatheringToolArtwork.tsx');
assert.match(motion,/listeners.add\(listener\);start\(\)/);
// A stale reduce-motion read must never overwrite a newer live value. The revision is
// captured before awaiting and rechecked after, so each repeated probe -- an AppState
// resume re-reads the preference -- discards only its own stale result. The earlier
// one-way preferenceChanged flag could do that once and then never again.
assert.match(motion,/const revision=\+\+preferenceRevision;/);
assert.match(motion,/generation===subscriptionGeneration&&revision===preferenceRevision/);
assert.match(motion,/if\(generation!==subscriptionGeneration\)return/);
assert.match(motion,/active&&!reduceMotion\?subscribe:inactiveSubscribe/);
assert.match(motion,/const reduced=reduceMotion\|\|\(state&4\)===0/);
assert.match(name,/useMotionEnabled\(reduceMotion,normalized.mode==='gradient'&&normalized.animation!=='none'\)/);
assert.match(name,/const normalized=nameStyle\?\?DEFAULT_NAME_STYLE/);
assert.match(name,/if\(!animated\)\{setPhase\(0\);return;\}/);
assert.match(art,/memo\(function GatheringToolArtwork/);
console.log('PASS: shared motion lifecycle and static artwork render contracts');

const theater=read('CombatTheaterModal.tsx');
// Battle theater backdrops stay static; combat cues animate inside their own stages.
assert.match(theater,/root:\{flex:1,backgroundColor:C\.bg\}/);
assert.doesNotMatch(theater,/Animated|haloMotion|s\.halo|s\.ambient|useMotionEnabled|pulse/);
assert.match(theater,/animationType=\{reduceMotion\?'none':'fade'\}/);
assert.match(theater,/\{children\}/);
console.log('PASS: static combat theater backdrop and preserved modal motion preference');
