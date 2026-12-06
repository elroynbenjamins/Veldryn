// Host wiring for the Apple commerce Edge functions. Uses fake PostgreSQL
// pools, a fake Auth client and fake Apple constructors: no network, no
// database, no Apple library. It proves the host stays closed by default and
// that, when opened on staging, requests reach the reviewed library.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLE_ATTESTATIONS, APPLE_POOLS, readAppleEdgeConfig, createRolePool, limitRequestBody,
  createAppleBillingHost, createAppleNotificationIngressHost, createAppleNotificationWorkerHost,
} from '../supabase/functions/_shared/apple-edge-host.mjs';

const STAGING = 'https://iqfmmpvwanvvmxcftfxw.supabase.co';
const PRODUCTION = 'https://nyjwigipamnvpdvpauuv.supabase.co';
const ACCOUNT = '11111111-1111-4111-8111-111111111111';
const SESSION = '22222222-2222-4222-8222-222222222222';
const TOKEN = '33333333-3333-4333-8333-333333333333';
const WORKER_SECRET = 'w'.repeat(40);

function environment(overrides = {}) {
  const values = {
    APPLE_COMMERCE_ENABLED: 'true', SUPABASE_URL: STAGING,
    APPLE_COMMERCE_ATTESTATIONS: APPLE_ATTESTATIONS.join(','), APPLE_WORKER_SECRET: WORKER_SECRET,
    ...Object.fromEntries(Object.values(APPLE_POOLS).map(spec => [spec.secret, 'postgres://' + spec.role])),
    ...overrides,
  };
  return name => values[name];
}

/** A driver pool whose connections answer like PostgreSQL for the statements the library sends. */
function fakeDriver(log, answer = () => ({rows: []})) {
  return connectionString => ({
    async connect() {
      let role = null;
      return {
        async query(sql, args) {
          log.push({connectionString, sql});
          if (/^SET ROLE /.test(sql)) { role = sql.slice(9); return {command: 'SET'}; }
          if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql)) return {command: sql};
          if (sql.startsWith('SET LOCAL')) return {command: 'SET'};
          if (sql.includes('current_user::text')) return {rows: [{role_name: role, login_name: String(role).replace(/_candidate$/, '_login')}]};
          return answer(sql, args, role);
        },
        release(discard) { log.push({connectionString, released: discard === true ? 'destroyed' : 'returned'}); },
      };
    },
  });
}
const auth = {
  async getClaims() {
    const now = Math.floor(Date.now() / 1000);
    return {data: {claims: {iss: STAGING + '/auth/v1', aud: 'authenticated', role: 'authenticated', is_anonymous: false, sub: ACCOUNT, session_id: SESSION, exp: now + 600, iat: now - 5}}, error: null};
  },
  async getUser() {
    return {data: {user: {id: ACCOUNT, is_anonymous: false, email_confirmed_at: new Date().toISOString(), identities: [{provider: 'email'}]}}, error: null};
  },
};
const createVerifier = () => ({transaction: async () => { throw new Error('unused'); }, renewal: async () => ({}), notification: async () => { throw new Error('invalid'); }, notificationTransaction: async () => null});
const createProvider = () => ({getTransactionInfo: async () => '', getAllSubscriptionStatuses: async () => ({}), getVerifiedSubscriptionEvidence: async () => null});
const post = (body, headers = {}) => new Request('https://edge.invalid/apple-billing', {method: 'POST', headers: {'content-type': 'application/json', ...headers}, body: JSON.stringify(body)});

