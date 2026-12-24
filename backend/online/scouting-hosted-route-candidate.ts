import {compareVersions} from '../../apps/mobile/src/core/app-release-policy';
/** Exact paths only, no arbitrary path rewriting or identity in the URL. */
const suffix=/^\/scouting(?:\/(?:dispatch|claim|resolve|status))?$/;
export function normalizeScoutingAliasRequest(request:Request):Request|null{
 const u=new URL(request.url);
 for(const prefix of ['/functions/v1/scouting-hosted-qa','/scouting-hosted-qa']){
  if(u.pathname.startsWith(prefix+'/')){u.pathname=u.pathname.slice(prefix.length);break;}
 }
 if(!suffix.test(u.pathname))return null;
 return new Request(u,request);
}

/** QA compatibility floor; app version metadata is not an authentication boundary. */
export function supportsScoutingQaClient(request:Request):boolean{
 const version=request.headers.get('x-app-version')??'';
 return /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)&&compareVersions(version,'2.0.1')>=0;
}

/** Client version selects the wire format only, never account or reward authority. */
export function supportsRotatingExpeditionClient(request:Request):boolean{
 const version=request.headers.get('x-app-version')??'';
 return /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)&&compareVersions(version,'2.0.4')>=0;
}

/** An app before 2.0.7 does not show the rolled role and affinity slots of an expedition. It may start
 * one without them instead of being refused for a reason it cannot explain. */
export function supportsExpeditionRequirementsClient(request:Request):boolean{
 const version=request.headers.get('x-app-version')??'';
 return /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version)&&compareVersions(version,'2.0.7')>=0;
}

/** Reject other project hosts, owner roles and SSL-overriding query options.
 * Direct and session-pooler connections have different username formats. */
export function assertScoutingQaDatabaseUrl(value:string):void{
 let valid=false;
 try{
  const u=new URL(value),user=decodeURIComponent(u.username);
  const direct=u.hostname==='db.iqfmmpvwanvvmxcftfxw.supabase.co'&&user==='veldryn_scouting_hosted_login';
  const pooler=/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname)&&user==='veldryn_scouting_hosted_login.iqfmmpvwanvvmxcftfxw';
  valid=['postgres:','postgresql:'].includes(u.protocol)&&!!u.password&&u.pathname==='/postgres'&&!u.search&&!u.hash&&(u.port===''||u.port==='5432')&&(direct||pooler);
 }catch{/* never disclose credentials in a parsing error */}
 if(!valid)throw Error('scouting_qa_database_target');
}
