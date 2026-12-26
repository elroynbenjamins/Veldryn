import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';

/** Names in the approved guild navigation redesign. The canonical route keys
 * remain the original ones, so presentation strings never enter navigation state. */
const labels={
 'Hub':['Hub','Zentrale','Centro','Hub','Centro','Accueil','Центр','Merkez','Pusat','Central','主页'],
 'Progression':['Progression','Fortschritt','Progresión','Voortgang','Progressione','Progression','Прогресс','İlerleme','Progres','Progressão','成长'],
 'Activities':['Activities','Aktivitäten','Actividades','Activiteiten','Attività','Activités','Активности','Etkinlikler','Aktivitas','Atividades','活动'],
 'Members':['Members','Mitglieder','Miembros','Leden','Membri','Membres','Участники','Üyeler','Anggota','Membros','成员'],
 'Guild Skills':['Guild Skills','Gildenfertigkeiten','Habilidades de gremio','Gildevaardigheden','Abilità di gilda','Compétences de guilde','Навыки гильдии','Lonca becerileri','Keterampilan guild','Habilidades da guilda','公会技能'],
 'Guild Events':['Guild Events','Gildenereignisse','Eventos del gremio','Gilde-evenementen','Eventi di gilda','Événements de guilde','События гильдии','Lonca etkinlikleri','Acara guild','Eventos da guilda','公会活动'],
 'Construction':['Construction','Bau','Construcción','Bouw','Costruzione','Construction','Строительство','İnşaat','Konstruksi','Construção','建设'],
 'All upgrades':['All upgrades','Alle Verbesserungen','Todas las mejoras','Alle upgrades','Tutti i potenziamenti','Toutes les améliorations','Все улучшения','Tüm geliştirmeler','Semua peningkatan','Todas as melhorias','全部升级'],
 'Guild Activities':['Guild Activities','Gildenaktivitäten','Actividades del gremio','Gildeactiviteiten','Attività della gilda','Activités de guilde','Активности гильдии','Lonca etkinlikleri','Aktivitas guild','Atividades da guilda','公会活动'],
 'Guild Members':['Guild Members','Gildenmitglieder','Miembros del gremio','Gildeleden','Membri della gilda','Membres de la guilde','Участники гильдии','Lonca üyeleri','Anggota guild','Membros da guilda','公会成员'],
 'Do now':['Do now','Jetzt erledigen','Hazlo ahora','Nu doen','Da fare ora','À faire maintenant','Сделать сейчас','Şimdi yap','Lakukan sekarang','Faça agora','现在行动'],
 'Your priorities':['Your priorities','Deine Prioritäten','Tus prioridades','Jouw prioriteiten','Le tue priorità','Tes priorités','Ваши приоритеты','Önceliklerin','Prioritasmu','Suas prioridades','你的优先事项'],
 'Weekly and seasonal':['Weekly and seasonal','Wöchentlich und saisonal','Semanal y de temporada','Wekelijks en seizoensgebonden','Settimanale e stagionale','Hebdomadaire et saisonnier','Еженедельное и сезонное','Haftalık ve sezonluk','Mingguan dan musiman','Semanal e sazonal','每周与赛季'],
 'Leadership tools':['Leadership tools','Leitungswerkzeuge','Herramientas de liderazgo','Leidingstools','Strumenti di gestione','Outils de direction','Инструменты руководства','Liderlik araçları','Alat kepemimpinan','Ferramentas da liderança','管理工具'],
 'Quick links':['Quick links','Schnellzugriff','Accesos rápidos','Snellinks','Collegamenti rapidi','Accès rapides','Быстрые ссылки','Hızlı bağlantılar','Tautan cepat','Links rápidos','快捷入口'],
 'Raid results':['Raid results','Schlachtzugsergebnisse','Resultados de incursión','Raidresultaten','Risultati incursione','Résultats de raid','Результаты рейдов','Baskın sonuçları','Hasil raid','Resultados da incursão','突袭结果'],
 'All progression':['All progression','Gesamter Fortschritt','Toda la progresión','Alle voortgang','Tutta la progressione','Toute la progression','Весь прогресс','Tüm ilerleme','Semua progres','Toda a progressão','全部成长'],
 'Contribution scores':['Contribution scores','Beitragswertung','Puntuaciones de contribución','Bijdragescores','Punteggi contributo','Scores de contribution','Очки вклада','Katkı puanları','Skor kontribusi','Pontuações de contribuição','贡献分数'],
} as const satisfies Record<string,readonly [string,string,string,string,string,string,string,string,string,string,string]>;
export type GuildNavigationLabel=keyof typeof labels;
export function guildNavigationText(language:Language,key:GuildNavigationLabel):string{
 return labels[key][SUPPORTED_LANGUAGES.indexOf(language)]??labels[key][0];
}
