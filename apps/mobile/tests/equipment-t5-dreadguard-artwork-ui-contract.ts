const fs=require('fs') as {existsSync(path:string):boolean;readFileSync(path:string,encoding:string):string};
const assets=fs.readFileSync('src/theme/equipment-assets.ts','utf8');
for(const [id,path] of [["T5_007","assets/equipment/t5/T5_007-jackalblood-covenant-icon-sheet.webp"],["T5_009","assets/equipment/t5/T5_009-glasswind-bastion-icon-sheet.webp"]]){
 if(assets.includes(id+':require(')||fs.existsSync(path))throw new Error('Retired legacy artwork must be excluded: '+id);
}
console.log('PASS: retired legacy Dreadguard T5 artwork excluded');
export {};
