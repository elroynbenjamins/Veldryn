#!/usr/bin/env node
// Local operator utility: validate and optionally install only the dedicated
// Sign in with Apple server credentials. No login, Apple network request,
// DB credentials, account changes, or production target. Never print secrets.
import {createPrivateKey,createPublicKey,sign,verify} from 'node:crypto';
import {readFileSync,statSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
const PROJECT='iqfmmpvwanvvmxcftfxw';
const fail=code=>{throw new Error(code);};
const id=x=>typeof x==='string'&&/^[A-Z0-9]{10}$/.test(x);
export function parseArgs(args){
 const result={apply:false};
 const allowed=new Map([['--team-id','teamId'],['--key-id','keyId'],['--key-file','keyFile']]);
 for(let i=0;i<args.length;i++){
  const arg=args[i];
  if(arg==='--apply'){if(result.apply)fail('DUPLICATE_ARGUMENT');result.apply=true;continue;}
  const name=allowed.get(arg);
  if(!name||Object.hasOwn(result,name)||typeof args[i+1]!=='string'||args[i+1].startsWith('--'))fail('INVALID_ARGUMENT');
  result[name]=args[++i];
 }
 if(!id(result.teamId)||!id(result.keyId)||!result.keyFile)fail('MISSING_OR_INVALID_KEY_METADATA');
 return result;
}
export function prepareKeySecrets({teamId,keyId,pem}){
 if(!id(teamId)||!id(keyId)||typeof pem!=='string'||pem.length>8192)fail('INVALID_SIGNIN_KEY');
 const match=/^-----BEGIN PRIVATE KEY-----\s+([A-Za-z0-9+/=\s]+)\s+-----END PRIVATE KEY-----\s*$/.exec(pem.trim());
 if(!match)fail('EXPECTED_PKCS8_P8');
 let key,publicKey,body;
 try{
  key=createPrivateKey({key:pem,format:'pem'});
  if(key.asymmetricKeyType!=='ec'||!['prime256v1','P-256'].includes(key.asymmetricKeyDetails?.namedCurve))fail('EXPECTED_P256');
  publicKey=createPublicKey(key);
  const challenge=Buffer.from('veldryn-signin-key-local-check-v1');
  const signature=sign('sha256',challenge,{key,dsaEncoding:'ieee-p1363'});
  if(signature.length!==64||!verify('sha256',challenge,{key:publicKey,dsaEncoding:'ieee-p1363'},signature))fail('SIGNATURE_CHECK_FAILED');
  body=key.export({type:'pkcs8',format:'der'}).toString('base64');
 }catch{fail('INVALID_P256_SIGNIN_KEY');}
 // The existing Edge grant/host loaders explicitly remove both delimiters
 // and whitespace before importing PKCS8. A single-line value avoids
 // multiline dotenv parsing and shell quoting ambiguity.
 return Object.freeze({
  VELDRYN_APPLE_ERASURE_ENABLED:'false',
  VELDRYN_APPLE_SIGNIN_TEAM_ID:teamId,
  VELDRYN_APPLE_SIGNIN_KEY_ID:keyId,
  VELDRYN_APPLE_SIGNIN_PRIVATE_KEY:'-----BEGIN PRIVATE KEY-----'+body+'-----END PRIVATE KEY-----'
 });
}
export function installKeySecrets(values,{spawn=spawnSync,temp=tmpdir()}={}){
 // Revalidate normalized input even for callers other than main.
 const normalized=values?.VELDRYN_APPLE_SIGNIN_PRIVATE_KEY;
 if(typeof normalized!=='string'||normalized.length>8192)fail('INVALID_SIGNIN_KEY');
 const m=/^-----BEGIN PRIVATE KEY-----([A-Za-z0-9+/=]+)-----END PRIVATE KEY-----$/.exec(normalized);
 if(!m)fail('INVALID_SIGNIN_KEY');
 const expected=prepareKeySecrets({teamId:values.VELDRYN_APPLE_SIGNIN_TEAM_ID,keyId:values.VELDRYN_APPLE_SIGNIN_KEY_ID,pem:'-----BEGIN PRIVATE KEY-----\n'+m[1]+'\n-----END PRIVATE KEY-----\n'});
 if(Object.keys(values).length!==Object.keys(expected).length||Object.keys(expected).some(k=>values[k]!==expected[k]))fail('UNSAFE_SECRET_SET');
 const dir=mkdtempSync(join(temp,'veldryn-apple-key-'));
 try{
  const path=join(dir,'key.env');
  // No secret on argv, stdout, stderr, or permanent repo files.
  writeFileSync(path,Object.entries(expected).map(([k,v])=>k+'='+v).join('\n')+'\n',{mode:0o600,flag:'wx'});
  const args=['secrets','set','--project-ref',PROJECT,'--env-file',path];
  const result=spawn('supabase',args,{stdio:'ignore',shell:false,timeout:60000});
  if(result?.status!==0||result.error)fail('SUPABASE_SECRET_INSTALL_FAILED');
 }finally{rmSync(dir,{recursive:true,force:true});}
}
export function main(args){
 const options=parseArgs(args);
 const path=resolve(options.keyFile);
 const stat=statSync(path);
 if(!stat.isFile()||stat.size>8192)fail('INVALID_KEY_FILE');
 const values=prepareKeySecrets({teamId:options.teamId,keyId:options.keyId,pem:readFileSync(path,'utf8')});
 if(options.apply)installKeySecrets(values);
 return options.apply?'Staging key secrets installed; erasure remains disabled.':'Local P-256 key validation passed; no secrets uploaded.';
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 try{
  if(process.argv.slice(2).includes('--help'))console.log('node tools/apple-erasure-key-setup.mjs --team-id TEAM_ID --key-id KEY_ID --key-file PATH_TO_P8 [--apply]\nDefault: local validation only. --apply: upload exactly three key secrets and hold flag=false to staging using an authenticated Supabase CLI. No production option.');
  else console.log(main(process.argv.slice(2)));
 }catch{
  // Do not echo exceptions: OS/CLI errors can contain private paths or values.
  console.error('Apple key setup failed. Verify the local P-256 .p8 file, Apple Team ID, Key ID and (for --apply) authenticated Supabase CLI access.');
  process.exitCode=1;
 }
}