test('configuration is closed by default and rejects unknown attestations', () => {
  const empty = readAppleEdgeConfig(() => undefined);
  assert.equal(empty.enabled, false);
  for (const name of APPLE_ATTESTATIONS) assert.equal(empty[name], false, name);
  assert.throws(() => readAppleEdgeConfig(environment({APPLE_COMMERCE_ATTESTATIONS: 'checkoutReleased,everything'})), /APPLE_CONFIGURATION_INVALID/);
  const partial = readAppleEdgeConfig(environment({APPLE_COMMERCE_ATTESTATIONS: ' checkoutReleased , restoreReleased '}));
  assert.equal(partial.checkoutReleased, true); assert.equal(partial.restoreReleased, true); assert.equal(partial.supporterConfirmed, false);
  assert.equal(readAppleEdgeConfig(environment({APPLE_IAP_PRIVATE_KEY: 'a\\nb'})).signingKey, 'a\nb');
});

test('role pool switches to the capability role and destroys discarded connections', async () => {
  const log = [];
  const pool = createRolePool(fakeDriver(log)('postgres://x'), 'veldryn_apple_context_candidate');
  const client = await pool.connect();
  assert.equal(log[0].sql, 'SET ROLE veldryn_apple_context_candidate');
  assert.deepEqual((await client.query('select current_user::text as role_name')).rows[0], {role_name: 'veldryn_apple_context_candidate', login_name: 'veldryn_apple_context_login'});
  client.release(true); assert.equal(log.at(-1).released, 'destroyed');
  (await pool.connect()).release(false); assert.equal(log.at(-1).released, 'returned');
  assert.throws(() => createRolePool(fakeDriver(log)('x'), 'postgres'), /APPLE_POOL_INVALID/);
  assert.throws(() => createRolePool(fakeDriver(log)('x'), 'veldryn_apple_context_candidate; drop table x'), /APPLE_POOL_INVALID/);
});

test('billing stays disabled without configuration, on an unlisted project, or with a missing pool secret', async () => {
  for (const env of [() => undefined, environment({APPLE_COMMERCE_ENABLED: 'false'}), environment({SUPABASE_URL: 'https://example.supabase.co'}), environment({APPLE_DB_URL_CONTEXT: ''})]) {
    const host = createAppleBillingHost({env, auth, openPool: fakeDriver([]), createVerifier, createProvider});
    const response = await host.handle(post({action: 'context'}, {authorization: 'Bearer valid.token.value'}));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'APPLE_BILLING_DISABLED');
  }
});

test('billing context on staging reaches the reviewed library through the context role only', async () => {
  const log = [];
  const answer = sql => {
    assert.match(sql, /private\.apple_current_context_candidate/);
    return {rows: [{app_account_token: TOKEN, vip: true, vip_plus: false, supporter: false}]};
  };
  const host = createAppleBillingHost({env: environment(), auth, openPool: fakeDriver(log, answer), createVerifier, createProvider});
  const response = await host.handle(post({action: 'context', productId: 'vip'}, {authorization: 'Bearer valid.token.value'}));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {accountId: ACCOUNT, sessionId: SESSION, appAccountToken: TOKEN, vip: true, vipPlus: false, supporter: false, supporterAvailable: true, checkoutAvailable: true, restoreAvailable: true});
  assert.ok(log.every(entry => entry.connectionString === 'postgres://veldryn_apple_context_candidate'));
  assert.ok(log.every(entry => entry.released !== 'destroyed'));

  // Checkout is refused by the library until its release attestations are present.
  const held = createAppleBillingHost({env: environment({APPLE_COMMERCE_ATTESTATIONS: 'contextIdentityVerified,interactiveIdentityVerified'}), auth, openPool: fakeDriver([], answer), createVerifier, createProvider});
  const heldBody = await (await held.handle(post({action: 'context'}, {authorization: 'Bearer valid.token.value'}))).json();
  assert.equal(heldBody.checkoutAvailable, false); assert.equal(heldBody.restoreAvailable, false);

  const unauthenticated = await host.handle(post({action: 'context'}));
  assert.equal(unauthenticated.status, 401);
  const unknown = await host.handle(post({action: 'grant', accountId: ACCOUNT}, {authorization: 'Bearer valid.token.value'}));
  assert.equal(unknown.status, 400);
});

