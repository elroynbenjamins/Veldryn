/** Read-only observations from the existing compact settlement, not a save
 * schema and not a grant. Only the private server review consumes this.
 * Mixed class/gem shields cannot be credited as native talent absorption. */
/** Plan metadata is optional and emitted only for original authored actions.
 * It survives the ordinary hit projection, not the persisted game state. */
export type CompactHuntNativeActionV2=Readonly<
 {kind:'direct';sourceId:string;offensive:boolean;element?:string;debuff:boolean;spent:number;resourceBefore:number;gemDamageMultiplier:number;criticalMultiplier:number}|
 {kind:'periodic';sourceId:string;effectId:string;tickIndex:number;gemDamageMultiplier:number}
>;
type Base={atMs:number;encounter:number;action:number;hpBefore:number;hpAfter:number;maxHp:number};
export type CompactHuntSettlementObservationV2=Readonly<Base&(
 {kind:'hostile_loss';sourceId:'ENEMY_SWING';amount:number}|
 {kind:'shield_absorb';sourceId:'ENEMY_SWING';shieldId:string;amount:number;depleted:boolean;ownership:'native'|'mixed'}|
 {kind:'direct_heal';sourceId:string;attempted:number;effective:number}|
 {kind:'support_spend';sourceId:string;spent:number;resourceBefore:number}|
 {kind:'native_action';sourceId:string;native:CompactHuntNativeActionV2;enemyHpBefore:number;enemyHpAfter:number;enemyMaxHp:number;landed:boolean;critical:boolean}
)>;
export type CompactHuntSettlementObserverV2=(row:CompactHuntSettlementObservationV2)=>void;
export type CompactHuntNativeSettlementObservationV2=Extract<CompactHuntSettlementObservationV2,{kind:'native_action'}>;
/** Private additive damage on the already-resolved original native action.
 * The result never emits another observation and cannot move the reward clock. */
export type CompactHuntOutgoingReviewV2=(event:CompactHuntNativeSettlementObservationV2&{nativeDamage:number})=>number;

/** Only invoked by private comparison. Returns a remaining damage multiplier. */
export type CompactHuntIncomingReviewV2=(event:Readonly<{atMs:number;encounter:number;gemReduction:number;incoming:number}>)=>number;

/** Private secondary protection/recovery. The caller retains all original
 * native and gem accounting. No output re-enters the observation stream. */
type ProtectionScope=Readonly<{atMs:number;encounter:number;maxHp:number;gemShieldHp:number}>;
export type CompactHuntRecoveryReviewV2=Readonly<{
 reconcile:(event:ProtectionScope)=>void;
 absorb:(event:ProtectionScope&{incoming:number})=>number;
 drain:(event:ProtectionScope&{hp:number;gemHealHp:number})=>number;
}>;
