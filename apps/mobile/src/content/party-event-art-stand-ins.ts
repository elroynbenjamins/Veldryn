import {PARTY_EVENT_PIECES,partyEventPieceById} from './party-event-equipment';

/** Stand-in art for Party Event gear until its own icons are painted.
 *
 * Every Party Event item borrows the icon of an existing piece of the same tier and slot (a
 * weapon borrows its class's crafted weapon of that tier). The lookup only applies while an item
 * has no art of its own: once `<ITEM_ID>.webp` is added to assets/equipment-v2/icons and the
 * runtime registry is regenerated, the real icon wins and the matching entry here is dead.
 * docs/art/party-event-art-brief.md lists every file that still needs painting.
 */
const SET_DONORS:Readonly<Record<string,Readonly<Record<string,string>>>>={
 wayfarers_pact:{boots:'QUICKSTEP',gloves:'QUICKSTEP',cape:'QUICKSTEP'},
 moonfang_pursuit:{boots:'VIGILHIDE',gloves:'VIGILHIDE',cape:'BLACKSCRIPT'},
 runebound_vigil:{boots:'ROOTSHIELD',gloves:'STORMTHREAD',cape:'ROOTSHIELD'},
 echoheart_vestment:{boots:'STORMTHREAD',gloves:'BRIGHTWEAVE',cape:'BRIGHTWEAVE'},
 smugglers_guile:{ring:'ECHOHIDE',amulet:'HORIZON'},
 predators_mark:{ring:'BLOODSTEEL',amulet:'BLOODSTEEL'},
 wardens_seal:{ring:'ROOTSHIELD',amulet:'BREAKERFORGE'},
 curators_oath:{ring:'HORIZON',amulet:'BRIGHTWEAVE'},
};
/** The existing item whose icon a Party Event item shows for now; undefined for any other id. */
export function partyEventStandInItemId(itemId:string):string|undefined{
 const piece=partyEventPieceById(itemId);
 if(!piece)return undefined;
 if(piece.kind==='weapon')return 'EQ2_WEAPON_T'+piece.tier+'_'+piece.classId;
 const donor=SET_DONORS[piece.setKey!]?.[piece.slot];
 return donor?'EQ2_LAUNCH_T'+piece.tier+'_'+donor+'_'+piece.slot.toUpperCase():undefined;
}
export const PARTY_EVENT_STAND_IN_ITEM_IDS:Readonly<Record<string,string>>=Object.fromEntries(
 PARTY_EVENT_PIECES.flatMap(piece=>{const donor=partyEventStandInItemId(piece.id);return donor?[[piece.id,donor]]:[];}));
