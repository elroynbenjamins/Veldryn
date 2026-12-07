// Host composition for the Apple commerce Edge functions.
//
// This file adds no purchase logic. It reads deployment configuration, opens
// one PostgreSQL pool per restricted role, and hands those to the reviewed
// library in ./apple-signed-data (a generated copy of backend/apple-signed-data).
// Every decision about a purchase is made by that library and by the SQL it
// calls.
//
// What the library enforces, and this host cannot relax:
//  - it runs only on the projects listed in ./apple-deployment.mjs: staging
//    (Apple Sandbox) and production (Apple Production, plus Sandbox only while
//    `sandboxOnProduction` is attested); anywhere else every entry point
//    answers "disabled";
//  - every capability stays off until its attestation is listed in
//    APPLE_COMMERCE_ATTESTATIONS, so a fresh deployment does nothing.
//
// The verifier and provider constructors are injected so this module can be
// tested without Apple's library installed.
import {handleAppleBilling} from './apple-signed-data/billing-handler.mjs';
import {createAppleSandboxBillingAccountAdapters} from './apple-signed-data/verified-session.mjs';
import {createAppleSettlementDatabase} from './apple-signed-data/settlement-db.mjs';
import {createAppleSandboxNotificationRuntime} from './apple-signed-data/notification-runtime.mjs';
import {createAppleSandboxPermanentNotificationWorker} from './apple-signed-data/notification-permanent-runtime.mjs';
import {createAppleSandboxSupporterNotificationWorker} from './apple-signed-data/notification-supporter-runtime.mjs';
import {createAppleNotificationReceiptRecovery} from './apple-signed-data/notification-receipt-recovery.mjs';

/** Release attestations the library reads. Each is false unless named in the secret. */
export const APPLE_ATTESTATIONS = Object.freeze([
  // interactive purchase and restore (apple-billing)
  'contextIdentityVerified', 'interactiveIdentityVerified', 'providerVerified', 'ledgerVerified',
  'notificationWorkerReady', 'checkoutReleased', 'restoreReleased',
  // Supporter subscription
  'supporterConfirmed', 'subscriptionSettlementVerified',
  // App Store Server Notifications ingress (apple-notifications)
  'ingressReleased', 'verifierReady', 'inboxReady', 'ingressIdentityVerified', 'readerIdentityVerified',
  // notification worker (apple-notification-worker)
  'workerReleased', 'queueIdentityVerified', 'preflightVerified', 'writerIdentityVerified',
  'permanentSettlementVerified', 'receiptRecoveryVerified', 'recoveryIdentityVerified',
  // production only: also accept Apple Sandbox purchases (App Review, TestFlight). They are free.
  'sandboxOnProduction',
]);

/** Secret name for each pool, and the capability role the connection must switch to. */
export const APPLE_POOLS = Object.freeze({
  context: {secret: 'APPLE_DB_URL_CONTEXT', role: 'veldryn_apple_context_candidate'},
  interactivePermanent: {secret: 'APPLE_DB_URL_INTERACTIVE_PERMANENT', role: 'veldryn_apple_interactive_permanent_candidate'},
  interactiveSupporter: {secret: 'APPLE_DB_URL_INTERACTIVE_SUPPORTER', role: 'veldryn_apple_interactive_supporter_candidate'},
  notificationIngress: {secret: 'APPLE_DB_URL_NOTIFICATION_INGRESS', role: 'veldryn_apple_notification_ingress_candidate'},
  notificationReader: {secret: 'APPLE_DB_URL_NOTIFICATION_READER', role: 'veldryn_apple_notification_reader_candidate'},
  notificationQueue: {secret: 'APPLE_DB_URL_NOTIFICATION_QUEUE', role: 'veldryn_apple_notification_queue_candidate'},
  notificationPreflight: {secret: 'APPLE_DB_URL_NOTIFICATION_PREFLIGHT', role: 'veldryn_apple_notification_preflight_candidate'},
  permanentWriter: {secret: 'APPLE_DB_URL_PERMANENT_WRITER', role: 'veldryn_apple_permanent_writer_candidate'},
  supporterWriter: {secret: 'APPLE_DB_URL_SUPPORTER_WRITER', role: 'veldryn_apple_supporter_writer_candidate'},
  notificationRecovery: {secret: 'APPLE_DB_URL_NOTIFICATION_RECOVERY', role: 'veldryn_apple_notification_recovery_candidate'},
});

const text = (env, name) => { const value = env(name); return typeof value === 'string' ? value.trim() : ''; };

/**
 * Build the library configuration from server secrets. `env` is a lookup
 * function (Deno.env.get in production). Unknown attestation names are a
 * configuration error, not something to ignore.
 */
