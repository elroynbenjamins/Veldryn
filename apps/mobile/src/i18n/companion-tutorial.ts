import type {Language} from './languages';
import {COMPANION_TOUR_STEPS} from '../core/companion-tutorial';

const steps:Partial<Record<Language,readonly (readonly [string,string,string,string])[]>>={
 de:[
  ['Lerne deine Begleiter kennen','Begleiter sind dauerhafte Rekruten mit Schaden-, Tank- oder Unterstützungsrollen. Öffne ein Porträt, um Rekrutierung und Kampfrolle zu sehen.','Rüste einen passenden Begleiter als Kampfhelfer aus. Für Teams brauchst du alle drei Rollen.','Kader öffnen'],
  ['Stärke dein Team','Training erhöht Begleiterlevel. Aufstieg erhöht die Levelgrenze; Bindung bringt zusätzliche Belohnungen und Fortschritt.','Unter Bindung, Fähigkeiten und Materialien findest du Meilensteine, Techniken und Materialquellen.','Training öffnen'],
  ['Ein Zuhause für deine Begleiter','Hole tägliche Trainings-EP und wöchentliche Essenz ab. Einrichtungen verbessern Training, Bindung und Expeditionskapazität.','Unterkünfte erhöhen die Levelgrenze einzelner Begleiter. Prüfe vor Upgrades Kosten und Materialquellen.','Zuflucht öffnen'],
  ["Rekrutieren und wöchentliche Belohnungen","Öffne Herausforderungen & Belohnungen für Wochenziele und regionale Rekrutierung.","Schließe regionale Erkundungsaufträge ab und stelle ein ausgewogenes Team für besondere Rekrutierungskämpfe zusammen.","Zuflucht öffnen"],
  ["Erkunde die Welt mit Begleitern","Sende verfügbare Begleiter auf Erkundungsaufträge und sammle Aufstiegsmaterialien.","Aufträge ab zwei Stunden bringen wöchentlich garantierte Bindungssteine und Zufluchtsmaterialien. Hole Belohnungen in Erkundung ab.","Erkundung öffnen"],
  ['Plane deinen nächsten Rekruten','Fortschritt zeigt neue Rekruten und Meisterschaftsziele. Im Schaukasten verwaltest du Favoriten; bei Belohnungen findest du Sammlungserfolge.','Öffne im Fortschritt ein Ziel, um seine Anforderungen zu sehen. Im Schaukasten wählst du Profilfavoriten; unter Belohnungen holst du fertige Meilensteine ab.','Kodex öffnen'],
 ],
 es:[
  ['Conoce a tus compañeros','Los compañeros son reclutas permanentes de Daño, Tanque o Apoyo. Abre un retrato para ver sus requisitos y función de combate.','Equipa un compañero compatible para ayudar a tu personaje. Reúne las tres funciones para formar equipos.','Abrir plantilla'],
  ['Fortalece tu equipo','El entrenamiento sube el nivel. La ascensión aumenta el límite de nivel; el vínculo aporta recompensas y progresión.','Abre Vínculo, Habilidades o Materiales para consultar hitos, técnicas y fuentes de materiales.','Abrir entrenamiento'],
  ['Un hogar para tu plantilla','Recoge EXP de entrenamiento diaria y Esencia semanal. Las instalaciones mejoran entrenamiento, vínculo y capacidad de expedición.','El alojamiento aumenta el límite de cada compañero. Revisa costes y fuentes antes de mejorar.','Abrir santuario'],
  ["Recluta y gana recompensas semanales","Abre Desafíos y recompensas para objetivos semanales y reclutamiento regional.","Completa exploraciones regionales y reúne un equipo equilibrado para los encuentros especiales.","Abrir santuario"],
  ["Explora con compañeros","Envía compañeros disponibles a exploraciones y consigue materiales de mejora.","Las misiones de al menos dos horas otorgan piedras de vínculo y materiales de santuario semanales. Reclama los premios en Exploración.","Abrir exploración"],
  ['Planea tu próximo recluta','Progreso muestra reclutas y objetivos de maestría. En Exhibición gestionas favoritos; Recompensas reúne los hitos de colección.','Abre un objetivo en Progreso para ver sus requisitos. Usa Exhibición para elegir favoritos y Recompensas para reclamar hitos completados.','Abrir códice'],
 ],
 nl:[
  ['Ontmoet je metgezellen','Metgezellen zijn permanente rekruten met de rol Schade, Tank of Ondersteuning. Open een portret voor de wervingsvereisten en gevechtsrol.','Rust een passende metgezel uit om je personage te helpen. Verzamel alle drie de rollen voor teamactiviteiten.','Team openen'],
  ['Maak je team sterker','Training verhoogt metgezelniveaus. Ascensie verhoogt de niveaulimiet; Band levert beloningen en voortgang op.','Open Band, Vaardigheden of Materialen voor mijlpalen, technieken en bronnen van upgradematerialen.','Training openen'],
  ['Een thuis voor je team','Haal dagelijks trainings-XP en wekelijks Essentie op. Faciliteiten verbeteren training, Band en expeditiecapaciteit.','Huisvesting verhoogt de niveaulimiet per metgezel. Bekijk kosten en materiaalbronnen voordat je verbetert.','Heiligdom openen'],
  ["Rekruteer en verdien wekelijkse beloningen","Open Uitdagingen & Beloningen voor weekdoelen en regionale rekrutering.","Voltooi regionale verkenningsopdrachten en kies een evenwichtig team voor bijzondere ontmoetingen.","Heiligdom openen"],
  ["Verken met metgezellen","Stuur beschikbare metgezellen op verkenningsopdrachten en verdien upgradematerialen.","Opdrachten vanaf twee uur leveren wekelijks gegarandeerde bandstenen en heiligdommaterialen op. Claim beloningen bij Verkenning.","Verkenning openen"],
  ['Plan je volgende rekruut','Voortgang toont nieuwe rekruten en meesterschapsdoelen. In Uitstalling beheer je favorieten; bij Beloningen vind je verzamelmijlpalen.','Open een doel onder Voortgang voor de vereisten. Gebruik Uitstalling voor profielfavorieten en Beloningen om voltooide mijlpalen te claimen.','Codex openen'],
 ],
 it:[
  ['Conosci i tuoi compagni','I compagni sono reclute permanenti con ruoli Danno, Tank o Supporto. Apri un ritratto per vedere requisiti e ruolo in battaglia.','Equipaggia un compagno compatibile come aiutante. Riunisci tutti e tre i ruoli per le attività di squadra.','Apri squadra'],
  ['Rafforza la squadra','L’allenamento aumenta il livello. L’ascensione alza il limite; il legame offre ricompense e progressione.','Apri Legame, Abilità o Materiali per consultare traguardi, tecniche e fonti dei materiali.','Apri allenamento'],
  ['Una casa per i compagni','Raccogli PE di allenamento giornalieri ed Essenza settimanale. Le strutture migliorano allenamento, legame e capacità delle spedizioni.','Gli alloggi aumentano il limite di livello individuale. Controlla costi e fonti prima di migliorare.','Apri santuario'],
  ["Recluta e ottieni ricompense settimanali","Apri Sfide e ricompense per gli obiettivi settimanali e il reclutamento regionale.","Completa esplorazioni regionali e scegli una squadra equilibrata per gli incontri speciali.","Apri santuario"],
  ["Esplora con i compagni","Invia i compagni disponibili in esplorazione per ottenere materiali di potenziamento.","Le missioni di almeno due ore danno pietre del legame e materiali del santuario settimanali. Riscuoti in Esplorazione.","Apri esplorazione"],
  ['Pianifica la prossima recluta','Progressi mostra reclute e obiettivi di maestria. In Vetrina gestisci i preferiti; Ricompense raccoglie i traguardi della collezione.','Apri un obiettivo in Progressi per vedere i requisiti. Usa Vetrina per i preferiti del profilo e Ricompense per riscattare i traguardi completati.','Apri codice'],
 ],
 fr:[
  ['Découvrez vos compagnons','Les compagnons sont des recrues permanentes de rôle Dégâts, Tank ou Soutien. Ouvrez un portrait pour voir les conditions et le rôle au combat.','Équipez un compagnon compatible pour aider votre personnage. Réunissez les trois rôles pour les équipes.','Ouvrir l’effectif'],
  ['Renforcez votre équipe','L’entraînement augmente le niveau. L’ascension relève la limite ; le lien apporte récompenses et progression.','Ouvrez Lien, Compétences ou Matériaux pour consulter paliers, techniques et sources de matériaux.','Ouvrir l’entraînement'],
  ['Un foyer pour vos compagnons','Récupérez l’EXP quotidienne et l’Essence hebdomadaire. Les installations améliorent entraînement, lien et capacité d’expédition.','Les logements augmentent la limite de niveau individuelle. Vérifiez les coûts et les sources avant toute amélioration.','Ouvrir le sanctuaire'],
  ["Recrutez et gagnez des récompenses hebdomadaires","Ouvrez Défis et récompenses pour les objectifs hebdomadaires et le recrutement régional.","Terminez des missions d’exploration régionales puis choisissez une équipe équilibrée pour les rencontres spéciales.","Ouvrir le sanctuaire"],
  ["Explorez avec vos compagnons","Envoyez des compagnons disponibles en exploration pour gagner des matériaux d’amélioration.","Les missions d’au moins deux heures donnent des pierres de lien et des matériaux du sanctuaire chaque semaine. Récupérez les gains dans Exploration.","Ouvrir l’exploration"],
  ['Préparez votre prochaine recrue','Progression présente les recrues et objectifs de maîtrise. Vitrine gère les favoris; Récompenses rassemble les jalons de collection.','Ouvre un objectif dans Progression pour voir ses conditions. Choisis tes favoris dans Vitrine et récupère les jalons terminés dans Récompenses.','Ouvrir le codex'],
 ],
};
const ui:Record<string,readonly string[]>={
 'Choose your first companion above. Any class can choose any role.':['Wähle oben deinen ersten Begleiter. Jede Klasse kann jede Rolle wählen.','Elige arriba tu primer compañero. Cualquier clase puede elegir cualquier rol.','Kies hierboven je eerste metgezel. Elke klasse kan elke rol kiezen.','Scegli sopra il tuo primo compagno. Ogni classe può scegliere qualsiasi ruolo.','Choisissez votre premier compagnon ci-dessus. Chaque classe peut choisir n’importe quel rôle.'],
 'Check the Codex for recruitment requirements and your next companion.':['Im Kodex findest du Rekrutierungsbedingungen und deinen nächsten Begleiter.','Consulta el códice para ver requisitos y tu próximo compañero.','Bekijk de codex voor wervingsvereisten en je volgende metgezel.','Consulta il codice per i requisiti e il tuo prossimo compagno.','Consultez le codex pour les conditions de recrutement et votre prochain compagnon.'],
 'Next: {area}':['Weiter: {area}','Siguiente: {area}','Volgende: {area}','Avanti: {area}','Suivant : {area}'],
 'Previous tip':['Voriger Tipp','Consejo anterior','Vorige tip','Consiglio precedente','Conseil précédent'],
 'Finish guide':['Guide beenden','Terminar guía','Gids afronden','Termina guida','Terminer le guide'],
 'More detail':['Mehr Details','Más detalles','Meer uitleg','Altri dettagli','Plus de détails'],
 'Less detail':['Weniger Details','Menos detalles','Minder uitleg','Meno dettagli','Moins de détails'],
 'SCREEN PREVIEW':['BILDSCHIRMVORSCHAU','VISTA PREVIA','SCHERMVOORBEELD','ANTEPRIMA','APERÇU'],
 'Scroll to look around. Buttons are disabled during the guide.':['Scrolle zum Erkunden. Tasten sind während des Guides deaktiviert.','Desplázate para explorar. Los botones están desactivados durante la guía.','Scrol om rond te kijken. Knoppen zijn tijdens de gids uitgeschakeld.','Scorri per esplorare. I pulsanti sono disattivati durante la guida.','Faites défiler pour explorer. Les boutons sont désactivés pendant le guide.'],
 'Finish to open your roster and equip a helper.':['Beende den Guide, um deinen Kader zu öffnen und einen Helfer auszurüsten.','Termina para abrir tu plantilla y equipar un ayudante.','Rond af om je team te openen en een helper uit te rusten.','Termina per aprire la squadra ed equipaggiare un aiutante.','Terminez pour ouvrir votre effectif et équiper un allié.'],
 '{name} is already equipped and helps in combat.':['{name} ist bereits ausgerüstet und hilft im Kampf.','{name} ya está equipado y ayuda en combate.','{name} is al uitgerust en helpt in gevechten.','{name} è già equipaggiato e aiuta in battaglia.','{name} est déjà équipé et vous aide au combat.'],
 '{name} has joined you. After this guide, open its portrait and choose Equip companion.':['{name} ist dir beigetreten. Öffne nach dem Guide das Porträt und wähle Begleiter ausrüsten.','{name} se ha unido. Tras la guía, abre su retrato y elige Equipar compañero.','{name} heeft zich aangesloten. Open na de gids het portret en kies Metgezel uitrusten.','{name} si è unito a te. Dopo la guida, apri il ritratto e scegli Equipaggia compagno.','{name} vous a rejoint. Après le guide, ouvrez son portrait et choisissez Équiper le compagnon.'],
 'Your companion shares your character’s role. Recruit a different role to equip a helper.':['Dein Begleiter hat dieselbe Rolle wie dein Charakter. Rekrutiere eine andere Rolle als Helfer.','Tu compañero tiene el mismo rol que tu personaje. Recluta otro rol para equipar un ayudante.','Je metgezel heeft dezelfde rol als je personage. Werf een andere rol om een helper uit te rusten.','Il compagno ha il tuo stesso ruolo. Recluta un ruolo diverso per equipaggiare un aiutante.','Votre compagnon a le même rôle que vous. Recrutez un rôle différent pour équiper un allié.'],
 'Companions join automatically when you meet their requirements. Check the Codex for your next recruit.':['Begleiter treten automatisch bei erfüllten Anforderungen bei. Suche im Kodex nach deinem nächsten Rekruten.','Los compañeros se unen automáticamente al cumplir sus requisitos. Consulta el códice para tu próximo recluta.','Metgezellen sluiten zich automatisch aan zodra je aan hun eisen voldoet. Bekijk de codex voor je volgende rekruut.','I compagni si uniscono automaticamente quando soddisfi i requisiti. Consulta il codice per la prossima recluta.','Les compagnons vous rejoignent automatiquement quand leurs conditions sont remplies. Consultez le codex pour la prochaine recrue.'],
 'No Essence yet? Leave training for later. You do not need to spend anything during this guide.':['Noch keine Essenz? Trainiere später. Während dieses Guides musst du nichts ausgeben.','¿Aún sin Esencia? Deja el entrenamiento de pago para después. No necesitas gastar nada durante esta guía.','Nog geen Essentie? Bewaar betaalde training voor later. Tijdens deze gids hoef je niets uit te geven.','Non hai Essenza? Rimanda l’allenamento a pagamento. Non devi spendere nulla durante questa guida.','Pas encore d’Essence ? Gardez l’entraînement payant pour plus tard. Ce guide ne demande aucune dépense.'],
 'Check the Gold and Essence costs before training. Upgrades are optional during this guide.':['Prüfe vor dem Training Gold- und Essenzkosten. Upgrades sind während des Guides optional.','Revisa los costes de Oro y Esencia antes de entrenar. Las mejoras son opcionales durante la guía.','Bekijk de kosten in Goud en Essentie voor je traint. Upgrades zijn optioneel tijdens de gids.','Controlla i costi in Oro ed Essenza prima di allenare. Gli upgrade sono facoltativi durante la guida.','Vérifiez les coûts en Or et Essence avant l’entraînement. Les améliorations sont facultatives pendant le guide.'],
 'Your reward facilities are not built yet. Build them before expecting daily XP or weekly Essence.':['Deine Belohnungseinrichtungen sind noch nicht gebaut. Baue sie für tägliche EP oder wöchentliche Essenz.','Aún no has construido instalaciones de recompensas. Constrúyelas para obtener EXP diaria o Esencia semanal.','Je beloningsfaciliteiten zijn nog niet gebouwd. Bouw ze voor dagelijkse XP of wekelijkse Essentie.','Le strutture ricompense non sono ancora costruite. Costruiscile per PE giornalieri o Essenza settimanale.','Vos installations de récompenses ne sont pas construites. Construisez-les pour obtenir EXP quotidienne ou Essence hebdomadaire.'],
 'Only built facilities generate rewards. Wait for their timers, then claim here.':['Nur gebaute Einrichtungen erzeugen Belohnungen. Warte auf ihre Timer und hole sie hier ab.','Solo las instalaciones construidas generan recompensas. Espera sus temporizadores y recógelas aquí.','Alleen gebouwde faciliteiten leveren beloningen op. Wacht op de timers en claim ze hier.','Solo le strutture costruite generano ricompense. Attendi i timer e riscuoti qui.','Seules les installations construites produisent des récompenses. Attendez leurs délais, puis réclamez ici.'],
 'You do not own all three roles yet. Keep recruiting; Trials can wait.':['Du besitzt noch nicht alle drei Rollen. Rekrutiere weiter; Prüfungen können warten.','Aún no tienes los tres roles. Sigue reclutando; las pruebas pueden esperar.','Je hebt nog niet alle drie de rollen. Blijf rekruteren; beproevingen kunnen wachten.','Non possiedi ancora tutti e tre i ruoli. Continua a reclutare; le prove possono aspettare.','Vous ne possédez pas encore les trois rôles. Continuez à recruter ; les épreuves peuvent attendre.'],
 'You own all three roles. Check companion availability and recommended power before starting.':['Du besitzt alle drei Rollen. Prüfe vor dem Start Verfügbarkeit und empfohlene Stärke.','Tienes los tres roles. Revisa disponibilidad y poder recomendado antes de empezar.','Je hebt alle drie de rollen. Bekijk beschikbaarheid en aanbevolen kracht voordat je begint.','Possiedi tutti e tre i ruoli. Controlla disponibilità e potenza consigliata prima di iniziare.','Vous possédez les trois rôles. Vérifiez disponibilité et puissance recommandée avant de commencer.'],
 'Build Expedition Pens first, then prepare spare companions and food.':['Baue zuerst Expeditionsgehege und bereite freie Begleiter und Nahrung vor.','Construye primero corrales de expedición y prepara compañeros libres y comida.','Bouw eerst expeditieverblijven en bereid vrije metgezellen en voedsel voor.','Costruisci prima i recinti per spedizioni, poi prepara compagni liberi e cibo.','Construisez d’abord les enclos, puis préparez compagnons libres et nourriture.'],
 'Your combat helper cannot go on an Expedition while equipped. Choose a spare companion or unequip it first.':['Dein ausgerüsteter Kampfhelfer kann nicht auf Expedition gehen. Wähle einen freien Begleiter oder lege ihn ab.','Tu ayudante no puede ir de expedición mientras esté equipado. Elige otro compañero o desequípalo.','Je uitgeruste helper kan niet op expeditie. Kies een vrije metgezel of haal de helper eerst uit je uitrusting.','L’aiutante equipaggiato non può partire in spedizione. Scegli un compagno libero o rimuovilo prima.','Votre allié équipé ne peut pas partir en expédition. Choisissez un autre compagnon ou déséquipez-le.'],
 'Start small: equip a compatible helper, then use recruitment requirements to plan your next companion.':['Beginne klein: Rüste einen passenden Helfer aus und plane mit den Anforderungen deinen nächsten Begleiter.','Empieza poco a poco: equipa un ayudante compatible y usa los requisitos para planear tu próximo compañero.','Begin klein: rust een passende helper uit en gebruik de wervingsvereisten voor je volgende metgezel.','Inizia in piccolo: equipaggia un aiutante compatibile e consulta i requisiti per il prossimo compagno.','Commencez simplement : équipez un allié compatible, puis consultez les conditions de votre prochain compagnon.'],
 'COMPANION GUIDE':['BEGLEITER-GUIDE','GUÍA DE COMPAÑEROS','METGEZELLENGIDS','GUIDA AI COMPAGNI','GUIDE DES COMPAGNONS'],
 'Companion guide progress':['Guide-Fortschritt','Progreso de la guía','Voortgang van de gids','Avanzamento della guida','Progression du guide'],
 'Explore the screen below. Actions become available after this short guide.':['Sieh dir den Bildschirm an. Aktionen sind nach diesem kurzen Guide verfügbar.','Explora la pantalla. Las acciones estarán disponibles al terminar esta breve guía.','Bekijk het scherm hieronder. Acties zijn na deze korte gids beschikbaar.','Esplora la schermata. Le azioni saranno disponibili dopo questa breve guida.','Explorez cet écran. Les actions seront disponibles après ce court guide.'],
 'Tap the highlighted button to explore the next area.':['Tippe auf die hervorgehobene Taste für den nächsten Bereich.','Toca el botón resaltado para explorar la siguiente área.','Tik op de gemarkeerde knop voor het volgende onderdeel.','Tocca il pulsante evidenziato per esplorare la prossima area.','Touchez le bouton surligné pour explorer la zone suivante.'],
 'Guide complete. Your Companion Sanctuary is ready.':['Guide abgeschlossen. Deine Begleiterzuflucht ist bereit.','Guía completada. Tu santuario está listo.','Gids voltooid. Je metgezellenheiligdom is klaar.','Guida completata. Il santuario è pronto.','Guide terminé. Votre sanctuaire est prêt.'],
 'Enter Companion Sanctuary':['Begleiterzuflucht betreten','Entrar al santuario','Metgezellenheiligdom betreden','Entra nel santuario','Entrer dans le sanctuaire'],
};
// Explicit RU/TR text for the live context card and navigation actions.
const liveGuideLocales:Record<string,readonly [string,string]>={
 'Choose your first companion above. Any class can choose any role.':['Выберите первого спутника выше. Любой класс может выбрать любую роль.','İlk yoldaşını yukarıdan seç. Her sınıf her rolü seçebilir.'],
 'Check the Codex for recruitment requirements and your next companion.':['Условия найма и следующего спутника ищите в справочнике.','Yeni yoldaş ve işe alım gereksinimleri için rehbere bak.'],
 "Open Roster":["Открыть список спутников","Kadroyu aç"],
 "Open Training":["Открыть тренировку","Eğitimi aç"],
 "Open Sanctuary":["Открыть святилище","Barınağı aç"],
 "Open Trials":["Открыть испытания","Denemeleri aç"],
 "Open Expeditions":["Открыть экспедиции","Seferleri aç"],
 "Open Codex":["Открыть справочник","Rehberi aç"],
 "{name} is already equipped and helps in combat.":["{name} уже выбран и помогает в бою.","{name} zaten kuşanıldı ve savaşta yardımcı oluyor."],
 "{name} has joined you. After this guide, open its portrait and choose Equip companion.":["{name} присоединился к вам. После подсказки откройте его портрет и выберите экипировку спутника.","{name} sana katıldı. Bu rehberden sonra portresini aç ve yoldaşı kuşan seçeneğini seç."],
 "Your companion shares your character’s role. Recruit a different role to equip a helper.":["У вашего спутника та же роль, что и у персонажа. Наймите помощника другой роли.","Yoldaşın karakterinle aynı role sahip. Farklı rolde bir yardımcı edin."],
 "Companions join automatically when you meet their requirements. Check the Codex for your next recruit.":["Спутники присоединяются при выполнении условий. Следующего спутника ищите в справочнике.","Gereksinimlerini karşıladığında yoldaşlar katılır. Sonraki yoldaş için rehbere bak."],
 "No Essence yet? Leave training for later. You do not need to spend anything during this guide.":["Пока нет эссенции? Отложите тренировку. Для этой подсказки ничего тратить не нужно.","Henüz özün yok mu? Eğitimi sonraya bırak. Bu rehberde hiçbir şey harcamana gerek yok."],
 "Check the Gold and Essence costs before training. Upgrades are optional during this guide.":["Перед тренировкой проверьте стоимость в золоте и эссенции. Улучшения в этой подсказке необязательны.","Eğitimden önce altın ve öz maliyetlerini kontrol et. Bu rehberde geliştirmeler isteğe bağlıdır."],
 "Your reward facilities are not built yet. Build them before expecting daily XP or weekly Essence.":["Здания для наград ещё не построены. Постройте их для ежедневного опыта и еженедельной эссенции.","Ödül tesislerin henüz inşa edilmedi. Günlük XP veya haftalık öz için önce bunları inşa et."],
 "Only built facilities generate rewards. Wait for their timers, then claim here.":["Награды дают только построенные здания. Дождитесь окончания таймеров и заберите награды здесь.","Yalnızca inşa edilmiş tesisler ödül üretir. Süreleri dolunca ödülleri burada al."],
 "You do not own all three roles yet. Keep recruiting; Trials can wait.":["У вас пока нет спутников всех трёх ролей. Продолжайте набор; испытания подождут.","Henüz üç rolün tamamına sahip değilsin. Yoldaş toplamaya devam et; denemeler bekleyebilir."],
 "You own all three roles. Check companion availability and recommended power before starting.":["У вас есть спутники всех трёх ролей. Перед началом проверьте их доступность и рекомендуемую мощь.","Üç rolün tamamına sahipsin. Başlamadan önce yoldaşların uygunluğunu ve önerilen gücü kontrol et."],
 "Build Expedition Pens first, then prepare spare companions and food.":["Сначала постройте загоны для экспедиций, затем подготовьте свободных спутников и еду.","Önce sefer ağıllarını inşa et, ardından boşta olan yoldaşları ve yiyeceği hazırla."],
 "Your combat helper cannot go on an Expedition while equipped. Choose a spare companion or unequip it first.":["Выбранный боевой спутник не может отправиться в экспедицию. Выберите свободного спутника или сначала снимите его с экипировки.","Kuşanılmış savaş yoldaşı sefere çıkamaz. Boşta olan bir yoldaş seç veya önce mevcut yoldaşı çıkar."],
 "Start small: equip a compatible helper, then use recruitment requirements to plan your next companion.":["Начните с малого: выберите помощника и изучите условия найма следующего спутника.","Küçük başla: bir yardımcı kuşan, sonra yeni yoldaşın gereksinimlerine bak."],
};
// Current mission and Sanctuary guidance, independent of legacy tour translations.
const currentGuideRows:Record<string,readonly string[]>={
  "Earn weekly rewards": ["Verdiene wöchentliche Belohnungen","Gana recompensas semanales","Verdien wekelijkse beloningen","Ottieni ricompense settimanali","Gagnez des récompenses hebdomadaires","Получайте еженедельные награды","Haftalık ödüller kazan"],
  "Open Weekly Proving Grounds in the Sanctuary to view weekly goals.": ["Öffne die wöchentlichen Bewährungsproben in der Zuflucht, um die Wochenziele zu sehen.","Abre las Pruebas semanales en el Santuario para ver los objetivos semanales.","Open Wekelijkse krachtproeven in het Heiligdom om de weekdoelen te bekijken.","Apri le Prove settimanali nel Santuario per vedere gli obiettivi settimanali.","Ouvrez les Épreuves hebdomadaires au sanctuaire pour consulter les objectifs de la semaine.","Откройте еженедельные испытания в Убежище, чтобы увидеть цели недели.","Haftalık hedefleri görmek için Sığınak'ta Haftalık Sınamalar'ı aç."],
  "Earn weekly rewards from regular battles, bosses and dungeons.": ["Verdiene wöchentliche Belohnungen durch normale Kämpfe, Bosse und Dungeons.","Gana recompensas semanales en combates normales, jefes y mazmorras.","Verdien wekelijkse beloningen via gewone gevechten, bazen en kerkers.","Ottieni ricompense settimanali da combattimenti normali, boss e dungeon.","Gagnez des récompenses hebdomadaires lors des combats ordinaires, des boss et des donjons.","Получайте еженедельные награды за обычные бои, боссов и подземелья.","Normal savaşlar, boss'lar ve zindanlardan haftalık ödüller kazan."],
  "Companions assist in combat and complete Exploration missions. Each has a Damage, Tank or Support role.": [
    "Begleiter helfen im Kampf und erledigen Erkundungsmissionen. Jeder hat eine Schadens-, Tank- oder Unterstützungsrolle.",
    "Los compañeros ayudan en combate y completan misiones de exploración. Cada uno tiene un rol de daño, tanque o apoyo.",
    "Metgezellen helpen in gevechten en voltooien verkenningsmissies. Elk heeft een rol als schade, tank of ondersteuning.",
    "I compagni aiutano in battaglia e completano missioni di esplorazione. Ognuno ha un ruolo Danno, Tank o Supporto.",
    "Les compagnons aident au combat et accomplissent des missions d’exploration. Chacun a un rôle de dégâts, tank ou soutien.",
    "Спутники помогают в бою и выполняют разведывательные миссии. У каждого есть роль бойца, танка или поддержки.",
    "Yoldaşlar savaşta yardımcı olur ve keşif görevlerini tamamlar. Her birinin Hasar, Tank veya Destek rolü vardır."
  ],
  "Equip a helper for combat. Send available companions on missions through Skills → Exploration.": [
    "Rüste einen Kampfhelfer aus. Sende freie Begleiter über Fertigkeiten → Erkundung auf Missionen.",
    "Equipa un ayudante para el combate. Envía compañeros disponibles a misiones desde Habilidades → Exploración.",
    "Rust een helper uit voor gevechten. Stuur beschikbare metgezellen op missies via Vaardigheden → Verkenning.",
    "Equipaggia un aiutante per il combattimento. Invia i compagni disponibili in missione da Abilità → Esplorazione.",
    "Équipez un allié pour le combat. Envoyez les compagnons disponibles en mission via Compétences → Exploration.",
    "Выберите помощника для боя. Отправляйте свободных спутников на задания через Навыки → Исследование.",
    "Savaş için bir yardımcı kuşan. Boştaki yoldaşları Beceriler → Keşif üzerinden göreve gönder."
  ],
  "Build facilities for daily XP, weekly Essence and Scouting Camp capacity. Housing improves individual companions.": [
    "Baue Einrichtungen für tägliche EP, wöchentliche Essenz und Erkundungslager-Kapazität. Unterkünfte verbessern einzelne Begleiter.",
    "Construye instalaciones para EXP diaria, esencia semanal y capacidad del campamento de exploración. El alojamiento mejora a cada compañero.",
    "Bouw faciliteiten voor dagelijkse XP, wekelijkse Essentie en capaciteit van het verkenningskamp. Huisvesting verbetert individuele metgezellen.",
    "Costruisci strutture per PE giornalieri, Essenza settimanale e capacità del campo di ricognizione. Gli alloggi migliorano i singoli compagni.",
    "Construisez des installations pour l’EXP quotidienne, l’Essence hebdomadaire et la capacité du camp d’exploration. Les logements améliorent chaque compagnon.",
    "Стройте здания для ежедневного опыта, еженедельной эссенции и вместимости разведлагеря. Жильё улучшает отдельных спутников.",
    "Günlük XP, haftalık Öz ve Keşif Kampı kapasitesi için tesisler inşa et. Barınma tek tek yoldaşları geliştirir."
  ],
  "Scouting Camp controls parallel companion missions. One account-wide XP training slot does not require a camp.": [
    "Das Erkundungslager bestimmt die Zahl paralleler Begleitermissionen. Ein kontoweiter EP-Trainingsplatz benötigt kein Lager.",
    "El campamento controla las misiones simultáneas. Una plaza de entrenamiento de EXP por cuenta no requiere campamento.",
    "Het verkenningskamp bepaalt het aantal gelijktijdige missies. Eén accountbreed XP-trainingsslot vereist geen kamp.",
    "Il campo determina le missioni simultanee. Uno slot di allenamento PE per account non richiede un campo.",
    "Le camp détermine les missions simultanées. Un emplacement d’entraînement EXP par compte ne nécessite pas de camp.",
    "Лагерь определяет число одновременных миссий. Один общий слот тренировки опыта доступен без лагеря.",
    "Keşif Kampı eşzamanlı yoldaş görevlerini belirler. Hesap genelindeki bir XP eğitim yuvası kamp gerektirmez."
  ],
  "Food provides stamina for companion missions. Completed reports retain their team until collected.": [
    "Nahrung liefert Ausdauer für Begleitermissionen. Teams bleiben bis zur Abholung der Berichte gebunden.",
    "La comida aporta aguante para las misiones. El equipo permanece asignado hasta recoger el informe.",
    "Voedsel geeft uithoudingsvermogen voor missies. Teams blijven toegewezen tot het rapport is opgehaald.",
    "Il cibo fornisce vigore per le missioni. La squadra resta assegnata fino al ritiro del rapporto.",
    "La nourriture fournit de l’endurance pour les missions. L’équipe reste affectée jusqu’à la récupération du rapport.",
    "Еда даёт выносливость для миссий. Команда остаётся занятой до получения отчёта.",
    "Yiyecek görevler için dayanıklılık sağlar. Rapor alınana kadar ekip görevde kalır."
  ],
  "Choose available companions in Exploration. Complete assignments for upgrade rewards.": [
    "Wähle freie Begleiter in Erkundung. Erledige Aufträge für Upgrade-Belohnungen.",
    "Elige compañeros disponibles en Exploración. Completa misiones para obtener materiales de mejora.",
    "Kies beschikbare metgezellen in Verkenning. Voltooi opdrachten voor upgradebeloningen.",
    "Scegli compagni disponibili in Esplorazione. Completa incarichi per ottenere ricompense di potenziamento.",
    "Choisissez des compagnons disponibles dans Exploration. Terminez des missions pour obtenir des récompenses d’amélioration.",
    "Выбирайте свободных спутников в Исследовании. Выполняйте задания ради наград для улучшений.",
    "Keşif'te boştaki yoldaşları seç. Geliştirme ödülleri için görevleri tamamla."
  ],
  "Open Challenges & Rewards in the Sanctuary for special recruitment and weekly objectives.": [
    "Öffne Herausforderungen & Belohnungen in der Zuflucht für besondere Rekrutierung und Wochenziele.",
    "Abre Desafíos y recompensas en el Santuario para reclutamiento especial y objetivos semanales.",
    "Open Uitdagingen & Beloningen in het Heiligdom voor speciale rekrutering en weekdoelen.",
    "Apri Sfide e ricompense nel Santuario per reclutamento speciale e obiettivi settimanali.",
    "Ouvrez Défis et récompenses au Sanctuaire pour le recrutement spécial et les objectifs hebdomadaires.",
    "Откройте испытания и награды в Убежище для особого найма и еженедельных целей.",
    "Özel katılım ve haftalık hedefler için Sığınak'ta Mücadeleler ve Ödüller'i aç."
  ],
  "Open Skills → Exploration → Missions to send available companions. Collect completed assignments in Reports with their original rewards.": [
    "Öffne Fertigkeiten → Erkundung → Missionen, um freie Begleiter zu entsenden. Hole abgeschlossene Aufträge mit ihren ursprünglichen Belohnungen in Berichte ab.",
    "Abre Habilidades → Exploración → Misiones para enviar compañeros disponibles. Recoge las misiones completadas con sus recompensas originales en Informes.",
    "Open Vaardigheden → Verkenning → Missies om beschikbare metgezellen te sturen. Claim voltooide opdrachten met hun oorspronkelijke beloningen in Rapporten.",
    "Apri Abilità → Esplorazione → Missioni per inviare compagni disponibili. Riscatta gli incarichi completati con le ricompense originali in Rapporti.",
    "Ouvrez Compétences → Exploration → Missions pour envoyer les compagnons disponibles. Récupérez les missions terminées avec leurs récompenses d’origine dans Rapports.",
    "Откройте Навыки → Исследование → Задания, чтобы отправить свободных спутников. Заберите завершённые задания с исходными наградами в Отчётах.",
    "Boştaki yoldaşları göndermek için Beceriler → Keşif → Görevler'i aç. Tamamlanan görevleri özgün ödülleriyle Raporlar'dan al."
  ]
};
export function companionTutorialText(language:Language,source:string){
 const currentIndex=['de','es','nl','it','fr','ru','tr'].indexOf(language);
 const current=currentGuideRows[source]?.[currentIndex];
 if(current)return current;
 if(language==='ru'||language==='tr'){
  const translated=liveGuideLocales[source];
  if(translated)return translated[language==='ru'?0:1];
 }
 const languageIndex=['de','es','nl','it','fr'].indexOf(language);
 if(languageIndex<0)return source;
 if(ui[source])return ui[source][languageIndex];
 for(let i=0;i<COMPANION_TOUR_STEPS.length;i++){
  const step=COMPANION_TOUR_STEPS[i],field=[step.title,step.body,step.hint,step.action].indexOf(source);
  if(field>=0)return steps[language]?.[i]?.[field]??source;
 }
 return source;
}
