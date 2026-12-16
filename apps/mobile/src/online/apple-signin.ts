import {Platform} from 'react-native';
import * as Crypto from 'expo-crypto';
declare const process:{env:Record<string,string|undefined>};

// Held back from production for Veldryn 2.0: a public build that offers Sign in with Apple must also
// revoke the Apple authorization when the account is deleted, and that server path is not hosted yet.
// Standard production and TestFlight profiles keep it off. Explicit isolated staging QA may opt in.
export const appleAccountLinkingEnabled=Platform.OS==='ios'&&process.env.EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED==='true'&&process.env.EXPO_PUBLIC_RELEASE_CHANNEL!=='production';

export async function requestNativeAppleIdentity(){
 if(!appleAccountLinkingEnabled)throw new Error('Apple sign-in is unavailable in this build.');
 const Apple=await import('expo-apple-authentication');
 if(!await Apple.isAvailableAsync())throw new Error('Apple sign-in is unavailable in this build.');
 const bytes=await Crypto.getRandomBytesAsync(32);
 if(bytes.length!==32)throw new Error('Apple sign-in could not be completed.');
 const nonce=Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
 const hashedNonce=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,nonce);
 let credential:Awaited<ReturnType<typeof Apple.signInAsync>>;
 try{
  credential=await Apple.signInAsync({requestedScopes:[Apple.AppleAuthenticationScope.EMAIL],nonce:hashedNonce});
 }catch(error){
  if(error&&typeof error==='object'&&'code' in error&&error.code==='ERR_REQUEST_CANCELED')return null;
  throw new Error('Apple sign-in could not be completed.');
 }
 if(!credential.identityToken)throw new Error('Apple sign-in could not be completed.');
 // Apple's signed identity token contains the email/relay identity. Do not
 // overwrite character or social names with Apple-supplied personal details.
 return {idToken:credential.identityToken,nonce};
}

/** Staging-only credential collection for a future owner-bound deletion intent.
 * The raw nonce MUST come from a trusted server challenge. Never use these
 * credentials to sign into another account; no storage or transport here.
 */
export async function requestNativeAppleDeletionIdentity(rawNonce:string){
 if(!appleAccountLinkingEnabled||process.env.EXPO_PUBLIC_SUPABASE_URL!=='https://iqfmmpvwanvvmxcftfxw.supabase.co')throw new Error('Apple deletion authorization is unavailable in this build.');
 if(!/^[a-f0-9]{64}$/.test(rawNonce))throw new Error('Invalid Apple authorization challenge.');
 const Apple=await import('expo-apple-authentication');
 if(!await Apple.isAvailableAsync())throw new Error('Apple deletion authorization is unavailable in this build.');
 const nonce=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,rawNonce);
 let credential:Awaited<ReturnType<typeof Apple.signInAsync>>;
 try{credential=await Apple.signInAsync({requestedScopes:[],nonce});}
 catch(error){
  if(error&&typeof error==='object'&&'code' in error&&error.code==='ERR_REQUEST_CANCELED')return null;
  throw new Error('Apple deletion authorization could not be completed.');
 }
 if(!credential.identityToken||!credential.authorizationCode)throw new Error('Apple deletion authorization could not be completed.');
 return {identityToken:credential.identityToken,authorizationCode:credential.authorizationCode};
}
