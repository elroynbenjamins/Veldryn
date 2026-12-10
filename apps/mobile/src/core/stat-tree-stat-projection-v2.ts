/** Shared stat projection for a server-confirmed allocation. This is an
 * explicit calculation argument, never a field read from a client save.
 * The caller must validate the authoritative build revision and active slot.
 * Damage-channel/retaliation effects are kept separate for combat engines. */
export type ConfirmedTreeEffectsV2=Readonly<Record<string,number>>;
const keys=['attackFlat','defenseFlat','defenseBps','maxHpFlat','maxHpBps','healingPowerFlat','accuracyFlat','evasionFlat','hasteBps','critChanceBps','critDamageBps','wardBps','shieldStrengthBps','healingPowerBps','penetrationBps','damageReductionBps','retaliationBps','physicalDamageBps','fireDamageBps','iceDamageBps','shadowDamageBps','arcaneDamageBps','natureDamageBps','fireResistanceBps','iceResistanceBps','shadowResistanceBps','arcaneResistanceBps','natureResistanceBps'] as const;
type Key=typeof keys[number];
const known=new Set<string>(keys);
const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));
export function projectConfirmedTreeEffectsV2(effects?:ConfirmedTreeEffectsV2){
 if(effects!==undefined&&(!effects||typeof effects!=='object'||Array.isArray(effects)||Object.entries(effects).some(([k,v])=>!known.has(k)||!Number.isSafeInteger(v)||Math.abs(v)>10000)))throw Error('invalid_confirmed_tree_effects');
 const get=(k:Key)=>effects?.[k]??0,bps=(k:Key)=>get(k)/10000;
 // Match the existing simplified choice policy's conversion for evasion rating.
 const nominalSpeed=bps('hasteBps')+get('evasionFlat')/1400;
 const abilityPower=bps('healingPowerBps')+bps('shieldStrengthBps');
 return {attack:get('attackFlat'),defense:get('defenseFlat'),defenseMultiplier:1+bps('defenseBps'),hp:get('maxHpFlat'),hpMultiplier:1+bps('maxHpBps'),
  healingFlat:get('healingPowerFlat'),accuracy:get('accuracyFlat')/1400,nominalSpeed,abilityPower,
  critChance:bps('critChanceBps'),critDamage:bps('critDamageBps'),ward:bps('wardBps'),penetration:bps('penetrationBps'),
  damageReduction:bps('damageReductionBps'),retaliation:bps('retaliationBps'),
  elementalDamage:{physical:bps('physicalDamageBps'),fire:bps('fireDamageBps'),ice:bps('iceDamageBps'),shadow:bps('shadowDamageBps'),arcane:bps('arcaneDamageBps'),nature:bps('natureDamageBps')},
  elementalResistance:{fire:bps('fireResistanceBps'),ice:bps('iceResistanceBps'),shadow:bps('shadowResistanceBps'),arcane:bps('arcaneResistanceBps'),nature:bps('natureResistanceBps')}};
}
/** Provisional compatibility: only the incremental tree Speed is projected
 * against existing haste. Existing unallocated characters are unchanged.
 * Above 20% nominal speed, gains diminish by half; effective gain capped 50%. */
export function treeSpeedDeltaV2(existing:number,increment:number){
 if(!Number.isFinite(existing)||!Number.isFinite(increment))throw Error('invalid_tree_speed');
 const f=(v:number)=>clamp(Math.min(v,.2)+Math.max(0,v-.2)*.5,0,.5);
 return f(Math.max(0,existing+increment))-f(Math.max(0,existing));
}

/** Display-only metadata from the authenticated gameplay response. It never
 * becomes part of the save or a source of server combat effects. */
export type ConfirmedTreeDisplayV2={accountId:string;characterId:string;gameRevision:number;buildRevision:number;effects:ConfirmedTreeEffectsV2};
export function confirmedTreeDisplayEffectsV2(projection:unknown,scope:{accountId:string|undefined;characterId:string|undefined;gameRevision:number|undefined}):ConfirmedTreeEffectsV2|undefined{
 if(!projection||typeof projection!=='object'||Array.isArray(projection)||!scope.accountId||!scope.characterId)return undefined;
 const p=projection as Partial<ConfirmedTreeDisplayV2>;
 if(p.accountId!==scope.accountId||p.characterId!==scope.characterId||p.gameRevision!==scope.gameRevision||!Number.isSafeInteger(p.gameRevision)||p.gameRevision!<1||!Number.isSafeInteger(p.buildRevision)||p.buildRevision!<1||!p.effects)return undefined;
 try{projectConfirmedTreeEffectsV2(p.effects);return Object.freeze({...p.effects});}catch{return undefined;}
}

/** A new solo hunt freezes only the tree allocation. Equipment, meals, food,
 * mastery and normal progression retain their existing settlement behavior. */
export type SoloHuntTreeContextV2={activeFromMs:number;projection:ConfirmedTreeDisplayV2};
export type SoloHuntTreeSnapshotV2={accountId:string;characterId:string;buildRevision:number;effects:ConfirmedTreeEffectsV2};
export function freezeSoloHuntTreeV2(state:import('./types').GameState,nowMs:number,context?:SoloHuntTreeContextV2):SoloHuntTreeSnapshotV2|undefined{
 if(!context||!Number.isSafeInteger(context.activeFromMs)||context.activeFromMs<=0||!Number.isSafeInteger(nowMs)||nowMs<context.activeFromMs||!state.character)return undefined;
 const {projection:p}=context;
 const effects=confirmedTreeDisplayEffectsV2(p,{accountId:state.account.longTermAccountScopeId,characterId:state.character.id,gameRevision:p.gameRevision});
 if(!effects)throw Error('invalid_solo_tree_scope');
 if(Object.values(effects).every(value=>value===0))return undefined;
 return {accountId:p.accountId,characterId:p.characterId,buildRevision:p.buildRevision,effects};
}
export function soloHuntTreeEffectsV2(state:import('./types').GameState):ConfirmedTreeEffectsV2|undefined{
 const p=state.activity?.kind==='combat'?state.activity.soloHuntTreeV2:undefined;
 if(!p)return undefined;
 if(!state.character||p.accountId!==state.account.longTermAccountScopeId||p.characterId!==state.character.id||!Number.isSafeInteger(p.buildRevision)||p.buildRevision<1||!p.effects)throw Error('invalid_solo_tree_scope');
 projectConfirmedTreeEffectsV2(p.effects);
 return p.effects;
}
