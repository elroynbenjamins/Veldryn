/** Portrait-first party formations, fixed by the ordered encounter roster.
 * Never reorder by health, focus, buffs, identity changes or death.
 */
import type {ReplayActorAnchorV2} from './replay-cue-visuals-v2';
export const PARTY_CARD_HEIGHT_V2=104;
export const PARTY_ROW_GAP_V2=8;
export const PARTY_ARENA_GAP_V2=48;
const EDGE=8;
export function partyVisualStageHeightV2(players:number,enemies:number):number{
 const rows=(n:number)=>n>2?2:1;
 return EDGE*2+(rows(players)+rows(enemies))*PARTY_CARD_HEIGHT_V2+
  (rows(players)+rows(enemies)-2)*PARTY_ROW_GAP_V2+PARTY_ARENA_GAP_V2;
}
export function partyVisualCardWidthV2(stageWidth:number,wideEnemy=false):number{
 return Math.max(0,Math.min(wideEnemy?280:168,Math.floor(stageWidth*(wideEnemy?.90:.46))));
}
export function partyVisualAnchorsV2(players:readonly string[],enemies:readonly string[]):readonly ReplayActorAnchorV2[]|null{
 if(!Array.isArray(players)||!Array.isArray(enemies)||players.length<1||players.length>4||enemies.length<1||enemies.length>4)return null;
 const ids=[...players,...enemies];
 if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return null;
 const height=partyVisualStageHeightV2(players.length,enemies.length);
 const stride=PARTY_CARD_HEIGHT_V2+PARTY_ROW_GAP_V2;
 const enemyRows=enemies.length>2?2:1;
 const allyStart=EDGE+enemyRows*PARTY_CARD_HEIGHT_V2+(enemyRows-1)*PARTY_ROW_GAP_V2+PARTY_ARENA_GAP_V2;
 const side=(rows:readonly string[],enemy:boolean)=>rows.map((id,i)=>{
  // 3 = pair nearest center, single rear. 4 = pair + pair.
  const row=Math.floor(i/2),count=Math.min(2,rows.length-row*2);
  const x=count===1?.5:i%2===0?.25:.75;
  const visualRow=enemy?enemyRows-1-row:row;
  const y=((enemy?EDGE:allyStart)+visualRow*stride+PARTY_CARD_HEIGHT_V2/2)/height;
  return {id,x,y};
 });
 return [...side(players,false),...side(enemies,true)];
}

/** Card artwork dimensions and effect endpoints share one geometry contract. */
export function partyVisualPortraitSizeV2(cardWidth:number):number{
 return Math.max(34,Math.min(48,cardWidth*.38));
}
export function partyVisualPortraitPointV2(anchor:ReplayActorAnchorV2,stageWidth:number,stageHeight:number,cardWidth:number){
 const size=partyVisualPortraitSizeV2(cardWidth);
 // Card border 2 + horizontal padding 5 + portrait frame center.
 // Header center is 2 + 4 + 52/2 from the card top.
 return {x:anchor.x*stageWidth-cardWidth/2+7+(size+4)/2,y:anchor.y*stageHeight-PARTY_CARD_HEIGHT_V2/2+32};
}

/** Accept only the canonical fixed formation, not arbitrary supplied
 * coordinates. Avoid clipping/overlap and reject duplicate/stale actor IDs. */
export function validatePartyVisualAnchorsV2(raw:readonly ReplayActorAnchorV2[]|undefined,actorIds:readonly string[]):readonly ReplayActorAnchorV2[]|null{
 if(!Array.isArray(raw)||!Array.isArray(actorIds)||raw.length!==actorIds.length||raw.length<2||raw.length>8||new Set(actorIds).size!==actorIds.length)return null;
 const ids=new Set(actorIds),seen=new Set<string>(),players:string[]=[],enemies:string[]=[];
 for(const a of raw){
  if(!a||!ids.has(a.id)||seen.has(a.id)||!Number.isFinite(a.x)||!Number.isFinite(a.y)||a.y===.5)return null;
  seen.add(a.id);(a.y<.5?enemies:players).push(a.id);
 }
 const expected=partyVisualAnchorsV2(players,enemies);
 if(!expected)return null;
 const positions=new Map(expected.map(a=>[a.id,a]));
 return raw.every(a=>{const p=positions.get(a.id);return !!p&&p.x===a.x&&p.y===a.y;})?expected:null;
}
