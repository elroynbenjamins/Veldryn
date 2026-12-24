import {existsSync} from 'node:fs';
import catalog from '../src/content/equipment_catalog_t1_t9_v33.json';
import {equipmentArtworkSetByItemId,equipmentSheetBySet} from '../src/theme/equipment-assets';
function check(value:unknown,message:string):asserts value{if(!value)throw new Error(message);}
// Pieces are mapped from the catalogue, so check the resolved map instead of the source text.
for(const [setId,name] of [['T5_007','jackalblood-covenant'],['T5_009','glasswind-bastion']] as const){
 check(String(equipmentSheetBySet[setId]).endsWith(`assets/equipment/t5/${setId}-${name}-icon-sheet.webp`),'Dreadguard T5 icon sheet must be registered: '+setId);
 check(existsSync(`assets/equipment/t5/${setId}-${name}-icon-sheet.webp`),'Dreadguard T5 icon sheet must exist: '+setId);
 const pieces=(catalog.pieces as Record<string,string|number>[]).filter(piece=>piece['Set ID']===setId).map(piece=>String(piece['Piece ID']));
 check(pieces.length===10,'Dreadguard T5 set must have ten pieces: '+setId);
 for(const itemId of pieces)check(equipmentArtworkSetByItemId[itemId]===setId,'Dreadguard T5 item must map to its artwork: '+itemId);
}
console.log('PASS: Dreadguard T5 artwork is present, registered and mapped');
