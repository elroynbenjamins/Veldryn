/** Run before native builds. All explicitly bundled guild art must exist,
 * including on case-sensitive Android/Linux filesystems. No native deps. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const files=['src/theme/guild-raid-art.ts','src/theme/guild-boss-arena-art-v2.ts'];
let count=0;
for(const file of files){
 const abs=path.join(root,file),source=fs.readFileSync(abs,'utf8');
 const refs=[...source.matchAll(/require\(['"]([^'"]+)['"]\)/g)].map(m=>m[1]);
 assert.ok(refs.length>0,file+' must contain explicit local art requires');
 for(const ref of refs){
  const target=path.resolve(path.dirname(abs),ref),relative=path.relative(root,target);
  assert.ok(relative.startsWith('assets'+path.sep)&&!path.isAbsolute(relative),file+': nonbundled path '+ref);
  let current=root;
  for(const segment of relative.split(path.sep)){
   assert.ok(fs.readdirSync(current).includes(segment),file+': missing or wrong-case '+relative);
   current=path.join(current,segment);
  }
  assert.ok(fs.statSync(target).isFile()&&fs.statSync(target).size>0,file+': invalid asset '+relative);
  count++;
 }
 assert.match(source,/assets\/guild-bosses\/frostbell_herald\.webp/);
 assert.doesNotMatch(source,/EVT_UNIT_009_Frostbell_Herald\.png/);
}
const herald=fs.readFileSync(path.join(root,'assets/guild-bosses/frostbell_herald.webp'));
assert.equal(crypto.createHash('sha256').update(herald).digest('hex'),'79b4ecab2019002fa69b272d1bb53ca8d60c9bfc11d57ac3ad6962609495c8b7','Frostbell Herald must be the recovered approved boss artwork, not the unrelated placeholder');
console.log('PASS: '+count+' case-exact bundled guild artwork references');
