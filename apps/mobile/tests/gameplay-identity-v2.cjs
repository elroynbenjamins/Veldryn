const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const token=read('src/theme/gameplay-identity-v2.ts');
const theme=read('src/theme/theme.ts');
const palette=JSON.parse(token.match(/GAMEPLAY_ACCENTS_V2=([\s\S]*?) as const;/)[1]);
assert.equal(Object.keys(palette).length,10);
function luminance(hex){
 const rgb=hex.slice(1).match(/../g).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
for(const id of ['obsidian','onyx','ember','ivory']){
 const row=theme.match(new RegExp('^'+id+':\\{[^\\n]+','m'))?.[0];
 assert.ok(row,id);
 for(const key of ['bg','panel','panel2','panelRaised']){
  const surface=row.match(new RegExp('(?:[,{])'+key+":'(#......)'"))?.[1];
  assert.ok(surface,id+' '+key);
  for(const [domain,colors] of Object.entries(palette)){
   assert.ok(contrast(colors[id==='ivory'?1:0],surface)>=4.5,id+' '+key+' '+domain);
  }
 }
}
assert.match(token,/theme\.dark\?0:1/);
const skills=read('src/screens/SkillsV2PreviewScreen.tsx');
const equipment=read('src/components/EquipmentCraftingV2CataloguePreview.tsx');
assert.match(skills,/gameplayAccentV2\(C,'magic'\)/);
assert.match(equipment,/gameplayAccentV2\(C,'crafting'\)/);
assert.match(skills,/useState<number\|null>\(null\)/);
assert.match(skills,/accessibilityState=\{\{selected:active,disabled\}\}/);
assert.match(equipment,/accessibilityState=\{\{selected:selected\?\.id===row\.piece\.id\}\}/);
// SkillsV2PreviewScreen is routed live by Equipment 2.0; the catalogue stays out.
assert.doesNotMatch(read('App.tsx'),/EquipmentCraftingV2CataloguePreview/);
console.log('PASS: 120 gameplay accent contrast pairs and private pilot wiring');
