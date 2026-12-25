import {SUPPORTED_LANGUAGES,type Language} from './languages';
import {idText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import {interpolateTranslation} from './translator';
import type {ContextualNudge} from '../core/onboarding';

/** Exploration tips on the World screen. Rows are DE/ES/NL/IT/FR/RU/TR; id and pt use their dictionaries. */
type SevenLanguages=readonly [string,string,string,string,string,string,string];
export const worldNudgeRows:Readonly<Record<string,SevenLanguages>>={
 'Companion scouting discovers routes and encounters while you train other skills.':[
  'Gefährten erkunden Routen und Begegnungen, während du andere Fertigkeiten trainierst.',
  'Tus compañeros descubren rutas y encuentros mientras entrenas otras habilidades.',
  'Metgezellen ontdekken routes en ontmoetingen terwijl jij andere vaardigheden traint.',
  'I compagni scoprono percorsi e incontri mentre alleni altre abilità.',
  "Vos compagnons découvrent des routes et des rencontres pendant que vous entraînez d'autres compétences.",
  'Спутники разведывают пути и встречи, пока вы развиваете другие навыки.',
  'Sen başka becerileri geliştirirken yoldaşların rotaları ve karşılaşmaları keşfeder.'],
 'Train Exploration to level {level} to scout {zone}. Practice mapped routes for quick XP.':[
  'Trainiere Erkundung bis Stufe {level}, um {zone} auszukundschaften. Übe bekannte Routen für schnelle EP.',
  'Entrena Exploración hasta el nivel {level} para explorar {zone}. Practica rutas conocidas para ganar EXP rápido.',
  'Train Verkenning tot niveau {level} om {zone} te verkennen. Oefen bekende routes voor snelle XP.',
  'Allena Esplorazione fino al livello {level} per esplorare {zone}. Ripeti i percorsi noti per ottenere XP in fretta.',
  "Entraînez l'Exploration jusqu'au niveau {level} pour explorer {zone}. Répétez les routes connues pour gagner de l'XP rapidement.",
  'Развейте Исследование до уровня {level}, чтобы разведать {zone}. Повторяйте известные пути, чтобы быстро получать опыт.',
  '{zone} bölgesini keşfetmek için Keşif becerisini {level}. seviyeye çıkar. Hızlı XP için bilinen rotalarda çalış.'],
 '{zone} is ready to scout. Send a companion to {route} in Exploration to discover what awaits.':[
  '{zone} kann ausgekundschaftet werden. Schicke unter Erkundung einen Gefährten nach {route}.',
  '{zone} está lista para explorar. Envía a un compañero a {route} desde Exploración.',
  '{zone} kan worden verkend. Stuur via Verkenning een metgezel naar {route}.',
  '{zone} è pronta da esplorare. Invia un compagno a {route} da Esplorazione.',
  "{zone} peut être explorée. Envoyez un compagnon vers {route} depuis l'Exploration.",
  'Можно разведать: {zone}. Отправьте спутника по пути {route} в разделе «Исследование».',
  '{zone} keşfe hazır. Keşif bölümünden {route} rotasına bir yoldaş gönder.'],
};
export function worldNudgeText(language:Language,nudge:ContextualNudge):string{
 const source=nudge.source??nudge.message,params=nudge.params??{};
 if(language==='id')return interpolateTranslation(idText(source),params);
 if(isPackLanguage(language))return interpolateTranslation(packText(language,source),params);
 const translated=worldNudgeRows[source]?.[SUPPORTED_LANGUAGES.indexOf(language)-1];
 return translated?interpolateTranslation(translated,params):nudge.message;
}
