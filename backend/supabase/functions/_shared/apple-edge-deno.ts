// Deno-only glue shared by the three Apple commerce functions: environment
// lookup, the PostgreSQL driver and Apple's server library. Everything that
// can be tested outside Deno lives in apple-edge-host.mjs.
import pg from 'npm:pg@8.13.1';
import nodeCrypto from 'node:crypto';
import jsrsasign from 'npm:jsrsasign@11.1.5';
import {installAppleX509Shim} from './apple-x509-shim.mjs';
import {createAppleSandboxVerifier} from './apple-signed-data/verifier.mjs';
import {createAppleSandboxProvider} from './apple-signed-data/provider-api.mjs';

// The Edge runtime lacks parts of X509Certificate that Apple's library needs to
// verify signed data; see apple-x509-shim.mjs. Installed before any request.
installAppleX509Shim(nodeCrypto,jsrsasign);

export const env=(name:string)=>Deno.env.get(name);
// One small pool per restricted login role. The connection string is a server
// secret and must be a direct or session-mode connection (SET ROLE is session state).
export const openPool=(connectionString:string)=>new pg.Pool({connectionString,max:2,idleTimeoutMillis:10_000,connectionTimeoutMillis:5_000});
export const createVerifier=createAppleSandboxVerifier;
export const createProvider=createAppleSandboxProvider;
