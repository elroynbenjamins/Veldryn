import type {CollectibleDefinition,CollectibleTarget} from './collectibles';

/**
 * Permanent World Sigil Shop collections, one themed set of four per World
 * Boss. Ownership is granted by the authoritative shop
 * (backend world-boss-sigil-shop-v108.ts owns ids, names and prices); this
 * catalogue supplies the collection metadata and bonuses the client applies.
 * The ids are the shop item ids, so a purchase grants exactly the id it sold.
 */
export type WorldSigilCollectibleBoss='hollowroot'|'sunscar'|'frostmarch';
const REGION:Readonly<Record<WorldSigilCollectibleBoss,string>>={hollowroot:'Hollowroot',sunscar:'Sunscar',frostmarch:'Frostmarch'};
export const WORLD_SIGIL_SHOP_SOURCE='World Sigil Shop';
const reward=(boss:WorldSigilCollectibleBoss,kind:'pet'|'background'|'border',name:string,target:CollectibleTarget,description:string):CollectibleDefinition=>{
 const id='WBS_'+boss.toUpperCase()+'_'+kind.toUpperCase();
 return {id,kind,name,bonusFamilyId:id,target,ownedBps:50,activeBps:kind==='pet'?300:200,
  rarity:'Epic',collectionGroup:'profile',region:REGION[boss],source:WORLD_SIGIL_SHOP_SOURCE+' · '+REGION[boss],
  nativeSize:kind==='pet'?64:undefined,description};
};

export const WORLD_SIGIL_SHOP_COLLECTIBLES_V1:readonly CollectibleDefinition[]=[
 reward('hollowroot','border','Living Roots Border','herbalismSpeed','Living roots and drifting amber sparks.'),
 reward('hollowroot','background','Heartwood Sanctuary','gatheringYield','An ancient, overgrown grove lit in amber.'),
 reward('hollowroot','pet','Heartwood Sprout','hp','A miniature forest guardian.'),
 reward('sunscar','border','Bronze and Ember Border','craftingSpeed','Bronze plates and sunfire embers.'),
 reward('sunscar','background','Scorched Dominion','gold','Sunscar dunes beneath a blazing sky.'),
 reward('sunscar','pet','Sunscale Hatchling','attack','A small armoured desert wyrmling.'),
 reward('frostmarch','border','Ice Rune Border','fishingSpeed','Glacial runes and drifting frost.'),
 reward('frostmarch','background','Frozen Citadel','actionSpeed','A silent, snow-covered glacial stronghold.'),
 reward('frostmarch','pet','Rimebound Wisp','defense','A floating ice sentinel.'),
];

/**
 * Chat emotes are cosmetic only and carry no bonus. `id` is the shop item; `emoteId` is the chat emote it unlocks
 * (the same pairs as WORLD_SIGIL_EMOTE_IDS_V108 on the server), listed in chat-pilot/data/emotes.json.
 */
export const WORLD_SIGIL_SHOP_EMOTES_V1=[
 {id:'WBS_HOLLOWROOT_EMOTE',emoteId:'emote_rooted',name:'Rooted',rarity:'Epic',region:'Hollowroot'},
 {id:'WBS_SUNSCAR_EMOTE',emoteId:'emote_sunforged_flex',name:'Sunforged Flex',rarity:'Epic',region:'Sunscar'},
 {id:'WBS_FROSTMARCH_EMOTE',emoteId:'emote_frozen_tears',name:'Frozen Tears',rarity:'Epic',region:'Frostmarch'},
] as const;
export const worldSigilShopEmoteId=(itemId:string):string|undefined=>WORLD_SIGIL_SHOP_EMOTES_V1.find(row=>row.id===itemId)?.emoteId;

export const WORLD_SIGIL_SHOP_COLLECTIBLE_IDS:readonly string[]=[
 ...WORLD_SIGIL_SHOP_EMOTES_V1.map(row=>row.id),...WORLD_SIGIL_SHOP_COLLECTIBLES_V1.map(row=>row.id)];
export function isWorldSigilShopCollectibleId(id:string|undefined|null){return !!id&&WORLD_SIGIL_SHOP_COLLECTIBLE_IDS.includes(id);}

/**
 * Collectibles whose artwork has not been delivered. Empty: borders, backgrounds, pets and the three emotes
 * (assets/world-bosses/emotes, brief in docs/roadmap/world-boss-emote-brief-codex-v112.md) were all delivered by 2026-12-22.
 * A future collectible without art goes here and renders with its surface's ordinary placeholder.
 */
export const WORLD_SIGIL_SHOP_ART_PENDING:readonly {id:string;kind:'emote'|'border'|'background'|'pet';spec:string}[]=[];
const artPending=new Set(WORLD_SIGIL_SHOP_ART_PENDING.map(row=>row.id));
export function worldSigilShopArtPending(id:string){return artPending.has(id);}
