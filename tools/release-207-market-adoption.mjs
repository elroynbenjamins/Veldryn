/**
 * STAGING ONLY. Staging got the Player Market up to V23 by hand and opened it there before the tester list existed.
 * This makes that Market equal to what production has at the same point, so that both take the same files from V24 on.
 *
 *   compare   reads only. Every function, table, constraint, index, trigger and policy of the Market, and the rows of its
 *             price and item rules, against release-207-market-expected.json: what the files of this repository make in an
 *             empty database. Before the installation the stage is 'v23', after it 'final'.
 *             The leftovers of an experiment of November (LEFTOVERS: nothing uses them, nobody may call them) are only named.
 *   prepare   refuses when compare finds a difference it does not know. Prints the two functions of REPLACED as they are
 *             there and puts the ones of the files in their place (staging had a draft and an old branch). Closes the Market and puts the two locks back that the activation
 *             files remove, so that those files run again in their place, after the tester list. Gear goes back
 *             to not approved, as the resource file expects; the gear file approves it again. Deletes nothing.
 *
 * Started by tools/release-207-database.mjs. The expected file is written by backend/tests/release-207-database-pg.mjs.
 * What it prints is code and rules of the game, never something of a player.
 */
import {readFileSync} from 'node:fs';
import {ENVIRONMENTS,FILES} from './release-207-database.manifest.mjs';

export const EXPECTED=new URL('./release-207-market-expected.json',import.meta.url);
const ROLES=['anon','authenticated','service_role'];
const RULES=['market_item_policy_v1','market_price_bands_v10','market_listing_lot_policies_v11','market_item_acquisition_policy_v16','market_equipment_tier_policy_v16','market_abuse_limit_policy_v17','market_runtime_guard_v1','market_equipment_guard_v8','market_order_guard_v26'];
const may=(kind,name,rights)=>`(select coalesce(string_agg(who||':'||what,',' order by who,what),'nobody') from unnest(array['${ROLES.join("','")}']) who,unnest(array['${rights.join("','")}']) what where has_${kind}_privilege(who,${name},what))`;
const like=column=>`${column} like 'market\\_%'`;
const ours="n.nspname in ('public','private')";
/** One json value: name of the object -> what it is. Functions as a hash of their text, without line-end differences. */
export const FINGERPRINT=`select jsonb_object_agg(k,v order by k) from (
 select 'function '||p.oid::regprocedure k,md5(replace(p.prosrc,chr(13),''))||' '||p.prosecdef||' '||p.provolatile::text||' '||coalesce(array_to_string(p.proconfig,';'),'')||' '||${may('function','p.oid',['EXECUTE'])} v
  from pg_proc p join pg_namespace n on n.oid=p.pronamespace where ${ours} and ${like('p.proname')}
 union all select 'table '||c.oid::regclass,(select string_agg(a.attname||' '||format_type(a.atttypid,a.atttypmod)||case when a.attnotnull then ' not null' else '' end||coalesce(' default '||pg_get_expr(d.adbin,d.adrelid),''),', ' order by a.attname)
   from pg_attribute a left join pg_attrdef d on d.adrelid=a.attrelid and d.adnum=a.attnum where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)||' | rls '||c.relrowsecurity||' | '||${may('table','c.oid',['SELECT','INSERT','UPDATE','DELETE'])}
  from pg_class c join pg_namespace n on n.oid=c.relnamespace where ${ours} and ${like('c.relname')} and c.relkind in ('r','v','m','p')
 union all select 'view '||c.oid::regclass,md5(regexp_replace(pg_get_viewdef(c.oid),'[\\s()]','','g')) from pg_class c join pg_namespace n on n.oid=c.relnamespace where ${ours} and ${like('c.relname')} and c.relkind in ('v','m')
 union all select 'constraint '||x.conrelid::regclass||' '||x.conname,pg_get_constraintdef(x.oid) from pg_constraint x join pg_class c on c.oid=x.conrelid join pg_namespace n on n.oid=c.relnamespace where ${ours} and ${like('c.relname')} and x.contype<>'n'
 union all select 'index '||i.indexrelid::regclass,pg_get_indexdef(i.indexrelid) from pg_index i join pg_class c on c.oid=i.indrelid join pg_namespace n on n.oid=c.relnamespace where ${ours} and ${like('c.relname')}
 union all select 'trigger '||t.tgrelid::regclass||' '||t.tgname,pg_get_triggerdef(t.oid)||' '||t.tgenabled::text from pg_trigger t join pg_class c on c.oid=t.tgrelid join pg_proc p on p.oid=t.tgfoid where not t.tgisinternal and (${like('c.relname')} or ${like('p.proname')})
 union all select 'policy '||y.polrelid::regclass||' '||y.polname,coalesce(pg_get_expr(y.polqual,y.polrelid),'')||' | '||coalesce(pg_get_expr(y.polwithcheck,y.polrelid),'') from pg_policy y join pg_class c on c.oid=y.polrelid join pg_namespace n on n.oid=c.relnamespace where ${ours} and ${like('c.relname')}
 union all ${RULES.map(name=>`select 'rules private.${name}',(case when to_regclass('private.${name}') is not null then
   (xpath('//v/text()',query_to_xml($q$select count(*)||' rows '||md5(coalesce(string_agg(r,chr(10) order by r collate "C"),'')) v from (select (select string_agg(key||'='||value,'|' order by key collate "C") from jsonb_each_text(to_jsonb(t)) where key not like '%\\_at') r from private.${name} t) s$q$,true,false,'')))[1]::text end)`).join('\n union all ')}
) x where v is not null`;

