// Promote the reviewed Apple commerce SQL candidates (docs/operations/*-candidate.sql)
// into ordered migration files, without retyping them.
//
//   node tools/promote-apple-commerce-migrations.mjs          write the migration files
//   node tools/promote-apple-commerce-migrations.mjs --check  fail if a migration no longer matches its candidate
//
// The order is the one compiled by
// backend/tests/fixtures/account-erasure-full-composition-managed-test.sql.
// Every migration body is the candidate text, byte for byte apart from line
// endings, with two declared exceptions (see `until` and `replace` below).
// Nothing here talks to a database.
import {readFileSync, writeFileSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const candidates = join(root, 'docs', 'operations');
const migrations = join(root, 'backend', 'supabase', 'migrations');
const lf = text => text.replace(/\r\n/g, '\n');

// Resolution for the one function whose candidate text conflicts with main.
// main (20261028000070_independent_vip_plus) made VIP and VIP+ independent;
// the candidate was written against the older "VIP+ implies VIP" rule and
// would silently hand VIP to every existing Google/promo VIP+ owner.
// This keeps main's rule for the existing sources and adds Apple as a third
// source under the same rule. Confirm against the live definition
// (pg_get_functiondef) before applying; see the reconciliation document.
const READER_FUNCTION = `-- Existing Google and promo sources keep the rule on main: VIP and VIP+ are
-- independent (20261028000070_independent_vip_plus). Apple is a separate third
-- source so a Google recomputation cannot overwrite it.
create or replace function private.commerce_entitlements_v1(p_account_id uuid)
returns table(vip boolean,vip_plus boolean,supporter boolean)
language sql stable security definer set search_path='' as $function$
 select
   coalesce(e.vip,false) or coalesce(p.vip,false) or coalesce(a.vip,false),
   coalesce(e.vip_plus,false) or coalesce(p.vip_plus,false) or coalesce(a.vip_plus,false),
   (coalesce(e.supporter_active,false) and (e.supporter_expires_at is null or e.supporter_expires_at>now()))
     or coalesce(p.supporter_lifetime,false) or coalesce(p.supporter_expires_at>now(),false)
     or coalesce(a.supporter_expires_at>now(),false)
 from (select 1) seed
 left join private.account_commerce_entitlements_v1 e on e.account_id=p_account_id
 left join private.commerce_promo_entitlements_v1 p on p.account_id=p_account_id
 left join private.apple_commerce_projection_candidate a on a.account_id=p_account_id;
$function$;
`;

// `until`: keep the candidate only up to (not including) the first line that starts with this text.
// `replace`: text appended in place of what `until` cut off.
// `why`: shown in the migration header whenever the body is not the whole candidate.
export const PLAN = [
  {name: 'erasure_write_fence_registry', source: 'account-erasure-gameplay-fence-candidate.sql',
    until: 'do $patch$',
    why: 'Only the fence table and its assert function are promoted. The rest of the candidate rewrites ten live gameplay RPCs and pins each by the md5 of its definition; those pins were taken from one database on one day and must be regenerated against each target before that part can be a migration. Purchases need the fence table to exist; they do not need the gameplay rewrite.'},
  {name: 'erasure_serialization_gate', source: 'apple-erasure-serialization-gate-candidate.sql'},
  {name: 'managed_auth_bridge', source: 'apple-managed-auth-bridge-candidate.sql'},
  {name: 'account_erasure_begin', source: 'account-erasure-begin-candidate.sql'},
  {name: 'commerce_reader', source: 'apple-commerce-reader-candidate.sql',
    until: '-- Preserve existing Google/promo projection and VIP+ -> VIP implication.', replace: READER_FUNCTION,
    why: 'The projection table is the candidate text. The entitlement reader is NOT: the candidate would restore "VIP+ implies VIP" for existing Google and promo owners, which main removed in 20261028000070_independent_vip_plus. The function below keeps main\'s rule and adds the Apple source. Compare with the live definition before applying.'},
  {name: 'permanent_settlement', source: 'apple-permanent-settlement-candidate.sql'},
  {name: 'subscription_settlement', source: 'apple-subscription-settlement-candidate.sql'},
  {name: 'supporter_badge', source: 'apple-supporter-badge-candidate.sql'},
  {name: 'notification_inbox', source: 'apple-notification-inbox-candidate.sql'},
  {name: 'notification_worker', source: 'apple-notification-worker-candidate.sql'},
  {name: 'notification_supporter_atomic', source: 'apple-notification-supporter-atomic-candidate.sql'},
  {name: 'notification_permanent_atomic', source: 'apple-notification-permanent-atomic-candidate.sql'},
  {name: 'notification_permanent_writer_grants', source: 'apple-notification-permanent-writer-grants-candidate.sql'},
  {name: 'notification_supporter_writer_grants', source: 'apple-notification-supporter-writer-grants-candidate.sql'},
  {name: 'notification_queue_grants', source: 'apple-notification-queue-grants-candidate.sql'},
  {name: 'notification_receipt_recovery', source: 'apple-notification-receipt-recovery-candidate.sql'},
  {name: 'notification_recovery_grants', source: 'apple-notification-recovery-grants-candidate.sql'},
  {name: 'notification_ingress_reader_grants', source: 'apple-notification-ingress-reader-grants-candidate.sql'},
  {name: 'notification_executor_preflight', source: 'apple-notification-executor-preflight-candidate.sql'},
  {name: 'interactive_writer_grants', source: 'apple-interactive-writer-grants-candidate.sql'},
  {name: 'server_context', source: 'apple-server-context-candidate.sql'},
  {name: 'server_context_grants', source: 'apple-server-context-grants-candidate.sql'},
  // Added after the first 22 were applied to staging on 2026-12-06. Needed for production purchases.
  {name: 'production_environment', source: 'apple-production-environment-candidate.sql', scope: 'Apple Production and Sandbox.'},
];
// The first 22 files were applied to staging with "NN/22" in their header; keep those bytes stable.
const FIRST_BATCH = 22;

const MARKER = '-- ===== reviewed candidate text below, unchanged =====';
const wrap = (text, width = 96) => {
  const lines = []; let line = '--';
  for (const word of text.split(' ')) {
    if (line.length + word.length + 1 > width) { lines.push(line); line = '--'; }
    line += ' ' + word;
  }
  lines.push(line);
  return lines.join('\n');
};

export function fileName(index) {
  const step = String(index + 1).padStart(2, '0');
  // 20261206 21:01:00 onwards, one minute apart, after every migration on main.
  return `2026120621${step}00_apple_commerce_${step}_${PLAN[index].name}.sql`;
}

export function render(index) {
  const entry = PLAN[index];
  const raw = lf(readFileSync(join(candidates, entry.source), 'utf8'));
  const sha = createHash('sha256').update(raw).digest('hex').slice(0, 16);
  let body = raw;
  if (entry.until) {
    const lines = raw.split('\n');
    const cut = lines.findIndex(line => line.startsWith(entry.until));
    if (cut < 1) throw new Error(`${entry.source}: cut marker not found`);
    if (lines.filter(line => line.startsWith(entry.until)).length !== 1) throw new Error(`${entry.source}: cut marker is ambiguous`);
    body = lines.slice(0, cut).join('\n') + '\n';
  }
  const header = [
    `-- Apple commerce ${String(index + 1).padStart(2, '0')}/${index < FIRST_BATCH ? FIRST_BATCH : PLAN.length}: ${entry.name}`,
    `-- Promoted from docs/operations/${entry.source} (sha256 ${sha} of the LF-normalised file)`,
    '-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.',
    '--',
    '-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.',
    '-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.',
    '-- The "review only / do not deploy" wording inside the body is the candidate\'s own header, kept verbatim;',
    '-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.',
    '-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.',
    `-- Scope: ${entry.scope ?? 'Apple Sandbox only.'} See docs/operations/ios-2-0-backend-reconciliation-20261206.md.`,
    ...(entry.why ? ['--', wrap('PARTIAL PROMOTION. ' + entry.why)] : []),
    MARKER,
  ].join('\n');
  const tail = entry.replace ? '-- ===== end of candidate text; resolved against main =====\n' + entry.replace : '';
  return header + '\n' + body + tail;
}

function main() {
  const check = process.argv.includes('--check');
  let stale = 0;
  PLAN.forEach((entry, index) => {
    const target = join(migrations, fileName(index));
    const expected = render(index);
    if (!check) { writeFileSync(target, expected); return; }
    if (!existsSync(target) || lf(readFileSync(target, 'utf8')) !== expected) {
      stale++; console.error('stale or missing: ' + fileName(index));
    }
  });
  if (stale) { console.error(`${stale} Apple commerce migration(s) differ from their candidate`); process.exit(1); }
  console.log(`${check ? 'verified' : 'wrote'} ${PLAN.length} Apple commerce migrations`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
