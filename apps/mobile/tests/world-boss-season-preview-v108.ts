/** Hidden World Boss V108 developer preview: one whole event through the real rules, driven by the recorded fixture. */
import {strict as assert} from 'node:assert';
import {WORLD_BOSS_SEASON_FIXTURE_V108} from '../src/dev/world-boss-season-fixture-v108';
import {WORLD_BOSS_SEASON_PREVIEW_V108_RELEASED,createWorldBossSeasonPreviewV108,previewWorldBossAttackV108,previewWorldBossDonateV108,
 previewWorldBossOpenChestV108,previewWorldBossRankingsV108,previewWorldSigilBuyV108,previewWorldSigilShopV108,worldBossPreviewPhaseV108,
 worldBossPreviewSummaryV108,type WorldBossSeasonFixtureV108} from '../src/core/world-boss-season-preview-v108';
import {worldBossReplayCues,WORLD_BOSS_REPLAY_POLICY} from '../src/core/world-boss-replay-presentation';

const fixture=WORLD_BOSS_SEASON_FIXTURE_V108 as unknown as WorldBossSeasonFixtureV108;
assert.equal(WORLD_BOSS_SEASON_PREVIEW_V108_RELEASED,false);
assert.equal(WORLD_BOSS_REPLAY_POLICY.skippable,false);
assert.equal(fixture.attempts.length,3);
assert.ok(fixture.attempts.every((row,i)=>row.length===3&&row.every(a=>a.replay.party.length===i+1&&a.result.roles.length===i+1)));

let state=createWorldBossSeasonPreviewV108(fixture);
assert.equal(worldBossPreviewPhaseV108(state),'armored');
assert.equal(state.wallet.balance,fixture.startingSigils);
assert.deepEqual(worldBossPreviewSummaryV108(state),{attemptsLeft:3,sigilsThisEvent:0,sigilCap:100,impactTotal:0,creditedTotal:0,donationsLeft:2,
 worldHpFraction:.78,defeated:false,unopenedChests:0});
assert.equal(previewWorldBossRankingsV108(state,fixture).damage.viewer,null);
assert.throws(()=>previewWorldBossAttackV108(state,fixture,4),/invalid_party/);
assert.throws(()=>previewWorldBossAttackV108(state,fixture,0),/invalid_party/);

// A different party size on every attempt: three, then two, then one of your own characters.
const phases=['armored','exposed','enraged'];
[3,2,1].forEach((size,i)=>{
 assert.equal(worldBossPreviewPhaseV108(state),phases[i]);
 const before=state;
 const {state:next,receipt,replay}=previewWorldBossAttackV108(state,fixture,size);
 assert.equal(receipt.ordinal,i+1);assert.equal(replay.party.length,size);assert.equal(replay.phase,phases[i]);
 assert.ok(receipt.creditedDamage>0&&receipt.impact>0&&receipt.impact<=1.4);
 assert.equal(receipt.worldHpBefore-receipt.worldHpAfter,receipt.worldHpDamage);
 // The fight screen can play this exact fight, and its finale lands the settled credit.
 const cues=worldBossReplayCues(replay);
 assert.equal(cues[0].beat.kind,'entrance');assert.equal(cues[cues.length-1].beat.kind,'results');
 const finale=cues.find(c=>c.beat.kind==='finale')!.beat;
 assert.ok(finale.kind==='finale'&&finale.creditedHp===receipt.worldHpDamage&&finale.survived===receipt.survived);
 assert.ok(cues.some(c=>c.beat.kind==='party_action')&&cues.some(c=>c.beat.kind==='boss_attack'));
 assert.ok(cues.some(c=>c.beat.kind==='boss_state'&&c.beat.state==='guard_break'));
 const names=new Set(replay.party.map(p=>p.name));
 for(const c of cues)if(c.beat.kind==='party_action'&&c.beat.source==='party')assert.ok(names.has(c.beat.actorName),'unknown actor '+c.beat.actorName);
 const results=cues[cues.length-1].beat;
 assert.ok(results.kind==='results'&&results.honors.some(h=>h.honor==='vanguard'));
 // Sigils earned in the event arrive in the wallet exactly once.
 const earned=receipt.sigilsEarned.reduce((n,e)=>n+e.sigils,0);
 assert.ok(earned>=5);
 assert.ok(next.wallet.balance-before.wallet.balance>=earned);
 state=next;
});
assert.throws(()=>previewWorldBossAttackV108(state,fixture,1),/no_attempts_left/);
let summary=worldBossPreviewSummaryV108(state);
assert.equal(summary.attemptsLeft,0);assert.equal(summary.defeated,true);
assert.ok(summary.sigilsThisEvent>=60&&summary.sigilsThisEvent<=90);
assert.equal(state.wallet.balance,fixture.startingSigils+summary.sigilsThisEvent);

