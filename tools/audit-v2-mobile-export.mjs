// Read-only export audit. Sizes are logical bytes, not installed or decoded memory.
import {createHash} from 'node:crypto';
import {readdirSync,statSync,readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
export function auditExport(root){
 const files=[];
 function visit(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const full=path.join(dir,entry.name);
   if(entry.isDirectory())visit(full);
   else if(entry.isFile())files.push({file:path.relative(root,full).split(path.sep).join('/'),full,bytes:statSync(full).size});
  }
 }
 visit(root);
 const assets=files.filter(f=>f.file.startsWith('assets/'));
 const bundles=files.filter(f=>f.file.endsWith('.hbc')||f.file.endsWith('.js'));
 if(!assets.length||!bundles.length)throw Error('Missing export assets or JS/Hermes bundle');
 const sum=rows=>rows.reduce((n,f)=>n+f.bytes,0);
 const bySize=new Map(),types={};
 for(const f of assets){
  const ext=path.extname(f.file).toLowerCase()||'(none)';
  const t=types[ext]??={files:0,bytes:0};t.files++;t.bytes+=f.bytes;
  const group=bySize.get(f.bytes)??[];group.push(f);bySize.set(f.bytes,group);
 }
 // Hash only same-size candidates; one buffer at a time, never retain file bytes.
 const duplicates=[];
 for(const group of bySize.values()){
  if(group.length<2)continue;
  const byHash=new Map();
  for(const f of group){
   const hash=createHash('sha256').update(readFileSync(f.full)).digest('hex');
   const matches=byHash.get(hash)??[];matches.push(f);byHash.set(hash,matches);
  }
  for(const matches of byHash.values())if(matches.length>1)duplicates.push({bytesEach:matches[0].bytes,redundantBytes:matches[0].bytes*(matches.length-1),files:matches.map(f=>f.file).sort()});
 }
 const largestAssets=assets.sort((a,b)=>b.bytes-a.bytes||a.file.localeCompare(b.file)).slice(0,20).map(({file,bytes})=>({file,bytes}));
 duplicates.sort((a,b)=>b.redundantBytes-a.redundantBytes||a.files[0].localeCompare(b.files[0]));
 return {totalBytes:sum(files),assetBytes:sum(assets),assetCount:assets.length,bundleBytes:sum(bundles),types,largestAssets,duplicateGroups:duplicates.length,duplicateBytes:duplicates.reduce((n,g)=>n+g.redundantBytes,0),largestDuplicateGroups:duplicates.slice(0,20)};
}
if(process.argv[2]==='--self-test'){
 const root=mkdtempSync(path.join(tmpdir(),'veldryn-export-audit-'));
 try{
  mkdirSync(path.join(root,'assets'));
  for(const [name,bytes] of [['a.png','abc'],['b.png','abc'],['c.png','def'],['d.mp3','12345']])writeFileSync(path.join(root,'assets',name),bytes);
  writeFileSync(path.join(root,'main.hbc'),'bundle');
  const r=auditExport(root);
  assert.equal(r.totalBytes,20);assert.equal(r.assetBytes,14);assert.equal(r.bundleBytes,6);
  assert.equal(r.assetCount,4);assert.equal(r.duplicateGroups,1);assert.equal(r.duplicateBytes,3);
  assert.deepEqual(r.largestDuplicateGroups[0].files,['assets/a.png','assets/b.png']);
  assert.deepEqual(r.types['.png'],{files:3,bytes:9});assert.equal(r.largestAssets[0].file,'assets/d.mp3');
  rmSync(path.join(root,'main.hbc'));assert.throws(()=>auditExport(root),/Missing export/);
  console.log('PASS: export audit totals, extension groups, duplicate bytes, largest assets and missing-bundle rejection');
 }finally{rmSync(root,{recursive:true,force:true});}
}else if(process.argv[2]){
 const report=auditExport(path.resolve(process.argv[2]));
 console.log(JSON.stringify(report,null,2));
}else throw Error('Usage: node tools/audit-v2-mobile-export.mjs <export directory|--self-test>');
