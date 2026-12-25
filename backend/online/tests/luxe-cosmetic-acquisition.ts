import {strict as assert} from 'node:assert';
import {LUXE_ACQUIRABLE_COLLECTION_IDS,LUXE_ACQUISITION_LIVE,isLuxeAcquirableCollection,luxeAcquisitionPreflight} from '../../src/shared/luxe-cosmetic-acquisition';
assert.equal(LUXE_ACQUISITION_LIVE,false);
assert.deepEqual([...LUXE_ACQUIRABLE_COLLECTION_IDS],['ascendant-sakura-enchantment','ascendant-stormforged-sovereign']);
for(const id of LUXE_ACQUIRABLE_COLLECTION_IDS){
 assert(isLuxeAcquirableCollection(id));
 for(const source of ['verified_store_purchase','earned_event_currency']){
  assert.equal(luxeAcquisitionPreflight(id,source,[]),'disabled');
  assert.equal(luxeAcquisitionPreflight(id,source,[id]),'already_owned');
 }
 assert.equal(luxeAcquisitionPreflight(id,'client_save',[]),'unsupported_source');
}
for(const id of ['ascendant-draconic-dominion','ascendant-paradox-eternal','ascendant-celestial-sovereign','ascendant-abyssal-majesty','ascendant-paradox-aeon','PET_001','paradox-eternal',null,{}]){
 assert(!isLuxeAcquirableCollection(id));
 assert.equal(luxeAcquisitionPreflight(id,'earned_event_currency',[]),'unknown_collection');
}
console.log('PASS Luxe future acquisition allowlist and disabled purchase guard');
