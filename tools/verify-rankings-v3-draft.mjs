import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const proposal=read('docs/roadmap/leaderboards-authoritative-scoring-v3-proposal.sql');
const tests=[
 'leaderboards_v3_scoring_contract.sql',
 'leaderboards_v3_privacy_fixture.sql',
 'leaderboards_v3_earned_journal_fixture.sql',
 'leaderboards_v3_profession_real_fixture.sql',
].map(file=>read('backend/supabase/tests/'+file));
const adapter=read('backend/src/server/rankings/supabase-ranking-repository.ts');
const count=text=>(proposal.match(new RegExp(text,'g'))??[]).length;
const contains=(text,message)=>assert.ok(proposal.includes(text),message);
assert.ok(proposal.includes('UNDEPLOYED scoring prototype'),'v3 must remain design-only SQL');
// The scorer, the board projection, and the level floor that decides who is
// ranked at all. A fourth function would mean scoring moved somewhere this
// verifier does not read.
assert.equal(count('CREATE OR REPLACE FUNCTION'),4,'v3 defines exactly four functions');
// The breadth tiebreak stays the last word, and costs the other boards
// nothing: a plpgsql IF returns early where a WHERE clause would still scan.
contains('private.rankings_profession_breadth_v3(p_board)','the board scorer joins the breadth tiebreak');
contains('IF p_board NOT IN','breadth returns early for boards that are not professions');
contains('e.secondary_value DESC,e.tiebreak DESC','breadth ranks after XP, never before it');
contains('r.secondary_value DESC,r.tiebreak DESC','the page orders the way the ranks were assigned');
contains('GRANT EXECUTE ON FUNCTION private.rankings_profession_breadth_v3(text)','breadth is service-role only');
assert.equal(count('COMMIT;'),1,'proposal carries only one transaction end');

// The level floor. The SQL number and the client constant must stay equal:
// a board that ranks players who cannot open it, or hides players who can,
// is a bug nobody sees until a player asks why they are missing.
const unlocks=read('apps/mobile/src/core/feature-unlocks.ts');
const floor=unlocks.match(/RANKINGS_UNLOCK_LEVEL=(\d+)/);
assert.ok(floor,'the client must publish the Leaderboards unlock level');
contains('HAVING MAX(l.lvl)>='+floor[1]+';','the ranked set must use the same level floor as the client');
contains('Reach Level '+floor[1]+' to appear on the Leaderboards.','an unranked account below the floor must be told why');
contains('JOIN private.rankings_ranked_accounts_v3() el ON el.account_id=m.account_id',
  'account boards must rank only accounts that have earned the boards');

// Fastest Clear. A clear time compares within one dungeon at one tier, is
// ranked smallest-first, and is never answered without a validated scope.
contains("IF p_scope IS NULL OR p_scope !~ '^[A-Z][A-Z0-9_]{2,31}:[1-5]$' THEN",
  'the server must validate the scope itself, not trust the client');
contains("RAISE EXCEPTION 'INVALID_RANKING_SCOPE'",'a malformed scope must be refused, never widened');
assert.equal(count("CASE WHEN p_board='dungeon_speed' THEN -e.value ELSE e.value END DESC"),1,
  'a time board ranks smallest-first exactly once, where the rank is assigned');
contains("AND r.completed_at-r.created_at < interval '12 hours'",
  'a run left open overnight is not a race and must not score');
assert.ok(adapter.includes("if(scope!==undefined&&!this.v3Enabled)throw new Error('rankings_scope_unsupported')"),
  'v2 cannot answer a scoped board and must say so instead of answering globally');
