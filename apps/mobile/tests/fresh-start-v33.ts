import {createCharacter,newGame} from '../src/core/game';
import {migrateSave} from '../src/core/save-migrations';
import {invalidV33EquipmentIds,isKnownV33EquipmentPieceId,isLegacyEquipmentSetItemId,isV33EquipmentPieceId} from '../src/core/fresh-start-v33';
import {EQUIPMENT_ITEMS_V33} from '../src/content/equipment-items-v33';
import {EQ2_GEAR_ITEMS} from '../src/content/equipment-v2-items';
import {ITEMS} from '../src/content/items';

function ok(value:boolean,message:string){if(!value)throw new Error(message)}

// Every set piece in a live catalog must survive load: v33 T1–T9 (3- and 4-digit IDs)
// and Equipment 2.0. Regression: EQ2 pieces and T6–T9 4-digit IDs were deleted on every load.
const liveSetGear=ITEMS.filter(item=>item.type==='gear'&&item.equipmentSetId);
const deleted=liveSetGear.filter(item=>isLegacyEquipmentSetItemId(item.id));
ok(deleted.length===0,`live set gear marked legacy: ${deleted.slice(0,5).map(item=>item.id).join(',')}`);
ok(EQ2_GEAR_ITEMS.every(item=>!isLegacyEquipmentSetItemId(item.id)),'every Equipment 2.0 piece preserved');
ok(EQUIPMENT_ITEMS_V33.every(item=>!isLegacyEquipmentSetItemId(item.id)),'every v33 piece preserved');
ok(!isLegacyEquipmentSetItemId('WORN_BLADE'),'starter gear preserved');
ok(!isLegacyEquipmentSetItemId('STONEHEART_CHEST'),'unknown retired IDs are left alone');

const eq2Piece=EQ2_GEAR_ITEMS.find(item=>item.equipmentSetId&&item.slot==='amulet')!;
const t1Piece=EQUIPMENT_ITEMS_V33.find(item=>/^T1P_\d{3}$/.test(item.id))!;
const t5Piece=EQUIPMENT_ITEMS_V33.find(item=>/^T5[PX]_\d+$/.test(item.id))!;
const t6FourDigit=EQUIPMENT_ITEMS_V33.find(item=>/^T6[PX]_\d{4}$/.test(item.id))!;
ok(!!eq2Piece&&!!t1Piece&&!!t5Piece&&!!t6FourDigit,'fixture pieces exist');

const state=createCharacter(newGame(1000),'IRONWARDEN','Fresh start','female');
const raw:any=JSON.parse(JSON.stringify(state));
raw.character.equipment.amulet=eq2Piece.id;
raw.character.equipment.weapon='WORN_BLADE';
raw.character.gearEnhancements={[eq2Piece.id]:{rank:2,failures:0,statGemId:'EMBER_SHARD',gemIds:['EMBER_SHARD']}};
raw.character.savedLoadouts=[{id:'set',slotIndex:0,name:'Set',classId:'IRONWARDEN',equipment:{amulet:eq2Piece.id,weapon:'WORN_BLADE'},createdAtMs:1,updatedAtMs:1}];
raw.inventory.stacks=[
  {itemId:eq2Piece.id,quantity:2},
  {itemId:t1Piece.id,quantity:1},
  {itemId:t5Piece.id,quantity:1},
  {itemId:t6FourDigit.id,quantity:1},
  {itemId:'COPPER_ORE',quantity:12},
];
raw.bank.stacks=[{itemId:eq2Piece.id,quantity:1},{itemId:t6FourDigit.id,quantity:1},{itemId:'MOSS_FIBER',quantity:8}];
raw.overflow.stacks=[{itemId:eq2Piece.id,quantity:1}];

ok(isV33EquipmentPieceId('T1P_001')&&!isV33EquipmentPieceId('STONEHEART_CHEST'),'v33 ID boundary');
ok(isKnownV33EquipmentPieceId('T1P_001')&&!isKnownV33EquipmentPieceId('T9P_999'),'known v33 IDs');

const qty=(stacks:{itemId:string;quantity:number}[],id:string)=>stacks.filter(stack=>stack.itemId===id).reduce((sum,stack)=>sum+stack.quantity,0);
let migrated=migrateSave(raw);
// Load twice: the original loss repeated on every launch and was written straight back.
migrated=migrateSave(JSON.parse(JSON.stringify(migrated)));
ok(migrated.character!.equipment.amulet===eq2Piece.id,'equipped Equipment 2.0 set piece preserved');
ok(migrated.character!.equipment.weapon==='WORN_BLADE','starter equipment preserved');
const enhancement=migrated.character!.gearEnhancements?.[eq2Piece.id];
ok(enhancement?.rank===2&&enhancement.statGemId==='EMBER_SHARD','Equipment 2.0 upgrade rank and socketed gem preserved');
ok(migrated.character!.savedLoadouts?.[0].equipment.amulet===eq2Piece.id,'saved loadout reference preserved');
ok(qty(migrated.inventory.stacks,eq2Piece.id)===2,'Equipment 2.0 inventory copies preserved');
ok(qty(migrated.inventory.stacks,t1Piece.id)===1&&qty(migrated.inventory.stacks,t5Piece.id)===1,'v33 T1–T5 pieces preserved');
ok(qty(migrated.inventory.stacks,t6FourDigit.id)===1&&qty(migrated.bank.stacks,t6FourDigit.id)===1,'v33 4-digit T6 pieces preserved');
ok(qty(migrated.bank.stacks,eq2Piece.id)===1&&qty(migrated.overflow.stacks,eq2Piece.id)===1,'all storage scopes preserved');
ok(qty(migrated.inventory.stacks,'COPPER_ORE')===12&&qty(migrated.bank.stacks,'MOSS_FIBER')===8,'materials preserved');

const rosterRaw:any=JSON.parse(JSON.stringify(state));
rosterRaw.otherCharacters=[{character:{...rosterRaw.character,id:'ALT',equipment:{amulet:eq2Piece.id}},inventory:{...rosterRaw.inventory,stacks:[{itemId:t6FourDigit.id,quantity:1}]},bank:rosterRaw.bank,overflow:rosterRaw.overflow,activity:null,skills:[],quests:[],currentRegionId:'GREENFIELDS'}];
const roster=migrateSave(rosterRaw);
ok(roster.otherCharacters?.[0].character.equipment.amulet===eq2Piece.id,'inactive roster Equipment 2.0 piece preserved');
ok(qty(roster.otherCharacters![0].inventory.stacks,t6FourDigit.id)===1,'inactive roster v33 piece preserved');

const malformed:any=JSON.parse(JSON.stringify(state));malformed.inventory.stacks=[{itemId:'T9P_999',quantity:1}];
ok(invalidV33EquipmentIds(malformed).join(',')==='T9P_999','invalid v33 save IDs detected');
let rejected=false;try{migrateSave(malformed);}catch{rejected=true;}ok(rejected,'invalid v33 save rejected');
console.log('PASS: v33 fresh-start migration preserves v33 T1–T9 pieces, Equipment 2.0 gear, upgrades, gems and materials across repeated loads');
