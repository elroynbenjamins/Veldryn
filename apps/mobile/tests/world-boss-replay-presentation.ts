import {assert} from './test-assert';
import {WORLD_BOSS_REPLAY_POLICY,worldBossReplayCues,worldBossReplayFormation,worldBossReplayStats,worldBossReplayVisuals,type WorldBossReplayInput} from '../src/core/world-boss-replay-presentation';

const policy=WORLD_BOSS_REPLAY_POLICY;
assert.equal(policy.skippable,false);assert.equal(policy.speedControls,false);
assert.equal(policy.showsDuration,false);assert.equal(policy.showsRoundCount,false);
assert.equal(policy.resultsAfterFinale,true);

const party=[{characterId:'c1',name:'Aldric',classId:'IRONWARDEN'},{characterId:'c2',name:'Mira',classId:'DAWNKEEPER'}];
const damage={characterId:'c3',classId:'WAYFINDER',name:'Wren'};
assert.deepEqual(worldBossReplayFormation([damage,party[1],party[0]]).map(row=>row.map(m=>m.characterId)),[['c1'],['c3','c2']]);
assert.deepEqual(worldBossReplayFormation([party[1],party[0]]).map(row=>row.map(m=>m.characterId)),[['c1'],['c2']]);
assert.deepEqual(worldBossReplayFormation([damage,party[1]]).map(row=>row.map(m=>m.characterId)),[['c3','c2']]);
const base:WorldBossReplayInput={bossId:'hollowroot',phase:'exposed',party,tonicItemId:'OATH_VIGOR_TONIC',
 world:{maxHp:1000,hpBefore:720,creditedHp:40},reduceMotion:false,events:[
 {round:1,type:'strike',abilityId:'RUNE_STRIKE',actorId:'c1',targetId:'HOLLOWROOT',amount:30,detail:'crit'},
 {round:2,type:'telegraph',abilityId:'ROOT_SLAM',actorId:'HOLLOWROOT',detail:'c1,c2'},
 {round:3,type:'strike',abilityId:'ROOT_SLAM',actorId:'HOLLOWROOT',targetId:'c1',amount:80,absorbed:20},
 {round:3,type:'strike',abilityId:'ROOT_SLAM',actorId:'HOLLOWROOT',targetId:'c2',amount:60},
 {round:3,type:'mitigate',abilityId:'WAR_CAMP_FORTIFICATIONS',actorId:'WAR_CAMP',targetId:'c2',amount:5},
 {round:3,type:'mitigate',abilityId:'TONIC_WARD',actorId:'c2',targetId:'c2',amount:4},
 {round:7,type:'heal',abilityId:'DAWN_MEND',actorId:'c2',targetId:'c1',amount:50},
 {round:9,type:'guard_break',abilityId:'RUNE_STRIKE',actorId:'c1',targetId:'HOLLOWROOT',amount:200},
 {round:12,type:'mystery_future_type',abilityId:'X'},
 {round:13,type:'strike',abilityId:'RUNE_STRIKE',actorId:'c1',targetId:'HOLLOWROOT',amount:25},
 {round:14,type:'battle_end',abilityId:'END',detail:'survived'},
]};
const cues=worldBossReplayCues(base),beats=cues.map(c=>c.beat);
assert.deepEqual(beats.map(b=>b.kind),['entrance','tonic','party_action','telegraph','boss_attack','party_action','party_action','party_action','boss_state','party_action','finale','results']);
const entrance=beats[0];
assert.ok(entrance.kind==='entrance'&&entrance.bossName==='Hollowroot'&&Math.abs(entrance.worldHpFraction-.72)<1e-9);
const slam=beats.find(b=>b.kind==='boss_attack');
assert.ok(slam&&slam.kind==='boss_attack'&&slam.special&&slam.hits.length===2&&slam.scale==='arena',
 'A telegraphed multi-target special lands as one arena-wide impact');
