export const SUPPORTED_LANGUAGES=['en','de','es','nl','it','fr','ru','tr','id','pt','zh'] as const;

export type Language=typeof SUPPORTED_LANGUAGES[number];

export const LANGUAGE_NAMES:Record<Language,string>={
  en:'English',
  de:'Deutsch',
  es:'Español',
  nl:'Nederlands',
  it:'Italiano',
  fr:'Français',
  ru:'Русский',
  tr:'Türkçe',
  id:'Bahasa Indonesia',
  pt:'Português (Brasil)',
  zh:'简体中文',
};

export function isSupportedLanguage(value:unknown):value is Language{
  return typeof value==='string'&&(SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}
