// GENERATED COPY of backend/apple-signed-data/verifier.mjs. Do not edit here.
// Regenerate with: node tools/build-apple-edge.mjs
// Node.js server-only adapter. Not a Supabase Edge Function or HTTP service.
import { SignedDataVerifier, Environment } from '@apple/app-store-server-library';
import { Buffer } from 'node:buffer';
import { X509Certificate, createHash } from 'node:crypto';
import { APPLE_BUNDLE_ID, normalizeVerifiedAppleTransaction } from '../apple-commerce-policy.mjs';
import {APPLE_APP_ID,appleDeploymentEnvironments,appleDeploymentKnown} from '../apple-deployment.mjs';

// Apple Support 121672: Apple Root CA - G3, SHA-256. Only this reviewed root is
// admitted; adding another root or rotating it requires a new review.
const APPLE_ROOT_G3_SHA256='63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';

export class AppleSignedDataError extends Error {
 constructor(code){super(code);this.code=code;this.name='AppleSignedDataError';}
}
function requireStage(config){
 if(config.enabled!==true||!appleDeploymentKnown(config.supabaseUrl))throw new AppleSignedDataError('disabled');
}
function trustedRoot(bytes){
 try{
  if(!(bytes instanceof Uint8Array)||bytes.length<100||bytes.length>4096)throw Error();
  // A certificate's SHA-256 fingerprint is the SHA-256 of its DER bytes. It is
  // computed from the bytes because Supabase's Edge runtime does not implement
  // X509Certificate.fingerprint256 or .raw. Parsing still has to succeed.
  const der=Buffer.from(bytes);
  const certificate=new X509Certificate(der);
  if(certificate.ca!==true||createHash('sha256').update(der).digest('hex')!==APPLE_ROOT_G3_SHA256)throw Error();
  return der;
 }catch{throw new AppleSignedDataError('trust_configuration');}
}
function compactJws(value){
 return typeof value==='string'&&value.length<=65536&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}
export function createAppleSandboxVerifier(config){
 requireStage(config);
 // Online certificate validity and revocation checking stays enabled. No
 // alternate Xcode/local mode, decode-only fallback, or caller-selected roots.
 const environments=appleDeploymentEnvironments(config);
 if(!environments.length)throw new AppleSignedDataError('disabled');
 const trusted=trustedRoot(config.appleRootG3);
 // Apple's verifier accepts exactly one environment and rejects signed data
 // from any other. Production (the App Store) is tried first; Sandbox is
 // present on production only while sandboxOnProduction is attested, which
 // App Review and TestFlight need.
 const verifiers=environments.map(e=>e==='Production'
  ?new SignedDataVerifier([trusted],true,Environment.PRODUCTION,APPLE_BUNDLE_ID,APPLE_APP_ID)
  :new SignedDataVerifier([trusted],true,Environment.SANDBOX,APPLE_BUNDLE_ID));
 const policyConfig=Object.freeze({enabled:true,supabaseUrl:config.supabaseUrl,sandboxOnProduction:config.sandboxOnProduction===true});
 const firstVerified=async decode=>{
  for(const verifier of verifiers){try{return await decode(verifier);}catch{/* next accepted environment */}}
  throw new AppleSignedDataError('invalid_signed_data');
 };
 async function transactionClaims(signedTransaction){
  if(!compactJws(signedTransaction))throw new AppleSignedDataError('invalid_signed_data');
  return firstVerified(verifier=>verifier.verifyAndDecodeTransaction(signedTransaction));
 }
 return Object.freeze({
  /**
   * owner must be obtained from a verified live session and server-owned
   * account binding. Never construct it from the request body. This returns
   * verified facts only, not purchase eligibility or a committed entitlement.
   */
  async transaction(signedTransaction,owner){
   const claims=await transactionClaims(signedTransaction);
   return normalizeVerifiedAppleTransaction(claims,{...policyConfig,expectedAppAccountToken:owner.expectedAppAccountToken});
  },
  /**
   * Outer V2 notification must be verified before reading nested data. A later
   * handler still has to verify nested JWS, bind ownership, dedupe the UUID,
   * query subscription status as needed and commit durable state before ACK.
   */
  // Trusted worker-only lookup. Verify the inner JWS BEFORE any owner lookup.
  // Never create a binding from notification data or use an unverified claim.
  async notificationTransaction(signedTransaction,lookupExistingBinding){
   const claims=await transactionClaims(signedTransaction);
   const token=claims.appAccountToken;
   if(typeof token!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(token))throw new AppleSignedDataError('invalid_signed_data');
   const binding=await lookupExistingBinding(token.toLowerCase());
   if(!binding||typeof binding.accountId!=='string'||typeof binding.expectedAppAccountToken!=='string')return null;
   const transaction=normalizeVerifiedAppleTransaction(claims,{...policyConfig,expectedAppAccountToken:binding.expectedAppAccountToken});
   return {accountId:binding.accountId,transaction};
  },
  async renewal(signedRenewalInfo){
   if(!compactJws(signedRenewalInfo))throw new AppleSignedDataError('invalid_signed_data');
   return firstVerified(verifier=>verifier.verifyAndDecodeRenewalInfo(signedRenewalInfo));
  },
  async notification(signedPayload){
   if(!compactJws(signedPayload))throw new AppleSignedDataError('invalid_signed_data');
   return firstVerified(verifier=>verifier.verifyAndDecodeNotification(signedPayload));
  },
 });
}
