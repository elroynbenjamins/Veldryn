export {};
const fs=require('fs') as {existsSync(path:string):boolean;readFileSync(path:string,encoding:string):string};
const source=fs.readFileSync('src/theme/equipment-assets.ts','utf8');
for(const id of ['T7_001','T7_003'])if(source.includes(id+':require('))throw new Error('Unreleased T7 art must not be registered: '+id);
for(const file of ['assets/equipment/t7/T7_001-frostiron-rampart-icon-sheet.webp','assets/equipment/t7/T7_003-bellguard-reprisal-icon-sheet.webp'])if(fs.existsSync(file))throw new Error('Retired T7 art still present: '+file);
console.log('PASS: unreleased legacy T7 artwork excluded');
