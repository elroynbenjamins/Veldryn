import {guildNavigationText} from './guild-navigation-ui';
import {idText} from './indonesian';
import {packText} from './keyed-pack';
import type {Language} from './languages';
import {GUILD_DETAILED_GUIDES,guildDetailedGuide,type GuildDetailedGuide} from '../core/guild-detailed-guides';
import {guildGuideSectionTitle} from './guild-guide-library';
import {guildGuideDe} from './guild-guide-content-de';
import {guildGuideEs} from './guild-guide-content-es';
import {guildGuideNl} from './guild-guide-content-nl';
import {guildGuideIt} from './guild-guide-content-it';
import {guildGuideFr} from './guild-guide-content-fr';
import {guildGuideRu} from './guild-guide-content-ru';
import {guildGuideTr} from './guild-guide-content-tr';
import {guildGuidePt} from './guild-guide-content-pt';

export type GuildGuideTranslation=readonly [summary:string,topics:readonly (readonly [title:string,body:string])[]];
export type GuildGuideLocaleTable=Readonly<Record<string,GuildGuideTranslation>>;
const TABLES:Partial<Record<Language,GuildGuideLocaleTable>>={
 de:guildGuideDe,es:guildGuideEs,nl:guildGuideNl,it:guildGuideIt,fr:guildGuideFr,ru:guildGuideRu,tr:guildGuideTr,pt:guildGuidePt,
};

/** One canonical English guide determines gameplay semantics and stable topic IDs.
 * Incomplete locale entries safely fall back to English, while CI enforces full
 * coverage of all released Guild screens and topics for supported languages. */
export function localizedGuildDetailedGuide(language:Language,section:string):GuildDetailedGuide|undefined{
 const source=guildDetailedGuide(section);
 if(!source)return undefined;
 const translated=TABLES[language]?.[section];
 const title=guildGuideSectionTitle(language,section,source.title);
 // Indonesian and Chinese keep these texts as rows of their pack, keyed by the English text.
 const row=language==='id'?idText:language==='zh'?(text:string)=>packText('zh',text):undefined;
 if(row)return {...source,title,body:row(source.body),topics:source.topics.map(topic=>({...topic,title:row(topic.title),body:section==='Home'&&topic.id==='tour'?guildNavigationText(language,"The five-stop Guild tour introduces Hub, Muster, Projects, Raid and Progression. Pause, resume or replay from Hub; the Guide Library has deeper help without requiring donations, battles or purchases."):row(topic.body)}))};
 if(!translated||translated[1].length!==source.topics.length)return {...source,title};
 return {...source,title,body:translated[0],topics:source.topics.map((topic,index)=>{
  const row=translated[1][index];
  return {...topic,title:row[0],body:section==='Home'&&topic.id==='tour'?guildNavigationText(language,"The five-stop Guild tour introduces Hub, Muster, Projects, Raid and Progression. Pause, resume or replay from Hub; the Guide Library has deeper help without requiring donations, battles or purchases."):row[1]};
 })};
}

export function guildDetailedGuideLocaleCoverage(language:Language):{sections:number;topics:number;complete:boolean}{
 const table=TABLES[language];
 const sections=Object.keys(table??{}).length;
 const topics=Object.values(table??{}).reduce((sum,entry)=>sum+entry[1].length,0);
 const sourceSections=Object.keys(GUILD_DETAILED_GUIDES);
 return {sections,topics,complete:!!table&&sections===sourceSections.length&&sourceSections.every(id=>table[id]?.[1].length===GUILD_DETAILED_GUIDES[id].topics.length)};
}

/** Short close confirmation for embedded Guild Chat help. */
export function guildGuideDoneText(language:Language):string{
 const labels:Partial<Record<Language,string>>={
  de:'Verstanden',es:'Entendido',nl:'Begrepen',it:'Capito',fr:'Compris',ru:'Понятно',tr:'Anladım',id:'Mengerti',pt:'Entendi',
 };
 return labels[language]??'Got it';
}
