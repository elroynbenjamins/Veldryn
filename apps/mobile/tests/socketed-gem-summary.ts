import {MOBILE_GEM_FAMILIES_V1} from '../src/content/gems-v1';
import {GEM_FAMILIES_V2} from '../src/content/gems-v2';
import {socketedGemRange,socketedGemSummary} from '../src/core/socketed-gem-summary';
import {socketGemBonus,socketGemBonusRange,socketGemTitle} from '../src/i18n/socketed-gem-text';

function equal(actual:unknown,expected:unknown,message:string){
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw new Error(message+': '+JSON.stringify(actual));
}
equal(socketedGemSummary('gem:stat2_might:g1',100),{name:'Might Gem',grade:1,bonuses:[{value:'+1%',label:'Attack'}]},'Might G1');
equal(socketedGemSummary('gem:stat2_might:g1',120).bonuses[0].value,'+1.2%','The installed roll must scale the bonus');
equal(socketedGemSummary('gem:stat2_ferocity:g1',100).bonuses,[{value:'+0.18%',label:'Crit Rate'},{value:'+1.1%',label:'Crit damage'}],'Merged gems show both stats');
const predator=socketedGemSummary('gem:effect2_predator:g2',80);
equal([predator.name,predator.grade,predator.bonuses],['Predator Gem',2,[{value:'0.6%',label:'Effect strength'}]],'Effect gem');
equal(predator.resonanceTiers?.map(row=>row.rank),[2,3],'Effect gems also explain both resonance steps');
equal(socketedGemSummary('gem:stat_might:g3',110),{name:'Might Gem',grade:3,bonuses:[{value:'+2.2%',label:'Attack'}]},'Earlier graded gem');
equal(socketedGemSummary('EMBER_SHARD').grade,undefined,'Older shards have no grade');
equal(socketedGemRange('gem:stat2_might:g2').bonuses,[{value:'+1.2–1.8%',label:'Attack'}],'Unsocketed gems show the possible roll');
equal(socketGemTitle('en','gem:stat2_might:g2'),'Might Gem - G2','Title');
equal(socketGemBonus('en','gem:stat2_might:g2',110),'+1.65% Attack','Installed bonus text');
equal(socketGemBonus('de','gem:stat2_might:g2',100),'+1.5% Angriff','Bonus labels are localized');
equal(socketGemBonusRange('en','gem:effect2_predator:g2'),'0.6–0.9% Effect strength','Effect range text');
for(const family of [...MOBILE_GEM_FAMILIES_V1,...GEM_FAMILIES_V2]){
 const summary=socketedGemSummary('gem:'+family.familyId+':g5',95);
 if(summary.grade!==5||!summary.bonuses.length||summary.bonuses.some(row=>!row.label||!/^\+?\d+(\.\d+)?%$/.test(row.value)||/^\+?0%$/.test(row.value)))
  throw new Error('Incomplete socket summary for '+family.familyId+': '+JSON.stringify(summary));
}
console.log('PASS socketed gem summary shows name, grade and rolled bonus');
