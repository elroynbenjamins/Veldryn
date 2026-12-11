export {};
const fs=require('fs') as {existsSync(path:string):boolean;readFileSync(path:string,encoding:string):string};
const source=fs.readFileSync('src/theme/equipment-assets.ts','utf8');
for(const id of ['T6_001','T6_003'])if(source.includes(id+':require('))throw new Error('Unreleased T6 art must not be registered: '+id);
for(const file of ['assets/equipment/t6/T6_001-ambergate-rampart-icon-sheet.webp','assets/equipment/t6/T6_003-tyrant-reprisal-icon-sheet.webp'])if(fs.existsSync(file))throw new Error('Retired T6 art still present: '+file);
console.log('PASS: unreleased legacy T6 artwork excluded');
