import {createCharacter,equipNoviceSet,effectiveStats,newGame} from '../src/core/game';
import {noviceSetFor,noviceItemId} from '../src/content/novice-sets';
let state=createCharacter(newGame(0),'BASTION','Tester');
state={...state,character:{...state.character!,level:5,gold:1000},bank:{...state.bank,stacks:[{itemId:'COPPER_ORE',quantity:500},{itemId:'GREENWOOD_LOG',quantity:500},{itemId:'MOSS_FIBER',quantity:500}]}};
state={...state,inventory:{...state.inventory,stacks:[...state.inventory.stacks,...noviceSetFor('BASTION').slots.map(slot=>({itemId:noviceItemId('BASTION',slot),quantity:1}))]}};
const before=effectiveStats(state),after=effectiveStats(equipNoviceSet(state));
if(after.defense-before.defense<12||after.hp-before.hp<42)throw new Error('Full set bonus not applied');
console.log(`PASS: Bastion full-set bonus adds ${after.defense-before.defense} DEF and ${after.hp-before.hp} HP`);
