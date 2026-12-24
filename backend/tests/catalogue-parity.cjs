/** One product, one identity, one price, everywhere.
 *
 * Product ids and prices live in the app, in the Google and Apple functions and in the database. A set that
 * is added to one of them and forgotten in another is only noticed when a player has paid for it (the ten
 * cosmetic sets were refused by the purchase table that way). The database side is not read from one named
 * migration: every migration statement about a table is replayed in order, so the comparison always uses
 * what the LAST migration left behind. */
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
require('./lib/load-typescript.cjs');
const {migrationStatements}=require('./lib/migration-statements.cjs');
const root=join(__dirname,'../..'),app=path=>require(join(root,'apps/mobile/src',path));

/** A product that is deliberately absent somewhere. Each entry needs a reason and fails once it no longer applies. */
const NOT_SOLD_ON_APPLE=Object.fromEntries(app('content/commerce-products.ts').GOOGLE_PLAY_COSMETIC_PRODUCT_IDS
 .map(id=>[id,'Cosmetic sets are sold on Google Play only until App Store products exist for them.']));
/** Marks offers production sells although no migration enabled their row. */
const MARKS_OPENED_BY_HAND=Object.fromEntries(['asterfall','sunscar','frostmarch'].flatMap(region=>['icon','border','background','pet'].map(kind=>`dshop_${region}_${kind}`))
 .map(id=>[id,'Switched on directly in production (checked 2026-12-24); a new environment starts with it off.']));
/** Guild Token offers the app knows but the database does not sell yet. */
const GUILD_TOKEN_NOT_OPEN={icon_guild_female:'Its migration leaves it off until the owner opens it (checked in production 2026-12-24).'};

const sorted=values=>[...values].sort();
const same=(actual,expected,message)=>assert.deepEqual(sorted(actual),sorted(expected),message);
const quoted=sql=>[...sql.matchAll(/'((?:[^']|'')*)'/g)].map(match=>match[1]);
/** The ids of a `check(product_id in (...))` as PostgreSQL itself reports the constraint. */
async function allowed(db,table,column){
 const {rows}=await db.query(`select pg_get_constraintdef(oid) as def from pg_constraint where conrelid=$1::regclass and contype='c'`,[table]);
 const lists=rows.map(row=>row.def).filter(def=>new RegExp(`^CHECK \\(\\(${column} = ANY`).test(def));
 assert.equal(lists.length,1,`${table} must have exactly one ${column} allowlist`);
 return quoted(lists[0]);
}
/** Replays every statement that shapes or fills one table; from a do block only its writes to that table. */
async function replayTable(db,table){
 const name=table.replace('.','\\.'),direct=new RegExp(`^(?:create table(?: if not exists)?|alter table(?: only)?|insert into|update|delete from) ${name}\\b`,'i'),
  nested=new RegExp(`(?:insert into|update|delete from|alter table)\\s+${name}\\b[^;]*;`,'gi');
 const statements=migrationStatements(()=>true).flatMap(({file,sql})=>direct.test(sql.replace(/\s+/g,' '))?[{file,sql}]
  :/^do\b/i.test(sql)?(sql.match(nested)??[]).map(write=>({file,sql:write})):[]);
 assert.ok(statements.length,'No migration mentions '+table);
 for(const {file,sql} of statements)try{await db.exec(sql);}catch(error){throw new Error(`${file}: ${error.message}\n${sql.slice(0,300)}`);}
}

