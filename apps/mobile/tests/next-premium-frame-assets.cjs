const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const repo=path.resolve(__dirname,'../../..');
const manifest={...JSON.parse(fs.readFileSync(path.join(repo,'frame-candidate-manifest.json'),'utf8')),...JSON.parse(fs.readFileSync(path.join(repo,'sakura-v2-frame-manifest.json'),'utf8')),...JSON.parse(fs.readFileSync(path.join(repo,'stormforged-v2-frame-manifest.json'),'utf8'))};
function assertStaticAlphaWebp(b,w,h){
 assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.readUInt32LE(4)+8,b.length);
 assert.equal(b.toString('ascii',8,12),'WEBP');
 const kind=b.toString('ascii',12,16);
 if(kind==='VP8L'){
  assert.equal(b[20],0x2f,'lossless WebP signature');
  const bits=b.readUInt32LE(21);
  assert.equal((bits&0x3fff)+1,w);assert.equal(((bits>>>14)&0x3fff)+1,h);
  assert.equal((bits>>>28)&1,1,'alpha flag required');assert.equal(bits>>>29,0,'WebP version');
 }else{
  assert.equal(kind,'VP8X');assert(b[20]&16,'alpha flag required');assert(!(b[20]&2),'static texture');
  assert.equal(b.readUIntLE(24,3)+1,w);assert.equal(b.readUIntLE(27,3)+1,h);
 }
}
const expected={
 'apps/mobile/assets/ascendant/stormforged/steel_crown_v2.webp':[1020,615,259106,'47c83fc0851268a7f3b8e3b099155940035f67a74ad60089dccb205d99bb616c'],
 'apps/mobile/assets/ascendant/stormforged/steel_crown_v2_standard.webp':[1024,576,243586,'81bbfd091ee6d46deb7b2998e6e9ad3b9376e227624f3709fa89b27dee4bb363'],
 'apps/mobile/assets/ascendant/sakura/blossom_crown_v2.webp':[1020,615,120370,'21d4e24f7b3129bdb5ec5aac2b97b7e301accecbeaebacebeff51a2c1d9f5466'],
 'apps/mobile/assets/ascendant/sakura/blossom_crown_v2_standard.webp':[1024,576,112992,'52f71d9030e8ef0abef6e45922f45043817333400236165ccb0ce27d3da1379d'],
 'apps/mobile/assets/ascendant/sakura/blossom_crown.webp':[1020,615,49848,'f783df154c2366a125cdfa358563ff5bafb8e8b71541d3fb79a96b64e4bfb330'],
 'apps/mobile/assets/ascendant/sakura/blossom_crown_standard.webp':[1024,576,48290,'dbb03de1e6084f1f827e6037b71438955c221fa686c96fc14b870b18c47c6b83'],
 'apps/mobile/assets/ascendant/stormforged/steel_crown.webp':[1020,615,39618,'0ba01e95a188035d73ab284dfdde931d032ca7a08cb3df67ced1bf0dbf27467c'],
 'apps/mobile/assets/ascendant/stormforged/steel_crown_standard.webp':[1024,576,37986,'d957eecc1fe2ba01e474db84cb200133eb89b7d7da795c2745d4bf4e0f935608'],
};
assert.deepEqual(Object.keys(manifest).sort(),Object.keys(expected).sort());
let total=0;
for(const [file,[w,h,size,hash]] of Object.entries(expected)){
 const b=fs.readFileSync(path.join(repo,file)),m=manifest[file];
 assert.equal(b.length,size);total+=b.length;
 assert.equal(crypto.createHash('sha256').update(b).digest('hex'),hash);
 assert.deepEqual([m.width,m.height,m.bytes,m.sha256],[w,h,size,hash]);
 assertStaticAlphaWebp(b,w,h);
}
assert.equal(total,Object.values(expected).reduce((sum,row)=>sum+row[2],0));
const src=path.join(repo,'apps/mobile/src');
const registry=fs.readFileSync(path.join(src,'theme/next-premium-frame-review-assets.ts'),'utf8');
for(const file of Object.keys(expected).filter(f=>!f.endsWith('/sakura/blossom_crown.webp')&&!f.endsWith('/sakura/blossom_crown_standard.webp')&&!f.endsWith('/stormforged/steel_crown.webp')&&!f.endsWith('/stormforged/steel_crown_standard.webp')))assert(registry.includes(file.replace('apps/mobile/','../../')));
for(const old of ['sakura/blossom_crown.webp','sakura/blossom_crown_standard.webp','stormforged/steel_crown.webp','stormforged/steel_crown_standard.webp'])assert(!registry.includes(old));
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
for(const file of walk(src)){
 if(file===path.join(src,'components/profile/NextPremiumShowcaseReview.tsx')||file===path.join(src,'theme/ultra-luxe-candidate-art.ts'))continue;
 if(!/\.[jt]sx?$/.test(file)||file.endsWith('next-premium-frame-review-assets.ts'))continue;
 assert(!fs.readFileSync(file,'utf8').includes('next-premium-frame-review-assets'),'review registry must remain confined to approved render adapters: '+file);
}
console.log('Eight pinned next-premium review textures verified; '+total+' bytes; only approved rendering adapter imports.');

 // All four approved replacement pairs, including the two not covered by the legacy manifest.
 const luxeApprovedFrames={
 'apps/mobile/assets/ascendant/paradox/fractured_eternity.webp':[1020,615,384882,'7f7473ef9d78304e8317e623395d5ebe15b0220f9c11a4e65cdbef59747f0a58'],
 'apps/mobile/assets/ascendant/paradox/fractured_eternity_standard.webp':[1024,576,363108,'e76d06ce55fa07f89bff87b1825cea13c9cd4747f9ed69ed21f5b6479a950b5f'],
 'apps/mobile/assets/ascendant/draconic/throne_of_embers.webp':[1020,615,150294,'3592a56d6f86cdb696451cbf238de3edc5f8e0ba519e5b99269a3ee8ec0d53c6'],
 'apps/mobile/assets/ascendant/draconic/throne_of_embers_standard.webp':[1024,576,142120,'51095ba947441e1b9e885d51e47d750e25c85c66df05d655c0f61bb004ffe460'],
 };
 for(const [file,[w,h,size,hash]] of Object.entries(luxeApprovedFrames)){
  const b=fs.readFileSync(path.join(repo,file));assert.equal(b.length,size);
  assert.equal(crypto.createHash('sha256').update(b).digest('hex'),hash);
  assertStaticAlphaWebp(b,w,h);
 }
 console.log('All eight approved retained Luxe frame replacements verified.');