assert.equal(slam&&slam.kind==='boss_attack'?slam.hits.map(h=>h.targetName).join(','):'','Aldric,Mira');
const sources=beats.filter(b=>b.kind==='party_action').map(b=>b.kind==='party_action'?b.source+':'+b.actorName:'');
assert.deepEqual(sources,['party:Aldric','war_camp:','tonic:','party:Mira','party:Aldric'],'Shared buffs never show raw protocol IDs');
// Acts escalate by position without a round number in the model.
assert.deepEqual(beats.filter(b=>'act' in b).map(b=>(b as {act:string}).act),
 ['opening','opening','opening','opening','opening','onslaught','onslaught','climax'],
 'Acts escalate by position: opening, onslaught, climax');
const finale=beats.find(b=>b.kind==='finale');
assert.ok(finale&&finale.kind==='finale'&&finale.worldHpAfter===680&&finale.thresholdsCrossed.join()==='0.7'&&!finale.killingBlow,
 'Crossing 70% is a server-wide moment');
assert.equal(beats[beats.length-1].kind,'results','Results come only after the finale');
// Nothing reveals length: no round numbers, timers or totals anywhere in the beat model.
const json=JSON.stringify(beats);
for(const forbidden of ['"round"','duration','"total','roundsCompleted','elapsed'])
 assert.ok(!json.includes(forbidden),'Replay beats must not expose '+forbidden);
// Reduced motion keeps every beat (no skipping) but removes shake and flash.
const calm=worldBossReplayCues({...base,reduceMotion:true});
assert.equal(calm.length,cues.length);assert.ok(calm.every(c=>!c.shake&&!c.flash));
assert.ok(cues.some(c=>c.shake),'Full motion uses impact shake for specials');
// Killing blow and post-defeat Residual Echo.
const kill=worldBossReplayCues({...base,tonicItemId:null,world:{maxHp:1000,hpBefore:30,creditedHp:500}}).map(c=>c.beat);
const killFinale=kill.find(b=>b.kind==='finale');
assert.ok(!kill.some(b=>b.kind==='tonic'),'No tonic beat without a tonic');
assert.ok(killFinale&&killFinale.kind==='finale'&&killFinale.killingBlow&&killFinale.creditedHp===30&&killFinale.thresholdsCrossed.join()==='0');
const echo=worldBossReplayCues({...base,world:{maxHp:1000,hpBefore:0,creditedHp:0}}).map(c=>c.beat).find(b=>b.kind==='finale');
assert.ok(echo&&echo.kind==='finale'&&echo.residualEcho&&!echo.killingBlow);
let threw=false;try{worldBossReplayCues({...base,bossId:'fake'});}catch{threw=true;}
assert.ok(threw,'Unknown bosses are never presented');
// Role moments: real answers to the boss become standout beats.
const roles=worldBossReplayCues({...base,events:[
 {round:2,type:'telegraph',abilityId:'ROOT_SLAM',actorId:'HOLLOWROOT',detail:'c2'},
 {round:3,type:'mitigate',abilityId:'TANK_INTERCEPT',actorId:'c1',targetId:'c2',amount:33,detail:'telegraphed_ward'},
 {round:3,type:'mitigate',abilityId:'TANK_INTERCEPT',actorId:'c1',targetId:'c2',amount:4,detail:'ordinary_intercept'},
 {round:5,type:'cleanse',abilityId:'PURIFY',actorId:'c2',targetId:'c1',detail:'burn'},
 {round:6,type:'interrupt',abilityId:'RUNE_BASH',actorId:'c1',targetId:'HOLLOWROOT',detail:'REGROWTH'},
 {round:7,type:'interrupt',abilityId:'REGROWTH',actorId:'HOLLOWROOT',detail:'cancelled_special'},
],ledger:[
 {characterId:'c1',bossHpDamage:900,effectiveHealing:0,shieldConsumed:0,tankProtection:37,cleansePrevented:0,interrupts:1,survived:true},
 {characterId:'c2',bossHpDamage:900,effectiveHealing:120,shieldConsumed:30,tankProtection:0,cleansePrevented:24,interrupts:0,survived:true},
 {characterId:'ghost',bossHpDamage:99999,effectiveHealing:0,shieldConsumed:0,tankProtection:0,cleansePrevented:0,interrupts:0,survived:true},
]}).map(c=>c.beat);
const moments=roles.filter(b=>b.kind==='role_moment').map(b=>b.kind==='role_moment'?b.moment+':'+b.actorName+':'+(b.targetName??''):'');
assert.deepEqual(moments,['guarded:Aldric:Mira','cleansed:Mira:Aldric','interrupted:Aldric:'],'Guard, cleanse and interrupt are role moments');
assert.ok(roles.some(b=>b.kind==='party_action'&&b.action==='mitigate'&&b.amount===4),'Ordinary intercepts stay ordinary actions');
assert.ok(roles.some(b=>b.kind==='boss_state'&&b.state==='special_cancelled'),'A cancelled special is shown');
const honors=roles[roles.length-1];
assert.ok(honors.kind==='results');
assert.deepEqual(honors.kind==='results'?honors.honors.map(h=>h.honor+':'+h.name+':'+h.value):[],
 ['vanguard:Aldric:900','bulwark:Aldric:37','lifebinder:Mira:150','spellbreaker:Aldric:1','purifier:Mira:24'],
 'Honors go to the top real contributor; ties go to roster order; non-party rows are ignored');
