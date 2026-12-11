export {};

interface ImageBytes{
  readonly [index:number]:number;
  readUInt32BE(offset:number):number;
  readUInt32LE(offset:number):number;
  readUInt16LE(offset:number):number;
  toString(encoding:string,start:number,end:number):string;
}
const fs=require('fs') as {existsSync(path:string):boolean;readFileSync:{(path:string,encoding:string):string;(path:string):ImageBytes}};
const catalog=require('../src/content/equipment_catalog_t1_t9_v33.json') as {sets:Array<Record<string,string>>;pieces:Array<Record<string,string>>};
function ok(value:boolean,message:string){if(!value)throw new Error(message)}

const source=fs.readFileSync('src/theme/equipment-assets.ts','utf8');
const sheetSetIds=[...source.matchAll(/^\s+(T\d_\d{3}):require/mg)].map(match=>match[1]);
const piecesBySet=new Map<string,string[]>();
for(const piece of catalog.pieces){
  const setId=piece['Set ID'];
  piecesBySet.set(setId,[...(piecesBySet.get(setId)??[]),piece['Piece ID']]);
}

ok(source.includes('catalog.pieces as Array<Record<string,string|number>>'),'Equipment art IDs must be derived from the live catalogue, not a hand-maintained piece list');
const audit=JSON.parse(fs.readFileSync('../../docs/operations/2026-12-11-legacy-equipment-art-candidates.json','utf8')) as {retained:Array<{setId:string;path:string;referencedItemIds:string[]}>;candidate:Array<{setId:string;path:string;referencedItemIds:string[]}>};
ok(audit.retained.length===30&&audit.candidate.length===60,'Audited retirement scope must stay explicit');
ok(sheetSetIds.length===audit.retained.length,'Only the protected legacy sheets may remain registered');
for(const row of audit.retained){
  ok(row.referencedItemIds.length>0&&sheetSetIds.includes(row.setId),'Protected legacy gear must retain artwork '+row.setId);
  ok(fs.existsSync(row.path.replace(/^apps\/mobile\//,'')),'Protected asset missing '+row.path);
}
for(const row of audit.candidate){
  ok(row.referencedItemIds.length===0&&!sheetSetIds.includes(row.setId),'Retired legacy sheet still registered '+row.setId);
  ok(!fs.existsSync(row.path.replace(/^apps\/mobile\//,'')),'Retired asset still present '+row.path);
}
ok(sheetSetIds.every(id=>Number(id[1])<=5),'Unreleased legacy T6+ atlases must stay outside the runtime bundle');
for(const setId of sheetSetIds){
  ok(catalog.sets.some(set=>set['Set ID']===setId),'Artwork sheet references unknown set '+setId);
  ok((piecesBySet.get(setId)?.length??0)===10,'Artwork set '+setId+' must resolve all ten current catalogue pieces');
}
const thornmaw=piecesBySet.get('T2_013')??[];
ok(thornmaw.length===10&&thornmaw[0]==='T2P_274'&&thornmaw[9]==='T2X_039','Thornmaw Assault must use the current T2 catalogue item IDs');

// Every sheet is one 5 x 2 grid of square cells. A canvas that does not divide
// by the grid puts cell borders on fractional pixels, which bleeds a sliver of
// the neighbouring icon into each frame.
function imageSize(file:string){
  const buffer=fs.readFileSync(file);
  if(buffer.readUInt32BE(0)===0x89504e47)return {width:buffer.readUInt32BE(16),height:buffer.readUInt32BE(20)};
  if(buffer.toString('ascii',0,4)==='RIFF'&&buffer.toString('ascii',8,12)==='WEBP'){
    const format=buffer.toString('ascii',12,16);
    if(format==='VP8X')return {width:(buffer[24]|(buffer[25]<<8)|(buffer[26]<<16))+1,height:(buffer[27]|(buffer[28]<<8)|(buffer[29]<<16))+1};
    if(format==='VP8 ')return {width:buffer.readUInt16LE(26)&0x3fff,height:buffer.readUInt16LE(28)&0x3fff};
    if(format==='VP8L'){const bits=buffer.readUInt32LE(21);return {width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1};}
  }
  return null;
}
const sheetPaths=[...source.matchAll(/require\('\.\.\/\.\.\/(assets\/[^']+)'\)/g)].map(match=>match[1]);
ok(sheetPaths.length===audit.retained.length,'every registered sheet must resolve to an asset path');
for(const sheetPath of sheetPaths){
  const size=imageSize(sheetPath);
  ok(!!size,'Equipment sheet '+sheetPath+' must be a readable png or webp');
  ok(size!.width%5===0&&size!.height%2===0,'Equipment sheet '+sheetPath+' must divide into a 5 by 2 grid, got '+size!.width+'x'+size!.height);
  ok(size!.width/5===size!.height/2,'Equipment sheet '+sheetPath+' must use square cells, got '+(size!.width/5)+'x'+(size!.height/2));
}

const classCreation=fs.readFileSync('src/screens/ClassSelectScreen.tsx','utf8');
const equipment=fs.readFileSync('src/components/EquipmentArtwork.tsx','utf8');
const weaponRegistry=fs.readFileSync('src/theme/equipment-v2-weapon-art.generated.ts','utf8');
const inventoryArtwork=fs.readFileSync('src/components/ItemArtwork.tsx','utf8');
const equipmentPreview=fs.readFileSync('src/components/EquipmentPreview.tsx','utf8');
ok(classCreation.includes('classEmblemArtwork[selected.id]')&&!classCreation.includes('StarterWeaponArtwork'),'Creation uses class emblems without displaying starting equipment');
for(const starterId of ['basic_sword','basic_tower_shield','basic_chained_weapon','basic_bow','basic_two_handed_weapon','basic_wand','basic_main_hand_blade','basic_mace','basic_staff']){
  ok(weaponRegistry.includes(starterId+': "STARTER_'),'Every starter item resolves through the individual 2.0 weapon registry: '+starterId);
}
ok(equipment.includes('if(weaponArt)return')&&equipment.includes('source={weaponArt} resizeMode="contain"'),'Equipped starter items use contained individual 2.0 weapon artwork');
ok(inventoryArtwork.includes('<EquipmentArtwork item={item} size={size} compact framed={false}/>'),'Inventory thumbnails reuse the shared starter weapon artwork');
ok(equipmentPreview.includes('<EquipmentArtwork item={item} rarity={rarity.id} size={gearSize} framed={false}/>')&&equipmentPreview.includes('const gearSize='),'Responsive equipment previews reuse the same safe crop while sizing artwork for smaller phones');

console.log('PASS: protected legacy sheets retained, retired sheets absent, full item catalogue preserved');

// Square icon frames must remain independent of text and overlay badges.
const characterScreen=fs.readFileSync('src/screens/CharacterScreen.tsx','utf8');
const equipmentSlot=fs.readFileSync('src/components/EquipmentSlot.tsx','utf8').replace(/\r\n/g,'\n');
const profileGear=fs.readFileSync('src/components/ProfileEquippedGearShowcase.tsx','utf8');
const quickInspect=fs.readFileSync('src/components/ItemQuickInspect.tsx','utf8');
const gatheringTool=fs.readFileSync('src/components/GatheringToolArtwork.tsx','utf8');
ok(characterScreen.includes('{width:slotSize}')&&characterScreen.includes('{height:slotSize}')&&characterScreen.includes('width:Math.max(32,slotSize-12),height:Math.max(32,slotSize-12)'),'Character equipment tiles and icon interiors remain square');
ok(equipment.includes('width:size,height:size')&&gatheringTool.includes('width:size,height:size'),'Equipment and gathering tool artwork frames have equal dimensions');
ok(equipmentSlot.includes('width:frameSize,height:frameSize')&&equipmentSlot.includes('artSize=frameSize-8'),'Shared slots keep a square icon frame with symmetric artwork inset');
ok(equipmentSlot.includes('}</View>\n    <Text style={s.slotLabel}')&&equipmentSlot.includes('rankBadge:{position:\'absolute\'')&&equipmentSlot.includes('socketBadge:{position:\'absolute\''),'Shared slot labels are outside the frame and badges are overlays');
ok(profileGear.includes('Math.floor((availableWidth-(columns-1)*4)/columns)')&&profileGear.includes('width:tileWidth,height:tileWidth')&&profileGear.includes('slotFoot:{position:\'absolute\''),'Profile gear uses measured equal sides and overlay indicators');
ok(!fs.readFileSync('src/screens/SkillsScreen.tsx','utf8').includes('NoviceWorkshop'),'Retired workshop must not be mounted');
ok(quickInspect.includes('artBox:{width:60,height:60')&&quickInspect.includes('<EquipmentArtwork item={item} size={56} framed={false}/>'),'Quick inspect artwork fits its square frame without clipping');
