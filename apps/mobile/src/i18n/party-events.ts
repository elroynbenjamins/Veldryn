import {useMemo} from 'react';
import {useGameLanguage} from './GameLanguageProvider';
import {localizeGameplay} from './gameplay';
import type {Language} from './languages';

/** Party Event copy. English is the key; names of players and parties are never passed in here. */
export function partyEventText(language:Language,value:string|undefined):string{return localizeGameplay(language,value);}
export function usePartyEventText(){
 const language=useGameLanguage();
 return useMemo(()=>({language,gl:(value:string|undefined)=>partyEventText(language,value)}),[language]);
}
