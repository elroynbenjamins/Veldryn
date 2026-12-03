/** Disabled save-backed rare training policy, pinned to authored catalogue.
 * Only these exact 15 training nodes; no live loot grant or item registration.
 * Reference cycle is deliberately pre-tool. Speed remains valuable.
 */
export const TRAINING_RARE_CATALOGUE_BLOB='7d908505fc6789f0dde46ba93741a369cfc272cb' as const;
export const TRAINING_RARE_POLICY='eq2-training-rare-v1' as const;
export const TRAINING_RARE_SOURCES=Object.freeze([
 Object.freeze({"nodeId":"EQ2_GATHER_NODE_MOSS_FIBER","draftItemId":"MOSS_FIBER","skill":"herbalism","tier":1,"baseSeconds":40,"referenceSeconds":40,"rareItemId":"EQ2_GATHER_DAWNBLOSSOM","baseChanceBps":150}),
 Object.freeze({"nodeId":"EQ2_THORN_FIBRE_PATCH","draftItemId":"EQ2_THORN_FIBRE","skill":"herbalism","tier":2,"baseSeconds":60,"referenceSeconds":60,"rareItemId":"EQ2_GATHER_OATHPETAL","baseChanceBps":150}),
 Object.freeze({"nodeId":"EQ2_DUNE_FIBRE_PATCH","draftItemId":"EQ2_DUNE_FIBRE","skill":"herbalism","tier":3,"baseSeconds":85,"referenceSeconds":85,"rareItemId":"EQ2_GATHER_EMBERBLOOM","baseChanceBps":150}),
 Object.freeze({"nodeId":"EQ2_SOUL_FIBRE_PATCH","draftItemId":"EQ2_SOUL_FIBRE","skill":"herbalism","tier":4,"baseSeconds":110,"referenceSeconds":110,"rareItemId":"EQ2_GATHER_MIRAGE_ORCHID","baseChanceBps":150}),
 Object.freeze({"nodeId":"EQ2_T5_FROSTFLAX_PATCH","draftItemId":"EQ2_T5_FROSTFLAX","skill":"herbalism","tier":5,"baseSeconds":135,"referenceSeconds":135,"rareItemId":"EQ2_GATHER_MOONPETAL","baseChanceBps":150}),
 Object.freeze({"nodeId":"EQ2_GATHER_NODE_GATHER_FROST_SALT","draftItemId":"EQ2_GATHER_FROST_SALT","skill":"mining","tier":5,"baseSeconds":145,"referenceSeconds":145,"rareItemId":"EQ2_GATHER_GLACIAL_SAPPHIRE","baseChanceBps":150}),
 Object.freeze({"nodeId":"SUNSTONE_OUTCROP","draftItemId":"SUNSTONE_ORE","skill":"mining","tier":3,"baseSeconds":72,"referenceSeconds":80,"rareItemId":"EQ2_GATHER_MIRAGE_TOPAZ","baseChanceBps":150}),
 Object.freeze({"nodeId":"EQ2_GLASSBOUND_DUST_SEAM","draftItemId":"EQ2_GLASSBOUND_DUST","skill":"mining","tier":4,"baseSeconds":120,"referenceSeconds":120,"rareItemId":"EQ2_GATHER_SOLAR_DIAMOND","baseChanceBps":150}),
 Object.freeze({"nodeId":"GREENFIELDS_COPPER_OUTCROP","draftItemId":"COPPER_ORE","skill":"mining","tier":1,"baseSeconds":15,"referenceSeconds":35,"rareItemId":"EQ2_GATHER_DAWN_OPAL","baseChanceBps":150}),
 Object.freeze({"nodeId":"ASTER_IRON_VEIN","draftItemId":"ASTER_IRON_ORE","skill":"mining","tier":2,"baseSeconds":24,"referenceSeconds":55,"rareItemId":"EQ2_GATHER_OATH_RUBY","baseChanceBps":150}),
 Object.freeze({"nodeId":"FROSTIRON_VEIN","draftItemId":"FROSTIRON","skill":"mining","tier":5,"baseSeconds":93,"referenceSeconds":130,"rareItemId":"EQ2_GATHER_GLACIAL_SAPPHIRE","baseChanceBps":150}),
 Object.freeze({"nodeId":"GREENWOOD_TREE","draftItemId":"GREENWOOD_LOG","skill":"woodcutting","tier":1,"baseSeconds":14,"referenceSeconds":35,"rareItemId":"EQ2_GATHER_DAWN_HEARTWOOD","baseChanceBps":150}),
 Object.freeze({"nodeId":"IRONWOOD_TREE","draftItemId":"IRONWOOD_LOG","skill":"woodcutting","tier":2,"baseSeconds":24,"referenceSeconds":55,"rareItemId":"EQ2_GATHER_OATH_HEARTWOOD","baseChanceBps":150}),
 Object.freeze({"nodeId":"DUNEWOOD_TREE","draftItemId":"DUNEWOOD","skill":"woodcutting","tier":3,"baseSeconds":69,"referenceSeconds":80,"rareItemId":"EQ2_GATHER_EMBER_HEARTWOOD","baseChanceBps":150}),
 Object.freeze({"nodeId":"WHITEPINE_TREE","draftItemId":"WHITEPINE_LOG","skill":"woodcutting","tier":5,"baseSeconds":90,"referenceSeconds":130,"rareItemId":"EQ2_GATHER_WINTER_HEARTWOOD","baseChanceBps":150}),
]);
export type TrainingRareTerms=Readonly<{policy:typeof TRAINING_RARE_POLICY;nodeId:string;itemId:string;chanceBps:number;toolRareBps:number}>;
export function freezeTrainingRareTerms(source:{nodeId:string;draftItemId:string;skill:string;seconds:number},toolRareBps:number):TrainingRareTerms{
 const r=TRAINING_RARE_SOURCES.find(x=>x.nodeId===source.nodeId);
 if(!r||r.draftItemId!==source.draftItemId||r.skill!==source.skill||r.baseSeconds!==source.seconds||!Number.isSafeInteger(toolRareBps)||toolRareBps<0||toolRareBps>2000)throw Error('eq2_training_rare_source_mismatch');
 return Object.freeze({policy:TRAINING_RARE_POLICY,nodeId:r.nodeId,itemId:r.rareItemId,chanceBps:Math.min(10000,Math.round(r.baseChanceBps*r.baseSeconds/r.referenceSeconds*(1+toolRareBps/10000))),toolRareBps});
}
