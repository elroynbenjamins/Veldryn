const fs=require('fs') as {existsSync(path:string):boolean;readFileSync(path:string,encoding:string):string};
const assets=fs.readFileSync('src/theme/equipment-assets.ts','utf8');
const manifest=JSON.parse(fs.readFileSync('../../docs/art/legacy-t5-art-retirement-20261203.json','utf8')) as {rows:{setId:string;archivePath:string}[]};
for(const id of ["T5_001","T5_003"]){const row=manifest.rows.find(r=>r.setId===id);if(!row||assets.includes(id+':require(')||!fs.existsSync('../../'+row.archivePath))throw Error('Legacy T5 retirement mismatch '+id);}
console.log('PASS: Ironwarden legacy T5 art archived, not registered');
export {};
