const fs=require('fs') as {existsSync(path:string):boolean;readFileSync(path:string,encoding:string):string};
function check(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
const assets=fs.readFileSync('src/theme/equipment-assets.ts','utf8');
const manifest=JSON.parse(fs.readFileSync('../../docs/art/legacy-t5-art-retirement-20261203.json','utf8')) as {rows:{setId:string;originalPath:string;archivePath:string}[]};
check(manifest.rows.length===18,'Expected 18 retired T5 atlases');
for(const row of manifest.rows){check(!assets.includes(row.setId+':require('),'Retired atlas still registered: '+row.setId);check(!fs.existsSync('../../'+row.originalPath),'Retired atlas still in runtime assets');check(fs.existsSync('../../'+row.archivePath),'Missing preserved source archive');}
const equipment=fs.readFileSync('src/components/EquipmentArtwork.tsx','utf8');
check(equipment.includes('equipment marker'),'Legacy item with missing art must retain neutral marker');
check(!/equipment-t5-/.test(assets),'Legacy T5 runtime asset reference');
console.log('PASS: 18 legacy T5 atlases archived; fallback remains available');
export {};
