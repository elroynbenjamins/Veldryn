const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const mobile=path.resolve(__dirname,'..');
const registry=fs.readFileSync(path.join(mobile,'src/theme/coop-ui-assets.ts'),'utf8');
const tiles=path.join(mobile,'assets/coop-ui/role_tiles');
const roleNames=['tank','damage','support'];
for(const role of roleNames){
 const master=`role_${role}_v2.webp`,runtime=`role_${role}_runtime_256.webp`;
 assert.ok(fs.existsSync(path.join(tiles,master)),`${role}: retain the high-resolution original master`);
 assert.ok(registry.includes(`role_${role}:require('../../assets/coop-ui/role_tiles/${runtime}')`),`${role}: semantic registry must use runtime art`);
 assert.ok(!registry.includes(master),`${role}: runtime registry must not also load master`);
 const data=fs.readFileSync(path.join(tiles,runtime));
 assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,16),'WEBPVP8L');
 assert.equal(data[20],0x2f,'lossless WebP signature');const bits=data.readUInt32LE(21);
 assert.equal((bits&0x3fff)+1,256);assert.equal(((bits>>>14)&0x3fff)+1,256);assert.equal((bits>>>28)&1,1,'alpha preserved');
 assert.ok(data.length<64*1024,`${role}: runtime asset must remain modest; >5x the largest 46dp UI portrait`);
 assert.ok(data.length<fs.statSync(path.join(tiles,master)).size,`${role}: runtime encoding actually saves bytes`);
}
console.log('PASS three semantic co-op role badges use alpha-preserving 256px lossless runtime art; high-resolution masters retained');