// Why a function stayed closed, for the function log. Library errors are short codes
// ("disabled", "trust_configuration", ...); nothing from configuration is included.
function reportClosed(where, error) {
  const reason = String(error?.code ?? error?.message ?? 'unknown').replace(/[^A-Za-z0-9_ .:-]/g, '?').slice(0, 80);
  console.error('[apple] ' + where + ' is closed: ' + reason);
}

export function readAppleEdgeConfig(env) {
  const listed = text(env, 'APPLE_COMMERCE_ATTESTATIONS').split(',').map(name => name.trim()).filter(Boolean);
  const unknown = listed.filter(name => !APPLE_ATTESTATIONS.includes(name));
  if (unknown.length) throw new Error('APPLE_CONFIGURATION_INVALID');
  const config = {
    enabled: text(env, 'APPLE_COMMERCE_ENABLED') === 'true',
    supabaseUrl: text(env, 'SUPABASE_URL').replace(/\/+$/, ''),
    keyId: text(env, 'APPLE_IAP_KEY_ID'),
    issuerId: text(env, 'APPLE_IAP_ISSUER_ID'),
    // Supabase secrets are single-line friendly: accept literal "\n" in the PEM.
    signingKey: text(env, 'APPLE_IAP_PRIVATE_KEY').replace(/\\n/g, '\n'),
    appleRootG3: decodeBase64(text(env, 'APPLE_ROOT_CA_G3_BASE64')),
  };
  for (const name of APPLE_ATTESTATIONS) config[name] = listed.includes(name);
  return Object.freeze(config);
}

function decodeBase64(value) {
  if (!value || !/^[A-Za-z0-9+/=\s]+$/.test(value)) return new Uint8Array(0);
  try { return Uint8Array.from(atob(value.replace(/\s+/g, '')), char => char.charCodeAt(0)); }
  catch { return new Uint8Array(0); }
}

/**
 * Wrap a driver pool so each connection runs as its capability role.
 * The reviewed SQL grants each capability role to a login role
 * "with inherit false, set true", and the library refuses to run unless
 * current_user is the capability role and session_user is the login role.
 * `SET ROLE` is session state: use a direct or session-mode connection string,
 * not a transaction-mode pooler.
 */
export function createRolePool(driverPool, role) {
  if (!/^veldryn_apple_[a-z_]+_candidate$/.test(role) || typeof driverPool?.connect !== 'function') throw new Error('APPLE_POOL_INVALID');
  return Object.freeze({
    async connect() {
      const client = await driverPool.connect();
      try { await client.query(`SET ROLE ${role}`); }
      catch (error) { try { client.release(true); } catch { /* already broken */ } throw error; }
      return {
        query: (...args) => client.query(...args),
        // The library passes `true` after any uncertain outcome: destroy that connection.
        release: discard => client.release(discard === true ? true : undefined),
      };
    },
  });
}

/** Open the named pools. `openPool(connectionString)` comes from the entrypoint's PostgreSQL driver. */
export function openApplePools(env, openPool, names) {
  const pools = {};
  for (const name of names) {
    const spec = APPLE_POOLS[name];
    const url = text(env, spec.secret);
    if (!url) throw new Error('APPLE_CONFIGURATION_INVALID');
    pools[name] = createRolePool(openPool(url), spec.role);
  }
  return pools;
}

const disabled = () => Response.json({error: 'APPLE_BILLING_DISABLED'}, {status: 503, headers: {'Cache-Control': 'no-store'}});

/** Purchase and restore endpoint called by apps/mobile/src/online/apple-billing-transport.ts. */
export function createAppleBillingHost({env, auth, openPool, createVerifier, createProvider, now = Date.now}) {
  let deps;
  try {
    const config = readAppleEdgeConfig(env);
    if (!config.enabled) return {handle: async () => disabled()};
    const names = config.supporterConfirmed ? ['context', 'interactivePermanent', 'interactiveSupporter'] : ['context', 'interactivePermanent'];
    const pools = openApplePools(env, openPool, names);
    const verifier = createVerifier(config);
    const account = createAppleSandboxBillingAccountAdapters({config, db: pools.context, auth, now});
    const ledger = createAppleSettlementDatabase({config, permanentPool: pools.interactivePermanent, supporterPool: pools.interactiveSupporter, now});
    const provider = createProvider(config, {verifier, allocateSequence: binding => ledger.allocateSequence(binding), now});
    deps = {config, sessions: account.sessions, readContext: account.readContext, verifier, provider, ledger, now};
  } catch (error) {
    // Missing secrets, an unlisted project or an unverified attestation: stay closed.
    reportClosed('apple-billing', error);
    return {handle: async () => disabled()};
  }
  return {handle: request => handleAppleBilling(request, deps)};
}

