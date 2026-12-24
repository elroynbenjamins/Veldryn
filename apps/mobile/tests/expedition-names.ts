import {ROTATING_EXPEDITION_TEMPLATES} from '../../../backend/src/server/exploration/rotating-expedition-catalogue-review';
import {SPECIAL_SCOUTING_MISSIONS} from '../../../backend/src/server/exploration/scouting-special-missions-review';
import {SCOUT_OPTIONAL_MISSIONS} from '../src/core/exploration-scouting-missions-review';
import {contentText} from '../src/i18n/content-text';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
// The server sends these names in English; the board shows them through contentText.
const names=[...new Set([...ROTATING_EXPEDITION_TEMPLATES,...SCOUT_OPTIONAL_MISSIONS,...SPECIAL_SCOUTING_MISSIONS].map(row=>row.name))];
if(names.length<60)throw Error('too few names: '+names.length);
const missing:string[]=[];
for(const language of SUPPORTED_LANGUAGES.filter(id=>id!=='en')){
 const texts=names.map(name=>{const text=contentText(language,name);if(text===name||!text.trim())missing.push(language+': '+name);return text;});
 const contracts=texts.slice(0,ROTATING_EXPEDITION_TEMPLATES.length);
 if(new Set(contracts).size!==contracts.length)throw Error(language+': two contracts share one name');
}
if(missing.length)throw Error('Expedition names without a translation:\n'+missing.join('\n'));
console.log('PASS expedition names: '+names.length+' in every language');