const LAST_BY_HAND='20261224194500';
export const ADOPTED=FILES.filter(f=>f.name.startsWith('market_')&&f.version<=LAST_BY_HAND).map(f=>f.version);
const stagingOnly=target=>{if(target.environment!=='staging'||target.ref!==ENVIRONMENTS.staging.ref)throw Error('staging only');};

export function differences(expected,found){
 const lines=[];
 for(const name of [...new Set([...Object.keys(expected),...Object.keys(found)])].sort())
  if(expected[name]!==found[name])lines.push(`${!(name in found)?'MISSING':!(name in expected)?'EXTRA':'DIFFERENT'} ${name}${name in found?`\n    there: ${found[name]}`:''}${name in expected?`\n    files: ${expected[name]}`:''}`);
 return lines;
}
/** 20261119100000/20261119103000 of an old branch, replaced by the partial fills of V21. */
const LEFTOVERS=/^EXTRA (constraint private\.(market_partial_custody_lineage_v17|market_partial_fills_v17) |(table|index) private\.market_partial_(custody_lineage|fills|source_offer)_v17|function private\.market_(purchase_resource_quantity|queue_due_returns)_v17\()/;
/** Known differences on staging and the file that has the right one. */
const REPLACED=[['market_browse_verified_offers_v12','20261224190000'],['market_purchase_stack_offer_v3','20261224193000']];
const TIER_LOCK='constraint private.market_equipment_tier_bands_v10 market_equipment_tier_bands_v10_unapproved_check';
/** The last definition of a function in a file. */
export function functionOf(name,version){
 const sql=FILES.find(f=>f.version===version),text=readFileSync(new URL(`../${sql.path}`,import.meta.url),'utf8').replace(/\r/g,'');
 const found=[...text.matchAll(new RegExp(`^create or replace function private\\.${name}\\([\\s\\S]*?\\bas (\\$\\w*\\$)[\\s\\S]*?\\1;`,'gm'))].at(-1);
 if(!found)throw Error(`${name} is not in ${version}`);
 return found[0];
}
/** Reads the Market of the project and says which stage it is compared with. */
export async function compare(target){
 const stage=await target.read("to_jsonb(to_regprocedure('private.market_access_v24(uuid)') is not null)")?'final':'v23';
 const all=differences(JSON.parse(readFileSync(EXPECTED,'utf8'))[stage],await target.read(FINGERPRINT));
 const unused=line=>LEFTOVERS.test(line)&&(!/^EXTRA (table|function) /.test(line)||/nobody$/.test(line));
 return {stage,lines:all.filter(line=>!unused(line)),leftovers:all.filter(unused).map(line=>line.split('\n')[0])};
}
export const PREPARE=`begin;set local lock_timeout='5s';set local statement_timeout='60s';
do $release_207_prepare$ begin
 if not pg_try_advisory_xact_lock(hashtextextended('release-207-database',0)) then raise exception 'RELEASE_207_ANOTHER_RUN_IS_BUSY';end if;
 if to_regprocedure('private.market_access_v24(uuid)') is not null then raise exception 'RELEASE_207_ALREADY_HAS_THE_TESTER_LIST';end if;
 if exists(select 1 from supabase_migrations.schema_migrations where version in ('20261224200710','20261224200720')) then raise exception 'RELEASE_207_ACTIVATION_ALREADY_RECORDED';end if;
end $release_207_prepare$;
${REPLACED.map(([name,version])=>functionOf(name,version)).join('\n')}
update private.market_equipment_tier_bands_v10 set approved=false where approved;
alter table private.market_equipment_tier_bands_v10 drop constraint if exists market_equipment_tier_bands_v10_unapproved_check;
alter table private.market_equipment_tier_bands_v10 add constraint market_equipment_tier_bands_v10_unapproved_check check (not approved);
update private.market_runtime_guard_v1 set trading_enabled=false;
update private.market_equipment_guard_v8 set equipment_transfers_enabled=false;
update private.market_price_bands_v10 set approved=false where asset_kind='equipment';
update private.market_item_policy_v1 set tradable=false where asset_kind='equipment';
alter table private.market_runtime_guard_v1 drop constraint if exists market_runtime_guard_v1_trading_enabled_check;
alter table private.market_runtime_guard_v1 add constraint market_runtime_guard_v1_trading_enabled_check check (trading_enabled=false);
alter table private.market_equipment_guard_v8 drop constraint if exists market_equipment_guard_v8_equipment_transfers_enabled_check;
alter table private.market_equipment_guard_v8 add constraint market_equipment_guard_v8_equipment_transfers_enabled_check check (equipment_transfers_enabled=false);
commit;`;
export async function prepare(target){
 stagingOnly(target);
 const {stage,lines}=await compare(target);
 if(stage!=='v23')throw Error('The Market already has the tester list: nothing to prepare');
 // The activation files write the price and item rules again, so older rules are no reason to stop. 'final' checks them.
 const known=line=>/^\w+ rules /.test(line)||line.startsWith('MISSING '+TIER_LOCK)||REPLACED.some(([name])=>line.startsWith(`DIFFERENT function private.${name}(`));
 const wrong=lines.filter(line=>!known(line));
 if(wrong.length)throw Error(`Nothing was changed. The Market differs from the files in ${wrong.length} place(s):\n${wrong.join('\n')}`);
 for(const [name] of REPLACED)if(lines.some(line=>line.startsWith(`DIFFERENT function private.${name}(`)))
  console.log(`Replaced on staging, for undoing:\n${await target.read(`(select to_jsonb(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='private' and p.proname='${name}')`)}\n`);
 await target.write(PREPARE);
 const left=(await compare(target)).lines.filter(line=>/ function | constraint /.test(line.split('\n')[0])&&!/_guard_v|_unapproved_check/.test(line));
 if(left.length)throw Error(`The Market is closed, but it still differs:\n${left.join('\n')}`);
 console.log('The Market on staging is closed and ready for the files from V24 on.');
}
