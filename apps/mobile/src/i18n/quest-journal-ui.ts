import {idText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';
import {fillGap,interpolateTranslation,type TranslationParams} from './translator';
import {progressionText} from './progression';

/** Fixed, authored Journal UI copy. Unknown/server-provided content falls back through
 * the existing progression catalog and then English, without translating dynamic values.
 * Columns: de, es, nl, it, fr, ru, tr. */
type SevenLocales=readonly [string,string,string,string,string,string,string];
export const questJournalUiRows={
  "Skill Paths": ["Fertigkeitspfade","Rutas de habilidades","Vaardigheidspaden","Percorsi delle abilità","Parcours de compétences","Пути навыков","Beceri yolları"],
  "Recruit your first companion": ["Rekrutiere deinen ersten Gefährten","Recluta a tu primer compañero","Rekruteer je eerste metgezel","Recluta il tuo primo compagno","Recrutez votre premier compagnon","Наймите первого спутника","İlk yoldaşını al"],
  "Next step": ["Nächster Schritt","Siguiente paso","Volgende stap","Prossimo passo","Étape suivante","Следующий шаг","Sonraki adım"],
  "Requirements": ["Voraussetzungen","Requisitos","Vereisten","Requisiti","Prérequis","Требования","Gereksinimler"],

  "Send a companion on an Exploration mission and collect its rewards.": ["Schicke einen Gefährten auf eine Erkundungsmission und hole die Belohnungen ab.","Envía a un compañero a una misión de exploración y recoge sus recompensas.","Stuur een metgezel op een verkenningsmissie en verzamel de beloningen.","Invia un compagno in missione di esplorazione e riscuoti le ricompense.","Envoie un compagnon en mission d'exploration et récupère ses récompenses.","Отправь спутника на исследовательское задание и забери награды.","Bir yoldaşı keşif görevine gönder ve ödüllerini topla."],
  "Reach Exploration level 5 through companion missions.": ["Erreiche Erkundungsstufe 5 durch Gefährtenmissionen.","Alcanza el nivel 5 de exploración con misiones de compañeros.","Bereik verkenningsniveau 5 via metgezelmissies.","Raggiungi il livello 5 di esplorazione con le missioni dei compagni.","Atteins le niveau 5 d'exploration grâce aux missions de compagnons.","Достигни 5-го уровня исследования через задания спутников.","Yoldaş görevleriyle keşif seviyesini 5'e çıkar."],
  "Companions → Exploration → discoveries": ["Gefährten → Erkundung → Entdeckungen","Compañeros → exploración → descubrimientos","Metgezellen → verkenning → ontdekkingen","Compagni → esplorazione → scoperte","Compagnons → exploration → découvertes","Спутники → исследование → открытия","Yoldaşlar → keşif → keşifler"],
  "Practiced": ["Geübt","Practicado","Geoefend","Praticato","Pratiqué","Освоено","Pratik yapıldı"],
  "Keep training": ["Weiter trainieren","Sigue entrenando","Blijf trainen","Continua ad allenarti","Continuez l'entraînement","Продолжайте тренироваться","Antrenmana devam et"],
  "Ready to try": ["Bereit zum Ausprobieren","Listo para probar","Klaar om te proberen","Pronto da provare","Prêt à essayer","Можно попробовать","Denemeye hazır"],
  "Coming later": ["Kommt später","Llegará más tarde","Komt later","In arrivo più avanti","Plus tard","Позже","Daha sonra"],
  "Gather & explore": ["Sammeln & erkunden","Recolectar y explorar","Verzamelen & verkennen","Raccogli ed esplora","Récolter et explorer","Сбор и исследование","Topla ve keşfet"],
  "Make & prepare": ["Herstellen & vorbereiten","Fabricar y preparar","Maken & voorbereiden","Crea e prepara","Fabriquer et préparer","Создание и подготовка","Üret ve hazırla"],
  "Deeper skills": ["Vertiefte Fertigkeiten","Habilidades avanzadas","Diepere vaardigheden","Abilità avanzate","Compétences avancées","Углублённые навыки","İleri beceriler"],
  "How it connects": ["So hängt es zusammen","Cómo se conecta","Hoe het samenhangt","Come si collega","Comment ça s'articule","Как это связано","Nasıl bağlanır"],
  "Weekly boss": ["Wochenboss","Jefe semanal","Weekbaas","Boss settimanale","Boss hebdomadaire","Еженедельный босс","Haftalık boss"],
  "Act progress": ["Aktfortschritt","Progreso del acto","Voortgang akte","Progresso atto","Progression de l'acte","Прогресс акта","Perde ilerlemesi"],
  "Story progress": ["Storyfortschritt","Progreso de la historia","Verhaalvoortgang","Progresso storia","Progression de l'histoire","Прогресс истории","Hikâye ilerlemesi"],
  "Reward ready": ["Belohnung bereit","Recompensa lista","Beloning gereed","Ricompensa pronta","Récompense prête","Награда готова","Ödül hazır"],
  "Current objective": ["Aktuelles Ziel","Objetivo actual","Huidig doel","Obiettivo attuale","Objectif actuel","Текущая цель","Mevcut hedef"],
  "The chronicle": ["Die Chronik","La crónica","De kroniek","La cronaca","La chronique","Хроника","Günce"],
  "Next frontier": ["Nächstes Gebiet","Siguiente frontera","Volgend grensgebied","Prossima frontiera","Prochaine frontière","Новый рубеж","Sonraki sınır"],
  "Story chapters": ["Storykapitel","Capítulos de la historia","Verhaalhoofdstukken","Capitoli della storia","Chapitres de l'histoire","Главы истории","Hikâye bölümleri"],
  "Personal quests": ["Persönliche Quests","Misiones personales","Persoonlijke missies","Missioni personali","Quêtes personnelles","Личные задания","Kişisel görevler"],
  "Challenge list": ["Herausforderungen","Lista de desafíos","Uitdagingen","Elenco sfide","Liste des défis","Список испытаний","Mücadele listesi"],
  "Story chapter": ["Storykapitel","Capítulo de la historia","Verhaalhoofdstuk","Capitolo della storia","Chapitre de l'histoire","Глава истории","Hikâye bölümü"],
  "Weekly contract": ["Wochenauftrag","Contrato semanal","Weekcontract","Contratto settimanale","Contrat hebdomadaire","Еженедельный контракт","Haftalık sözleşme"],
  "Personal quest": ["Persönliche Quest","Misión personal","Persoonlijke missie","Missione personale","Quête personnelle","Личное задание","Kişisel görev"],
  "Class challenge": ["Klassenherausforderung","Desafío de clase","Klasse-uitdaging","Sfida di classe","Défi de classe","Испытание класса","Sınıf mücadelesi"],
  "New discovery": ["Neue Entdeckung","Nuevo descubrimiento","Nieuwe ontdekking","Nuova scoperta","Nouvelle découverte","Новая находка","Yeni keşif"],
  "Choose one reward": ["Eine Belohnung wählen","Elige una recompensa","Kies één beloning","Scegli una ricompensa","Choisissez une récompense","Выберите одну награду","Bir ödül seç"],
  "Hunt order": ["Jagdauftrag","Encargo de caza","Jachtopdracht","Incarico di caccia","Ordre de chasse","Охотничий заказ","Av görevi"],
  "Regional problem": ["Regionales Problem","Problema regional","Regionaal probleem","Problema regionale","Problème régional","Региональная проблема","Bölgesel sorun"],
  "Work order": ["Arbeitsauftrag","Encargo de trabajo","Werkopdracht","Incarico di lavoro","Ordre de travail","Рабочий заказ","Çalışma görevi"],
  "Recommended next": ["Als Nächstes empfohlen","Siguiente paso recomendado","Volgende aanbevolen","Consigliato ora","Prochaine étape conseillée","Рекомендуется дальше","Sonraki öneri"],
  "Weekly assignments": ["Wochenaufträge","Encargos semanales","Weekopdrachten","Incarichi settimanali","Missions hebdomadaires","Еженедельные задания","Haftalık görevler"],
  "Processing": ["Wird verarbeitet","Procesando","Wordt verwerkt","In elaborazione","En cours","Обработка","İşleniyor"],
  "Act": ["Akt","Acto","Akte","Atto","Acte","Акт","Perde"],
  "Chapter": ["Kapitel","Capítulo","Hoofdstuk","Capitolo","Chapitre","Глава","Bölüm"],
  "Rewards": ["Belohnungen","Recompensas","Beloningen","Ricompense","Récompenses","Награды","Ödüller"],
  "Objective": ["Ziel","Objetivo","Doel","Obiettivo","Objectif","Цель","Hedef"],
  "Class": ["Klasse","Clase","Klasse","Classe","Classe","Класс","Sınıf"],
  "Claimed": ["Abgeholt","Reclamado","Opgehaald","Riscattato","Récupéré","Получено","Alındı"],
  "Ready": ["Bereit","Listo","Gereed","Pronto","Prêt","Готово","Hazır"],
  "Active": ["Aktiv","Activo","Actief","Attivo","Actif","Активно","Aktif"],
  "Complete": ["Abgeschlossen","Completo","Voltooid","Completo","Terminé","Выполнено","Tamamlandı"],
  "Locked": ["Gesperrt","Bloqueado","Vergrendeld","Bloccato","Verrouillé","Закрыто","Kilitli"],
  "Weekly": ["Wöchentlich","Semanal","Wekelijks","Settimanale","Hebdomadaire","Еженедельно","Haftalık"],
  "Daily": ["Täglich","Diario","Dagelijks","Giornaliero","Quotidien","Ежедневно","Günlük"],
  "Monthly": ["Monatlich","Mensual","Maandelijks","Mensile","Mensuel","Ежемесячно","Aylık"],
  "Total": ["Gesamt","Total","Totaal","Totale","Total","Всего","Toplam"],
  "Journal": ["Tagebuch","Diario","Dagboek","Diario","Journal","Журнал","Günlük"],
  "Chronicle": ["Chronik","Crónica","Kroniek","Cronaca","Chronique","Хроника","Kronik"],
  "Records": ["Rekorde","Récords","Records","Record","Records","Рекорды","Rekorlar"],
  "Quests": ["Quests","Misiones","Missies","Missioni","Quêtes","Задания","Görevler"],
  "PERSONAL QUESTS": ["PERSÖNLICHE QUESTS","MISIONES PERSONALES","PERSOONLIJKE MISSIES","MISSIONI PERSONALI","QUÊTES PERSONNELLES","ЛИЧНЫЕ ЗАДАНИЯ","KİŞİSEL GÖREVLER"],
  "PERSONAL QUEST": ["PERSÖNLICHE QUEST","MISIÓN PERSONAL","PERSOONLIJKE MISSIE","MISSIONE PERSONALE","QUÊTE PERSONNELLE","ЛИЧНОЕ ЗАДАНИЕ","KİŞİSEL GÖREV"],
  "Daily, weekly and monthly quests and contracts": ["Tägliche, wöchentliche und monatliche Quests und Aufträge","Misiones y contratos diarios, semanales y mensuales","Dagelijkse, wekelijkse en maandelijkse opdrachten en contracten","Missioni e contratti giornalieri, settimanali e mensili","Quêtes et contrats quotidiens, hebdomadaires et mensuels","Ежедневные, еженедельные и ежемесячные задания и контракты","Günlük, haftalık ve aylık görevler ve sözleşmeler"],
  "Story chapters, discoveries and records": ["Geschichtskapitel, Entdeckungen und Rekorde","Capítulos de historia, descubrimientos y récords","Verhaalhoofdstukken, ontdekkingen en records","Capitoli della storia, scoperte e record","Chapitres de l’histoire, découvertes et records","Главы истории, открытия и рекорды","Hikâye bölümleri, keşifler ve rekorlar"],
  "{count} chapter rewards ready": ["{count} Kapitelbelohnungen bereit","{count} recompensas de capítulo listas","{count} hoofdstukbeloningen klaar","{count} ricompense dei capitoli pronte","{count} récompenses de chapitre disponibles","{count} наград за главы готовы","{count} bölüm ödülü hazır"],
  "Skill XP": ["Fertigkeits-EP","EXP de habilidad","Vaardigheids-XP","PE abilità","XP de compétence","Опыт навыка","Beceri XP"],
  "Choose reward": ["Belohnung wählen","Elegir recompensa","Beloning kiezen","Scegli ricompensa","Choisir une récompense","Выбрать награду","Ödül seç"],
  "Choose": ["Wählen","Elegir","Kiezen","Scegli","Choisir","Выбрать","Seç"],
  "Go to Faith": ["Zum Glauben","Ir a Fe","Naar Geloof","Vai a Fede","Aller à Foi","К Вере","İnanç'a git"],
  "Go to Exploration": ["Zur Erkundung","Ir a Exploración","Naar Verkenning","Vai a Esplorazione","Aller à Exploration","К Исследованию","Keşif'e git"],
  "Go to Gathering": ["Zum Sammeln","Ir a Recolección","Naar Verzamelen","Vai a Raccolta","Aller à Récolte","К Сбору ресурсов","Toplamaya git"],
  "Go to Crafting": ["Zum Handwerk","Ir a Fabricación","Naar Vervaardigen","Vai ad Artigianato","Aller à Artisanat","К Ремеслу","Üretime git"],
  "Go to Cooking": ["Zum Kochen","Ir a Cocina","Naar Koken","Vai a Cucina","Aller à Cuisine","К Кулинарии","Aşçılığa git"],
  "Go to Alchemy": ["Zur Alchemie","Ir a Alquimia","Naar Alchemie","Vai ad Alchimia","Aller à Alchimie","К Алхимии","Simyaya git"],
  "Go to Smithing": ["Zur Schmiedekunst","Ir a Herrería","Naar Smeden","Vai a Forgiatura","Aller à Forge","К Кузнечному делу","Demirciliğe git"],
  "Go to Tailoring": ["Zur Schneiderei","Ir a Sastrería","Naar Kleermakerij","Vai a Sartoria","Aller à Couture","К Портняжному делу","Terziliğe git"],
  "Go to Enchanting": ["Zur Verzauberung","Ir a Encantamiento","Naar Betoveren","Vai a Incantamento","Aller à Enchantement","К Зачарованию","Büyülemeye git"],
  "Go to Combat": ["Zum Kampf","Ir a Combate","Naar Gevechten","Vai a Combattimento","Aller au Combat","К Бою","Savaşa git"],
  "Open Events": ["Events öffnen","Abrir Eventos","Evenementen openen","Apri Eventi","Ouvrir les Événements","Открыть события","Etkinlikleri aç"],
  "Open Inventory": ["Inventar öffnen","Abrir Inventario","Inventaris openen","Apri Inventario","Ouvrir l’Inventaire","Открыть инвентарь","Envanteri aç"],
  "Open Sunscar": ["Sunscar öffnen","Abrir Sunscar","Sunscar openen","Apri Sunscar","Ouvrir Sunscar","Открыть Sunscar","Sunscar'ı aç"],
  "Regional story leads continue in the World.": ["Weitere Hinweise zur regionalen Geschichte findest du in der Welt.","Sigue las pistas de la historia regional en Mundo.","Regionale verhaalsporen gaan verder in de Wereld.","Gli indizi della storia regionale continuano nel Mondo.","Les pistes de l'histoire régionale se poursuivent dans le Monde.","Региональные сюжетные следы продолжаются в разделе «Мир».","Bölgesel hikâye ipuçları Dünya bölümünde devam ediyor."],
  "Follow the oathglass signal into Sunscar.": ["Folge dem Eidglas-Signal nach Sunscar.","Sigue la señal del cristal jurado hasta Sunscar.","Volg het Eedglas-signaal naar Sunscar.","Segui il segnale del vetro del giuramento fino a Sunscar.","Suivez le signal du verre du serment jusqu’à Sunscar.","Следуйте за сигналом клятвостекла в Sunscar.","Yemin Camı sinyalini Sunscar'a kadar izle."],
  "NEXT FRONTIER": ["NÄCHSTES GEBIET","SIGUIENTE FRONTERA","VOLGEND GRENSGEBIED","PROSSIMA FRONTIERA","PROCHAINE FRONTIÈRE","НОВЫЙ РУБЕЖ","SONRAKİ SINIR"],
  "ACT PROGRESS": ["AKTFORTSCHRITT","PROGRESO DEL ACTO","VOORTGANG AKTE","PROGRESSO ATTO","PROGRESSION DE L'ACTE","ПРОГРЕСС АКТА","PERDE İLERLEMESİ"],
  "STORY PROGRESS": ["STORYFORTSCHRITT","PROGRESO DE LA HISTORIA","VERHAALVOORTGANG","PROGRESSO STORIA","PROGRESSION DE L'HISTOIRE","ПРОГРЕСС ИСТОРИИ","HİKÂYE İLERLEMESİ"],
  "The Asterfall chronicle is complete": ["Die Chronik von Asterfall ist abgeschlossen","Has completado la crónica de Asterfall","De kroniek van Asterfall is voltooid","La cronaca di Asterfall è completa","La chronique d’Asterfall est terminée","Хроника Asterfall завершена","Asterfall Güncesi tamamlandı"],
  "The road leads onward to Sunscar.": ["Der Weg führt weiter nach Sunscar.","El camino continúa hacia Sunscar.","De weg leidt verder naar Sunscar.","La strada prosegue verso Sunscar.","La route mène désormais à Sunscar.","Дорога ведёт дальше, в Sunscar.","Yol Sunscar'a uzanıyor."],
  "THE CHRONICLE": ["DIE CHRONIK","LA CRÓNICA","DE KRONIEK","LA CRONACA","LA CHRONIQUE","ХРОНИКА","GÜNCE"],
  "Recovered clues": ["Entdeckte Hinweise","Pistas descubiertas","Gevonden aanwijzingen","Indizi recuperati","Indices retrouvés","Найденные улики","Bulunan ipuçları"],
  "Read recovered pages": ["Gefundene Seiten lesen","Leer páginas recuperadas","Gevonden pagina's lezen","Leggi le pagine recuperate","Lire les pages retrouvées","Читать найденные страницы","Bulunan sayfaları oku"],
  "Hide recovered pages": ["Gefundene Seiten verbergen","Ocultar páginas recuperadas","Gevonden pagina's verbergen","Nascondi le pagine recuperate","Masquer les pages retrouvées","Скрыть найденные страницы","Bulunan sayfaları gizle"],
  "No clues recovered yet. Claim story rewards to uncover the old oath.": ["Noch keine Hinweise gefunden. Hole Storybelohnungen ab, um den alten Eid zu enträtseln.","Aún no has descubierto pistas. Reclama las recompensas de la historia para desentrañar el antiguo juramento.","Nog geen aanwijzingen gevonden. Claim verhaalbeloningen om de oude eed te ontrafelen.","Nessun indizio trovato. Riscatta le ricompense della storia per scoprire l'antico giuramento.","Aucun indice retrouvé. Récupérez les récompenses de l'histoire pour percer l'ancien serment.","Пока нет найденных улик. Получайте награды сюжета, чтобы раскрыть древнюю клятву.","Henüz ipucu bulunmadı. Eski yemini çözmek için hikâye ödüllerini al."],
  "NEW DISCOVERY": ["NEUE ENTDECKUNG","NUEVO DESCUBRIMIENTO","NIEUWE ONTDEKKING","NUOVA SCOPERTA","NOUVELLE DÉCOUVERTE","НОВАЯ НАХОДКА","YENİ KEŞİF"],
  "Complete earlier chapters to read this story page.": ["Schließe frühere Kapitel ab, um diese Storyseite zu lesen.","Completa los capítulos anteriores para leer esta página de la historia.","Voltooi eerdere hoofdstukken om deze verhaalpagina te lezen.","Completa i capitoli precedenti per leggere questa pagina di storia.","Terminez les chapitres précédents pour lire cette page de l'histoire.","Завершите предыдущие главы, чтобы прочитать эту страницу истории.","Bu hikâye sayfasını okumak için önceki bölümleri tamamla."],
  "CHAPTER": ["KAPITEL","CAPÍTULO","HOOFDSTUK","CAPITOLO","CHAPITRE","ГЛАВА","BÖLÜM"],
  "Could not claim reward. Please try again.": [
    "Belohnung konnte nicht abgeholt werden. Bitte erneut versuchen.",
    "No se pudo reclamar la recompensa. Inténtalo de nuevo.",
    "Beloning claimen mislukt. Probeer het opnieuw.",
    "Impossibile riscattare la ricompensa. Riprova.",
    "Impossible de récupérer la récompense. Réessayez.",
    "Не удалось получить награду. Повторите попытку.",
    "Ödül alınamadı. Tekrar dene."
  ],
  "Quest Journal": [
    "Questtagebuch",
    "Diario de misiones",
    "Missiedagboek",
    "Diario delle missioni",
    "Journal des quêtes",
    "Журнал заданий",
    "Görev Günlüğü"
  ],
  "Your next chapter, story progress and rewards.": [
    "Dein nächstes Kapitel, dein Storyfortschritt und deine Belohnungen.",
    "Tu próximo capítulo, progreso de la historia y recompensas.",
    "Je volgende hoofdstuk, voortgang en beloningen.",
    "Il prossimo capitolo, i progressi e le ricompense.",
    "Votre prochain chapitre, votre progression et vos récompenses.",
    "Следующая глава, прогресс истории и награды.",
    "Sonraki bölümün, hikâye ilerlemen ve ödüllerin."
  ],
  "Weekly Contracts": [
    "Wochenaufträge",
    "Contratos semanales",
    "Weekcontracten",
    "Contratti settimanali",
    "Contrats hebdomadaires",
    "Еженедельные контракты",
    "Haftalık Sözleşmeler"
  ],
  "Weekly assignments and automatic reward processing.": [
    "Wöchentliche Aufträge mit automatischer Belohnungsvergabe.",
    "Encargos semanales con entrega automática de recompensas.",
    "Wekelijkse opdrachten met automatische beloningsverwerking.",
    "Incarichi settimanali con assegnazione automatica delle ricompense.",
    "Missions hebdomadaires et attribution automatique des récompenses.",
    "Еженедельные задания с автоматической выдачей наград.",
    "Haftalık görevler ve otomatik ödül dağıtımı."
  ],
  "Your daily, weekly and monthly class objectives.": [
    "Deine täglichen, wöchentlichen und monatlichen Klassenziele.",
    "Tus objetivos de clase diarios, semanales y mensuales.",
    "Je dagelijkse, wekelijkse en maandelijkse klassedoelen.",
    "I tuoi obiettivi di classe giornalieri, settimanali e mensili.",
    "Vos objectifs de classe quotidiens, hebdomadaires et mensuels.",
    "Ежедневные, еженедельные и ежемесячные цели класса.",
    "Günlük, haftalık ve aylık sınıf hedeflerin."
  ],
  "Dismiss": [
    "Schließen",
    "Cerrar",
    "Sluiten",
    "Chiudi",
    "Fermer",
    "Закрыть",
    "Kapat"
  ],
  "REWARDS SECURED": [
    "BELOHNUNGEN ERHALTEN",
    "RECOMPENSAS OBTENIDAS",
    "BELONINGEN ONTVANGEN",
    "RICOMPENSE OTTENUTE",
    "RÉCOMPENSES OBTENUES",
    "НАГРАДЫ ПОЛУЧЕНЫ",
    "ÖDÜLLER ALINDI"
  ],
  "The story continues": [
    "Die Geschichte geht weiter",
    "La historia continúa",
    "Het verhaal gaat verder",
    "La storia continua",
    "L'histoire continue",
    "История продолжается",
    "Hikâye Devam Ediyor"
  ],
  "CURRENT OBJECTIVE": [
    "AKTUELLES ZIEL",
    "OBJETIVO ACTUAL",
    "HUIDIG DOEL",
    "OBIETTIVO ATTUALE",
    "OBJECTIF ACTUEL",
    "ТЕКУЩАЯ ЦЕЛЬ",
    "MEVCUT HEDEF"
  ],
  "Claim rewards": [
    "Belohnungen abholen",
    "Reclamar recompensas",
    "Beloningen claimen",
    "Riscatta ricompense",
    "Récupérer les récompenses",
    "Получить награды",
    "Ödülleri al"
  ],
  "View objective": [
    "Ziel ansehen",
    "Ver objetivo",
    "Doel bekijken",
    "Visualizza obiettivo",
    "Voir l'objectif",
    "Посмотреть цель",
    "Hedefi görüntüle"
  ],
  "STORY CHAPTERS": [
    "STORYKAPITEL",
    "CAPÍTULOS DE LA HISTORIA",
    "VERHAALHOOFDSTUKKEN",
    "CAPITOLI DELLA STORIA",
    "CHAPITRES DE L'HISTOIRE",
    "ГЛАВЫ ИСТОРИИ",
    "HİKÂYE BÖLÜMLERİ"
  ],
  "total": [
    "gesamt",
    "en total",
    "totaal",
    "totali",
    "au total",
    "всего",
    "toplam"
  ],
  "Search chapters…": [
    "Kapitel suchen…",
    "Buscar capítulos…",
    "Hoofdstukken zoeken…",
    "Cerca capitoli…",
    "Rechercher des chapitres…",
    "Поиск глав…",
    "Bölüm ara…"
  ],
  "Change the filter or search to see more chapters.": [
    "Filter oder Suche ändern, um weitere Kapitel zu sehen.",
    "Cambia el filtro o la búsqueda para consultar más capítulos.",
    "Wijzig het filter of de zoekopdracht om meer hoofdstukken te zien.",
    "Cambia il filtro o la ricerca per vedere altri capitoli.",
    "Modifiez le filtre ou la recherche pour voir d'autres chapitres.",
    "Измените фильтр или запрос, чтобы найти другие главы.",
    "Daha fazla bölüm görmek için filtreyi veya aramayı değiştir."
  ],
  "WEEKLY CONTRACT BOARD": [
    "WOCHENAUFTRÄGE",
    "TABLÓN DE CONTRATOS SEMANALES",
    "BORD VOOR WEEKCONTRACTEN",
    "BACHECA DEI CONTRATTI SETTIMANALI",
    "TABLEAU DES CONTRATS HEBDOMADAIRES",
    "ДОСКА ЕЖЕНЕДЕЛЬНЫХ КОНТРАКТОВ",
    "HAFTALIK SÖZLEŞME PANOSU"
  ],
  "Assignments complete": [
    "Aufträge abgeschlossen",
    "Encargos completados",
    "Opdrachten voltooid",
    "Incarichi completati",
    "Missions terminées",
    "Задания выполнены",
    "Görevler Tamamlandı"
  ],
  "rewards pending processing": [
    "Belohnungen werden verarbeitet",
    "recompensas pendientes de procesar",
    "beloningen worden verwerkt",
    "ricompense in elaborazione",
    "récompenses en cours de traitement",
    "наград ожидают обработки",
    "ödül işlenmeyi bekliyor"
  ],
  "Your focused weekly job expired. Showing the latest board.": [
    "Dein ausgewählter Wochenauftrag ist abgelaufen. Die aktuelle Übersicht wird angezeigt.",
    "El encargo semanal que seguías ha caducado. Se muestra el tablón actual.",
    "Je geselecteerde weekopdracht is verlopen. Het nieuwste bord wordt getoond.",
    "L'incarico settimanale selezionato è scaduto. Ecco la bacheca aggiornata.",
    "Votre mission hebdomadaire sélectionnée a expiré. Voici le tableau actuel.",
    "Выбранное еженедельное задание истекло. Показана новая доска.",
    "Seçili haftalık görev sona erdi. Güncel pano gösteriliyor."
  ],
  "RECOMMENDED NEXT": [
    "ALS NÄCHSTES EMPFOHLEN",
    "SIGUIENTE PASO RECOMENDADO",
    "VOLGENDE AANBEVOLEN",
    "CONSIGLIATO ORA",
    "PROCHAINE ÉTAPE CONSEILLÉE",
    "РЕКОМЕНДУЕТСЯ ДАЛЬШЕ",
    "SONRAKİ ÖNERİ"
  ],
  "View job": [
    "Auftrag ansehen",
    "Ver encargo",
    "Opdracht bekijken",
    "Vedi incarico",
    "Voir la mission",
    "Посмотреть задание",
    "Görevi görüntüle"
  ],
  "WEEKLY ASSIGNMENTS": [
    "WOCHENAUFTRÄGE",
    "ENCARGOS SEMANALES",
    "WEEKOPDRACHTEN",
    "INCARICHI SETTIMANALI",
    "MISSIONS HEBDOMADAIRES",
    "ЕЖЕНЕДЕЛЬНЫЕ ЗАДАНИЯ",
    "HAFTALIK GÖREVLER"
  ],
  "Automatic rewards": [
    "Automatische Belohnungen",
    "Recompensas automáticas",
    "Automatische beloningen",
    "Ricompense automatiche",
    "Récompenses automatiques",
    "Автоматические награды",
    "Otomatik Ödüller"
  ],
  "Finish every posting for the full weekly board completion reward. Contract rewards are processed automatically.": [
    "Schließe alle Wochenaufträge ab, um die volle Wochenprämie zu erhalten. Auftragsbelohnungen werden automatisch vergeben.",
    "Completa todos los encargos del tablón para obtener la recompensa semanal de finalización. Las recompensas de los contratos se procesan automáticamente.",
    "Voltooi alle opdrachten voor de volledige weekbeloning. Contractbeloningen worden automatisch verwerkt.",
    "Completa tutti gli incarichi per la ricompensa settimanale completa. Le ricompense vengono assegnate automaticamente.",
    "Terminez toutes les missions pour obtenir la récompense hebdomadaire complète. Les contrats sont récompensés automatiquement.",
    "Выполните все задания, чтобы получить полную недельную награду. Награды за контракты выдаются автоматически.",
    "Tam haftalık pano ödülünü almak için tüm görevleri bitir. Sözleşme ödülleri otomatik verilir."
  ],
  "Break the Last Oath": [
    "Den letzten Eid brechen",
    "Romper el último juramento",
    "Breek de laatste eed",
    "Spezzare l'ultimo giuramento",
    "Briser le dernier serment",
    "Разорвать последнюю клятву",
    "Son Yemini Boz"
  ],
  "Up to three rewarded rematch victories per UTC week. Earn Oathglass and bonus boss materials.": [
    "Bis zu drei Siege in Wiederholungskämpfen mit Belohnung pro UTC-Woche. Erhalte Eidglas und zusätzliche Bossmaterialien.",
    "Hasta tres victorias de revancha con recompensa por semana (UTC). Consigue cristal jurado y materiales adicionales del jefe.",
    "Maximaal drie beloonde herkansingen per UTC-week. Verdien eedglas en extra baasmaterialen.",
    "Fino a tre rivincite premiate per settimana UTC. Ottieni vetro del giuramento e materiali bonus del boss.",
    "Jusqu'à trois victoires de revanche récompensées par semaine UTC. Gagnez du verre du serment et des matériaux de boss bonus.",
    "До трёх повторных побед с наградами за неделю UTC. Получайте клятвостекло и дополнительные материалы босса.",
    "UTC haftası başına en fazla üç ödüllü tekrar zaferi. Yemin Camı ve ek boss malzemeleri kazan."
  ],
  "CLASS OBJECTIVES": [
    "KLASSENZIELE",
    "OBJETIVOS DE CLASE",
    "KLASSENDOELEN",
    "OBIETTIVI DI CLASSE",
    "OBJECTIFS DE CLASSE",
    "ЦЕЛИ КЛАССА",
    "SINIF HEDEFLERİ"
  ],
  "CHALLENGE LIST": [
    "HERAUSFORDERUNGEN",
    "LISTA DE DESAFÍOS",
    "UITDAGINGEN",
    "ELENCO SFIDE",
    "LISTE DES DÉFIS",
    "СПИСОК ИСПЫТАНИЙ",
    "MÜCADELE LİSTESİ"
  ],
  "daily": [
    "täglich",
    "diarios",
    "dagelijks",
    "giornalieri",
    "quotidiens",
    "ежедневно",
    "günlük"
  ],
  "weekly": [
    "wöchentlich",
    "semanales",
    "wekelijks",
    "settimanali",
    "hebdomadaires",
    "еженедельно",
    "haftalık"
  ],
  "monthly": [
    "monatlich",
    "mensuales",
    "maandelijks",
    "mensili",
    "mensuels",
    "ежемесячно",
    "aylık"
  ],
  "REWARDS COLLECTED": [
    "BELOHNUNGEN ABGEHOLT",
    "RECOMPENSAS RECLAMADAS",
    "BELONINGEN OPGEHAALD",
    "RICOMPENSE RISCATTATE",
    "RÉCOMPENSES RÉCUPÉRÉES",
    "НАГРАДЫ ЗАБРАНЫ",
    "ÖDÜLLER TOPLANDI"
  ],
  "STORY CHAPTER": [
    "STORYKAPITEL",
    "CAPÍTULO DE LA HISTORIA",
    "VERHAALHOOFDSTUK",
    "CAPITOLO DELLA STORIA",
    "CHAPITRE DE L'HISTOIRE",
    "ГЛАВА ИСТОРИИ",
    "HİKÂYE BÖLÜMÜ"
  ],
  "WEEKLY CONTRACT": [
    "WOCHENAUFTRAG",
    "CONTRATO SEMANAL",
    "WEEKCONTRACT",
    "CONTRATTO SETTIMANALE",
    "CONTRAT HEBDOMADAIRE",
    "ЕЖЕНЕДЕЛЬНЫЙ КОНТРАКТ",
    "HAFTALIK SÖZLEŞME"
  ],
  "CLASS CHALLENGE": [
    "KLASSENHERAUSFORDERUNG",
    "DESAFÍO DE CLASE",
    "KLASSE-UITDAGING",
    "SFIDA DI CLASSE",
    "DÉFI DE CLASSE",
    "ИСПЫТАНИЕ КЛАССА",
    "SINIF MÜCADELESİ"
  ],
  "Reward collected · the next objective is ready when unlocked.": [
    "Belohnung erhalten · das nächste Ziel erscheint nach der Freischaltung.",
    "Recompensa reclamada · el siguiente objetivo estará disponible cuando se desbloquee.",
    "Beloning opgehaald · het volgende doel is beschikbaar na ontgrendeling.",
    "Ricompensa riscattata · il prossimo obiettivo sarà disponibile dopo lo sblocco.",
    "Récompense récupérée · le prochain objectif sera prêt une fois débloqué.",
    "Награда получена · следующая цель появится после открытия.",
    "Ödül alındı · sonraki hedef kilidi açılınca hazır olacak."
  ],
  "The server will verify your progress before granting this reward.": [
    "Der Server prüft deinen Fortschritt, bevor die Belohnung vergeben wird.",
    "El servidor verificará tu progreso antes de conceder la recompensa.",
    "De server controleert je voortgang voordat de beloning wordt toegekend.",
    "Il server verificherà i tuoi progressi prima di assegnare la ricompensa.",
    "Le serveur vérifiera votre progression avant d'accorder la récompense.",
    "Сервер проверит прогресс перед выдачей награды.",
    "Sunucu, ödülü vermeden önce ilerlemeni doğrulayacak."
  ],
  "Claim submitted · waiting for confirmation…": [
    "Anfrage gesendet · Bestätigung wird erwartet…",
    "Solicitud de recompensa enviada · esperando confirmación…",
    "Claim ingediend · wachten op bevestiging…",
    "Richiesta inviata · in attesa di conferma…",
    "Demande envoyée · en attente de confirmation…",
    "Запрос отправлен · ожидание подтверждения…",
    "Ödül isteği gönderildi · onay bekleniyor…"
  ],
  "Read chapter story": [
    "Kapitel lesen",
    "Leer la historia del capítulo",
    "Hoofdstukverhaal lezen",
    "Leggi la storia del capitolo",
    "Lire l'histoire du chapitre",
    "Читать историю главы",
    "Bölüm hikâyesini oku"
  ],
  "Rewards process automatically once the server confirms completion; no claim button is needed.": [
    "Sobald der Server den Abschluss bestätigt, erhältst du die Belohnungen automatisch. Du musst sie nicht selbst abholen.",
    "Las recompensas se entregan automáticamente tras la confirmación del servidor; no es necesario reclamarlas.",
    "Na serverbevestiging worden beloningen automatisch verwerkt; claimen is niet nodig.",
    "Le ricompense vengono assegnate automaticamente dopo la conferma del server; non occorre riscattarle.",
    "Les récompenses sont attribuées automatiquement après confirmation du serveur ; aucune récupération manuelle n'est nécessaire.",
    "После подтверждения сервера награды выдаются автоматически; забирать их вручную не нужно.",
    "Sunucu tamamlandığını onaylayınca ödüller otomatik verilir; ayrıca almana gerek yok."
  ],
  "Reward preview": [
    "Belohnungsvorschau",
    "Vista previa de recompensa",
    "Voorbeeld beloning",
    "Anteprima ricompensa",
    "Aperçu de la récompense",
    "Предпросмотр награды",
    "Ödül Önizlemesi"
  ],
  "✓ Reward already collected": [
    "✓ Belohnung bereits abgeholt",
    "✓ Recompensa ya reclamada",
    "✓ Beloning al opgehaald",
    "✓ Ricompensa già riscattata",
    "✓ Récompense déjà récupérée",
    "✓ Награда уже получена",
    "✓ Ödül zaten alındı"
  ],
  "✓ Objective complete · reward processing automatically": [
    "✓ Ziel abgeschlossen · Belohnung wird automatisch vergeben",
    "✓ Objetivo completado · recompensa en procesamiento automático",
    "✓ Doel voltooid · beloning wordt automatisch verwerkt",
    "✓ Obiettivo completato · ricompensa in elaborazione automatica",
    "✓ Objectif terminé · attribution automatique de la récompense",
    "✓ Цель выполнена · награда обрабатывается автоматически",
    "✓ Hedef tamamlandı · ödül otomatik işleniyor"
  ],
  "Continue": [
    "Weiter",
    "Continuar",
    "Verder",
    "Continua",
    "Continuer",
    "Продолжить",
    "Devam et"
  ],
  "Waiting for server confirmation…": [
    "Warten auf Serverbestätigung…",
    "Esperando confirmación del servidor…",
    "Wachten op serverbevestiging…",
    "In attesa della conferma del server…",
    "En attente de confirmation du serveur…",
    "Ожидание подтверждения сервера…",
    "Sunucu onayı bekleniyor…"
  ],
  "PROCESSING": [
    "WIRD VERARBEITET",
    "PROCESANDO",
    "WORDT VERWERKT",
    "IN ELABORAZIONE",
    "EN COURS",
    "ОБРАБОТКА",
    "İŞLENİYOR"
  ],
  "{title}, {status}, {current} of {max}": [
    "{title}, {status}, {current} von {max}",
    "{title}, {status}, {current} de {max}",
    "{title}, {status}, {current} van {max}",
    "{title}, {status}, {current} su {max}",
    "{title}, {status}, {current} sur {max}",
    "{title}, {status}, {current} из {max}",
    "{title}, {status}, {max} içinden {current}"
  ]
} as const satisfies Record<string,SevenLocales>;

function questJournalTextBase(language:Language,source:string,params:TranslationParams={}):string{
 if(language==='id')return interpolateTranslation(idText(source),params);
 if(isPackLanguage(language))return interpolateTranslation(Object.prototype.hasOwnProperty.call(questJournalUiRows,source)?packText(language,source):progressionText(language,source),params);
 const i=SUPPORTED_LANGUAGES.indexOf(language)-1;
 const translated=Object.prototype.hasOwnProperty.call(questJournalUiRows,source)&&i>=0
  ?questJournalUiRows[source as keyof typeof questJournalUiRows][i]
  :progressionText(language,source);
 return interpolateTranslation(translated??source,params);
}
export function questJournalText(language:Language,source:string,params:TranslationParams={}):string{return fillGap(language,source,questJournalTextBase(language,source,params),params);}