assert.equal(count('BEGIN;'),1,'proposal carries only one transaction start');
contains("LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=''",'SQL functions require fixed search paths');
contains('REVOKE ALL ON FUNCTION public.rankings_board_server_v3','public RPC must revoke default execute');
contains('REVOKE ALL ON FUNCTION private.rankings_verified_metrics_v3','private scorer must revoke default execute');
contains('TO service_role;','only service role may execute new functions');
contains('RETURN public.rankings_board_server_v2','Arena and Guild boards still use vetted v2 metrics');
contains('SELECT DISTINCT s.account_id,x.key AS milestone_id','Journal unlocks must not multiply between characters');
contains('SELECT DISTINCT ON (sr.account_id,sr.character_id,sr.skill_id)','profession snapshots must deduplicate character/skill');
contains('SELECT DISTINCT ON (v.account_id,v.character_id)','account stat boards must deduplicate repeated character saves');
for(const board of ['character_level_total','character_level_best','gold','monster_kills','boss_kills','event_points','world_boss_impact','guild_contribution','combat_power'])contains("p_board='"+board+"'",'metric '+board+' must be scored by the one v3 pipeline');
// Event and World Boss scores exist only as Guild Standing pillars. The public
// function must not accept them, or any cut board, as a board of its own.
const accepted=proposal.match(/IF p_board NOT IN \(('profession_total'[^)]*)\)/)?.[1];
assert.ok(accepted?.includes("'guild_standing'"),'the public board list must be readable by this verifier');
for(const cut of ['event_points','events_joined','world_boss_impact','world_boss_takedowns','guild_character_levels','guild_profession_levels','guild_event_points','guild_world_boss_impact','guild_combat_power'])assert.ok(!accepted.includes("'"+cut+"'"),'not a Leaderboards board: '+cut);
contains("i.status IN ('finalized','archived')",'Party Event standings may only score settled event instances');
contains("b.state IN ('defeated','finalized')",'World Boss standings may only score settled encounters');
contains("(e.loadout_snapshot->>'combatPower')::numeric",'Combat Power must come from the service-written Echo snapshot');
assert.ok(!/combatPowerRating|classScaledRating|COMBAT_POWER_LEVEL_WEIGHT/.test(proposal),'the Combat Power formula must never be re-derived in SQL');
for(const pillar of ['prestige','character_levels','profession_levels','combat_power','event_points','boss_impact'])contains('floor(1000*r.'+pillar+'/nullif(k.'+pillar+',0))','Guild Standing pillar '+pillar+' must be normalised against the best guild');
assert.ok((proposal.match(/coalesce\(s\.p_[a-z]+,0\)/g)??[]).length===6,'every normalised pillar must be added into the standing total');
// Standing context. The viewer-visible count and the window around the viewer
// must be cut from the SAME block-filtered set the page comes from, or a
// hidden or blocked player could reappear beside the viewer, or inflate the
// population their percentile is measured against.
contains('(SELECT COUNT(*) FROM ranked),','the percentile population must be the set ranks are assigned in, so blocking people cannot improve your percentile');
contains('FROM viewable n','the account window must be cut from the block-filtered set');
assert.ok(!/FROM ranked n[\s\S]{0,400}?player_blocks/.test(proposal),'the account window must not re-filter blocks after selecting rows');
contains('n.rank_position BETWEEN me.rank_position-2 AND me.rank_position+2','the window is a short span around the viewer, not an unbounded scan');
assert.ok((proposal.match(/'totalRanked',v_total,'nearby',v_nearby/g)??[]).length===2,'every board shape must return the same standing context');
assert.ok((proposal.match(/greatest\(1,least\(100,ceil\(100\.0\*\(v_self->>'rank'\)::numeric\/v_total\)\)\)::integer/g)??[]).length===2,'the percentile is computed the same way on every board');
contains("WHEN (v_self->>'rank') IS NULL OR v_total=0 THEN v_self",'an unranked viewer gets no percentile rather than a misleading one');
contains('Six pillars, each scored out of 1,000',' standing copy must state the pillar count actually scored');
contains('floor(1000*r.prestige/nullif(k.prestige,0))','guild standing must normalise each pillar against the best guild, not weight raw units');
contains("'entityType','guild','displayName',pg.name",'guild-entity boards must publish guild names, never member names');
contains('LEFT JOIN LATERAL (','guild metadata must not multiply scoreboard accounts');
contains('LIMIT 1','guild metadata must use a single deterministic row');
// The guild-entity projection appears first and has no viewer-specific
// filter, so the player-projection order is checked inside its own query.
const playerProjection=proposal.slice(proposal.indexOf('WITH scores AS ('));
const ranked=playerProjection.indexOf('), ranked AS (');
const filtered=playerProjection.indexOf('), viewable AS (');
const paged=playerProjection.indexOf('), page AS (');
assert.ok(ranked>0&&ranked<filtered&&filtered<paged,'global rank then privacy filter then pagination');
const guildProjection=proposal.slice(proposal.indexOf('WITH character_levels AS ('),proposal.indexOf('WITH scores AS ('));
assert.ok(guildProjection.indexOf('), ranked AS (')>0&&guildProjection.indexOf('), ranked AS (')<guildProjection.indexOf('), page AS ('),'guilds are ranked globally before pagination');
assert.ok(!guildProjection.includes('player_profiles')&&!guildProjection.includes('display_name'),'guild-entity rows must not carry player identity');
assert.ok(adapter.includes('private readonly v3Enabled=false'),'v2 remains the default server path');
assert.ok(adapter.includes("'rankings_board_server_v3':'rankings_board_server_v2'"),'v3 is explicit opt-in');
assert.ok(tests.every(text=>text.includes('DO $')),'retain executable staging fixtures');
assert.ok(tests[0].includes('V3_GUILD_DEDUP_QUERY_MISSING'),'test duplicate guild membership');
assert.ok(tests[1].includes('REQUESTER_RANK_MOVED_AFTER_BLOCK'),'test stable ranks after reciprocal blocks');
assert.ok(tests[2].includes('JOURNAL_MULTISAVE_DEDUP_FAILED'),'test repeated Journal saves');
assert.ok(tests[3].includes('ACCOUNT_PROFESSION_TOTAL_INVALID'),'test actual saved account total and XP pairing');
console.log('rankings v3 staged SQL/read adapter safeguards PASS');
