// Node.js server-only adapter. Not a Supabase Edge Function or HTTP service.
import { SignedDataVerifier, Environment } from '@apple/app-store-server-library';
import { Buffer } from 'node:buffer';
import { X509Certificate } from 'node:crypto';
import { APPLE_BUNDLE_ID, normalizeVerifiedAppleTransaction } from '../supabase/functions/_shared/apple-commerce-policy.mjs';

const STAGING='https://iqfmmpvwanvvmxcftfxw.supabase.co';
// Apple Support 121672: Apple Root CA - G3, SHA-256. Only this reviewed root is
// admitted; adding another root or rotating it requires a new review.
const APPLE_ROOT_G3_SHA256='63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179';

export class AppleSignedDataError extends Error {
 constructor(code){super(code);this.code=code;this.name='AppleSignedDataError';}
}
function requireStage(config){
 if(config.enabled!==true||config.supabaseUrl!==STAGING)throw new AppleSignedDataError('disabled');
}
function trustedRoot(bytes){
 try{
  if(!(bytes instanceof Uint8Array)||bytes.length<100||bytes.length>4096)throw Error();
  const certificate=new X509Certificate(Buffer.from(bytes));
  if(!certificate.ca||certificate.fingerprint256.replace(/:/g,'').toLowerCase()!==APPLE_ROOT_G3_SHA256)throw Error();
  return certificate.raw;
 }catch{throw new AppleSignedDataError('trust_configuration');}
}
function compactJws(value){
 return typeof value==='string'&&value.length<=65536&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}
export function createAppleSandboxVerifier(config){
 requireStage(config);
 // Online certificate validity and revocation checking stays enabled. No
 // alternate Xcode/local mode, decode-only fallback, or caller-selected roots.
 const verifier=new SignedDataVerifier([trustedRoot(config.appleRootG3)],true,Environment.SANDBOX,APPLE_BUNDLE_ID);
 const policyConfig=Object.freeze({enabled:true,supabaseUrl:STAGING});
 return Object.freeze({
  /**
   * owner must be obtained from a verified live session and server-owned
   * account binding. Never construct it from the request body. This returns
   * verified facts only, not purchase eligibility or a committed entitlement.
   */
  async transaction(signedTransaction,owner){
   if(!compactJws(signedTransaction))throw new AppleSignedDataError('invalid_signed_data');
   let claims;
   try{claims=await verifier.verifyAndDecodeTransaction(signedTransaction);}
   catch{throw new AppleSignedDataError('invalid_signed_data');}
   return normalizeVerifiedAppleTransaction(claims,{...policyConfig,expectedAppAccountToken:owner.expectedAppAccountToken});
  },
  /**
   * Outer V2 notification must be verified before reading nested data. A later
   * handler still has to verify nested JWS, bind ownership, dedupe the UUID,
   * query subscription status as needed and commit durable state before ACK.
   */
  async renewal(signedRenewalInfo){
   if(!compactJws(signedRenewalInfo))throw new AppleSignedDataError('invalid_signed_data');
   try{return await verifier.verifyAndDecodeRenewalInfo(signedRenewalInfo);}
   catch{throw new AppleSignedDataError('invalid_signed_data');}
  },
  async notification(signedPayload){
   if(!compactJws(signedPayload))throw new AppleSignedDataError('invalid_signed_data');
   try{return await verifier.verifyAndDecodeNotification(signedPayload);}
   catch{throw new AppleSignedDataError('invalid_signed_data');}
  },
 });
}
