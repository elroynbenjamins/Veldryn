import {
  partyEventRewardBundle,partyEventRewardEligibility,partyEventRewardOffers,
  PARTY_EVENT_CACHE_CHOICES,
} from '../weekly-party-rewards-v2';
function assert(cond:unknown,label:string):asserts cond{
  if(!cond)throw new Error('party_event_rewards_v2: '+label);
}
function rejects(fn:()=>unknown,code:string) {
  try{fn();throw new Error('unexpected_success');}
  catch(err){assert(String(err).includes(code),'expected '+code+' got '+String(err));}
}
assert(partyEventRewardEligibility(0)==='none','zero effort does not receive rewards');
assert(partyEventRewardEligibility(4)==='none','below participation floor');
assert(partyEventRewardEligibility(5)==='participation','minimum participation');
assert(partyEventRewardEligibility(14)==='participation','not a full chest yet');
assert(partyEventRewardEligibility(15)==='full','full chest starts at 15 EP');
assert(partyEventRewardEligibility(60)==='full','maximum EP is valid');
assert(partyEventRewardOffers({difficulty:'standard',performanceBand:2,personalPoints:0}).length===0,
  'inactive members get nothing');
const casual=partyEventRewardOffers({difficulty:'standard',performanceBand:2,personalPoints:5});
assert(casual.length===1&&casual[0]?.kind==='participation'
  &&casual[0]?.gold>0&&casual[0]?.partyRenown===0,'minimal participation gets consolation only');
for(const difficulty of ['standard','veteran','heroic'] as const) {
  let lastGold=0;
  for(let band=1;band<=6;band++){
    const offers=partyEventRewardOffers({difficulty,performanceBand:band,personalPoints:15});
    assert(offers.length===3,'full eligible members choose from exactly three caches');
    assert(offers.every(o=>o.performanceBand===band),'same party performance band for every role');
    assert(offers[0]!.gold>=lastGold,'boss tier increases reward value');
    lastGold=offers[0]!.gold;
    assert(offers.every(o=>o.partyRenown>0),'full chest includes Party Renown');
    assert(offers.every(o=>o.gold>0),'all choices retain Gold baseline');
    assert(offers.find(o=>o.kind==='warrior')!.combatXp>0,'Warrior cache has combat XP');
    assert(offers.find(o=>o.kind==='artisan')!.skillXp>0,'Artisan cache has skilling XP');
    const goldOnly=offers.find(o=>o.kind==='companion')!;
    assert(goldOnly.combatXp===0&&goldOnly.skillXp===0&&goldOnly.gold>offers[0]!.gold*1.45&&goldOnly.gold<offers[0]!.gold*1.55,
      'the third cache is gold only, about half as much again');
    assert(offers.every(o=>o.companionEssence===0&&o.bondstones===0&&Object.keys(o.materials).length===0),
      'a Party Event pays Gold and XP: no Gem Dust, Bondstones or Companion Essence');
    assert(offers.every(o=>o.gold<25000),'rewards cannot explode');
  }
}
assert(PARTY_EVENT_CACHE_CHOICES.join('|')==='warrior|artisan|companion','same stable reward choices');
const low=partyEventRewardBundle({difficulty:'standard',performanceBand:1,personalPoints:15,choice:'warrior'});
const high=partyEventRewardBundle({difficulty:'heroic',performanceBand:1,personalPoints:15,choice:'warrior'});
assert(high.gold>low.gold,'higher difficulty adds controlled benefits');
assert(high.partyRenown===14&&low.partyRenown===10,'difficulty renown fixed');
const comp=partyEventRewardBundle({difficulty:'standard',performanceBand:6,personalPoints:15,choice:'companion'});
assert(comp.gold===5960&&comp.bondstones===0,'the gold-only cache at the top band');
rejects(()=>partyEventRewardBundle({difficulty:'standard',performanceBand:2,personalPoints:14,choice:'warrior'}),
  'party_event_participation_has_no_cache');
rejects(()=>partyEventRewardBundle({difficulty:'standard',performanceBand:2,personalPoints:15}),
  'party_event_reward_choice_required');
rejects(()=>partyEventRewardBundle({difficulty:'standard',performanceBand:0,personalPoints:15,choice:'warrior'}),
  'party_event_invalid_reward_band');
rejects(()=>partyEventRewardEligibility(61),'invalid_party_event_personal_points');
