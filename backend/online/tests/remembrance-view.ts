import {createCharacter,newGame} from '../../../apps/mobile/src/core/game';
import {REMEMBRANCE_2026 as season} from '../../../apps/mobile/src/content/remembrance-policy';
import {remembranceDisplayCatalog,remembranceDisplayRows} from '../../../apps/mobile/src/content/remembrance-display';
import {remembranceText} from '../../../apps/mobile/src/i18n/remembrance';
import {SUPPORTED_LANGUAGES} from '../../../apps/mobile/src/i18n/languages';
import {buildRemembranceFestivalView} from '../remembrance-view';
import {redeemRemembranceReward,type TrustedRemembranceContext} from '../remembrance-redemption';

function ok(value:unknown,label:string){if(!value)throw Error(label);}
async function main(){
 const catalog=remembranceDisplayCatalog(2026);
 ok(catalog.length===20&&new Set(catalog.map(row=>row.reward.id)).size===20,'all twenty offers have canonical display metadata');
 ok(remembranceDisplayCatalog(2027).length===0,'no future catalog');
 const accountId='account-a';
 const initial=createCharacter(newGame(season.startsAtMs),'IRONWARDEN','Chronicle Test');
 const state={...initial,account:{...initial.account,longTermAccountScopeId:accountId}};
 const context:TrustedRemembranceContext={serverNowMs:season.startsAtMs,accountCreatedAtMs:season.startsAtMs-86400000,
  liveEvent:{eventId:'EVT_ANNUAL_001_2026',enabled:true,startsAtMs:season.startsAtMs,endsAtMs:season.endsAtMs,graceEndsAtMs:season.claimsEndAtMs},
  releasedSourceEventIds:season.sourceEventIds};
 let reads=0;
 const input={accountId,state,context,chronicleRepository:{readFrozen:async()=>{reads++;return null;}}};
 const first=await buildRemembranceFestivalView(input);
 ok(first&&first.offers.length===20&&first.remaining.pet===1&&first.remaining.companion===1&&first.remaining.emote===2,'server issues shop and account balances');
 if(!first)throw Error('missing view');
 ok(first.chronicle.status==='sealed'&&reads===0,'no prereveal read');
 ok(remembranceDisplayRows(first).length===20,'all released offers display');
 const restricted=await buildRemembranceFestivalView({...input,context:{...context,releasedSourceEventIds:['EVT_ANNUAL_010_2026']}});
 ok(restricted&&remembranceDisplayRows(restricted).length===10,'unreleased source hidden');
 const redeemed=redeemRemembranceReward(state,'EVT_PET_013',context);
 const next=await buildRemembranceFestivalView({...input,state:redeemed});
 ok(next?.remaining.pet===0&&next.offers.find(row=>row.rewardId==='EVT_PET_013')?.status==='owned','owned item locked after grant');
 ok(next?.offers.find(row=>row.rewardId==='EVT_PET_014')?.status==='spent','second pet locked');
 ok(await buildRemembranceFestivalView({...input,accountId:'account-b'})===null,'account mismatch');
 ok(await buildRemembranceFestivalView({...input,context:{...context,liveEvent:undefined}})===null,'server disabled');
 ok(await buildRemembranceFestivalView({...input,context:{...context,serverNowMs:season.claimsEndAtMs}})===null,'expired shop closed');
 for(const language of SUPPORTED_LANGUAGES)for(const key of ['title','year','shop','sealed','confirm','owned','spent','partial','monstersDefeated'] as const)ok(remembranceText(language,key).length>0,'missing '+language+'/'+key);
 console.log('PASS: authenticated Remembrance view, released canonical metadata, voucher locks and localized copy');
}
void main().catch(error=>{console.error(error);throw error;});
