import {isSupportedLanguage,type Language} from '../i18n/languages';
/** `?lang=de` shows a review page in that language. */
export function reviewLanguage():Language{
 const raw=typeof window==='undefined'?null:new URLSearchParams(window.location?.search??'').get('lang');
 return isSupportedLanguage(raw)?raw:'en';
}
