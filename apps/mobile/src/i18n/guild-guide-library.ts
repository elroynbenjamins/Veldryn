import {guildNavigationText,type GuildNavigationLabel} from './guild-navigation-ui';
import {gapText} from './gap-fill';
import {idText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import type {Language} from './languages';

/** Small navigation vocabulary for the always-available Guild Guide library.
 * Gameplay descriptions are authored once in guild-detailed-guides.ts and can
 * be translated incrementally without changing the player-facing UI structure. */
const languages=['de','es','nl','it','fr','ru','tr'] as const;
export const libraryLabels={
 'Guild Guide':['Gildenleitfaden','Guía del gremio','Gildegids','Guida della gilda','Guide de guilde','Гид по гильдии','Lonca Rehberi'],
 'Browse guides':['Anleitungen ansehen','Ver guías','Gidsen bekijken','Esplora le guide','Parcourir les guides','Открыть руководства','Rehberlere göz at'],
 'Choose a Guild topic to learn more.':['Wähle ein Gildenthema aus.','Elige un tema del gremio.','Kies een gildeonderwerp voor meer uitleg.','Scegli un argomento della gilda.','Choisissez un sujet de guilde.','Выберите тему гильдии.','Bir lonca konusu seç.'],
 'Open section':['Bereich öffnen','Abrir sección','Open onderdeel','Apri sezione','Ouvrir la section','Открыть раздел','Bölümü aç'],
 'All guides':['Alle Anleitungen','Todas las guías','Alle gidsen','Tutte le guide','Tous les guides','Все руководства','Tüm rehberler'],
 'Close Guild Guide':['Gildenleitfaden schließen','Cerrar guía del gremio','Gildegids sluiten','Chiudi guida della gilda','Fermer le guide de guilde','Закрыть гид по гильдии','Lonca rehberini kapat'],
 'Getting started':['Erste Schritte','Primeros pasos','Aan de slag','Primi passi','Bien démarrer','С чего начать','Başlarken'],
 'Activities':['Aktivitäten','Actividades','Activiteiten','Attività','Activités','Активности','Etkinlikler'],
 'Progress':['Fortschritt','Progreso','Voortgang','Progressi','Progression','Развитие','İlerleme'],
 'Hall':['Gildenhalle','Salón','Gildehal','Sala della gilda','Hall','Зал гильдии','Lonca Salonu'],
 'Community':['Gemeinschaft','Comunidad','Gemeenschap','Comunità','Communauté','Сообщество','Topluluk'],
 'Leadership':['Gildenleitung','Liderazgo','Leiding','Comando','Direction','Руководство','Liderlik'],
 'Topic':['Thema','Tema','Onderwerp','Argomento','Sujet','Тема','Konu'],
} as const;
// The Guide Library and the section ? buttons share the same translated names.
export const guildGuideTitles:Readonly<Record<string,readonly string[]>>={
 'Home':['Gildenstart','Inicio del gremio','Gildehome','Home della gilda','Accueil de guilde','Главная гильдии','Lonca Ana Sayfası'],
 'Activities/Muster':['Versammlung & Rallye','Reunión y Rally','Appèl & Rally','Muster e Rally','Muster et Rally','Сбор и ралли','Toplanma ve Ralli'],
 'Activities/Quests':['Gildenquests','Misiones del gremio','Gildequests','Missioni della gilda','Quêtes de guilde','Задания гильдии','Lonca Görevleri'],
 'PvE':['Raid-Tor','Puerta de incursiones','Raidpoort','Portale incursioni','Portail des raids','Врата рейдов','Baskın Kapısı'],
 'Progress/Projects':['Gildenprojekte','Proyectos del gremio','Gildeprojecten','Progetti di gilda','Projets de guilde','Проекты гильдии','Lonca Projeleri'],
 'Progress/Skills':['Gildenfähigkeiten','Habilidades del gremio','Gildevaardigheden','Abilità della gilda','Compétences de guilde','Навыки гильдии','Lonca Yetenekleri'],
 'Hall/Bank':['Gildenbank','Banco del gremio','Gildebank','Banca della gilda','Banque de guilde','Банк гильдии','Lonca Bankası'],
 'Hall/Construction':['Gildenbau','Construcción del gremio','Gildebouw','Costruzione della gilda','Construction de guilde','Строительство гильдии','Lonca İnşaatı'],
 'Hall/Shop':['Gildentoken-Shop','Tienda de fichas del gremio','Gildetokenwinkel','Negozio gettoni di gilda','Boutique de jetons de guilde','Магазин жетонов гильдии','Lonca Jeton Mağazası'],
 'Roster':['Gildenmitglieder','Miembros del gremio','Gildeleden','Membri della gilda','Membres de la guilde','Участники гильдии','Lonca Üyeleri'],
 'Chat':['Gildenchat','Chat del gremio','Gildechat','Chat della gilda','Discussion de guilde','Чат гильдии','Lonca Sohbeti'],
 'Manage':['Gilde verwalten','Gestionar gremio','Gilde beheren','Gestisci la gilda','Gérer la guilde','Управление гильдией','Loncayı Yönet'],
 'Appearance':['Gildendesign','Apariencia del gremio','Gilde-uiterlijk','Aspetto della gilda','Apparence de guilde','Оформление гильдии','Lonca Görünümü'],
};
export function guildGuideSectionTitle(language:Language,section:string,fallback:string):string{
 if(section==='Home')return guildNavigationText(language,'Hub');
 if(section==='Hall')return guildNavigationText(language,'Progression');
 if(section==='PvE')return guildNavigationText(language,'Raid');
 if(isPackLanguage(language))return packText(language,fallback);
 const index=languages.indexOf(language as typeof languages[number]);
 return language==='id'?idText(fallback):index<0?fallback:guildGuideTitles[section]?.[index]??gapText(language,fallback)??fallback;
}
export type GuildGuideLibraryLabel=keyof typeof libraryLabels;
export function guildGuideLibraryText(language:Language,key:GuildGuideLibraryLabel):string{
 if(isPackLanguage(language))return packText(language,key);
 const index=languages.indexOf(language as typeof languages[number]);
 return language==='id'?idText(key):index<0?key:libraryLabels[key][index]??gapText(language,key)??key;
}

const guildGuideFollowupRows:Record<string,readonly string[]>={
"Use Activities for weekly Quests and Muster. Open Progress for Projects and Guild Skills; use Guild Chat for announcements.":["Nutze Aktivitäten für wöchentliche Quests und Versammlung. Öffne Fortschritt für Projekte und Gildenfähigkeiten; Ankündigungen findest du im Gildenchat.","Usa Actividades para misiones semanales y Reunión. Abre Progreso para proyectos y habilidades del gremio; consulta el chat para avisos.","Gebruik Activiteiten voor wekelijkse quests en Appèl. Open Voortgang voor projecten en gildevaardigheden; lees de gildechat voor mededelingen.","Usa Attività per missioni settimanali e Muster. Apri Progressi per progetti e abilità di gilda; consulta la chat per gli annunci.","Utilisez Activités pour les quêtes hebdomadaires et Muster. Ouvrez Progression pour les projets et compétences ; consultez le chat pour les annonces.","Откройте Активности для еженедельных заданий и сборов, Развитие — для проектов и навыков гильдии. Объявления находятся в чате гильдии.","Haftalık görevler ve toplanma için Etkinlikler'i aç. Projeler ve lonca yetenekleri için İlerleme'yi, duyurular için lonca sohbetini kullan."],
"Your Hall contains Overview, Construction, Bank, Legacy and Shop. Guild Skills are in Progress and use earned skill points.":["Die Halle enthält Übersicht, Bau, Bank, Vermächtnis und Shop. Gildenfähigkeiten findest du unter Fortschritt; sie kosten verdiente Fähigkeitspunkte.","El Salón incluye Resumen, Construcción, Banco, Legado y Tienda. Las habilidades están en Progreso y usan puntos obtenidos.","Je Hal bevat Overzicht, Bouw, Bank, Legacy en Winkel. Gildevaardigheden staan bij Voortgang en gebruiken verdiende vaardigheidspunten.","La Sala contiene Panoramica, Costruzione, Banca, Retaggio e Negozio. Le abilità si trovano in Progressi e usano i punti ottenuti.","Le Hall contient Vue d’ensemble, Construction, Banque, Héritage et Boutique. Les compétences sont dans Progression et utilisent les points gagnés.","В зале есть обзор, строительство, банк, наследие и магазин. Навыки находятся в разделе развития и требуют заработанных очков.","Lonca salonunda Genel Bakış, İnşaat, Banka, Miras ve Mağaza bulunur. Lonca yetenekleri İlerleme bölümünde kazanılan puanları kullanır."],
};
const redesignedFollowups=new Set<string>(["Find a Guild, follow weekly Quests and Projects in Activities, and review shared upgrades in Progression.","Use Activities for weekly Quests, Muster and Guild Projects. Open Progression for Guild Skills; use Guild Chat for announcements.","Progression contains All upgrades, Skills and Construction. Open All upgrades for the Guild Bank, Legacy and Guild Shop. Guild Skills use earned skill points.","Use Raid for Weekly and Event bosses. Guild Bank donations support released Construction and Guild Skills; donate from an upgrade to see its requirements."]);
export function guildGuideFollowupText(language:Language,value:string){if(redesignedFollowups.has(value))return guildNavigationText(language,value as GuildNavigationLabel);if(isPackLanguage(language))return packText(language,value);const index=(languages as readonly string[]).indexOf(language);return language==='id'?idText(value):guildGuideFollowupRows[value]?.[index]??gapText(language,value)??value;}
