const order=['maxHp','attack','defense','speed','abilityPower','critRate','critDamage','accuracy','penetration','ward'] as const;
type Key=typeof order[number];
const labels:Record<Key,string>={maxHp:'Max HP',attack:'Attack',defense:'Defense',speed:'Speed',abilityPower:'Ability Power',critRate:'Crit Rate',critDamage:'Crit Damage',accuracy:'Accuracy',penetration:'Penetration',ward:'Ward'};
const descriptions:Record<Key,string>={maxHp:'Maximum health.',attack:'Base attack strength.',defense:'Reduces incoming non-true damage.',speed:'Full effectiveness up to 50% Speed, then gradually diminishing returns. Effective Speed also grants evasion.',abilityPower:'Improves eligible class damage, healing and shielding.',critRate:'Critical hit chance.',critDamage:'Critical damage multiplier.',accuracy:'Additional hit chance; actual chance depends on the target.',penetration:'Bypasses a portion of applicable Defense and Ward.',ward:'Reduces applicable magical damage.'};
export type CharacterStatPreviewV2={version:'eq2-character-stat-preview-v2';characterId:string;revision:number;classId:string;level:number;coverage:'class_skills_exact_gear_static_sets_only';supplemental?:{choiceRevision:number|null;gemRevision:number|null};excluded:readonly string[];pending:readonly string[];combatPower:null;releaseEnabled:false;status:'partial_projection'|'set_effects_pending';values:Record<Key,number>|null;speedDetails:{effective:number;evasionPp:number}|null};
export function characterStatPresentationV2(p:CharacterStatPreviewV2|undefined,identity:{characterId:string;revision:number;classId:string;level:number}){
 if(!p||p.version!=='eq2-character-stat-preview-v2'||p.releaseEnabled!==false||p.combatPower!==null||p.coverage!=='class_skills_exact_gear_static_sets_only'||p.characterId!==identity.characterId||p.classId!==identity.classId||p.level!==identity.level||p.revision!==identity.revision||!Number.isSafeInteger(p.revision)||p.revision<1||!Array.isArray(p.pending)||!Array.isArray(p.excluded))return null;
 const sources=p.supplemental;
 const revisionValid=(n:unknown)=>n===null||typeof n==='number'&&Number.isSafeInteger(n)&&n>=1;
 if(sources&&(!revisionValid(sources.choiceRevision)||!revisionValid(sources.gemRevision)))return null;
 const excluded=['conditional_effects','companions','temporary_effects','party_sync'];
 if(sources)excluded.push('choice_scoped_effects','effect_gem_triggers');
 if(!sources?.choiceRevision)excluded.push('choice_nodes');
 if(!sources?.gemRevision)excluded.push('gems');
 if(p.excluded.length!==excluded.length||excluded.some(k=>!p.excluded.includes(k)))return null;
 const included=['Class','Skills','Exact gear','Verified static sets',...(sources?.choiceRevision?['Choice-tree stats']:[]),...(sources?.gemRevision?['Stat gems']:[])];
 const missing=['Companions','Temporary and conditional effects','Party synchronization',...(!sources?.choiceRevision?['Choice nodes']:['Scoped choice effects']),...(!sources?.gemRevision?['Gems']:['Effect gem triggers'])];
 if(p.status==='set_effects_pending')return p.values===null&&p.speedDetails===null?{status:p.status,rows:[],speedDetails:null,included,missing}:null;
 if(p.status!=='partial_projection'||!p.values||!p.speedDetails)return null;
 const values=p.values,details=p.speedDetails;
 if(Object.keys(values).length!==order.length||order.some(k=>!Object.hasOwn(values,k)||!Number.isFinite(values[k])||values[k]<0)||values.maxHp<=0||(['speed','abilityPower','critRate','accuracy','penetration','ward'] as const).some(k=>values[k]>1)||!Number.isFinite(details.effective)||!Number.isFinite(details.evasionPp)||details.effective<0||details.effective>values.speed||details.evasionPp<0||Math.abs(details.evasionPp-details.effective*.25)>.000011)return null;
 const fmt=(n:number)=>String(Math.round(n*100)/100);
 return {status:p.status,included,missing,rows:order.map(k=>({key:k,label:labels[k],description:descriptions[k],value:k==='maxHp'||k==='attack'||k==='defense'?fmt(values[k]):(k==='accuracy'?'+':'')+fmt(values[k]*100)+'%'})),
 speedDetails:{effective:fmt(details.effective*100)+'%',evasion:fmt(details.evasionPp*100)+' pp'}};
}
