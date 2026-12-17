/** Read-only presentation boundary. Never use this to settle or write gameplay.
 * A combat replay exception must not be interpreted as a zero-reward claim. */
export type CombatPresentationResult<T>={ok:true;value:T}|{ok:false;code:string};
export function captureCombatPresentation<T>(combat:boolean,read:()=>T):CombatPresentationResult<T>{
 try{return {ok:true,value:read()};}
 catch(error){
  if(!combat)throw error;
  const message=error instanceof Error?error.message:'';
  const code=message==='invalid_solo_retaliation_history'||message==='solo_retaliation_incomplete_encounter'||message==='Ordinary hunt exceeded the safe attack count'?message:'combat_projection_failed';
  return {ok:false,code};
 }
}
