/** Presentation only. Never derives eligibility or effects. */
export type PassiveNodeFamily='offense'|'defense'|'vitality'|'support'|'precision'|'tempo'|'fire'|'ice'|'shadow'|'arcane'|'nature';
type Palette={dark:string;light:string};
export type ClassTreeStyleV2={crest:string;name:string;tint:Palette;motif:'shield'|'tower'|'thorn'|'arrow'|'axe'|'rune'|'blade'|'sun'|'stone'};
export const CLASS_TREE_STYLES_V2:Readonly<Record<string,ClassTreeStyleV2>>=Object.freeze({
 IRONWARDEN:{crest:'IW',name:'Ironwarden',tint:{dark:'#B9C9DF',light:'#3D5778'},motif:'shield'},
 BASTION:{crest:'BA',name:'Bastion',tint:{dark:'#E0C18C',light:'#79571D'},motif:'tower'},
 DREADGUARD:{crest:'DG',name:'Dreadguard',tint:{dark:'#E69AAF',light:'#92334E'},motif:'thorn'},
 WAYFINDER:{crest:'WF',name:'Wayfinder',tint:{dark:'#A5D4A2',light:'#356B36'},motif:'arrow'},
 RAVAGER:{crest:'RV',name:'Ravager',tint:{dark:'#F2AC82',light:'#944B24'},motif:'axe'},
 HEXWEAVER:{crest:'HW',name:'Hexweaver',tint:{dark:'#CEB5F1',light:'#644294'},motif:'rune'},
 KNIFE_DANCER:{crest:'KD',name:'Knife Dancer',tint:{dark:'#A3D7DF',light:'#326675'},motif:'blade'},
 DAWNKEEPER:{crest:'DK',name:'Dawnkeeper',tint:{dark:'#F0D88B',light:'#7B5D12'},motif:'sun'},
 STONECALLER:{crest:'SC',name:'Stonecaller',tint:{dark:'#B8CF98',light:'#52682E'},motif:'stone'},
});
const fallback:ClassTreeStyleV2={crest:'PT',name:'Passive tree',tint:{dark:'#C5CCD3',light:'#485A65'},motif:'rune'};
export function classTreeStyleV2(classId:string){return Object.prototype.hasOwnProperty.call(CLASS_TREE_STYLES_V2,classId)?CLASS_TREE_STYLES_V2[classId]:fallback;}
const FAMILIES:Readonly<Record<PassiveNodeFamily,{glyph:string;label:string;tint:Palette}>>=Object.freeze({
 offense:{glyph:'ATK',label:'Offense',tint:{dark:'#F0A184',light:'#983F2B'}},
 defense:{glyph:'DEF',label:'Defense',tint:{dark:'#B0C7E9',light:'#385E91'}},
 vitality:{glyph:'HP',label:'Vitality',tint:{dark:'#EDA3AB',light:'#963A49'}},
 support:{glyph:'HEAL',label:'Support',tint:{dark:'#A6D8AE',light:'#367044'}},
 precision:{glyph:'ACC',label:'Precision',tint:{dark:'#E7D28D',light:'#7C5B19'}},
 tempo:{glyph:'SPD',label:'Tempo',tint:{dark:'#A2D8DD',light:'#326A74'}},
 fire:{glyph:'FIR',label:'Fire',tint:{dark:'#FFA47D',light:'#A43B22'}},
 ice:{glyph:'ICE',label:'Ice',tint:{dark:'#9DDAF3',light:'#2C627D'}},
 shadow:{glyph:'SHD',label:'Shadow',tint:{dark:'#C1A5E8',light:'#684298'}},
 arcane:{glyph:'ARC',label:'Arcane',tint:{dark:'#D7B5F0',light:'#7A4592'}},
 nature:{glyph:'NAT',label:'Nature',tint:{dark:'#B6D68C',light:'#4A6D27'}},
});
export function passiveStatFamilyV2(stat:string):PassiveNodeFamily{
 for(const e of ['fire','ice','shadow','arcane','nature'] as const)if(stat===e+'DamageBps'||stat===e+'ResistanceBps')return e;
 if(['attackFlat','physicalDamageBps','retaliationBps','penetrationBps'].includes(stat))return 'offense';
 if(['defenseFlat','defenseBps','damageReductionBps','wardBps','shieldStrengthBps'].includes(stat))return 'defense';
 if(['maxHpFlat','maxHpBps'].includes(stat))return 'vitality';
 if(['healingPowerFlat','healingPowerBps'].includes(stat))return 'support';
 // evasionFlat sits with hasteBps in 'tempo': both are Speed sources in Equipment 2.0.
 if(['accuracyFlat','critChanceBps','critDamageBps'].includes(stat))return 'precision';
 return 'tempo';
}
const glyphs:Readonly<Record<string,string>>={attackFlat:'ATK',physicalDamageBps:'PHY',retaliationBps:'RET',defenseFlat:'DEF',defenseBps:'DEF',damageReductionBps:'DR',wardBps:'WRD',shieldStrengthBps:'SHL',maxHpFlat:'HP',maxHpBps:'HP',healingPowerFlat:'HEAL',healingPowerBps:'HEAL',accuracyFlat:'ACC',evasionFlat:'SPD',critChanceBps:'CRIT',critDamageBps:'CDMG',penetrationBps:'PEN',hasteBps:'SPD'};
export function passiveStatStyleV2(stat:string,dark:boolean){
 const family=passiveStatFamilyV2(stat),style=FAMILIES[family];
 return {family,label:style.label,glyph:glyphs[stat]??style.glyph+(stat.endsWith('ResistanceBps')?' R':''),color:dark?style.tint.dark:style.tint.light};
}
/** A state is visible through geometry as well as color, including locked
 * nodes. A capped node can still be allocated if the server allows it. */
export function passiveNodeShapeV2(node:{root:boolean;kind:string;stat:string;allocated:boolean;canAllocate:boolean;capped:boolean}){
 return {size:node.root?6.6:node.kind==='keystone'?7.2:node.kind==='notable'?5.8:node.stat.endsWith('Bps')?4.8:3.6,
 shape:node.root?'square':node.kind==='keystone'||node.kind==='notable'||node.stat.endsWith('Bps')?'diamond':'circle',
 state:node.allocated?'allocated':node.canAllocate?(node.capped?'capped':'available'):'locked'} as const;
}