async function main(){
 const db=new PGlite();
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema private;
  create table auth.users(id uuid primary key);`);
 for(const table of ['private.google_play_purchases_v1','public.dungeon_shop_catalogue_v1','public.guild_shop_reward_catalogue'])await replayTable(db,table);

 // ── Google Play ──────────────────────────────────────────────────────────────────────────────────────────
 const commerce=app('content/commerce-products.ts');
 globalThis.Deno={env:{get:()=>undefined}};
 const google=require(join(root,'backend/supabase/functions/_shared/google-play.ts')).GOOGLE_PLAY_PRODUCTS;
 const forSale=[...commerce.COMMERCE_PRODUCTS,...commerce.COSMETIC_PRODUCTS];
 const types=Object.fromEntries(forSale.map(row=>[row.playProductId,row.playProductType]));
 assert.equal(Object.keys(types).length,forSale.length,'A product id is used twice');
 assert.deepEqual(Object.fromEntries(sorted(Object.keys(google)).map(id=>[id,google[id]])),Object.fromEntries(sorted(Object.keys(types)).map(id=>[id,types[id]])),
  'The app and the Google Play function sell the same products as the same type');
 same(await allowed(db,'private.google_play_purchases_v1','product_id'),Object.keys(google),'The purchase table accepts exactly the products on sale');
 // The record function: its last full definition plus every later patch to it.
 const record='google_play_record_purchase_v1';
 for(const {file,sql} of migrationStatements(sql=>sql.includes(record)&&/^(?:create|do|revoke|grant|drop|alter)\b/i.test(sql)))
  try{await db.exec('set check_function_bodies=off;'+sql);}catch(error){throw new Error(`${file}: ${error.message}`);}
 const {rows:[{body}]}=await db.query(`select prosrc as body from pg_proc where proname='${record}'`);
 const recordList=body.match(/p_product_id\s+not\s+in\s*\(([^)]*)\)/i);
 assert.ok(recordList,record+' no longer has a readable product allowlist; teach this test the new form');
 // vip_plus_upgrade was withdrawn; the function may still name it because the table refuses it.
 same(new Set(quoted(recordList[1]).filter(id=>id!=='vip_plus_upgrade')),Object.keys(google),'The record function accepts exactly the products on sale');

 // ── Cosmetic sets ────────────────────────────────────────────────────────────────────────────────────────
 const cosmetics=commerce.GOOGLE_PLAY_COSMETIC_PRODUCT_IDS;
 const policy=require(join(root,'backend/src/shared/commerce-policy.ts'));
 const grants=require(join(root,'backend/src/shared/profile-cosmetic-commerce.ts'));
 same(app('content/cosmetic-set-store.ts').COSMETIC_STORE_SETS.map(set=>set.sku),cosmetics,'Every set in the Store window has a product, and every product a set');
 same(grants.PROFILE_COSMETIC_GRANTS.map(row=>row.sku),cosmetics,'Every cosmetic product grants something');
 for(const set of app('content/cosmetic-set-store.ts').COSMETIC_STORE_SETS)
  same(set.pieces.map(piece=>piece.id),grants.profileCosmeticGrantDefinition(set.sku).grants.map(row=>row.id),`${set.sku}: the Store shows exactly what the purchase grants`);
 const nothingOwned={vip:false,vipPlus:false,supporter:false};
 for(const id of Object.keys(google))assert.equal(policy.purchaseEligibilityError(id,nothingOwned),null,`${id} must be purchasable for a new account`);
 same(cosmetics.filter(policy.isCosmeticSetSku),cosmetics,'The purchase policy knows every cosmetic set');
 assert.notEqual(policy.purchaseEligibilityError('profile_cosmetic_unknown_set_v1',nothingOwned),null,'An unknown product is refused');

 // ── Apple ────────────────────────────────────────────────────────────────────────────────────────────────
 const {APPLE_PRODUCTS}=await import(require('node:url').pathToFileURL(join(root,'backend/supabase/functions/_shared/apple-commerce-policy.mjs')));
 const apple=app('content/apple-commerce-products.ts');
 same([...apple.APPLE_ONE_TIME_PRODUCT_IDS,...apple.APPLE_SUBSCRIPTION_PRODUCT_IDS],Object.keys(APPLE_PRODUCTS),'The app and the Apple function sell the same products');
 for(const [id,row] of Object.entries(APPLE_PRODUCTS)){
  assert.equal(apple.canonicalAppleProductId(id),row.canonicalId,`${id} means the same product in the app and on the server`);
  assert.equal(row.type==='Non-Consumable'?'in-app':'subs',types[row.canonicalId],`${id} is the same kind of product in both stores`);
 }
 same(Object.keys(apple.APPLE_SUPPORTER_PLAN_PRODUCTS),commerce.SUPPORTER_PLANS.map(plan=>plan.id),'Every Supporter length exists in both stores');
 same(Object.values(apple.APPLE_SUPPORTER_PLAN_PRODUCTS),apple.APPLE_SUBSCRIPTION_PRODUCT_IDS,'Every Apple Supporter product belongs to one length');
 const onApple=new Set(Object.values(APPLE_PRODUCTS).map(row=>row.canonicalId));
 for(const id of Object.keys(google)){
  const reason=NOT_SOLD_ON_APPLE[id];
  if(onApple.has(id))assert.equal(reason,undefined,`${id} is sold on Apple now, remove its exception`);
  else assert.ok(reason,`${id} is missing on Apple; add it there or give the reason in NOT_SOLD_ON_APPLE`);
 }
 // The database stores all Supporter lengths as "Supporter" (settlement-db.mjs), so three ids are enough there.
 const stored=new Set(Object.entries(APPLE_PRODUCTS).map(([id,row])=>row.canonicalId==='supporter_monthly'?'Supporter':id));
 await replayTable(db,'private.apple_account_bindings_candidate');await replayTable(db,'private.apple_original_chains_candidate');
 same(await allowed(db,'private.apple_original_chains_candidate','product_id'),stored,'The Apple purchase table accepts every stored product');
 const [fact]=migrationStatements(sql=>/^create (?:or replace )?function private\.apple_record_verified_fact_candidate\b/i.test(sql)).slice(-1);
 same(quoted(fact.sql.replace(/\s+/g,' ').match(/p_product not in ?\(([^)]*)\)/i)[1]),stored,'The Apple record function accepts every stored product');

 // ── Dungeon Marks Shop ───────────────────────────────────────────────────────────────────────────────────
 const {DUNGEON_SHOP_CATALOG_V1:offers}=require(join(root,'backend/src/server/expeditions/dungeon-shop-catalog-v1.ts'));
 const {rows:marks}=await db.query('select item_id,price,per_utc_week,permanent,required_region,enabled from public.dungeon_shop_catalogue_v1');
 const stock=Object.fromEntries(marks.map(row=>[row.item_id,row]));
 for(const offer of offers){
  const row=stock[offer.id];
  assert.ok(row,offer.id+' is in the Marks shop but has no database row');
  assert.deepEqual({price:offer.marks,week:offer.perUtcWeek??null,permanent:offer.permanent??false,region:offer.firstClearRegion??null},
   {price:row.price,week:row.per_utc_week,permanent:row.permanent,region:row.required_region},`${offer.id}: price and limits`);
 }
 const listed=new Set(offers.map(offer=>offer.id));
 same(marks.filter(row=>row.enabled&&!listed.has(row.item_id)).map(row=>row.item_id),[],'The database sells a Marks offer the shop does not list');
 same(offers.filter(offer=>!stock[offer.id].enabled).map(offer=>offer.id),Object.keys(MARKS_OPENED_BY_HAND),
  'Marks offers that no migration switches on; add the switch, or record the reason in MARKS_OPENED_BY_HAND');

 // ── Guild Token Shop ─────────────────────────────────────────────────────────────────────────────────────
 const {GUILD_SHOP_CATALOGUE:tokens}=require(join(root,'packages/guild-shop/src/catalogue.ts'));
 const {rows:guild}=await db.query('select item_id,category,required_guild_level,token_cost,enabled from public.guild_shop_reward_catalogue order by item_id');
 assert.deepEqual(guild,tokens.map(row=>({item_id:row.id,category:row.category,required_guild_level:row.guildLevel,token_cost:row.tokenCost,enabled:!GUILD_TOKEN_NOT_OPEN[row.id]})).sort((a,b)=>a.item_id<b.item_id?-1:1),
  'The Guild Token Shop shows the price and level the database charges');
 await db.close();
 console.log(`catalogue parity ok: ${Object.keys(google).length} Google, ${Object.keys(APPLE_PRODUCTS).length} Apple, ${offers.length} Marks and ${tokens.length} Guild Token products agree with the database`);
}
main().catch(error=>{console.error(error);process.exit(1);});
