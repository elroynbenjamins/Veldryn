import type {GuildTokenShopSnapshot} from '../online/guild-token-shop';
import type {GuildSkillsSnapshot} from '../online/guild-skills';
import {guildConstructionBlueprint} from '../content/guild-construction-blueprints';

export type GuildFocusKind='construction'|'skill';
export interface GuildFocus{kind:GuildFocusKind;targetId:string;setAt:string;setByName?:string|null;setByRole?:string|null}
export interface GuildFocusState{canManage:boolean;focus:GuildFocus|null}
export interface GuildFocusRow{resourceId:string;need:number;have:number}
export interface GuildFocusProgress{title:string;rank?:number;benefit?:string;rows:GuildFocusRow[];percent:number;funded:boolean;finished:boolean}
export interface GuildFocusTarget{kind:GuildFocusKind;targetId:string;title:string;rank?:number;benefit?:string;rows:GuildFocusRow[]}

const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
export function parseGuildFocusState(value:unknown):GuildFocusState|null{
 if(value==null)return null;
 if(!record(value))throw new Error('Invalid guild focus');
 const raw=value.focus;let focus:GuildFocus|null=null;
 if(record(raw)&&(raw.kind==='construction'||raw.kind==='skill')&&typeof raw.targetId==='string'&&raw.targetId)
  focus={kind:raw.kind,targetId:raw.targetId,setAt:typeof raw.setAt==='string'?raw.setAt:'',
   setByName:typeof raw.setByName==='string'?raw.setByName:null,setByRole:typeof raw.setByRole==='string'?raw.setByRole:null};
 return {canManage:value.canManage===true,focus};
}

/** Funding counts what is already allocated to the target plus shared Guild Bank stock. */
function fund(requirements:Array<{resourceId:string;amount:number}>,allocated:Record<string,number>,bank:Map<string,number>):GuildFocusRow[]{
 return requirements.filter(req=>req.amount>0).map(req=>{
  const spent=Math.max(0,allocated[req.resourceId]??0);
  return {resourceId:req.resourceId,need:req.amount,have:Math.min(req.amount,spent+Math.max(0,bank.get(req.resourceId)??0))};
 });
}
function summarize(title:string,benefit:string|undefined,rows:GuildFocusRow[],finished:boolean):GuildFocusProgress{
 const percent=rows.length?Math.floor(rows.reduce((sum,row)=>sum+row.have/row.need,0)/rows.length*100):100;
 return {title,benefit,rows,percent:finished?100:percent,funded:finished||rows.every(row=>row.have>=row.need),finished};
}
export function constructionTitle(id:string){return guildConstructionBlueprint(id)?.name??id.replace(/^construction_/,'').replace(/_/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase());}

/** Every target an officer may pin right now: released, unlocked by guild level, not finished. */
export function guildFocusTargets(shop:GuildTokenShopSnapshot|null,skills:GuildSkillsSnapshot|null):GuildFocusTarget[]{
 const bank=new Map((shop?.bank?.balances??skills?.bank??[]).map(row=>[row.resourceId,row.amount]));
 const out:GuildFocusTarget[]=[];
 for(const template of shop?.constructionTemplates??[]){
  const progress=shop!.construction.find(row=>row.templateId===template.id);
  if(!template.enabled||progress?.completed||template.guildLevel>shop!.guildLevel)continue;
  out.push({kind:'construction',targetId:template.id,title:constructionTitle(template.id),benefit:guildConstructionBlueprint(template.id)?.benefit,
   rows:fund([...(template.gold>0?[{resourceId:'gold',amount:template.gold}]:[]),...template.materials.map(m=>({resourceId:m.materialKey,amount:m.amount}))],progress?.resources??{},bank)});
 }
 for(const node of skills?.nodes??[]){
  if(!node.released||node.rank>=node.maxRank)continue;
  out.push({kind:'skill',targetId:node.id,title:node.name,rank:node.rank+1,
   rows:fund(node.costs.filter(cost=>cost.rank===node.rank+1).map(cost=>({resourceId:cost.resourceId,amount:cost.amount})),{},bank)});
 }
 return out;
}

export function guildFocusProgress(focus:GuildFocus,shop:GuildTokenShopSnapshot|null,skills:GuildSkillsSnapshot|null):GuildFocusProgress|null{
 // Read the Bank from the source this focus keeps fresh. The live refresh loads
 // only that one, so preferring the other would freeze the counters at whatever
 // an earlier picker visit happened to load.
 const balances=focus.kind==='skill'?skills?.bank??shop?.bank?.balances:shop?.bank?.balances??skills?.bank;
 const bank=new Map((balances??[]).map(row=>[row.resourceId,row.amount]));
 if(focus.kind==='construction'){
  if(!shop)return null;
  const template=shop.constructionTemplates.find(row=>row.id===focus.targetId);if(!template)return null;
  const progress=shop.construction.find(row=>row.templateId===template.id);
  const rows=fund([...(template.gold>0?[{resourceId:'gold',amount:template.gold}]:[]),...template.materials.map(m=>({resourceId:m.materialKey,amount:m.amount}))],progress?.resources??{},bank);
  return summarize(constructionTitle(template.id),guildConstructionBlueprint(template.id)?.benefit,rows,!!progress?.completed);
 }
 if(!skills)return null;
 const node=skills.nodes.find(row=>row.id===focus.targetId);if(!node)return null;
 const finished=node.rank>=node.maxRank;
 const rows=finished?[]:fund(node.costs.filter(cost=>cost.rank===node.rank+1).map(cost=>({resourceId:cost.resourceId,amount:cost.amount})),{},bank);
 return {...summarize(node.name,undefined,rows,finished),rank:finished?undefined:node.rank+1};
}
