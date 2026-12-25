import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';
import {interpolateTranslation,type TranslationParams} from './translator';

// Fixed UI strings for the Guild navigation and progression redesign.
// Array order: German, Spanish, Dutch, Italian, French, Russian, Turkish, Indonesian, Portuguese (BR), Chinese.
const rows={
 'Guild experience':['Gildenerfahrung','Experiencia de gremio','Gilde-ervaring','Esperienza di gilda','Expérience de guilde','Опыт гильдии','Lonca deneyimi','Pengalaman Gilda','Experiência da guilda','公会经验'],
 'XP unavailable':['EP nicht verfügbar','EXP no disponible','XP niet beschikbaar','PE non disponibili','EXP indisponible','Опыт недоступен','DP kullanılamıyor','XP tidak tersedia','EXP indisponível','经验不可用'],
 'Maximum Guild Level':['Maximale Gildenstufe','Nivel de gremio máximo','Maximaal gildeniveau','Livello di gilda massimo','Niveau de guilde maximal','Максимальный уровень гильдии','Maksimum lonca seviyesi','Level Gilda maksimum','Nível máximo da guilda','公会等级已满'],
 'Current priorities':['Aktuelle Prioritäten','Prioridades actuales','Huidige prioriteiten','Priorità attuali','Priorités actuelles','Текущие приоритеты','Güncel öncelikler','Prioritas saat ini','Prioridades atuais','当前优先事项'],
 'Ready to progress':['Bereit zum Ausbau','Listo para avanzar','Klaar voor voortgang','Pronto per progredire','Prêt à progresser','Готово к развитию','İlerlemeye hazır','Siap berkembang','Pronto para progredir','可升级'],
 'Bank ready':['Bankvorräte bereit','Banco listo','Bankvoorraden klaar','Banca pronta','Banque prête','Ресурсы банка готовы','Banka hazır','Bank siap','Banco pronto','公会仓库资源充足'],
 'Needs materials':['Materialien fehlen','Faltan materiales','Materialen nodig','Materiali mancanti','Matériaux manquants','Не хватает материалов','Malzeme gerekiyor','Butuh material','Faltam materiais','缺少材料'],
 'No skill point available':['Kein Fertigkeitspunkt verfügbar','Sin puntos de habilidad','Geen vaardigheidspunt beschikbaar','Nessun punto abilità disponibile','Aucun point de compétence disponible','Нет очков навыков','Beceri puanı yok','Poin keahlian tidak tersedia','Sem pontos de habilidade disponíveis','没有可用技能点'],
 'No ready upgrades':['Keine ausbaufertigen Verbesserungen','No hay mejoras listas','Geen upgrades gereed','Nessun miglioramento pronto','Aucune amélioration disponible','Нет готовых улучшений','Hazır yükseltme yok','Belum ada peningkatan siap','Nenhuma melhoria pronta','没有可用升级'],
 'No upgrades waiting for supplies':['Keine Verbesserungen warten auf Vorräte','Ninguna mejora espera suministros','Geen upgrades wachten op voorraden','Nessun miglioramento in attesa di materiali','Aucune amélioration en attente de ressources','Нет улучшений в ожидании ресурсов','Malzeme bekleyen yükseltme yok','Tidak ada peningkatan menunggu material','Nenhuma melhoria aguardando recursos','没有等待资源的升级'],
 'Guild progression data unavailable':['Gildenfortschrittsdaten nicht verfügbar','Datos de progreso no disponibles','Gildevoortgang niet beschikbaar','Dati di progresso non disponibili','Données de progression indisponibles','Данные развития гильдии недоступны','Lonca ilerleme verileri kullanılamıyor','Data kemajuan Gilda tidak tersedia','Dados de progresso indisponíveis','公会进度数据不可用'],
 'All upgrades':['Alle Verbesserungen','Todas las mejoras','Alle upgrades','Tutti i miglioramenti','Toutes les améliorations','Все улучшения','Tüm yükseltmeler','Semua peningkatan','Todas as melhorias','全部升级'],
 'Guild Bank':['Gildenbank','Banco del gremio','Gildebank','Banca di gilda','Banque de guilde','Банк гильдии','Lonca bankası','Bank Gilda','Banco da guilda','公会仓库'],
 'Guild Shop':['Gildenladen','Tienda del gremio','Gildewinkel','Negozio di gilda','Boutique de guilde','Магазин гильдии','Lonca dükkânı','Toko Gilda','Loja da guilda','公会商店'],
 'Guild Legacy':['Gildenvermächtnis','Legado del gremio','Gilde-erfenis','Eredità di gilda','Héritage de guilde','Наследие гильдии','Lonca mirası','Warisan Gilda','Legado da guilda','公会传承'],
 'Guild Skills':['Gildenfertigkeiten','Habilidades de gremio','Gildevaardigheden','Abilità di gilda','Compétences de guilde','Навыки гильдии','Lonca becerileri','Keahlian Gilda','Habilidades da guilda','公会技能'],
 'Guild Construction':['Gildenbau','Construcción del gremio','Gildebouw','Costruzioni di gilda','Construction de guilde','Строительство гильдии','Lonca inşaatı','Konstruksi Gilda','Construção da guilda','公会建设'],
 'View requirements':['Anforderungen ansehen','Ver requisitos','Vereisten bekijken','Vedi i requisiti','Voir les conditions','Посмотреть требования','Gereksinimleri gör','Lihat persyaratan','Ver requisitos','查看需求'],
 '{count} / {total} bank requirements ready':['{count} / {total} Bankanforderungen erfüllt','{count} / {total} requisitos del banco listos','{count} / {total} bankvereisten gereed','{count} / {total} requisiti della banca pronti','{count} / {total} conditions de banque remplies','{count} / {total} требований банка выполнено','{count} / {total} banka gereksinimi hazır','{count} / {total} persyaratan bank siap','{count} / {total} requisitos do banco prontos','{count} / {total} 仓库需求已满足'],
 'Missing: {materials}':['Fehlt: {materials}','Faltan: {materials}','Ontbreekt: {materials}','Mancano: {materials}','Manque : {materials}','Не хватает: {materials}','Eksik: {materials}','Kurang: {materials}','Faltam: {materials}','缺少：{materials}'],
 '{current} / {total} materials allocated':['{current} / {total} Materialien zugeteilt','{current} / {total} materiales asignados','{current} / {total} materialen toegewezen','{current} / {total} materiali assegnati','{current} / {total} matériaux affectés','{current} / {total} материалов выделено','{current} / {total} malzeme ayrıldı','{current} / {total} material dialokasikan','{current} / {total} materiais alocados','{current} / {total} 材料已分配'],
 '{count} active skills':['{count} aktive Fertigkeiten','{count} habilidades activas','{count} actieve vaardigheden','{count} abilità attive','{count} compétences actives','{count} активных навыков','{count} etkin beceri','{count} keahlian aktif','{count} habilidades ativas','{count} 个技能已启用'],
 '{count} skill points':['{count} Fertigkeitspunkte','{count} puntos de habilidad','{count} vaardigheidspunten','{count} punti abilità','{count} points de compétence','{count} очков навыков','{count} beceri puanı','{count} poin keahlian','{count} pontos de habilidade','{count} 技能点'],
 'Bank supplies are shared, not reserved.':['Bankvorräte sind geteilt, nicht reserviert.','Los recursos del banco son compartidos, no reservados.','Bankvoorraden zijn gedeeld, niet gereserveerd.','I materiali della banca sono condivisi, non riservati.','Les ressources de la banque sont partagées, non réservées.','Ресурсы банка общие, не зарезервированы.','Banka malzemeleri ortaktır, ayrılmamıştır.','Material bank dibagikan, tidak dicadangkan.','Os recursos do banco são compartilhados, não reservados.','仓库资源为共享资源，并未专门预留。'],
 'Hub':['Übersicht','Centro','Hub','Centro','Accueil','Центр','Merkez','Pusat','Central','主页'],
 'Progression':['Fortschritt','Progreso','Voortgang','Progressione','Progression','Развитие','İlerleme','Kemajuan','Progresso','进度'],
 'Activities':['Aktivitäten','Actividades','Activiteiten','Attività','Activités','Активности','Etkinlikler','Aktivitas','Atividades','活动'],
 'Members':['Mitglieder','Miembros','Leden','Membri','Membres','Участники','Üyeler','Anggota','Membros','成员'],
 'Skills':['Fertigkeiten','Habilidades','Vaardigheden','Abilità','Compétences','Навыки','Beceriler','Keahlian','Habilidades','技能'],
 'Construction':['Bau','Construcción','Bouw','Costruzione','Construction','Строительство','İnşaat','Konstruksi','Construção','建设'],
} as const satisfies Record<string,readonly [string,string,string,string,string,string,string,string,string,string]>;
export type GuildRedesignKey=keyof typeof rows;
export function guildRedesignText(language:Language,key:GuildRedesignKey,params:TranslationParams={}):string{
 const index=SUPPORTED_LANGUAGES.indexOf(language)-1;
 return interpolateTranslation(index<0?key:rows[key][index]??key,params);
}