// Caster and target IDs remain stable when formation changes; identical names never drive effect placement.
const visualInput:WorldBossReplayInput={...base,party:[damage,party[1],party[0]],events:[
 {round:1,type:'strike',abilityId:'ARROW',actorId:'c3',targetId:'HOLLOWROOT',amount:42},
 {round:1,type:'strike',abilityId:'ROOT_SLAM',actorId:'HOLLOWROOT',targetId:'c1',amount:30},
 {round:2,type:'shield',abilityId:'WARD',actorId:'c2',targetId:'c1',amount:20},
 {round:2,type:'heal',abilityId:'MEND',actorId:'c2',targetId:'c1',amount:12},
 {round:3,type:'status_tick',abilityId:'SPOREBURST',actorId:'HOLLOWROOT',targetId:'c3',amount:7},
],ledger:[
 {characterId:'c1',bossHpDamage:0,effectiveHealing:0,shieldConsumed:0,tankProtection:999,cleansePrevented:0,interrupts:0,survived:true,damageDone:0,damageTaken:31,shieldGranted:0},
 {characterId:'c2',bossHpDamage:0,effectiveHealing:12,shieldConsumed:8,tankProtection:0,cleansePrevented:0,interrupts:0,survived:true,damageDone:0,damageTaken:0,shieldGranted:20},
]};
const visualCues=worldBossReplayCues(visualInput);
const strike=visualCues.find(x=>x.beat.kind==='party_action'&&x.beat.action==='strike')!.beat;
assert.equal(worldBossReplayVisuals(strike).casterId,'c3');assert.equal(worldBossReplayVisuals(strike).boss,'damage');
const shield=visualCues.find(x=>x.beat.kind==='party_action'&&x.beat.action==='shield')!.beat;
assert.equal(worldBossReplayVisuals(shield).casterId,'c2');assert.deepEqual([...worldBossReplayVisuals(shield).targets],[['c1','shield']]);
const heal=visualCues.find(x=>x.beat.kind==='party_action'&&x.beat.action==='heal')!.beat;
assert.deepEqual([...worldBossReplayVisuals(heal).targets],[['c1','heal']]);
const dot=visualCues.find(x=>x.beat.kind==='boss_state'&&x.beat.hpLoss)!;
assert.deepEqual([...worldBossReplayVisuals(dot.beat).targets],[['c3','damage']]);
const logged=worldBossReplayStats(visualInput,visualCues,visualCues.indexOf(dot));
assert.deepEqual(logged.get('c1'),{damageTaken:30});assert.deepEqual(logged.get('c2'),{shieldGranted:20,healing:12});
assert.deepEqual(logged.get('c3'),{damage:42,damageTaken:7});
const final=worldBossReplayStats(visualInput,visualCues,visualCues.length-1);
assert.equal(final.get('c1')?.damageTaken,31,'engine total replaces grouped log, not ambiguous tankProtection');
assert.equal(final.get('c2')?.shieldAbsorbed,8);assert.equal(final.get('c2')?.shieldGranted,20);
assert.equal(final.get('c3')?.healing,undefined,'missing old metadata is not manufactured as zero');
console.log('PASS: World Boss replay is an unskippable, untimed set-piece with real-event beats, acts, tonic and world finale');
