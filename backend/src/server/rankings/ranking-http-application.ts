import {parseRankingBoard,parseRankingLimit,parseRankingOffset,parseRankingScope} from './ranking-api-contracts';
import {RankingApplicationService} from './ranking-application';
export class RankingHttpApplication{
 constructor(private readonly rankings:RankingApplicationService){}
 board(accountId:string,query:{board?:unknown;limit?:unknown;offset?:unknown;scope?:unknown},nowMs:number){
   const board=parseRankingBoard(query.board);
   return this.rankings.board(accountId,board,parseRankingLimit(query.limit),parseRankingOffset(query.offset),nowMs,parseRankingScope(query.scope,board));
 }
}
