import {withIndonesian} from './indonesian';
import type {Language} from './languages';

/** Small independent catalog for navigator-only presentation.
 * Does not translate technical category ids or ability route identifiers.
 */
const rows={
 'Class Mastery':withIndonesian({en:'Class Mastery',de:'Klassenmeisterschaft',es:'Maestría de clase',nl:'Klassemeesterschap',it:'Maestria di classe',fr:'Maîtrise de classe',ru:'Мастерство класса',tr:'Sınıf ustalığı',pt:'Maestria de classe'}),
 'Stats':withIndonesian({en:'Stats',de:'Werte',es:'Estadísticas',nl:'Statistieken',it:'Statistiche',fr:'Statistiques',ru:'Характеристики',tr:'Nitelikler',pt:'Atributos'}),
 'Abilities':withIndonesian({en:'Abilities',de:'Fähigkeiten',es:'Habilidades',nl:'Vaardigheden',it:'Abilità',fr:'Capacités',ru:'Способности',tr:'Yetenekler',pt:'Habilidades'}),
 'Combat progress unavailable':withIndonesian({en:'Combat progress unavailable',de:'Kampffortschritt nicht verfügbar',es:'Progreso de combate no disponible',nl:'Gevechtsvoortgang niet beschikbaar',it:'Progressi di combattimento non disponibili',fr:'Progression de combat indisponible',ru:'Прогресс боя недоступен',tr:'Savaş ilerlemesi kullanılamıyor',pt:'Progresso de combate indisponível'}),
 'Filter':withIndonesian({en:'Filter',de:'Filter',es:'Filtrar',nl:'Filter',it:'Filtra',fr:'Filtrer',ru:'Фильтр',tr:'Filtre',pt:'Filtrar'}),
 'Other':withIndonesian({en:'Other',de:'Sonstige',es:'Otros',nl:'Overig',it:'Altro',fr:'Autres',ru:'Другое',tr:'Diğer',pt:'Outros'}),
 'No matching skills':withIndonesian({en:'No matching skills',de:'Keine passenden Fertigkeiten',es:'No hay habilidades coincidentes',nl:'Geen overeenkomende vaardigheden',it:'Nessuna abilità corrispondente',fr:'Aucune compétence correspondante',ru:'Подходящие навыки не найдены',tr:'Eşleşen beceri bulunamadı',pt:'Nenhuma habilidade encontrada'}),
 'Account-wide companion skill':withIndonesian({en:'Account-wide companion skill',de:'Accountweite Begleiterfertigkeit',es:'Habilidad de compañero de toda la cuenta',nl:'Accountbrede metgezelvaardigheid',it:'Abilità compagno condivisa dall’account',fr:'Compétence de compagnon partagée sur le compte',ru:'Навык спутников для всего аккаунта',tr:'Hesap genelinde yoldaş becerisi',pt:'Habilidade de companheiros da conta'}),
 'Sanctuary facility':withIndonesian({en:'Sanctuary facility',de:'Heiligtumseinrichtung',es:'Instalación del santuario',nl:'Heiligdomvoorziening',it:'Struttura del santuario',fr:'Installation du sanctuaire',ru:'Сооружение святилища',tr:'Sığınak tesisi',pt:'Instalação do Santuário'}),
 'Skill overview':withIndonesian({en:'Skill overview',de:'Fertigkeitsübersicht',es:'Resumen de habilidad',nl:'Vaardigheidsoverzicht',it:'Panoramica abilità',fr:'Aperçu de compétence',ru:'Обзор навыка',tr:'Beceri özeti',pt:'Visão geral da habilidade'}),
 'This skill has no dedicated activity screen. Its earned XP and levels are still tracked.':withIndonesian({en:'This skill has no dedicated activity screen. Its earned XP and levels are still tracked.',de:'Diese Fertigkeit hat keine eigene Aktivitätsansicht. Verdiente EP und Stufen werden weiterhin erfasst.',es:'Esta habilidad no tiene una pantalla de actividad propia. Sus niveles y EXP se siguen registrando.',nl:'Deze vaardigheid heeft geen apart activiteitenscherm. Verdiende XP en niveaus worden wel bijgehouden.',it:'Questa abilità non ha una schermata attività dedicata. I PE e i livelli vengono comunque registrati.',fr:'Cette compétence n’a pas d’écran d’activité dédié. Son XP et ses niveaux restent enregistrés.',ru:'У этого навыка нет отдельного экрана действий. Заработанный опыт и уровни сохраняются.',tr:'Bu beceri için ayrı bir etkinlik ekranı yok. Kazanılan XP ve seviyeler izlenmeye devam eder.',pt:'Esta habilidade não tem tela própria de atividade. A XP e os níveis ganhos continuam registrados.'}),
 'Combat skill':withIndonesian({en:'Combat skill',de:'Kampffertigkeit',es:'Habilidad de combate',nl:'Gevechtsvaardigheid',it:'Abilità di combattimento',fr:'Compétence de combat',ru:'Боевой навык',tr:'Savaş becerisi',pt:'Habilidade de combate'}),
 'Skills':withIndonesian({en:'Skills',de:'Fertigkeiten',es:'Habilidades',nl:'Vaardigheden',it:'Abilità',fr:'Compétences',ru:'Навыки',tr:'Beceriler',pt:'Habilidades'}),
 'Class disciplines':withIndonesian({en:'Class disciplines',de:'Klassendisziplinen',es:'Disciplinas de clase',nl:'Klassedisciplines',it:'Discipline di classe',fr:'Disciplines de classe',ru:'Дисциплины класса',tr:'Sınıf disiplinleri',pt:'Disciplinas de classe'}),
 'Your class disciplines share this level':withIndonesian({en:'Your class disciplines share this level',de:'Deine Klassendisziplinen teilen diese Stufe',es:'Tus disciplinas de clase comparten este nivel',nl:'Je klassedisciplines delen dit niveau',it:'Le tue discipline di classe condividono questo livello',fr:'Vos disciplines de classe partagent ce niveau',ru:'Дисциплины вашего класса используют этот уровень',tr:'Sınıf disiplinleriniz bu seviyeyi paylaşır',pt:'Suas disciplinas de classe compartilham este nível'})
} satisfies Record<string,Record<Language,string>>;

export function skillNavigatorText(language:Language,key:keyof typeof rows):string{
 return rows[key][language];
}
