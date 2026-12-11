const fs=require('fs') as {existsSync(path:string):boolean;readFileSync(path:string,encoding:string):string};
const assets=fs.readFileSync('src/theme/equipment-assets.ts','utf8');
for(const [id,path] of [["T5_001","assets/equipment/t5/T5_001-dunewood-rampart-icon-sheet.webp"],["T5_003","assets/equipment/t5/T5_003-mirage-reprisal-icon-sheet.webp"]]){
 if(assets.includes(id+':require(')||fs.existsSync(path))throw new Error('Retired legacy artwork must be excluded: '+id);
}
console.log('PASS: retired legacy Ironwarden T5 artwork excluded');
export {};
