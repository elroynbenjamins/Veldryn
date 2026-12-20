/** Shared protected identity card for the 340 x 205 Luxe showcase.
 * One composition for all four retained sets: a glass nameplate with the power
 * crest attached to its top edge and the guild tab attached below, so the three
 * pieces always read as one aligned group. The showcase presents the profile alone:
 * one large centered card with a big portrait. The narrower side variants (card on
 * the artwork's quiet side, an ordinary pet on the other) are kept but switched off
 * by LUXE_SHOWCASE_SHOWS_PET. No ownership or animation state is inferred here. */
export type LuxeCardSide='left'|'right'|'center';
type Rect={x:number;y:number;w:number;h:number};
export type LuxeCardBoxes={plate:Rect;power:Rect;portrait:Rect;identity:Rect;rule:Rect;badges:Rect;guild:Rect};
export const LUXE_SHOWCASE_STAGE={width:340,height:205} as const;
/** Product decision: the Luxe showcase is about the profile; the pet is not drawn in it. */
export const LUXE_SHOWCASE_SHOWS_PET=false;
const CARD={sideInset:35,pad:10,
 center:{top:60,height:88,width:264,portrait:66,portraitX:11,textInset:88,textY:10,textH:46,ruleY:59,badgesY:63,badgesH:20,guildH:15},
 side:{top:64,height:80,width:188,portrait:52,portraitX:9,textInset:68,textY:12,textH:40,ruleY:55,badgesY:58,badgesH:18,guildH:16}} as const;
/** The portrait medallion of a card, from its plate. Shared with the card's edge glints. */
export function luxeCardPortrait(plate:Rect):Rect{
 const c=plate.w>=CARD.center.width?CARD.center:CARD.side;
 return {x:plate.x+c.portraitX,y:plate.y+(plate.h-c.portrait)/2,w:c.portrait,h:c.portrait};
}
export function luxeShowcaseCard(side:LuxeCardSide):LuxeCardBoxes{
 const c=side==='center'?CARD.center:CARD.side,w=c.width;
 const x=side==='center'?(LUXE_SHOWCASE_STAGE.width-w)/2:side==='left'?CARD.sideInset:LUXE_SHOWCASE_STAGE.width-CARD.sideInset-w;
 const y=c.top,text=w-c.textInset-CARD.pad,plate={x,y,w,h:c.height};
 return {
  plate,
  // Straddles the plate's top edge and is always centered on the plate.
  power:{x:x+w/2-64,y:y-9,w:128,h:17},
  portrait:luxeCardPortrait(plate),
  identity:{x:x+c.textInset,y:y+c.textY,w:text,h:c.textH},
  rule:{x:x+c.textInset,y:y+c.ruleY,w:text,h:1},
  badges:{x:x+c.textInset,y:y+c.badgesY,w:text,h:c.badgesH},
  guild:{x:x+18,y:y+c.height+1,w:w-36,h:c.guildH},
 };
}
/** The ordinary pet stands on the open side of the artwork, never under the card. */
export function luxeShowcasePetBox(cardSide:'left'|'right'):Rect{
 const box={x:240,y:84,w:56,h:56};
 return cardSide==='left'?box:{...box,x:LUXE_SHOWCASE_STAGE.width-box.x-box.w};
}
export function luxeShowcaseSide(petSide:'left'|'right',hasOrdinaryPet:boolean):LuxeCardSide{
 return LUXE_SHOWCASE_SHOWS_PET&&hasOrdinaryPet?(petSide==='left'?'right':'left'):'center';
}

export const LUXE_CENTERED_IDENTITY=luxeShowcaseCard('center');
type IdentityBoxes={plate:Rect;portrait:Rect;identity:Rect;badges:Rect;guild:Rect};
export function luxeIdentityBoxes(sideLayout:IdentityBoxes,hasOrdinaryPet:boolean):IdentityBoxes{
 return hasOrdinaryPet?sideLayout:LUXE_CENTERED_IDENTITY;
}

/** Power crest of the centered card; clear of all four frame crests. */
export const LUXE_COMBAT_POWER_BOX=LUXE_CENTERED_IDENTITY.power;
