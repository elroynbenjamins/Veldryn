/** Shared protected identity layout for the 340 x 205 Luxe showcase.
 * The pet-free composition is centered, with extra name width; the optional
 * ordinary pet keeps its existing side slot. Decorative effects stay outside
 * the identity group. No ownership or animation state is inferred here. */
export const LUXE_CENTERED_IDENTITY={
 plate:{x:40,y:69,w:260,h:72},
 portrait:{x:46,y:76,w:54,h:54},
 identity:{x:106,y:74,w:186,h:45},
 badges:{x:106,y:119,w:186,h:21},
 guild:{x:40,y:143,w:260,h:16},
} as const;
type Rect={x:number;y:number;w:number;h:number};
type IdentityBoxes={plate:Rect;portrait:Rect;identity:Rect;badges:Rect;guild:Rect};
export function luxeIdentityBoxes(sideLayout:IdentityBoxes,hasOrdinaryPet:boolean):IdentityBoxes{
 return hasOrdinaryPet?sideLayout:LUXE_CENTERED_IDENTITY;
}

/** Separate power plaque, above the identity plate and clear of all four new frame apertures. */
export const LUXE_COMBAT_POWER_BOX={x:100,y:51,w:140,h:17} as const;
