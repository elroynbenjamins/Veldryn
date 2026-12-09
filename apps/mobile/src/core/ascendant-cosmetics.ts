
export const CELESTIAL_IDS={
 background:'ascendant-celestial-astral-sanctum',
 border:'ascendant-celestial-crown-of-the-cosmos',
 showcase:'ascendant-celestial-alignment',
 badge:'ascendant_sovereign_of_stars',
} as const;

export const CELESTIAL_COLLECTION={
 id:'ascendant-celestial-sovereign',
 name:'Celestial Sovereign',
 backgroundName:'Astral Sanctum',
 borderName:'Crown of the Cosmos',
 showcaseName:'Celestial Alignment',
 badgeName:'Sovereign of the Stars',
} as const;

export function isCelestialBackground(id:string){return id===CELESTIAL_IDS.background;}
export function isCelestialBorder(id:string){return id===CELESTIAL_IDS.border;}
