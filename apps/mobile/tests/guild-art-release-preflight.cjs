/** Run before native builds. All explicitly bundled guild art must exist,
 * including on case-sensitive Android/Linux filesystems. No native deps. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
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
 assert.match(source,/EVT_UNIT_009_Frostbell_Herald\.png/);
}
console.log('PASS: '+count+' case-exact bundled guild artwork references');
