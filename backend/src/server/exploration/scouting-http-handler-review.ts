/** Review-only authenticated HTTP boundary. Not registered in the production router.
 * The application must be constructed with a real transactional repository.
 * Caller-supplied identity, reward values and timestamps are never accepted. */
import {ScoutingHttpApplication} from './scouting-http-application';
import {parseScoutingClaimBody,parseScoutingDispatchBody,parseScoutingResolveBody} from './scouting-api-contracts';
type Authenticator=(authorization:string)=>Promise<{accountId:string}|null>;
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const json=(payload:unknown,status=200)=>new Response(JSON.stringify(payload),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const reject=(code:string,status:number)=>json({code},status);
export function createScoutingHttpHandlerReview(application:ScoutingHttpApplication,authenticate:Authenticator,enabled=false){
 return async(request:Request)=>{
  if(!enabled)return reject('SCOUTING_UNAVAILABLE',404);
  const path=new URL(request.url),action=path.pathname;
  if(!['/scouting','/scouting/dispatch','/scouting/claim','/scouting/resolve'].includes(action))return reject('NOT_FOUND',404);
  if((action==='/scouting'&&request.method!=='GET')||(action!=='/scouting'&&request.method!=='POST'))return reject('METHOD_NOT_ALLOWED',405);
  const authorization=request.headers.get('Authorization')??'';
  if(!/^Bearer [^\s]+$/.test(authorization))return reject('AUTH_REQUIRED',401);
  let owner:{accountId:string}|null;
  try{owner=await authenticate(authorization)}catch{return reject('AUTH_UNAVAILABLE',503);}
  if(!owner||!uuid(owner.accountId))return reject('AUTH_REQUIRED',401);
  const characters=path.searchParams.getAll('characterId'),characterId=characters[0];
  if(characters.length!==1||!uuid(characterId)||[...path.searchParams.keys()].some(k=>k!=='characterId'))return reject('INVALID_CHARACTER',400);
  let body:unknown;
  if(action!=='/scouting'){
   try{
    if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')??''))return reject('INVALID_CONTENT_TYPE',415);
    // Bound the command before parsing; no client-supplied authority fields.
    const reader=request.body?.getReader();
    if(!reader)return reject('INVALID_REQUEST',400);
    let bytes=0;const chunks:Uint8Array[]=[];
    for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>16384){await reader.cancel();return reject('REQUEST_TOO_LARGE',413);}chunks.push(part.value);}
    const joined=new Uint8Array(bytes);let offset=0;for(const chunk of chunks){joined.set(chunk,offset);offset+=chunk.length;}
    body=JSON.parse(new TextDecoder().decode(joined));
    if(action==='/scouting/dispatch')parseScoutingDispatchBody(body);else if(action==='/scouting/resolve')parseScoutingResolveBody(body);else parseScoutingClaimBody(body);
   }catch{return reject('INVALID_REQUEST',400);}
  }
  try{
   const result=action==='/scouting'?await application.get(owner.accountId,characterId):action==='/scouting/dispatch'?await application.dispatch(owner.accountId,characterId,body):action==='/scouting/resolve'?await application.resolve(owner.accountId,characterId,body):await application.claim(owner.accountId,characterId,body);
   const snapshot='snapshot' in result?result.snapshot:result;
   if(snapshot.account.accountId!==owner.accountId||snapshot.character.characterId!==characterId)return reject('SCOUTING_RESPONSE_SCOPE_MISMATCH',503);
   return json(result);
  }catch{
   // Do not leak database details or assert that an uncertain write failed.
   // Preserve the request nonce; the caller must retry the original operation.
   return reject('SCOUTING_RETRY_REQUIRED',503);
  }
 };
}
