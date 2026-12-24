const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.resolve(__dirname,'../apps/mobile/src/components/coop/DungeonCombatStage.tsx'),'utf8');
// A fight that is still being resolved always plays at 1x. VIP+ may watch a confirmed replay at 2x.
assert(src.includes('fastReplayAvailable=vipPlus&&!pending&&!anticipation,effectivePlaybackSpeed=fastReplayAvailable?playbackSpeed:1'));
assert(src.includes('disabled={!fastReplayAvailable}'));
assert(src.includes('playbackAdvanceDelayMs(current,next,effectivePlaybackSpeed)')&&src.includes('playbackCastDisplayMs(currentBossCast,effectivePlaybackSpeed)')&&src.includes('playbackVisualDurationMs(fx.durationMs,effectivePlaybackSpeed)'));
assert(!/setPaused|Pressable[^>]*setCueIndex/.test(src),'nobody can pause or step a fight');
console.log('PASS: dungeon fights play at 1x without transport controls; only confirmed VIP+ replays speed up');
