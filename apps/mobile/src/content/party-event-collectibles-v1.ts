import type {CollectibleDefinition,CollectibleTarget} from './collectibles';

/**
 * Permanent Party Sigil Shop collectibles. Ownership is granted only by the authoritative shop
 * (it writes the ids into the account); this catalog supplies names, collection metadata and bonuses.
 *
 * The bonus sizes copy the Dungeon Marks shop exactly: 50 bps owned, 200 bps active for a frame
 * or scene, 300 bps active for a pet. Only the targets are chosen here.
 *
 * The art is a stand-in for now: see src/theme/party-event-cosmetic-art.ts.
 */
const reward=(id:string,kind:'pet'|'background'|'border',name:string,target:CollectibleTarget,story:string,activeBps:200|300):CollectibleDefinition=>({
 id,kind,name,bonusFamilyId:id,target,ownedBps:50,activeBps,
 rarity:'Epic',collectionGroup:'profile',region:story,source:'Party Sigil Shop · '+story,
 nativeSize:kind==='pet'?64:undefined,
 description:'A permanent '+story+' Party Sigil collectible.',
});

const CARAVAN='The Broken Caravan',NIGHTFALL='The Nightfall Hunt';

export const PARTY_EVENT_COLLECTIBLES_V1:readonly CollectibleDefinition[] = [
 reward('party:broken-caravan:lantern-frame','border','Caravan Lantern Frame','gold',CARAVAN,200),
 reward('party:broken-caravan:road','background','Broken Caravan Road','materialPreservation',CARAVAN,200),
 reward('PARTY_PET_CARAVAN_001','pet','Lantern Pack Mule','gatheringYield',CARAVAN,300),
 reward('party:nightfall-hunt:moonfang-frame','border','Moonfang Frame','attack',NIGHTFALL,200),
 reward('party:nightfall-hunt:hunting-grounds','background','Nightfall Hunting Grounds','characterXp',NIGHTFALL,200),
 reward('PARTY_PET_NIGHTFALL_001','pet','Moonfang Pup','dropChance',NIGHTFALL,300),
] as const;

/** Display policy only. While false, a Party Sigil collectible appears in the journal and wardrobe
 * only once the account owns it, so the catalogue does not advertise a shop players cannot open
 * yet. Set to true when the Sigil shop screen ships; ownership stays server-granted either way. */
export const PARTY_SIGIL_COLLECTIBLES_DISCOVERABLE:boolean=false;

const PARTY_EVENT_COLLECTIBLE_IDS=new Set(PARTY_EVENT_COLLECTIBLES_V1.map(row=>row.id));
export function isPartyEventCollectibleId(id:string){return PARTY_EVENT_COLLECTIBLE_IDS.has(id);}
export function partyEventCollectible(kind:string,id:string){return PARTY_EVENT_COLLECTIBLES_V1.find(row=>row.kind===kind&&row.id===id);}
