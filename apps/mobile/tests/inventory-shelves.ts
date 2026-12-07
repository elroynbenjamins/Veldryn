import {ITEMS} from '../src/content/items';
import {isReleasedEquipmentItemId} from '../src/content/equipment-release';
import {inventoryCategoryOptions,inventoryShelves,visibleStacks,INVENTORY_SHELF_ORDER} from '../src/core/inventory-view';
import type {ItemStack} from '../src/core/types';

function ok(value:boolean,message:string){if(!value)throw new Error(message)}

const pick=(type:string)=>{const item=ITEMS.find(entry=>entry.type===type&&(type!=='gear'||isReleasedEquipmentItemId(entry.id)));if(!item)throw new Error('No '+type+' item');return item.id;};
const ore=pick('material'),food=pick('food'),gem=pick('gem');
const otherMaterial=ITEMS.find(entry=>entry.type==='material'&&entry.id!==ore)!.id;
const stacks:ItemStack[]=[{itemId:ore,quantity:12},{itemId:food,quantity:3},{itemId:gem,quantity:1},{itemId:otherMaterial,quantity:40},{itemId:pick('material'),quantity:0}];

const sorted=visibleStacks(stacks,'','all','quantity');
const shelves=inventoryShelves(sorted);
ok(shelves.map(shelf=>shelf.category).join(',')==='food,material,gem','Shelves follow the fixed category order and skip empty categories');
ok(shelves.every(shelf=>INVENTORY_SHELF_ORDER.includes(shelf.category)),'Every shelf is a known category');
const materials=shelves.find(shelf=>shelf.category==='material')!;
ok(materials.stacks.length===2&&materials.stacks[0].itemId===otherMaterial,'A shelf keeps the chosen sort order and drops empty stacks');

const options=inventoryCategoryOptions(stacks,[food],[gem]);
const byId=new Map(options.map(option=>[option.id,option]));
ok(byId.get('all')?.count===4,'All counts every visible stack');
ok(byId.get('material')?.count===2&&byId.get('material')?.sampleItemId===otherMaterial,'Category cards count stacks and show the largest stack as artwork');
ok(byId.get('favorites')?.count===1&&byId.get('new')?.count===1,'Favorites and New cards appear when they have items');
ok(!byId.has('tool')&&!byId.has('quest'),'Empty categories are hidden');
ok(inventoryCategoryOptions(stacks,[],[],'tool').some(option=>option.id==='tool'),'The selected category stays visible even when it becomes empty');
console.log('PASS inventory shelves and category options');
