/** 2.0.5 release-candidate contract: compare exact authored server rows with the
 * local-only talent preview. No combat authority or production activation.
 * Run from any directory: node tools/check-stat-tree-talent-preview.mjs
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const rows=source=>source.split('\n').filter(line=>/^\s*\{"classId":/.test(line)).map(line=>JSON.parse(line.trim().replace(/,$/,'')));
const keystones=rows(read('backend/src/server/combat/v2/stat-tree-mastery-draft.ts'));
const majors=rows(read('backend/src/server/combat/v2/stat-tree-major-talent-draft.ts'));
const previewEntries=read('apps/mobile/src/core/stat-tree-talent-preview-v2.ts').split('\n').filter(line=>/^\s*"[A-Z_]+:[012]:/.test(line)).map(line=>{
 const match=line.trim().match(/^"([^"]+)":(\{.*\}),?$/);
 assert.ok(match,'malformed preview row');return [match[1],JSON.parse(match[2])];
});
const previews=new Map(previewEntries);
assert.equal(keystones.length,27);assert.equal(majors.length,81);
assert.equal(previewEntries.length,108);assert.equal(previews.size,108,'duplicate preview identity');
const seen=new Set(),counts={keystone:0,major:0,bridge:0};
for(const row of [...keystones,...majors]){
 const id=row.classId+':'+row.path+':'+(row.local??'k');
 const kind=row.local==='x2'?'bridge':row.local?'major':'keystone';
 assert.ok(!seen.has(id),'duplicate authored identity '+id);seen.add(id);
 const preview=previews.get(id);assert.ok(preview,'missing preview '+id);
 assert.equal(preview.name,row.name,id+' name');assert.equal(preview.channel,row.action,id+' channel');
 assert.equal(preview.cooldownMs,row.cooldownMs,id+' cooldown');assert.equal(preview.kind,kind,id+' kind');
 assert.ok(typeof preview.description==='string'&&preview.description.length>20,id+' description');
 counts[kind]++;
}
assert.deepEqual(counts,{keystone:27,major:54,bridge:27});
assert.deepEqual([...previews.keys()].sort(),[...seen].sort());
console.log('PASS: 108 talent preview identities, names, channels, cooldowns and kinds match server catalogue');
