const families:Readonly<Record<string,string>>={stat_might:'attack_pct',stat_vitality:'max_hp_pct',stat_iron:'defense_pct',stat_ward:'ward_pp',stat_precision:'accuracy_pp',stat_keen:'crit_rate_pp',stat_savage:'crit_damage_pct',stat_piercing:'penetration_pp',stat_swift:'speed_pp',stat_potent:'ability_power_pct'};
const effectUnits:Readonly<Record<string,string>>={
 effect_momentum:'damage per stack',effect_execution:'damage',effect_opening_strike:'damage',effect_predator:'damage',
 effect_critical_surge:'Speed per stack',effect_ruin:'damage per debuff',effect_bulwark:'damage reduction',
 effect_aegis:'shield output',effect_last_stand:'damage reduction',effect_retaliation:'next ability damage',
 effect_unyielding:'Defense and Ward per stack',effect_mercy:'overheal converted to shield',effect_benediction:'next heal or shield',
 effect_guardians_gift:'damage reduction',effect_renewal:'additional healing',effect_shared_resolve:'support output per stack',
 effect_sustenance:'max HP restored',effect_battle_rhythm:'next opposite ability output',effect_flow:'Speed per stack',effect_opportunist:'next direct hit damage'
};
export type SimplifiedGemInspectionV2={
 version:'eq2-simplified-gem-inspection-v2';revision:number;instanceId:string;releaseEnabled:false;
 stat:null|{gemId:string;name:string;label:string;stat:string;unit:'relative_percent'|'percentage_points';value:number;description:string};
 effect:null|{gemId:string;name:string;description:string;value:number;copies:1|2|3;resonance:readonly {copies:number;text:string}[];limitations:readonly string[]};
};
const roman=['','I','II','III','IV','V'];
const nonempty=(s:unknown):s is string=>typeof s==='string'&&s.trim().length>0&&s.length<=500;
const validValue=(n:number)=>Number.isFinite(n)&&n>0&&n<=1;
const match=(id:string)=>/^gem:((?:stat|effect)_[a-z_]+):g([1-5])$/.exec(id);
export function simplifiedGemInspectionPresentationV2(p:SimplifiedGemInspectionV2|undefined,revision:number,instanceId:string){
 if(!p||p.version!=='eq2-simplified-gem-inspection-v2'||p.releaseEnabled!==false||p.revision!==revision||!Number.isSafeInteger(revision)||revision<1||p.instanceId!==instanceId||!nonempty(instanceId))return null;
 const st=p.stat,ef=p.effect;
 if(st!==null&&(!st||typeof st!=='object'))return null;
 if(ef!==null&&(!ef||typeof ef!=='object'))return null;
 const sm=st&&match(st.gemId),em=ef&&match(ef.gemId);
 if(st&&(!sm||!Object.hasOwn(families,sm[1])||families[sm[1]]!==st.stat||
  st.unit!==(st.stat.endsWith('_pp')?'percentage_points':'relative_percent')||!validValue(st.value)||!nonempty(st.name)||!nonempty(st.label)||!nonempty(st.description)))return null;
 if(ef&&(!em||!Object.hasOwn(effectUnits,em[1])||!validValue(ef.value)||!nonempty(ef.name)||!nonempty(ef.description)||![1,2,3].includes(ef.copies)||
  !Array.isArray(ef.resonance)||ef.resonance.length!==2||ef.resonance.some((r,i)=>!r||r.copies!==i+2||!nonempty(r.text))||
  !Array.isArray(ef.limitations)||ef.limitations.some(s=>!nonempty(s))))return null;
 return {stat:st&&sm?{...st,title:st.name+' '+roman[Number(sm[2])],bonus:'+'+Number((st.value*100).toFixed(4))+(st.unit==='percentage_points'&&st.stat!=='speed_pp'?' pp':'%')+' '+st.label}:null,
 effect:ef&&em?{...ef,title:ef.name+' '+roman[Number(em[2])],bonus:Number((ef.value*100).toFixed(4))+'% '+effectUnits[em[1]],resonance:ef.resonance.map(r=>({...r,active:ef.copies>=r.copies}))}:null};
}
