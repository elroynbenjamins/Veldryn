'use strict';
/** Run after the isolated EQ2 browser compilation. Report coverage, not approval of live content. */
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),app=path.join(root,'apps/mobile');
const {defaultLaunchPreviewFiltersV2:defaults,launchPreviewItemsV2:browse}=require(path.join(app,'.eq2-browser-build/apps/mobile/src/core/equipment-launch-preview-v2.js'));
const queue=JSON.parse(fs.readFileSync(path.join(root,'docs/art/equipment-2-0-generation-queue.json'),'utf8'));
const assets=path.join(app,'assets/equipment-2-0');
const walk=dir=>fs.existsSync(dir)?fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name)):entry.isFile()?[path.join(dir,entry.name)]:[]):[];
const exportsById=new Map();
for(const file of walk(assets)){if(path.extname(file)!=='.webp')continue;const id=path.basename(file,'.webp');const rows=exportsById.get(id)??[];rows.push(file);exportsById.set(id,rows);}
const records=new Map();
for(const row of queue.items){const list=records.get(row.itemId)??[];list.push(row);records.set(row.itemId,list);}
const craft=browse({...defaults,classScope:'all'},undefined),dungeon=browse({...defaults,classScope:'all',acquisition:'dungeon'},undefined);
const expected=[...craft,...dungeon];
if(craft.length!==469||dungeon.length!==29)throw Error('Incomplete expanded browser scope');
if(!expected.length)throw Error('Empty browser scope; coverage cannot be assessed');
const rows=expected.map(piece=>{
 const files=exportsById.get(piece.id)??[],entries=records.get(piece.id)??[];
 const approved=entries.length===1&&!!entries[0].artistApprovedAt&&!!entries[0].exportPath&&files.length===1&&path.resolve(root,entries[0].exportPath)===files[0];
 return {id:piece.id,tier:piece.tier,slot:piece.slot,files:files.map(file=>path.relative(root,file)),bytes:files.reduce((sum,file)=>sum+fs.statSync(file).size,0),status:files.length===0?'missing_exact_export':files.length>1?'duplicate_export':entries.length>1?'duplicate_queue_record':approved?'approval_recorded':'approval_unverified'};
});
const byTier={};for(const row of rows){const tally=byTier[row.tier]??={expected:0,exactExport:0,approvalRecorded:0};tally.expected++;if(row.files.length===1)tally.exactExport++;if(row.status==='approval_recorded')tally.approvalRecorded++;}
const complete=rows.every(row=>row.status==='approval_recorded');
console.log(JSON.stringify({scope:'compiled private T1–T5 craft and dungeon design browser; not final release authority',craftDesigns:craft.length,dungeonDesigns:dungeon.length,expected:rows.length,exactExport:rows.filter(row=>row.files.length===1).length,approvalRecorded:rows.filter(row=>row.status==='approval_recorded').length,complete,byTier,queueRecordCount:queue.items.length,checkedInBytes:rows.reduce((sum,row)=>sum+row.bytes,0),note:'File presence and artist approval record are not proof of geometry, visual fidelity, Metro binding or native rendering. Run existing image and bundle validators separately.',rows},null,2));
if(process.argv.includes('--require-complete')&&!complete)process.exitCode=1;
