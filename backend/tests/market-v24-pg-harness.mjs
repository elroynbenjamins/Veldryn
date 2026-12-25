/**
 * A disposable Player Market on a REAL PostgreSQL, the way production has it: Supabase's roles and default grants, the
 * triggers of the save and the character row, every Market migration in its real order, and calls made the way the
 * app's requests arrive (role `authenticated`, the account only in the token). Used by the market-v24-*-pg.mjs tests.
 *
 *   WB_PG_URL=postgres://postgres@127.0.0.1:5482/postgres WB_PG_DRIVER=<folder holding node_modules/postgres>
 *
 * It DROPS and recreates its own database and refuses any host but localhost. Synthetic accounts only.
 */
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const url=new URL(process.env.WB_PG_URL||'');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))throw Error('WB_PG_URL must point at a local disposable server');
const driver=createRequire(pathToFileURL(join(resolve(process.env.WB_PG_DRIVER||'.'),'package.json')));
const postgres=(await import(pathToFileURL(driver.resolve('postgres')).href)).default;
const SUPABASE=fileURLToPath(new URL('../supabase/',import.meta.url));
const read=name=>readFileSync(join(SUPABASE,name),'utf8');
const quiet={onnotice:()=>{}};
export const LAYERS=[...read('tests/run_market_v12_full_stack_ci.sh').matchAll(/^\s*(\d{14}_\w+\.sql)\s*\\?\s*$/gm)].map(m=>m[1]);
export const LATER=readdirSync(join(SUPABASE,'migrations')).filter(name=>/^202612241[9]\d+_market_/.test(name)).sort();
/** The app's own calculation of a purchase, from its source. */
export const marketBook=(()=>{const ts=createRequire(import.meta.url)('typescript'),box={exports:{}};
 new Function('module','exports',ts.transpileModule(readFileSync(fileURLToPath(new URL('../../apps/mobile/src/core/market-book.ts',import.meta.url)),'utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(box,box.exports);return box.exports;})();
export const GATE='feature.player_market.live';

/** live: start from the five layers production really has. open: also apply the three activation files. */
export async function market({db,live=false,open=true,max=12}){
 const admin=postgres(url.href,{max:1,...quiet});
 await admin.unsafe('drop database if exists '+db+' with (force)');await admin.unsafe('create database '+db+" template template0 encoding 'UTF8' locale 'C.UTF-8'");
 for(const role of ['anon','authenticated','service_role'])await admin.unsafe('do $$ begin create role '+role+' nologin; exception when duplicate_object then null; end $$');
 await admin.end();
 const target=new URL(url.href);target.pathname='/'+db;
 // The SQL files carry their own begin and commit, so they run on one connection of their own.
 const files=async work=>{const setup=postgres(target.href,{max:1,...quiet});try{await work(setup);}finally{await setup.end();}};
 await files(async sql=>{
 await sql.unsafe(read('tests/player_market_concurrency_bootstrap_ci_v6.sql').replace(/^create role .*$/gm,''));
 await sql.unsafe(read('tests/player_market_v24_production_fixture.sql'));
 await sql.unsafe(read('migrations/20261224165000_live_mode_testers_v1.sql'));
 for(const name of [...(live?LAYERS.slice(0,5):LAYERS),...LATER])await sql.unsafe(read('migrations/'+name));
 });
 const sql=postgres(target.href,{max,...quiet});
 const activate=(names=['market_release_activation_v18.sql','market_equipment_activation_v23.sql','market_buy_orders_activation_v26.sql'])=>files(async setup=>{for(const name of names)await setup.unsafe(read('release-candidates/'+name));});
 if(open)await activate();

 const one=async(q,p=[])=>(await sql.unsafe(q,p))[0];
 const value=async(q,p=[])=>Object.values(await one(q,p)??{})[0];
 /** One request of the app: its own transaction, the player's role, the account only in the token. */
 const callOn=async(runner,account,name,args={})=>runner.begin(async tx=>{
  await tx.unsafe("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(account?{sub:account,role:'authenticated'}:{role:'anon'})]);
  await tx.unsafe('set local role '+(account?'authenticated':'anon'));
  const keys=Object.keys(args);
  const row=(await tx.unsafe(`select public.${name}(${keys.map((key,i)=>key+'=>$'+(i+1)).join(',')}) as r`,Object.values(args)))[0];
  return row.r;
 });
 const call=(account,name,args)=>callOn(sql,account,name,args);
 const refused=async(promise,code)=>{let failure;try{await promise;}catch(e){failure=e;}assert.ok(failure,'expected '+code);
  if(code instanceof RegExp)assert.match(failure.message,code);else assert.equal(failure.message,code);return failure;};
 const gate=async(current,enabled=true)=>{await sql.unsafe("insert into public.ops_remote_config(config_key,label,category,value_type,default_value,current_value,enabled,risk_tier) values($3,'Player Market','Features','json','{}',$1::text::jsonb,$2,'critical') on conflict(config_key) do update set current_value=excluded.current_value,enabled=excluded.enabled",[typeof current==='string'?current:JSON.stringify(current),enabled,GATE]);};
 const testers=accounts=>gate({mode:'accounts',accounts});

 let count=0;
 const account=async(options={})=>{
  const n=(++count).toString(16).padStart(12,'0'),id=`${(0x10000000+count*7919).toString(16)}-1111-4111-8111-${n}`,character=`${(0x20000000+count*104729).toString(16)}-2222-4222-9222-${n}`;
  const gold=options.gold??100000;
  const state={version:11,character:{id:character,name:'Hero'+count,gold,xp:options.xp??54880136,equipment:{},equipmentInstanceIds:{},equipmentPouch:{capacity:20,stacks:options.pouch??[]},...options.character},
   inventory:{capacity:30,stacks:options.inventory??[],...options.inventoryExtra},bank:{capacity:50,stacks:options.bank??[],...options.bankExtra},overflow:{stacks:[],expiresAtMs:null},
   activity:null,currentRegionId:'STARFALL',settings:{lockedItemIds:[],favoriteItemIds:[],...options.settings},
   account:{explorationProgress:{version:1,accountId:id,xp:5,retainedSlots:0},...(options.gear?{craftedGearInstances:options.gear.map(copy=>({ownerCharacterId:character,...copy}))}:{}),...options.account},
   ...(options.others?{otherCharacters:options.others}:{})};
  await sql.unsafe('insert into auth.users(id,email) values($1,$2)',[id,'market-'+count+'@example.invalid']);
  await sql.unsafe("insert into public.characters(id,account_id,name,class_id,gold) values($1,$2,$3,'BASTION',$4)",[character,id,'Hero'+count,gold]);
  await sql.unsafe('insert into public.character_wallets(character_id,gold) values($1,$2)',[character,gold]);
  await sql.unsafe('insert into public.online_game_states(account_id,character_id,revision,state) values($1,$2,7,$3::text::jsonb)',[id,character,JSON.stringify(state)]);
  return {id,character};
 };
 const save=async id=>(await one('select state,revision from public.online_game_states where account_id=$1',[id]));
 const goldOf=async id=>{
  const row=await one("select (g.state#>>'{character,gold}')::bigint as save,w.gold as wallet,c.gold as hero from public.online_game_states g join public.character_wallets w on w.character_id=g.character_id join public.characters c on c.id=g.character_id where g.account_id=$1",[id]);
  assert.equal(Number(row.save),Number(row.wallet),'the wallet and the save agree');assert.equal(Number(row.save),Number(row.hero),'the character row and the save agree');
  return Number(row.save);
 };
 const quantity=async(id,itemId)=>{const {state}=await save(id);return [state,...(state.otherCharacters??[])].flatMap(x=>[...(x.inventory?.stacks??[]),...(x.bank?.stacks??[]),...(x.character?.equipmentPouch?.stacks??[])]).filter(s=>s.itemId===itemId).reduce((sum,s)=>sum+s.quantity,0);};
 const key=prefix=>prefix+'-'+Math.random().toString(36).slice(2,12)+Math.random().toString(36).slice(2,12);
 const list=(who,itemId,qty,unit,extra={})=>call(who.id,'market_list_resource_v18',{p_location:'inventory',p_holder:who.character,p_index:0,p_item_id:itemId,p_quantity:qty,p_unit_price:unit,p_request_key:key('list'),...extra});
 const buy=(who,itemId,qty,total,extra={})=>call(who.id,'market_buy_units_v21',{p_item_id:itemId,p_quantity:qty,p_total_gold:total,p_max_unit_price:null,p_request_key:key('buy'),...extra});
 const cancel=(who,offerId)=>call(who.id,'market_cancel_offer_v18',{p_offer_id:offerId,p_request_key:key('cancel')});
 const claim=(who,deliveryId,destination='inventory',character=null)=>call(who.id,'market_claim_v24',{p_delivery_id:deliveryId,p_destination:destination,p_character_id:character});
 const order=(who,itemId,qty,unit,extra={})=>call(who.id,'market_order_v26',{p_item_id:itemId,p_quantity:qty,p_unit_price:unit,p_total_gold:qty*unit,p_request_key:key('order'),...extra});
 const sell=(who,itemId,qty,unit,now=0,extra={})=>call(who.id,'market_sell_v26',{p_location:'inventory',p_holder:who.character,p_index:0,p_item_id:itemId,p_quantity:qty,p_unit_price:unit,p_now_gold:now,p_request_key:key('sell'),...extra});
 const cancelOrder=(who,orderId)=>call(who.id,'market_cancel_order_v26',{p_order_id:orderId,p_request_key:key('cancel')});
 const inbox=who=>call(who.id,'market_inbox_state_v4',{p_history:false,p_offset:0});
 const expireNow=(offerId)=>sql.unsafe("update private.market_custody_holds_v1 set expires_at=now()-interval '1 minute' where hold_id=(select source_hold_id from private.market_sale_offers_v3 where offer_id=$1)",[offerId]);
 const worker=()=>value('select private.market_worker_v24()');
 return {sql,one,value,call,callOn,refused,gate,testers,account,save,goldOf,quantity,key,list,buy,order,sell,cancelOrder,cancel,claim,inbox,expireNow,worker,activate,read,close:()=>sql.end()};
}
/** A Forge copy as the game stores it. */
export const copy=(id,extra={})=>({id,itemId:'EQ2_ALT_WEAPON_T2_BASTION',rarity:'rare',quality:60,acquireSource:'craft',sourceReceiptKey:'forge-'+id,createdAtMs:1764000000000,statRoll:.72,enhancement:{rank:2,failures:0,gemIds:[]},...extra});
export const GEAR='EQ2_ALT_WEAPON_T2_BASTION';
export const stackOf=id=>({itemId:GEAR,quantity:1,instanceId:id});
