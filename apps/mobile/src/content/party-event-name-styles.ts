import type {GameState} from '../core/types';
import type {PlayerNameAnimation} from '../core/player-name-style';

/**
 * Name styles sold in the Party Sigil Shop. The server owns both halves: a purchase writes the
 * style id into account.unlockedNameStyleIds, and applying one goes through the server function
 * `party_sigil_name_style_apply_v1`. This file is the catalogue only (names and colours for
 * display); it has no picker and applies nothing.
 *
 * Ids, colours and animation mirror PARTY_SIGIL_SHOP_CATALOG_V1 in
 * backend/src/server/party/party-sigil-shop-v1.ts and must stay in step with it.
 */
export interface PartyEventNameStyle{
 id:string;
 name:string;
 mode:'solid'|'gradient';
 /** One colour for a solid style, the gradient stops in order otherwise. */
 colors:readonly string[];
 animation:PlayerNameAnimation;
}

export const PARTY_EVENT_NAME_STYLES:readonly PartyEventNameStyle[]=[
 {id:'party:name:lantern_gold',name:'Lantern Gold',mode:'solid',colors:['#FFB347'],animation:'none'},
 {id:'party:name:moonfang_silver',name:'Moonfang Silver',mode:'solid',colors:['#B9C7E6'],animation:'none'},
 {id:'party:name:ward_teal',name:'Wardlight Teal',mode:'solid',colors:['#3FD6C4'],animation:'none'},
 {id:'party:name:reliquary_violet',name:'Reliquary Violet',mode:'solid',colors:['#B07CFF'],animation:'none'},
 {id:'party:name:finale_radiance',name:'Finale Radiance',mode:'gradient',colors:['#FFB347','#FF6F91','#B07CFF'],animation:'flow'},
];

export function partyEventNameStyle(id:string):PartyEventNameStyle|undefined{
 return PARTY_EVENT_NAME_STYLES.find(style=>style.id===id);
}

/** The Party Sigil name styles this account owns, in catalogue order. */
export function ownedPartyNameStyles(state:GameState):PartyEventNameStyle[]{
 const owned=new Set(state.account.unlockedNameStyleIds??[]);
 return PARTY_EVENT_NAME_STYLES.filter(style=>owned.has(style.id));
}