// War Supplies: two bundles, 5 Sigils each, and the War Camp Chest.
state=previewWorldBossDonateV108(previewWorldBossDonateV108(state,fixture),fixture);
assert.throws(()=>previewWorldBossDonateV108(state,fixture),/donation_cap/);
summary=worldBossPreviewSummaryV108(state);
assert.ok(summary.sigilsThisEvent<=100);
assert.equal(state.wallet.balance,fixture.startingSigils+summary.sigilsThisEvent);

// Every earned chest opens once into resources, sometimes with a gathering piece.
const kinds=state.account.chests.map(c=>c.kind);
assert.ok(['donations_goal','three_attempts','community_damage_goal'].every(k=>kinds.includes(k as never)));
assert.ok(kinds.includes('personal_damage'),'the sample entropy shows a damage chest');
let gear=0;
for(const chest of state.account.chests){
 const opened=previewWorldBossOpenChestV108(state,fixture,chest.sourceKey);
 assert.ok(opened.receipt.resources.length===5&&opened.receipt.resources.every(r=>r.quantity>0));
 if(opened.receipt.gear){gear++;assert.equal(opened.receipt.gear.skill,'woodcutting');}
 state=opened.state;
 assert.throws(()=>previewWorldBossOpenChestV108(state,fixture,chest.sourceKey),/chest_already_opened/);
}
assert.ok(gear>=1,'the sample entropy shows an equipment drop');
assert.equal(worldBossPreviewSummaryV108(state).unopenedChests,0);

// Shop: featured Hollowroot collection, utility shelf, exact debits, ownership.
let shop=previewWorldSigilShopV108(state);
assert.equal(shop.featuredBossId,'hollowroot');
assert.deepEqual(shop.featured.map(o=>o.item.price),[120,180,240,360]);
const balance=state.wallet.balance;
const icon=previewWorldSigilBuyV108(state,'WBS_HOLLOWROOT_EMOTE');
state=icon.state;
assert.equal(state.wallet.balance,balance-120);
assert.throws(()=>previewWorldSigilBuyV108(state,'WBS_HOLLOWROOT_EMOTE'),/owned/);
assert.throws(()=>previewWorldSigilBuyV108(state,'WBS_SUNSCAR_EMOTE'),/preview_only/);
state=previewWorldSigilBuyV108(state,'WBS_BASIC_SUPPLY_CRATE','greenwood_log').state;
assert.equal(state.wallet.balance,balance-135);
shop=previewWorldSigilShopV108(state);
assert.equal(shop.featured[0].state,'owned');
assert.equal(shop.utility[0].bought,1);
assert.equal(state.purchases.length,2);

// Rankings: the viewer is ranked on both boards among the sample accounts.
const boards=previewWorldBossRankingsV108(state,fixture);
assert.equal(boards.damage.totalRanked,fixture.rivals.length+1);
assert.ok(boards.damage.viewer&&boards.season.viewer);
assert.equal(boards.damage.viewer!.displayName,'You');
assert.ok(boards.damage.top.length===10&&boards.damage.top.every((r,i,all)=>i===0||r.creditedDamage<=all[i-1].creditedDamage));
assert.equal(boards.pastEvents.length,2);
assert.ok(boards.pastEvents.every(p=>p.podium.damage.length===3&&p.viewer.damage));

// Same inputs, same event.
let again=createWorldBossSeasonPreviewV108(fixture);
for(const size of [3,2,1])again=previewWorldBossAttackV108(again,fixture,size).state;
assert.deepEqual(again.account.attempts,state.account.attempts);
console.log('WORLD_BOSS_V108_PREVIEW: recorded Combat 2.0 fights -> replay cues -> settlement -> Sigils -> chests -> shop -> rankings; hidden, nothing saved');