test('request bodies are bounded before the handler reads them', async () => {
  assert.equal(await limitRequestBody(post({pad: 'x'.repeat(200)}), 100), null);
  assert.equal(await limitRequestBody(post({}, {'content-length': '999999'}), 100), null);
  const small = await limitRequestBody(post({action: 'context'}), 100);
  assert.deepEqual(await small.json(), {action: 'context'});
  const get = new Request('https://edge.invalid/apple-billing');
  assert.equal(await limitRequestBody(get, 100), get);
});

test('notification ingress is closed by default and rejects unsigned input on staging', async () => {
  const closed = createAppleNotificationIngressHost({env: environment({SUPABASE_URL: 'https://example.supabase.co'}), openPool: fakeDriver([]), createVerifier});
  assert.equal((await closed.handle(post({signedPayload: 'a.b.c'}))).status, 503);
  const log = [];
  const open = createAppleNotificationIngressHost({env: environment(), openPool: fakeDriver(log), createVerifier});
  assert.equal((await open.handle(post({signedPayload: 'not a jws'}))).status, 400);
  // A well-formed payload the verifier rejects is never stored or acknowledged.
  assert.equal((await open.handle(post({signedPayload: 'a.b.c'}))).status, 503);
  assert.equal(log.filter(entry => entry.sql && !/^SET ROLE/.test(entry.sql)).length, 0);
});

test('notification worker needs its secret and drains with the restricted roles', async () => {
  const noSecret = createAppleNotificationWorkerHost({env: environment({APPLE_WORKER_SECRET: 'short'}), openPool: fakeDriver([]), createVerifier, createProvider});
  assert.equal((await noSecret.handle(post({}))).status, 503);
  const log = [];
  const answer = sql => sql.includes('queue_claim_candidate') ? {rows: [{claim: null}]} : {rows: []};
  const host = createAppleNotificationWorkerHost({env: environment(), openPool: fakeDriver(log, answer), createVerifier, createProvider});
  assert.equal((await host.handle(post({}))).status, 401);
  assert.equal((await host.handle(post({}, {'x-veldryn-worker-secret': 'x'.repeat(40)}))).status, 401);
  const response = await host.handle(post({}, {'x-veldryn-worker-secret': WORKER_SECRET}));
  assert.equal(response.status, 200);
  const counts = await response.json();
  assert.equal(counts.idle, 2, 'permanent and Supporter queues were both polled');
  assert.equal(counts.uncertain, 0);
  const used = new Set(log.filter(entry => entry.sql && !/^SET ROLE/.test(entry.sql)).map(entry => entry.connectionString));
  assert.deepEqual([...used].sort(), ['postgres://veldryn_apple_notification_queue_candidate', 'postgres://veldryn_apple_notification_recovery_candidate']);
});

test('production is a listed deployment: closed until enabled, and it never trusts a staging session', async () => {
  const answer = () => ({rows: [{app_account_token: TOKEN, vip: false, vip_plus: false, supporter: false}]});
  const off = createAppleBillingHost({env: environment({SUPABASE_URL: PRODUCTION, APPLE_COMMERCE_ENABLED: 'false'}), auth, openPool: fakeDriver([], answer), createVerifier, createProvider});
  assert.equal((await off.handle(post({action: 'context'}, {authorization: 'Bearer valid.token.value'}))).status, 503);
  // The test session is issued by staging Auth; production must refuse it rather than answer.
  const on = createAppleBillingHost({env: environment({SUPABASE_URL: PRODUCTION}), auth, openPool: fakeDriver([], answer), createVerifier, createProvider});
  assert.equal((await on.handle(post({action: 'context'}, {authorization: 'Bearer valid.token.value'}))).status, 401);
  assert.equal(readAppleEdgeConfig(environment({SUPABASE_URL: PRODUCTION})).sandboxOnProduction, true);
  assert.equal(readAppleEdgeConfig(environment({SUPABASE_URL: PRODUCTION, APPLE_COMMERCE_ATTESTATIONS: 'checkoutReleased'})).sandboxOnProduction, false);
});
