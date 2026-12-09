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
