import type {RankingRepository} from './ranking-persistence';
import type {RankingBoardId,RankingBoardProjection} from './ranking-types';

export interface RankingRpcClient{rpc<T>(name:string,args:Record<string,unknown>):Promise<{data:T|null;error:{message:string;code?:string}|null}>}

/** Service-role adapter: the database RPC owns ordering, visibility, and metric derivation. */
export class SupabaseRankingRepository implements RankingRepository{
  /** Explicit opt-in for QA only. Default stays on the currently deployed v2 RPC. */
  constructor(private readonly client:RankingRpcClient,private readonly v3Enabled=false){}
  async board(accountId:string,board:RankingBoardId,limit:number,offset:number,_nowMs:number,scope?:string):Promise<RankingBoardProjection>{
    // v2 has no scope parameter, so a scoped board cannot be answered by it.
    // Failing here is the honest outcome: the alternative is a global board
    // silently standing in for one dungeon at one tier.
    if(scope!==undefined&&!this.v3Enabled)throw new Error('rankings_scope_unsupported');
    const result=await this.client.rpc<RankingBoardProjection>(this.v3Enabled?'rankings_board_server_v3':'rankings_board_server_v2',
      scope===undefined?{p_requester:accountId,p_board:board,p_limit:limit,p_offset:offset}
        :{p_requester:accountId,p_board:board,p_limit:limit,p_offset:offset,p_scope:scope});
    if(result.error)throw new Error(`rankings_persistence:${result.error.code??'unknown'}:${result.error.message}`);
    if(!result.data)throw new Error('rankings_empty_response');
    return structuredClone(result.data);
  }
}