/** App Store Server Notifications V2 ingress. Apple calls this; it carries no Supabase JWT. */
export function createAppleNotificationIngressHost({env, openPool, createVerifier, now = Date.now}) {
  const closed = {handle: async () => Response.json({error: 'APPLE_NOTIFICATIONS_DISABLED'}, {status: 503, headers: {'Cache-Control': 'no-store'}})};
  try {
    const config = readAppleEdgeConfig(env);
    if (!config.enabled) return closed;
    const pools = openApplePools(env, openPool, ['notificationReader', 'notificationIngress']);
    const verifier = createVerifier(config);
    return createAppleSandboxNotificationRuntime({config, verifier, db: pools.notificationReader, pool: pools.notificationIngress, now});
  } catch (error) { reportClosed('apple-notifications', error); return closed; }
}

function sameSecret(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length < 32 || a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

/**
 * Scheduled drain for durable notification tasks (refunds, renewals, expiry).
 * Not reachable by players: the caller must present APPLE_WORKER_SECRET.
 * Each call makes a bounded number of single-task passes; the library's own
 * leases decide what is safe to retry.
 */
export function createAppleNotificationWorkerHost({env, openPool, createVerifier, createProvider, now = Date.now, maxPasses = 5}) {
  const respond = (status, body) => Response.json(body, {status, headers: {'Cache-Control': 'no-store'}});
  let run;
  try {
    const config = readAppleEdgeConfig(env);
    const secret = text(env, 'APPLE_WORKER_SECRET');
    if (!config.enabled || secret.length < 32) return {handle: async () => respond(503, {error: 'APPLE_WORKER_DISABLED'})};
    const names = ['notificationReader', 'notificationQueue', 'notificationPreflight', 'permanentWriter', 'notificationRecovery'];
    if (config.supporterConfirmed) names.push('supporterWriter');
    const pools = openApplePools(env, openPool, names);
    const verifier = createVerifier(config);
    // Workers only read from Apple; they never allocate an interactive request sequence.
    const provider = createProvider(config, {verifier, allocateSequence: async () => { throw new Error('sequence_unavailable'); }, now});
    const shared = {config, db: pools.notificationReader, pool: pools.notificationQueue, preflightPool: pools.notificationPreflight, provider, verifier, now};
    const workers = [createAppleSandboxPermanentNotificationWorker({...shared, settlementPool: pools.permanentWriter})];
    if (config.supporterConfirmed) workers.push(createAppleSandboxSupporterNotificationWorker({...shared, settlementPool: pools.supporterWriter}));
    const recovery = createAppleNotificationReceiptRecovery({config, pool: pools.notificationRecovery});
    run = async () => {
      const counts = {done: 0, retry: 0, review: 0, idle: 0, uncertain: 0};
      for (const worker of workers) {
        for (let pass = 0; pass < maxPasses; pass++) {
          let status;
          try { status = (await worker.runOnce()).status; } catch { counts.uncertain++; break; }
          counts[status] = (counts[status] ?? 0) + 1;
          if (status === 'idle') break;
        }
      }
      try { await recovery.runOnce(); } catch { counts.uncertain++; }
      return counts;
    };
    return {
      handle: async request => {
        if (request.method !== 'POST') return respond(405, {error: 'METHOD_NOT_ALLOWED'});
        if (!sameSecret(request.headers.get('x-veldryn-worker-secret') ?? '', secret)) return respond(401, {error: 'UNAUTHORIZED'});
        return respond(200, await run());
      },
    };
  } catch (error) { reportClosed('apple-notification-worker', error); return {handle: async () => respond(503, {error: 'APPLE_WORKER_DISABLED'})}; }
}

/**
 * The billing handler expects its host to bound the request body before it
 * reads it. Returns the same request with a buffered body, or null when the
 * body is larger than `max` bytes. Non-POST requests pass through untouched so
 * the handler can answer them itself.
 */
export async function limitRequestBody(request, max) {
  if (request.method !== 'POST' || !request.body) return request;
  const declared = request.headers.get('content-length');
  if (declared !== null && (!/^[0-9]{1,10}$/.test(declared) || Number(declared) > max)) return null;
  const reader = request.body.getReader();
  const chunks = []; let length = 0;
  for (;;) {
    const {done, value} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > max) { try { await reader.cancel(); } catch { /* stream already closed */ } return null; }
    chunks.push(value);
  }
  const body = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return new Request(request.url, {method: 'POST', headers: request.headers, body});
}
