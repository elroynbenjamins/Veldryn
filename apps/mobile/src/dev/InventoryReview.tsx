import {useState} from 'react';
import {InventoryScreen} from '../screens/InventoryScreen';
import {ITEMS} from '../content/items';
import {draftCraftedGearInstance} from '../core/crafted-gear-instances';
import {equipCraftedGearInstance} from '../core/crafted-gear-ownership';
import {newGame,createCharacter,equipItem,equipFood,eatFood,sellItem,sellBankItem,salvageItem,depositToBank,depositAllMaterials,withdrawFromBank,depositGoldToBank,withdrawGoldFromBank,upgradeStorage,claimOverflowToBank} from '../core/game';
import {toggleInventoryFavorite,toggleInventoryLock,acknowledgeInventoryItem,acknowledgeAllInventoryItems} from '../core/inventory-view';
import {bulkTransferSelected,bulkSellSelected,bulkSalvageSelected} from '../core/inventory-bulk';
import {applyBulkInventoryProtection} from '../core/inventory-protection-bulk';

/** Opt-in memory fixture; exercises real Inventory callbacks without touching saves. */
export function InventoryReview(){
 const [state,setState]=useState(()=>{
  let s=createCharacter(newGame(Date.now()),'IRONWARDEN','Aster Nightfall');
  s.character!.level=25;s.character!.gold=4500;s.inventory.capacity=120;
  s.inventory.stacks=[...ITEMS.filter(i=>i.equipmentSetId==='T1_001').map(i=>({itemId:i.id,quantity:1})),...ITEMS.filter(i=>['material','food','gem'].includes(i.type)).slice(0,22).map((i,n)=>({itemId:i.id,quantity:12+n}))];
  // Forged copies, so the inspect sheet's roll ribbon can be reviewed at all. Without
  // one every gear stack here is a template with no quality, and the ribbon — the part
  // that says how a copy rolled — never renders.
  const chest=ITEMS.find(i=>i.equipmentSetId==='T1_001'&&i.slot==='chest');
  if(chest){
   const copies=([[83,.01],[41,.5],[97,.04]] as const).map(([quality,roll],index)=>({
    ...draftCraftedGearInstance({itemId:chest.id,ownerCharacterId:s.character!.id,
      jobId:'inventory-qa-'+index,createdAtMs:Date.now(),roll}),
    quality,
   }));
   s.account={...s.account,craftedGearInstances:[...(s.account.craftedGearInstances??[]),...copies]};
   s.inventory.stacks=[...copies.map(copy=>({itemId:copy.itemId,instanceId:copy.id,quantity:1})),...s.inventory.stacks];
   // One of them equipped, so the preview's comparison case — a forged copy against
   // another forged copy, each with its own multiplier — is reachable here too.
   s=equipCraftedGearInstance(s,copies[1].id);
  }
  return s;
 });
 return <InventoryScreen state={state} onEquip={id=>setState(s=>equipItem(s,id))} onFood={id=>setState(s=>equipFood(s,id))} onEat={id=>setState(s=>eatFood(s,id))} onSell={(id,quantity)=>setState(s=>sellItem(s,id,quantity))} onSalvage={id=>setState(s=>salvageItem(s,id))} onDeposit={(id,n)=>setState(s=>depositToBank(s,id,n))} onDepositMaterials={()=>setState(depositAllMaterials)} onUpgradeStorage={location=>setState(s=>upgradeStorage(s,location))} onWithdraw={(id,n)=>setState(s=>withdrawFromBank(s,id,n))} onBankSell={(id,quantity)=>setState(s=>sellBankItem(s,id,quantity))} onBankGoldTransfer={(direction,amount)=>setState(s=>direction==='deposit'?depositGoldToBank(s,amount):withdrawGoldFromBank(s,amount))} onOverflow={()=>setState(claimOverflowToBank)} onToggleFavorite={id=>setState(s=>toggleInventoryFavorite(s,id))} onToggleLock={id=>setState(s=>toggleInventoryLock(s,id))} onAcknowledgeItem={id=>setState(s=>acknowledgeInventoryItem(s,id))} onAcknowledgeAll={()=>setState(acknowledgeAllInventoryItems)} onBulkAction={(kind,location,ids)=>setState(s=>kind==='transfer'?bulkTransferSelected(s,ids,location):kind==='sell'?bulkSellSelected(s,ids):bulkSalvageSelected(s,ids))} onBulkPreference={(kind,enabled,ids)=>setState(s=>applyBulkInventoryProtection(s,ids,kind,enabled))} onNavigateInspect={()=>{}}/>;
}
