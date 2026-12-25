import type {ClassId,GearSlot} from '../core/types';
export type LaunchTierV2=1|2|3|4|5;
export type LaunchProfessionV2='smithing'|'tailoring';
export type LaunchAcquisitionV2='t1_t4_craft_review'|'craft_candidate'|'rare_blueprint_craft_candidate'|'dungeon_drop_candidate'|'party_event_drop';
export type LaunchInputTupleV2=readonly [itemId:string,quantity:number];
export type LaunchRecipeTupleV2=readonly [id:string,profession:LaunchProfessionV2,professionLevel:number,gold:number,xp:number,seconds:number,blueprintId:string|null,inputs:readonly LaunchInputTupleV2[]];
export type LaunchPieceTupleV2=readonly [id:string,name:string,tier:LaunchTierV2,slot:GearSlot,role:'tank'|'damage'|'support'|'all',classRestriction:ClassId|null,setId:string|null,setName:string|null,acquisition:LaunchAcquisitionV2,wearLevel:number|null,recipe:LaunchRecipeTupleV2|null,classRestrictions?:readonly ClassId[]];
export type LaunchMaterialTupleV2=readonly [id:string,name:string,region:string,tier:number,source:string,locations:readonly string[],level:number|null,output:number|null,inputs:readonly LaunchInputTupleV2[]|null];
