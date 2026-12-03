import { GUILD_CONSTRUCTION_TEMPLATES } from "../../../packages/guild-shop/src/catalogue";
import { guildShopReadHandler, guildShopDailyClaimHandler, guildShopPurchaseHandler, guildShopEventClaimHandler, guildConstructionDonationHandler, guildBankDepositHandler, guildShopWeeklyClaimHandler, type GuildShopReadServices } from "../guild-shop-read";
function assert(value: unknown, message: string): asserts value {
 if (!value) throw new Error(message);
}
async function run() {
 const calls: Array<{name:string;args:Record<string,unknown>}> = [];
 const services: GuildShopReadServices = {
  authenticate: async token => token === "valid" ? "11111111-1111-4111-8111-111111111111" : null,
  guildLevelForAccount: async () => 7,
  rpc: async <T>(name:string,args:Record<string,unknown>) => {
   calls.push({name,args});
   if(name==="guild_bank_snapshot_server_v1")return {balances:[],activity:[]} as unknown as T;
   if(name==="guild_construction_costs_server_v1")return {
    memberCount:4,
    requirements:GUILD_CONSTRUCTION_TEMPLATES.flatMap(template=>[
     ...(template.gold>0?[{templateId:template.id,resourceId:"gold",amount:Math.ceil(template.gold*1.6/20)*20,costMemberCount:4}]:[]),
     ...template.materials.map(material=>({templateId:template.id,resourceId:material.materialKey,amount:Math.ceil(material.amount*1.6/20)*20,costMemberCount:4})),
    ]),
   } as unknown as T;
   if(name==="guild_construction_benefits_server_v1")return {guildTokenBonusBps:0,guildTokenWeeklyCap:250} as unknown as T;
   if(name==="guild_construction_enabled_server_v1")return ["construction_hall_1"] as unknown as T;
   if(name==="guild_construction_snapshot_server_v1"||name==="guild_shop_event_community_rewards_server_v1"||name==="guild_shop_weekly_rewards_server_v1")return [] as unknown as T;
   return {balance:3000,earnedThisWeek:125,claimedDailyKinds:[],enabledItemIds:[],ownedItemIds:["border_silver"]} as unknown as T;
  },
 };
 const handler = guildShopReadHandler(services);
 const unauthorized = await handler(new Request("https://example.test/guild/shop"));
 assert(unauthorized.status===401,"missing token must fail");
 const invalid = await handler(new Request("https://example.test/guild/shop",{headers:{authorization:"Bearer wrong"}}));
 assert(invalid.status===401,"invalid token must fail");
 const method = await handler(new Request("https://example.test/guild/shop",{method:"POST"}));
 assert(method.status===405,"writes must be disallowed");
 const ok = await handler(new Request("https://example.test/guild/shop",{headers:{authorization:"Bearer valid"}}));
 assert(ok.status===200,"valid request should succeed");
 const body = await ok.json() as {balance:number;weeklyCap:number;constructionMemberCount:number;constructionTemplates:Array<{id:string;enabled:boolean;costMemberCount:number;materials:Array<{materialKey:string;amount:number}>}>;cards:Array<{id:string;status:string}>};
 assert(body.balance===3000 && body.weeklyCap===250,"snapshot fields");
 assert(body.constructionMemberCount===4,"authoritative current guild roster size is returned");
 const pricedHall=body.constructionTemplates.find(t=>t.id==="construction_hall_1");
 assert(pricedHall?.enabled&&pricedHall.costMemberCount===4&&
   pricedHall.materials.find(m=>m.materialKey==="GUILD_REINFORCED_TIMBER")?.amount===200&&
   pricedHall.materials.find(m=>m.materialKey==="GUILD_BANNERWEAVE")?.amount===160,
   "Guild Construction uses server-scaled 4-member costs, not static one-member catalogue amounts");
 assert(body.cards.find(x=>x.id==="border_silver")?.status==="owned","owned cosmetics");
 assert(body.cards.find(x=>x.id==="guild_pet_02")?.status==="insufficient_tokens","unaffordable pet");
 assert(body.cards.find(x=>x.id==="guild_companion_01")?.status==="guild_level_locked","guild level lock");
 assert(calls.length===8 && calls[0].name==="guild_shop_snapshot_server_v1" && calls[1].name==="guild_construction_snapshot_server_v1" && calls[2].name==="guild_shop_event_community_rewards_server_v1" && calls[3].name==="guild_construction_enabled_server_v1" && calls[4].name==="guild_shop_weekly_rewards_server_v1" && calls[5].name==="guild_bank_snapshot_server_v1" && calls[6].name==="guild_construction_benefits_server_v1" && calls[7].name==="guild_construction_costs_server_v1","all authenticated read-only RPCs called");
 assert(calls[0].args.p_account_id==="11111111-1111-4111-8111-111111111111","verified identity forwarded");
 // Batch path uses the same validated projection and optional degradation rules.
 const batchCalls:string[]=[];
 const buildBatch=async(args:Record<string,unknown>)=>({
  base:await services.rpc("guild_shop_snapshot_server_v1",args),
  construction:{ok:true,value:await services.rpc("guild_construction_snapshot_server_v1",args)},
  eventBonuses:{ok:true,value:await services.rpc("guild_shop_event_community_rewards_server_v1",args)},
  constructionUnlocks:{ok:true,value:await services.rpc("guild_construction_enabled_server_v1",args)},
  weeklyRewards:{ok:true,value:await services.rpc("guild_shop_weekly_rewards_server_v1",args)},
  bank:{ok:true,value:await services.rpc("guild_bank_snapshot_server_v1",args)},
  constructionBenefits:{ok:true,value:await services.rpc("guild_construction_benefits_server_v1",args)},
  constructionCosts:{ok:true,value:await services.rpc("guild_construction_costs_server_v1",args)},
 });
 const batchRequest=()=>new Request("https://example.test/guild/shop",{headers:{authorization:"Bearer valid"}});
 const batchServices:GuildShopReadServices={...services,batchSnapshotEnabled:true,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  batchCalls.push(name);
  assert(name==="guild_shop_batch_snapshot_server_v1","only batch RPC is called");
  assert(args.p_account_id==="11111111-1111-4111-8111-111111111111","batch account comes from verified session");
  return await buildBatch(args) as T;
 }};
 const batchResponse=await guildShopReadHandler(batchServices)(batchRequest());
 assert(batchResponse.status===200,"batched read succeeds");
 assert(JSON.stringify(await batchResponse.json())===JSON.stringify(body),"batch response matches legacy response");
 assert(batchCalls.length===1,"8 projections reduced to 1 batch request");
 const partial=guildShopReadHandler({...batchServices,rpc:async<T>(_name:string,args:Record<string,unknown>)=>{
  const batch=await buildBatch(args);
  return {...batch,constructionCosts:{ok:false},bank:{ok:false}} as T;
 }});
 const partialResult=await partial(batchRequest());
 assert(partialResult.status===200,"optional batch failures preserve wallet");
 const partialBody=await partialResult.json() as {unavailableSections:string[];bank:unknown;constructionTemplates:Array<{enabled:boolean}>};
 assert(partialBody.unavailableSections.includes("bank")&&partialBody.unavailableSections.includes("constructionCosts")&&partialBody.bank===null&&partialBody.constructionTemplates.every(t=>!t.enabled),"missing batch sections fail closed");
 const failedBatch=guildShopReadHandler({...batchServices,rpc:async<T>():Promise<T>=>{throw new Error("unavailable");}});
 assert((await failedBatch(batchRequest())).status===503,"batch transport failure must not return fake wallet");
 const blockedBatch=guildShopReadHandler({...batchServices,guildLevelForAccount:async()=>null});
 const priorBatchCalls=batchCalls.length;
 assert((await blockedBatch(batchRequest())).status===403&&batchCalls.length===priorBatchCalls,"nonmembers cannot invoke batch");
 const attentionUri="https://example.test/guild/shop?section=attention-v1";
 const attentionCalls:string[]=[];
 const attentionServices:GuildShopReadServices={...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  attentionCalls.push(name);assert(args.p_account_id==="11111111-1111-4111-8111-111111111111","attention remains authenticated");
  if(name==="guild_shop_weekly_rewards_server_v1")return [{eligible:true,claimed:false},{eligible:true,claimed:true},{eligible:false,claimed:false}] as T;
  if(name==="guild_shop_event_community_rewards_server_v1")return [{claimed:false},{claimed:true}] as T;
  throw Error("unnecessary projection "+name);
 }};
 const attentionRequest=(token="valid")=>new Request(attentionUri,{headers:{authorization:"Bearer "+token}});
 const attention=await guildShopReadHandler(attentionServices)(attentionRequest());
 assert(attention.status===200,"attention projection available");
 const attentionBody=await attention.json();
 assert(attentionBody.projection==="attention-v1"&&attentionBody.readyCount===2&&Object.keys(attentionBody).length===2,"only count and projection marker returned");
 assert(attentionCalls.length===2,"no wallet, catalogue, bank or construction reads");
 assert((await guildShopReadHandler(attentionServices)(attentionRequest("wrong"))).status===401&&attentionCalls.length===2,"invalid auth never launches attention RPC");
 assert((await guildShopReadHandler({...attentionServices,guildLevelForAccount:async()=>null})(attentionRequest())).status===403&&attentionCalls.length===2,"nonmember does not read attention");
 assert((await guildShopReadHandler({...attentionServices,rpc:async<T>()=>[{claimed:false}] as T})(attentionRequest())).status===503,"invalid weekly eligibility fails closed");
 const beforeAttentionBatch=batchCalls.length;
 const attentionBatch=await guildShopReadHandler(batchServices)(attentionRequest());
 assert(attentionBatch.status===200&&(await attentionBatch.json()).readyCount===0&&batchCalls.length===beforeAttentionBatch+1,"batch-enabled attention remains one database round trip");
 const optionalFailure=guildShopReadHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  if(name==='guild_construction_snapshot_server_v1'||name==='guild_shop_event_community_rewards_server_v1')throw new Error('unavailable_optional_projection');
  return services.rpc<T>(name,args);
 }});
 const degraded=await optionalFailure(new Request('https://example.test/guild/shop',{headers:{authorization:'Bearer valid'}}));
 assert(degraded.status===200,'optional read failures must not make the Guild Shop unavailable');
 const degradedData=await degraded.json() as {balance:number;construction:unknown[];eventBonuses:unknown[];unavailableSections:string[]};
 assert(degradedData.balance===3000&&degradedData.construction.length===0&&degradedData.eventBonuses.length===0,'wallet must remain authoritative with optional sections safely empty');
 assert(degradedData.unavailableSections.includes('construction')&&degradedData.unavailableSections.includes('eventBonuses'),'unavailable projections are explicitly reported');
 const costFailure=guildShopReadHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  if(name==="guild_construction_costs_server_v1")throw new Error("cost_projection_unavailable");
  return services.rpc<T>(name,args);
 }});
 const costDegraded=await costFailure(new Request('https://example.test/guild/shop',{headers:{authorization:'Bearer valid'}}));
 assert(costDegraded.status===200,'Guild Shop remains accessible when construction cost projection fails');
 const costData=await costDegraded.json() as {unavailableSections:string[];constructionTemplates:Array<{id:string;enabled:boolean}>};
 assert(costData.unavailableSections.includes("constructionCosts")&&
   costData.constructionTemplates.find(t=>t.id==="construction_hall_1")?.enabled===false,
   "Missing scaled costs must disable funding, not offer stale fixed costs");
  const walletFailure=guildShopReadHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  if(name==='guild_shop_snapshot_server_v1')throw new Error('wallet_failure');
  return services.rpc<T>(name,args);
 }});
 const denied=await walletFailure(new Request('https://example.test/guild/shop',{headers:{authorization:'Bearer valid'}}));
 assert(denied.status===503,'wallet failures must not return fake zero balance');
 const noGuild = guildShopReadHandler({...services,guildLevelForAccount:async()=>null});
 const blocked = await noGuild(new Request("https://example.test/guild/shop",{headers:{authorization:"Bearer valid"}}));
 assert(blocked.status===403,"nonmembers blocked");

 const claimCalls: Array<{name:string;args:Record<string,unknown>}>=[];
 const claim=guildShopDailyClaimHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  claimCalls.push({name,args});
  return 10 as unknown as T;
 }});
 const claimUri="https://example.test/gameplay?view=guild-shop";
 const claimNoAuth=await claim(new Request(claimUri,{method:"POST",body:'{"kind":"attendance"}'}));
 assert(claimNoAuth.status===401,"claim requires bearer token");
 const claimBad=await claim(new Request(claimUri,{method:"POST",headers:{authorization:"Bearer valid"},body:'{"kind":"fake"}'}));
 assert(claimBad.status===400,"unknown reward rejected");
 const claimGet=await claim(new Request(claimUri,{method:"GET"}));
 assert(claimGet.status===405,"claim must use POST");
 const claimGood=await claim(new Request(claimUri,{method:"POST",headers:{authorization:"Bearer valid"},body:'{"kind":"contribution"}'}));
 assert(claimGood.status===200,"verified claim succeeds");
 assert((await claimGood.json() as {credited:number}).credited===10,"authoritative credit returned");
 assert(claimCalls.length===1&&claimCalls[0].name==="guild_shop_claim_daily_server_v1","only verified claim RPC called");
 assert(claimCalls[0].args.p_kind==="contribution","reward kind forwarded");
 assert(claimCalls[0].args.p_account_id==="11111111-1111-4111-8111-111111111111","authenticated account forwarded");
 const treasuryDaily=guildShopDailyClaimHandler({...services,rpc:async<T>()=>12 as unknown as T});
 assert((await treasuryDaily(new Request(claimUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"attendance"}'}))).status===200,
  'Treasury II +20% daily verified claim accepted');

 const purchaseCalls: Array<{name:string;args:Record<string,unknown>}>=[];
 const purchase=guildShopPurchaseHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  purchaseCalls.push({name,args});
  return {status:'purchased',balance:1000,rewardId:'GUILD_PET_001'} as unknown as T;
 }});
 const purchaseNoAuth=await purchase(new Request(claimUri,{method:'POST',body:'{"itemId":"guild_pet_01"}'}));
 assert(purchaseNoAuth.status===401,'purchase requires auth');
 const purchaseInvalid=await purchase(new Request(claimUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"itemId":"unknown"}'}));
 assert(purchaseInvalid.status===400,'unknown SKU refused before transaction');
 const purchasePrice=await purchase(new Request(claimUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"itemId":"guild_pet_01","price":1}'}));
 assert(purchasePrice.status===400,'client prices refused');
 const purchaseOk=await purchase(new Request(claimUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"itemId":"guild_pet_01"}'}));
 assert(purchaseOk.status===200,'verified purchase returned');
 assert(purchaseCalls.length===1&&purchaseCalls[0].name==='guild_shop_purchase_server_v4','only server-priced purchase API called');
 assert(purchaseCalls[0].args.p_account_id==='11111111-1111-4111-8111-111111111111','purchase account comes from auth');
 assert(purchaseCalls[0].args.p_item_id==='guild_pet_01','SKU is transmitted without price');

 const eventCalls:Array<{name:string;args:Record<string,unknown>}>=[];
 const eventClaim=guildShopEventClaimHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  eventCalls.push({name,args});return 350 as unknown as T;
 }});
 const eventBad=await eventClaim(new Request(claimUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"eventId":"veilbreak","milestonePercent":101}'}));
 assert(eventBad.status===400,'unsupported community milestones rejected');
 const eventSpoof=await eventClaim(new Request(claimUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"eventId":"veilbreak","milestonePercent":100,"tokens":99999}'}));
 assert(eventSpoof.status===400,'client-provided reward values rejected');
 const eventUnauthorized=await eventClaim(new Request(claimUri,{method:'POST',body:'{"eventId":"veilbreak","milestonePercent":100}'}));
 assert(eventUnauthorized.status===401,'event claims require authentication');
 const eventGood=await eventClaim(new Request(claimUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"eventId":"veilbreak","milestonePercent":100}'}));
 assert(eventGood.status===200,'event claim forwarded');
 assert(eventCalls.length===1 && eventCalls[0].name==='guild_shop_claim_event_community_server_v1','event claim uses trusted SQL');
 assert(eventCalls[0].args.p_account_id==='11111111-1111-4111-8111-111111111111','event claim uses authenticated account');

 const donationCalls:Array<{name:string;args:Record<string,unknown>}>=[];
 const donate=guildConstructionDonationHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  donationCalls.push({name,args});return {alreadyProcessed:false,completed:false} as unknown as T;
 }});
 const donateInput={templateId:'stormwatch_banner',resourceId:'GREENWOOD_LOG',amount:5,requestKey:'guild_donation_a123'};
 const donateUri=claimUri+'&action=donate';
 const donateBad=await donate(new Request(donateUri,{method:'POST',headers:{authorization:'Bearer valid'},body:JSON.stringify({...donateInput,amount:-1})}));
 assert(donateBad.status===400,'negative donations rejected');
 const donateSpoof=await donate(new Request(donateUri,{method:'POST',headers:{authorization:'Bearer valid'},body:JSON.stringify({...donateInput,accountId:'victim'})}));
 assert(donateSpoof.status===400,'client account spoof rejected');
 const donateUnknown=await donate(new Request(donateUri,{method:'POST',headers:{authorization:'Bearer valid'},body:JSON.stringify({...donateInput,resourceId:'DIAMONDS'})}));
 assert(donateUnknown.status===400,'unknown material rejected');
 const donateOk=await donate(new Request(donateUri,{method:'POST',headers:{authorization:'Bearer valid'},body:JSON.stringify(donateInput)}));
 assert(donateOk.status===200,'valid donation forwarded');
 assert(donationCalls.length===1&&donationCalls[0].name==='guild_bank_allocate_server_v1','construction donation uses locked SQL');
 assert(donationCalls[0].args.p_account_id==='11111111-1111-4111-8111-111111111111','donation account comes from bearer auth');
 const declined=guildConstructionDonationHandler({...services,rpc:async<T>():Promise<T>=>{
  throw new Error('insufficient_guild_bank_balance');
 }});
 const declinedResult=await declined(new Request(donateUri,{method:'POST',headers:{authorization:'Bearer valid'},body:JSON.stringify(donateInput)}));
 assert(declinedResult.status===422,'verified insufficient balance has actionable rejection status');
 assert((await declinedResult.json() as {error:string}).error==='insufficient_guild_bank_balance','safe validation reason forwarded');
 const hidden=guildConstructionDonationHandler({...services,rpc:async<T>():Promise<T>=>{
  throw new Error('sensitive_database_statement');
 }});
 const hiddenResult=await hidden(new Request(donateUri,{method:'POST',headers:{authorization:'Bearer valid'},body:JSON.stringify(donateInput)}));
 assert(hiddenResult.status===503,'unrecognized transaction errors stay retryable');
 assert((await hiddenResult.json() as {error:string}).error==='guild_construction_donation_unavailable','no internal errors leaked');


 const bankCalls:Array<{name:string;args:Record<string,unknown>}>=[];
 const bank=guildBankDepositHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  if(args.p_resource_id==='NOT_AN_ITEM')throw new Error('guild_bank_resource_unavailable');
  bankCalls.push({name,args});
  return {alreadyProcessed:false,resourceId:args.p_resource_id,amount:args.p_amount} as unknown as T;
 }});
 const bankUri=claimUri+'&action=bank-deposit';
 const bankInput={resourceId:'GREENWOOD_LOG',amount:10,requestKey:'bank-deposit-123'};
 const bankRequest=(body:unknown)=>new Request(bankUri,{method:'POST',headers:{authorization:'Bearer valid'},body:JSON.stringify(body)});
 assert((await bank(new Request(bankUri,{method:'POST',body:JSON.stringify(bankInput)}))).status===401,'Guild Bank requires auth');
 assert((await bank(bankRequest({...bankInput,accountId:'spoof'}))).status===400,'Guild Bank rejects account spoofing');
 assert((await bank(bankRequest({...bankInput,resourceId:'bad resource!'}))).status===400,'Guild Bank rejects malformed resource IDs');
 const unknownBankResult=await bank(bankRequest({...bankInput,resourceId:'NOT_AN_ITEM'}));
 assert(unknownBankResult.status===409&&
  (await unknownBankResult.json() as {error:string}).error==='guild_bank_resource_unavailable',
  'authoritative SQL rejects resources not needed by guild upgrades');
 assert((await bank(bankRequest(bankInput))).status===200,'verified Guild Bank construction deposit succeeds');
 assert((await bank(bankRequest({...bankInput,resourceId:'CAVELICHEN'}))).status===200,
  'released Guild Skill materials are not blocked by a construction-only API allowlist');
 assert(bankCalls.length===2&&bankCalls.every(x=>x.name==='guild_bank_deposit_server_v1'),'Guild Bank writes only through bank SQL');
 assert(bankCalls.every(x=>x.args.p_account_id==='11111111-1111-4111-8111-111111111111'),'bank cannot accept caller-supplied account identity');
 const bankExceeded=guildBankDepositHandler({...services,rpc:async<T>():Promise<T>=>{
  throw new Error('guild_bank_resource_exceeds_active_requirements');
 }});
 const bankExceededResult=await bankExceeded(bankRequest(bankInput));
 assert(bankExceededResult.status===409&&
  (await bankExceededResult.json() as {error:string}).error==='guild_bank_resource_exceeds_active_requirements',
  'overfunded resource errors are actionable rather than trapped as unknown retries');

  const weeklyCalls:Array<{name:string;args:Record<string,unknown>}>=[];
 const weekly=guildShopWeeklyClaimHandler({...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  weeklyCalls.push({name,args});return 50 as unknown as T;
 }});
 const weeklyUri=claimUri+'&action=weekly-claim';
 const weeklyNoAuth=await weekly(new Request(weeklyUri,{method:'POST',body:'{"kind":"attendance"}'}));
 assert(weeklyNoAuth.status===401,'weekly reward needs bearer auth');
 const weeklyInvalid=await weekly(new Request(weeklyUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"free_tokens"}'}));
 assert(weeklyInvalid.status===400,'unknown weekly reward refused');
 const weeklySpoof=await weekly(new Request(weeklyUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"project","amount":9999}'}));
 assert(weeklySpoof.status===400,'weekly reward amount cannot be set by client');
 const weeklyOk=await weekly(new Request(weeklyUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"attendance"}'}));
 assert(weeklyOk.status===200,'valid weekly reward forwarded');
 const questClaim=await weekly(new Request(weeklyUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"quest"}'}));
 assert(questClaim.status===200,'verified Guild Quest reward can be claimed');
 assert(weeklyCalls.length===2&&weeklyCalls[1].args.p_kind==='quest','Quest reward kind reaches authoritative SQL');
 const bonusClaim=await weekly(new Request(weeklyUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"project_bonus"}'}));
 assert(bonusClaim.status===200,'earned project completion catch-up can be claimed');
 assert(weeklyCalls.slice().length===3&&weeklyCalls[2].args.p_kind==='project_bonus','catch-up amount is never caller controlled');
 const bonusSpoof=await weekly(new Request(weeklyUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"project_bonus","amount":444}'}));
 assert(bonusSpoof.status===400,'project bonus cannot be forged or inflated');
 assert(weeklyCalls.every(x=>x.name==='guild_shop_claim_weekly_server_v1'),'weekly rewards use verified SQL');
 assert(weeklyCalls[0].args.p_account_id==='11111111-1111-4111-8111-111111111111','weekly claim account is authenticated');
 const treasuryWeekly=guildShopWeeklyClaimHandler({...services,rpc:async<T>()=>60 as unknown as T});
 assert((await treasuryWeekly(new Request(weeklyUri,{method:'POST',headers:{authorization:'Bearer valid'},body:'{"kind":"attendance"}'}))).status===200,
  'Treasury II +20% weekly verified claim accepted');
 console.log("guild shop read handler tests passed");
}
void run();
