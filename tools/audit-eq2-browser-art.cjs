'use strict';
/** Run after the isolated EQ2 browser compilation. Report coverage, not approval of live content. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),app=path.join(root,'apps/mobile');
const {defaultLaunchPreviewFiltersV2:defaults,launchPreviewItemsV2:browse}=require(path.join(app,'.eq2-browser-build/apps/mobile/src/core/equipment-launch-preview-v2.js'));
const queue=JSON.parse(fs.readFileSync(path.join(root,'docs/art/equipment-2-0-generation-queue.json'),'utf8'));
const assets=path.join(app,'assets/equipment-2-0');
const pins=JSON.parse(fs.readFileSync(path.join(root,'docs/art/eq2-recovered-masters.json'),'utf8')).items;
const pinById=new Map(pins.map(p=>[p.id,p]));
assert.equal(pinById.size,pins.length,'duplicate accepted master pin');
const reportPath=path.join(root,'docs/art/eq2-recovered-export-report.json');
const report=fs.existsSync(reportPath)?JSON.parse(fs.readFileSync(reportPath,'utf8')):null;
const reportById=new Map((report?.items??[]).map(p=>[p.id,p]));
assert.equal(reportById.size,report?.items?.length??0,'duplicate recovered report row');
if(report){assert.equal(report.count,pins.length);assert.equal(reportById.size,pins.length);assert.equal(report.totalBytes,report.items.reduce((s,p)=>s+p.bytes,0));}
const map=fs.readFileSync(path.join(app,'src/theme/eq2-review-art.generated.ts'),'utf8');
const bindings=new Map();
for(const [,id,file] of map.matchAll(/^\s*(EQ2_[A-Z0-9_]+):\s*require\('([^']+)'\),/gm)){
 assert.ok(!bindings.has(id),'duplicate binding '+id);bindings.set(id,path.resolve(app,'src/theme',file));
}
const sha256=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const walk=dir=>fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name)):entry.isFile()?[path.join(dir,entry.name)]:[]):[];
const exportsById=new Map();
for(const file of walk(assets)){if(path.extname(file)!=='.webp')continue;const id=path.basename(file,'.webp');const rows=exportsById.get(id)??[];rows.push(file);exportsById.set(id,rows);}
const records=new Map();
for(const row of queue.items){const list=records.get(row.itemId)??[];list.push(row);records.set(row.itemId,list);}
const craft=browse({...defaults,classScope:'all'},undefined),dungeon=browse({...defaults,classScope:'all',acquisition:'dungeon'},undefined);
const expected=[...craft,...dungeon];
// A floor, not a pin: the guard exists to catch a truncated compile, and an exact
// count goes stale every time content ships (it has been stale since the armor
// singles were cut, and again now the shared offhands browse). The dungeon side
// was still an equality and went stale the moment the T2/T4 dungeons gained their
// own armour and armaments, so it is a floor now too.
if(craft.length<450||dungeon.length<29)throw Error('Incomplete expanded browser scope: '+craft.length+' craft, '+dungeon.length+' dungeon');
if(!expected.length)throw Error('Empty browser scope; coverage cannot be assessed');
const expectedById=new Map(expected.map(p=>[p.id,p]));
for(const p of pins)assert.equal(expectedById.get(p.id)?.slot,p.slot,'pinned ID/slot mismatch '+p.id);
for(const [id,file] of bindings){
 assert.ok(expectedById.has(id),'binding outside launch catalogue '+id);
 assert.ok(fs.existsSync(file),'missing bound export '+id);
 assert.equal(path.basename(file),id+'.webp','binding not exact ID '+id);
 assert.ok(file.startsWith(assets+path.sep),'binding outside EQ2 assets '+id);
}
for(const [id,p] of reportById){
 const pin=pinById.get(id);
 assert.ok(pin&&p.blob===pin.blob&&p.slot===pin.slot&&p.path===pin.path&&p.acceptedAt===pin.acceptedAt,'recovery report/source pin mismatch '+id);
 const file=path.resolve(root,p.exportPath);
 assert.equal(file,path.join(assets,'recovered',id+'.webp'),'invalid recovered path '+id);
 assert.ok(fs.existsSync(file),'missing reported export '+id);
 assert.equal(fs.statSync(file).size,p.bytes);
 assert.equal(sha256(file),p.sha256,'recovered bytes mismatch '+id);
 assert.equal(bindings.get(id),file,'reported export not bound '+id);
 assert.ok(p.encoding?.fidelity?.passed&&p.encoding?.fidelity?.alpha_exact,'missing successful encoding evidence '+id);
}
const rows=expected.map(piece=>{
 const files=exportsById.get(piece.id)??[],entries=records.get(piece.id)??[];
 const approved=entries.length===1&&!!entries[0].artistApprovedAt&&!!entries[0].exportPath&&files.length===1&&path.resolve(root,entries[0].exportPath)===files[0];
 const recovered=reportById.has(piece.id)&&files.length===1&&bindings.get(piece.id)===files[0];
 const bound=files.length===1&&bindings.get(piece.id)===files[0];
 return {id:piece.id,tier:piece.tier,slot:piece.slot,files:files.map(file=>path.relative(root,file)),bytes:files.reduce((sum,file)=>sum+fs.statSync(file).size,0),acceptedMasterPinned:pinById.has(piece.id),bound,recovered, status:files.length===0?'missing_exact_export':files.length>1?'duplicate_export':entries.length>1?'duplicate_queue_record':approved?'approval_recorded':recovered?'recovered_accepted_source':'approval_unverified'};
});
const byTier={};for(const row of rows){const tally=byTier[row.tier]??={expected:0,exactExport:0,approvalRecorded:0};tally.expected++;if(row.files.length===1)tally.exactExport++;if(row.status==='approval_recorded')tally.approvalRecorded++;}
const complete=rows.every(row=>row.status==='approval_recorded'&&row.bound);
console.log(JSON.stringify({scope:'compiled private T1–T5 craft and dungeon design browser; not final release authority',craftDesigns:craft.length,dungeonDesigns:dungeon.length,expected:rows.length,exactExport:rows.filter(row=>row.files.length===1).length,approvalRecorded:rows.filter(row=>row.status==='approval_recorded').length,complete,byTier,queueRecordCount:queue.items.length,acceptedMasterPinned:pins.length,recoveredBound:rows.filter(r=>r.recovered).length,metroBound:rows.filter(r=>r.bound).length,checkedInBytes:rows.reduce((sum,row)=>sum+row.bytes,0),note:'File presence and artist approval record are not proof of geometry, visual fidelity, Metro binding or native rendering. Run existing image and bundle validators separately.',rows},null,2));
if(process.argv.includes('--require-complete')&&!complete)process.exitCode=1;
