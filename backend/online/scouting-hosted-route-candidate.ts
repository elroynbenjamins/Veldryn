import {compareVersions} from '../../apps/mobile/src/core/app-release-policy';
/** Exact paths only, no arbitrary path rewriting or identity in the URL. */
const suffix=/^\/scouting(?:\/(?:dispatch|claim|resolve))?$/;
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
