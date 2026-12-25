#!/usr/bin/env node
// Writes what one upgrade rank costs per equipment into migrations/20261224165000_live_mode_testers_v1.sql, from the game's
// own recipes. `--check` only compares. Run it before that migration is applied, never afterwards.
// Needs the compiled game: cd backend && npx tsc -p tsconfig.online.json
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const at=path=>fileURLToPath(new URL('../'+path,import.meta.url)),require=createRequire(import.meta.url),built='backend/dist/online/apps/mobile/src/';
const {V33_EQUIPMENT_RECIPES}=require(at(built+'content/equipment-recipes-v33.js'));
const {UPGRADE_TIER_GOLD_MULTIPLIER}=require(at(built+'core/equipment-enhancement.js'));
const {ASTERFALL_MINERAL_ESSENCE_ID}=require(at(built+'content/mining-essence.js'));
const groups=new Map(),seen=new Set();
for(const recipe of V33_EQUIPMENT_RECIPES){
 const item=recipe.output.itemId;if(seen.has(item))continue;seen.add(item);
 const inputs=recipe.inputs.map(i=>[i.itemId==='VERDANT_BINDING_RESIN'||i.itemId==='IRONWOOD_BINDING_RESIN'?ASTERFALL_MINERAL_ESSENCE_ID:i.itemId,i.quantity]);
 if(new Set(inputs.map(i=>i[0])).size!==inputs.length||[item,...inputs.flat()].some(v=>!/^[A-Za-z0-9_]+$/.test(String(v))))throw Error('recipe cannot be written: '+item);
 const key=(UPGRADE_TIER_GOLD_MULTIPLIER[recipe.v33EquipmentTier??'T1']??1)+",'"+inputs.map(i=>i.join(':')).join(' ')+"'";
 groups.set(key,[...groups.get(key)??[],item]);
}
const rows=[...groups].sort(([a],[b])=>a<b?-1:1).map(([key,items])=>`(${key},'${items.sort().join(' ')}')`).join(',\n');
const file=at('backend/supabase/migrations/20261224165000_live_mode_testers_v1.sql'),old=readFileSync(file,'utf8');
const next=old.replace(/(-- generated:begin\n)[\s\S]*?(-- generated:end)/,(_,a,b)=>a+rows+'\n'+b);
if(process.argv.includes('--check')){if(next!==old){console.error('live-mode upgrade costs are out of date');process.exit(1);}console.log('live-mode upgrade costs: ok');}
else{writeFileSync(file,next);console.log(`${seen.size} items in ${groups.size} groups`);}
