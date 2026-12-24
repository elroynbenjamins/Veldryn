import {SUPPORTED_LANGUAGES,type Language} from '../i18n/languages';

/** ?lang=zh (or ?language=zh) in the page address chooses the language of a review screen; English otherwise. */
export function reviewLanguage():Language{
 if(typeof window==='undefined')return 'en';
 const query=new URLSearchParams(window.location?.search??''),asked=query.get('lang')??query.get('language');
 return SUPPORTED_LANGUAGES.find(language=>language===asked)??'en';
}
