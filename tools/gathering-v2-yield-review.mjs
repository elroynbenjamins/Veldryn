// Exact integer arithmetic, hidden fixture only. No inventory or reward authority.
export const YIELD_SCALE=10000;
const nonnegative=x=>Number.isSafeInteger(x)&&x>=0;
export function settleFractionalYield(baseQuantity,multiplierBps,remainderBps=0){
 if(!nonnegative(baseQuantity)||!nonnegative(multiplierBps)||multiplierBps>100000||!nonnegative(remainderBps)||remainderBps>=YIELD_SCALE)throw Error('invalid_yield_input');
 const scaled=BigInt(baseQuantity)*BigInt(multiplierBps)+BigInt(remainderBps);
 const quantity=scaled/BigInt(YIELD_SCALE);
 if(quantity>BigInt(Number.MAX_SAFE_INTEGER))throw Error('yield_overflow');
 return Object.freeze({quantity:Number(quantity),remainderBps:Number(scaled%BigInt(YIELD_SCALE))});
}
