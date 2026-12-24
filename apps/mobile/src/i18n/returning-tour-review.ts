import {withIndonesian} from './indonesian';
import type {Language} from './languages';
import type {ReturningTourTopic} from '../core/returning-tour-review';
type Pair=readonly [title:string,body:string];
type Copy={title:string;previous:string;next:string;close:string;topics:Record<ReturningTourTopic,Pair>};
export const RETURNING_TOUR_COPY:Record<Language,Copy>=withIndonesian({
 en:{title:'What changed in 2.0?',previous:'Previous',next:'Next',close:'Close',topics:{
 progression:['Your progression','Character Level, Combat Level and the combined Class Mastery are distinct. Professions have their own levels.'],
 combat:['Combat and abilities','Review your class abilities, enemy mechanics and food setup before starting a hunt.'],
 equipment:['Equipment','Compare your owned gear and its stats before choosing an upgrade. Review the requirements for new equipment.'],
 professions:['Gathering and crafting','Check your profession level, available sources and recipe requirements before starting an activity.'],
 scouting:['Exploration and scouting','Review available routes and assignments in Exploration. Scouting reports and travel requirements are separate.'],
 objectives:['Your next goal','Open your Journal for current objectives. Revisit guidance through Help & Guide whenever needed.']}},
 de:{title:'Was ist neu in 2.0?',previous:'Zurück',next:'Weiter',close:'Schließen',topics:{
 progression:['Dein Fortschritt','Charakterstufe, Kampfstufe und gemeinsame Klassenmeisterschaft sind getrennt. Berufe haben eigene Stufen.'],
 combat:['Kampf und Fähigkeiten','Prüfe Klassenfähigkeiten, Gegnermechaniken und Nahrung vor einer Jagd.'],
 equipment:['Ausrüstung','Vergleiche deine Ausrüstung und Werte vor einer Verbesserung. Prüfe die Anforderungen neuer Ausrüstung.'],
 professions:['Sammeln und Handwerk','Prüfe Berufsstufe, verfügbare Quellen und Rezeptanforderungen vor einer Aktivität.'],
 scouting:['Erkundung und Spähtrupps','Prüfe verfügbare Routen und Aufträge in der Erkundung. Berichte und Reiseanforderungen sind getrennt.'],
 objectives:['Dein nächstes Ziel','Öffne dein Tagebuch für aktuelle Ziele. Unter Hilfe & Guide findest du die Anleitungen erneut.']}},
 es:{title:'¿Qué ha cambiado en 2.0?',previous:'Anterior',next:'Siguiente',close:'Cerrar',topics:{
 progression:['Tu progreso','El nivel de personaje, el nivel de combate y la maestría de clase unificada son distintos. Las profesiones tienen sus propios niveles.'],
 combat:['Combate y habilidades','Revisa tus habilidades, las mecánicas de los enemigos y la comida antes de cazar.'],
 equipment:['Equipo','Compara tu equipo y sus atributos antes de elegir una mejora. Revisa los requisitos del equipo nuevo.'],
 professions:['Recolección y artesanía','Comprueba tu nivel de profesión, las fuentes disponibles y los requisitos de recetas antes de empezar.'],
 scouting:['Exploración y reconocimiento','Consulta las rutas y misiones disponibles en Exploración. Los informes y los requisitos de viaje son independientes.'],
 objectives:['Tu próximo objetivo','Abre el diario para ver los objetivos actuales. Consulta Ayuda y guía cuando lo necesites.']}},
 nl:{title:'Wat is er veranderd in 2.0?',previous:'Vorige',next:'Volgende',close:'Sluiten',topics:{
 progression:['Je voortgang','Je personageniveau, gevechtsniveau en gecombineerde klassemeesterschap zijn afzonderlijk. Beroepen hebben eigen niveaus.'],
 combat:['Gevechten en vaardigheden','Bekijk je klassevaardigheden, vijandmechanieken en voedselinstellingen voordat je gaat jagen.'],
 equipment:['Uitrusting','Vergelijk je uitrusting en statistieken voordat je een verbetering kiest. Bekijk de vereisten voor nieuwe uitrusting.'],
 professions:['Verzamelen en maken','Controleer je beroepsniveau, beschikbare bronnen en receptvereisten voordat je begint.'],
 scouting:['Verkenning en scouting','Bekijk beschikbare routes en opdrachten bij Verkenning. Scoutingrapporten en reisvereisten staan los van elkaar.'],
 objectives:['Je volgende doel','Open je dagboek voor actuele doelen. Bekijk de uitleg opnieuw via Hulp & gids wanneer je wilt.']}},
 it:{title:'Cosa cambia nella 2.0?',previous:'Indietro',next:'Avanti',close:'Chiudi',topics:{
 progression:['I tuoi progressi','Livello del personaggio, livello di combattimento e maestria di classe unificata sono distinti. Le professioni hanno livelli propri.'],
 combat:['Combattimento e abilità','Controlla le abilità di classe, le meccaniche dei nemici e il cibo prima di cacciare.'],
 equipment:['Equipaggiamento','Confronta equipaggiamento e statistiche prima di scegliere un miglioramento. Controlla i requisiti dei nuovi oggetti.'],
 professions:['Raccolta e artigianato','Controlla livello della professione, fonti disponibili e requisiti delle ricette prima di iniziare.'],
 scouting:['Esplorazione e ricognizione','Consulta percorsi e incarichi disponibili in Esplorazione. I rapporti e i requisiti di viaggio sono separati.'],
 objectives:['Il tuo prossimo obiettivo','Apri il diario per gli obiettivi attuali. Rivedi le istruzioni in Aiuto e guida quando vuoi.']}},
 fr:{title:'Quoi de neuf dans la 2.0 ?',previous:'Précédent',next:'Suivant',close:'Fermer',topics:{
 progression:['Votre progression','Niveau du personnage, niveau de combat et maîtrise de classe unifiée sont distincts. Les métiers ont leurs propres niveaux.'],
 combat:['Combat et capacités','Vérifiez vos capacités, les mécaniques des ennemis et la nourriture avant une chasse.'],
 equipment:['Équipement','Comparez votre équipement et ses statistiques avant une amélioration. Vérifiez les conditions des nouveaux objets.'],
 professions:['Récolte et artisanat','Vérifiez le niveau de métier, les sources disponibles et les conditions des recettes avant de commencer.'],
 scouting:['Exploration et reconnaissance','Consultez les itinéraires et missions disponibles dans Exploration. Les rapports et conditions de voyage sont distincts.'],
 objectives:['Votre prochain objectif','Ouvrez le journal pour les objectifs actuels. Retrouvez les explications dans Aide et guide à tout moment.']}},
 ru:{title:'Что изменилось в 2.0?',previous:'Назад',next:'Далее',close:'Закрыть',topics:{
 progression:['Ваш прогресс','Уровень персонажа, боевой уровень и объединённое мастерство класса различаются. У профессий свои уровни.'],
 combat:['Бой и способности','Перед охотой проверьте способности класса, механики врагов и настройки еды.'],
 equipment:['Снаряжение','Сравните снаряжение и характеристики перед улучшением. Проверьте требования новых предметов.'],
 professions:['Сбор и ремесло','Перед началом проверьте уровень профессии, доступные источники и требования рецептов.'],
 scouting:['Исследование и разведка','Проверьте доступные маршруты и задания в разделе исследования. Отчёты и условия путешествия различаются.'],
 objectives:['Следующая цель','Откройте журнал для просмотра текущих целей. Вернитесь к инструкциям в разделе помощи в любое время.']}},
 tr:{title:'2.0 sürümünde neler değişti?',previous:'Önceki',next:'Sonraki',close:'Kapat',topics:{
 progression:['İlerlemen','Karakter seviyesi, savaş seviyesi ve birleşik sınıf ustalığı farklıdır. Mesleklerin kendi seviyeleri vardır.'],
 combat:['Savaş ve yetenekler','Avlanmadan önce sınıf yeteneklerini, düşman mekaniklerini ve yiyecek ayarlarını incele.'],
 equipment:['Ekipman','Yükseltme seçmeden önce ekipmanını ve özelliklerini karşılaştır. Yeni ekipmanın gereksinimlerini incele.'],
 professions:['Toplama ve üretim','Başlamadan önce meslek seviyeni, erişilebilir kaynakları ve tarif gereksinimlerini kontrol et.'],
 scouting:['Keşif ve izcilik','Keşif bölümündeki kullanılabilir rotaları ve görevleri incele. İzcilik raporları ile seyahat şartları ayrıdır.'],
 objectives:['Sonraki hedefin','Güncel hedeflerin için günlüğü aç. İstediğin zaman Yardım ve rehber bölümündeki açıklamalara dönebilirsin.']}},pt:{title:'O que mudou na 2.0?',previous:'Anterior',next:'Próximo',close:'Fechar',topics:{progression:['Seu progresso','Nível de personagem, Nível de combate e a Maestria de classe combinada são coisas diferentes. As profissões têm níveis próprios.'],combat:['Combate e habilidades','Revise as habilidades da classe, as mecânicas dos inimigos e a comida antes de começar uma caçada.'],equipment:['Equipamento','Compare seu equipamento e os atributos antes de melhorar. Confira os requisitos de equipamentos novos.'],professions:['Coleta e criação','Confira seu nível de profissão, as fontes disponíveis e os requisitos da receita antes de começar.'],scouting:['Exploração e reconhecimento','Veja as rotas e tarefas disponíveis em Exploração. Relatórios de reconhecimento e requisitos de viagem são separados.'],objectives:['Sua próxima meta','Abra o Diário para ver os objetivos atuais. Reveja as orientações em Ajuda e guia quando precisar.']}},
});
