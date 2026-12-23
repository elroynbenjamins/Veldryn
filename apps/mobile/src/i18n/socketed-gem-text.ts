import {socketedGemRange,socketedGemSummary,type SocketedGemSummary} from '../core/socketed-gem-summary';
import {localizeGameplay} from './gameplay';
import {itemDetailContent} from './item-details';
import type {Language} from './languages';
import {profileText} from './profile';
import {localizedItemName} from './starter-item-names';

/** "Might Gem - G1". Older shards and sigils have no grade and keep their item name. */
export function socketGemTitle(language:Language,gemId:string):string{
 const gem=socketedGemSummary(gemId);
 return gem.grade?localizeGameplay(language,gem.name)+' - G'+gem.grade:localizedItemName(language,gemId);
}
function bonusText(language:Language,gem:SocketedGemSummary):string{
 if(gem.detail)return itemDetailContent(language,gem.detail,value=>localizeGameplay(language,value));
 return gem.bonuses.map(row=>{
  const translated=profileText(language,row.label);
  return row.value+' '+(translated===row.label?localizeGameplay(language,row.label):translated);
 }).join(' · ');
}
/** The bonus an installed gem actually rolled. */
export function socketGemBonus(language:Language,gemId:string,rollPercent?:number):string{
 return bonusText(language,socketedGemSummary(gemId,rollPercent));
}
/** The possible bonus of a gem that has not been socketed yet. */
export function socketGemBonusRange(language:Language,gemId:string):string{
 return bonusText(language,socketedGemRange(gemId));
}
