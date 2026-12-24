import {idText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';
import {fillGap,interpolateTranslation,type TranslationParams} from './translator';

/** Authored Gem Pouch controls, help, actions and warnings; no command changes.
 * Rows are DE/ES/NL/IT/FR/RU/TR; unrecognized server content stays unchanged. */
type SevenLanguages=readonly [string,string,string,string,string,string,string];
export const gemPouchUiRows={
  "Gem Pouch": [
    "Edelsteinbeutel",
    "Bolsa de gemas",
    "Edelsteenzak",
    "Sacca delle gemme",
    "Sac à gemmes",
    "Сумка самоцветов",
    "Mücevher Kesesi"
  ],
  "Expand Gem Pouch": [
    "Edelsteinbeutel öffnen",
    "Expandir bolsa de gemas",
    "Edelsteenzak uitklappen",
    "Espandi sacca delle gemme",
    "Déplier le sac à gemmes",
    "Развернуть сумку самоцветов",
    "Mücevher kesesini genişlet"
  ],
  "Collapse Gem Pouch": [
    "Edelsteinbeutel schließen",
    "Contraer bolsa de gemas",
    "Edelsteenzak inklappen",
    "Comprimi sacca delle gemme",
    "Replier le sac à gemmes",
    "Свернуть сумку самоцветов",
    "Mücevher kesesini daralt"
  ],
  "{used}/{capacity} slots · Shared across characters": [
    "{used}/{capacity} Plätze · Von allen Charakteren genutzt",
    "{used}/{capacity} espacios · Compartido entre personajes",
    "{used}/{capacity} vakken · Gedeeld tussen personages",
    "{used}/{capacity} spazi · Condiviso tra personaggi",
    "{used}/{capacity} emplacements · Partagé entre personnages",
    "{used}/{capacity} ячеек · Общий для персонажей",
    "{used}/{capacity} yuva · Karakterler arasında ortak"
  ],
  "Tap a gem to inspect or manage it. Shared across characters; socketing and Enchanting use stored gems automatically.": [
    "Tippe auf einen Edelstein für Details und Aktionen. Alle Charaktere teilen den Vorrat; Sockeln und Verzaubern nutzen ihn automatisch.",
    "Toca una gema para verla o gestionarla. Todos los personajes comparten las gemas y el engaste y encantamiento las usan automáticamente.",
    "Tik op een edelsteen om deze te bekijken of te beheren. Alle personages delen de voorraad; plaatsen en betoveren gebruiken deze automatisch.",
    "Tocca una gemma per esaminarla o gestirla. Tutti i personaggi condividono le gemme; incastonatura e incantamento le usano automaticamente.",
    "Touchez une gemme pour l'examiner ou la gérer. Les personnages partagent ce stock ; le sertissage et l'enchantement l'utilisent automatiquement.",
    "Нажмите на самоцвет для просмотра или управления. Хранилище общее для персонажей; вставка и зачарование используют камни автоматически.",
    "İncelemek veya yönetmek için taşa dokun. Kese tüm karakterlerce paylaşılır; yuvalama ve büyüleme taşları otomatik kullanır."
  ],
  "{name}, {count} owned. Tap for details and actions": [
    "{name}, {count} im Besitz. Für Details und Aktionen tippen",
    "{name}, {count} disponibles. Toca para ver detalles y acciones",
    "{name}, {count} in bezit. Tik voor details en acties",
    "{name}, {count} possedute. Tocca per dettagli e azioni",
    "{name}, {count} en stock. Touchez pour les détails et actions",
    "{name}, в наличии: {count}. Нажмите для подробностей и действий",
    "{name}, sahip olunan: {count}. Ayrıntılar ve işlemler için dokun"
  ],
  "Empty Gem Pouch slot": [
    "Leerer Edelsteinplatz",
    "Espacio vacío de gemas",
    "Leeg edelsteenvak",
    "Spazio gemme vuoto",
    "Emplacement de gemme vide",
    "Пустая ячейка самоцветов",
    "Boş mücevher yuvası"
  ],
  "Opens gem details and actions": [
    "Öffnet Edelsteindetails und Aktionen",
    "Abre detalles y acciones de la gema",
    "Opent edelsteendetails en acties",
    "Apre dettagli e azioni della gemma",
    "Ouvre les détails et actions de la gemme",
    "Открывает сведения и действия с самоцветом",
    "Taş ayrıntılarını ve işlemlerini açar"
  ],
  "Previous": [
    "Zurück",
    "Anterior",
    "Vorige",
    "Precedente",
    "Précédent",
    "Назад",
    "Önceki"
  ],
  "Next": [
    "Weiter",
    "Siguiente",
    "Volgende",
    "Successivo",
    "Suivant",
    "Далее",
    "Sonraki"
  ],
  "Next: {count} slots": [
    "Danach: {count} Plätze",
    "Siguiente: {count} espacios",
    "Volgend: {count} vakken",
    "Prossimo: {count} spazi",
    "Suivant : {count} emplacements",
    "Следующий уровень: {count} ячеек",
    "Sonraki: {count} yuva"
  ],
  "Maximum capacity reached": [
    "Maximale Kapazität erreicht",
    "Capacidad máxima alcanzada",
    "Maximale capaciteit bereikt",
    "Capienza massima raggiunta",
    "Capacité maximale atteinte",
    "Достигнута максимальная вместимость",
    "Azami kapasiteye ulaşıldı"
  ],
  "Level {level} · {gold} Gold": [
    "Stufe {level} · {gold} Gold",
    "Nivel {level} · {gold} de oro",
    "Niveau {level} · {gold} goud",
    "Livello {level} · {gold} oro",
    "Niveau {level} · {gold} or",
    "Уровень {level} · {gold} золота",
    "Seviye {level} · {gold} altın"
  ],
  " · Requires level and Gold": [
    " · Benötigt Stufe und Gold",
    " · Requiere nivel y oro",
    " · Vereist niveau en goud",
    " · Richiede livello e oro",
    " · Niveau et or requis",
    " · Нужен уровень и золото",
    " · Seviye ve altın gerekli"
  ],
  "Upgrade": [
    "Verbessern",
    "Mejorar",
    "Verbeteren",
    "Migliora",
    "Améliorer",
    "Улучшить",
    "Yükselt"
  ],
  "Maxed": [
    "Maximum",
    "Máximo",
    "Maximaal",
    "Massimo",
    "Maximum",
    "Максимум",
    "Maksimum"
  ],
  "Close Gem Pouch item details": [
    "Edelsteindetails schließen",
    "Cerrar detalles de la gema",
    "Edelsteendetails sluiten",
    "Chiudi dettagli della gemma",
    "Fermer les détails de la gemme",
    "Закрыть сведения о самоцвете",
    "Taş ayrıntılarını kapat"
  ],
  "GEM POUCH · ACCOUNT STORAGE": [
    "EDELSTEINBEUTEL · KONTO-LAGER",
    "BOLSA DE GEMAS · ALMACÉN DE CUENTA",
    "EDELSTEENZAK · ACCOUNTOPSLAG",
    "SACCA DELLE GEMME · DEPOSITO ACCOUNT",
    "SAC À GEMMES · STOCKAGE DU COMPTE",
    "СУМКА САМОЦВЕТОВ · ХРАНИЛИЩЕ АККАУНТА",
    "MÜCEVHER KESESİ · HESAP DEPOSU"
  ],
  "Gem details": [
    "Edelsteindetails",
    "Detalles de gema",
    "Edelsteendetails",
    "Dettagli gemma",
    "Détails de la gemme",
    "Сведения о самоцвете",
    "Taş ayrıntıları"
  ],
  "UNREFINED": [
    "UNVERARBEITET",
    "SIN REFINAR",
    "ONGERAFFINEERD",
    "NON RAFFINATA",
    "NON RAFFINÉE",
    "НЕОБРАБОТАННЫЙ",
    "İŞLENMEMİŞ"
  ],
  "STAT GEM": [
    "WERTE-EDELSTEIN",
    "GEMA DE ESTADÍSTICA",
    "STATISTIEKEDELSTEEN",
    "GEMMA STATISTICA",
    "GEMME DE STATISTIQUE",
    "САМОЦВЕТ ХАРАКТЕРИСТИК",
    "İSTATİSTİK TAŞI"
  ],
  "EFFECT GEM": [
    "EFFEKT-EDELSTEIN",
    "GEMA DE EFECTO",
    "EFFECTEDELSTEEN",
    "GEMMA EFFETTO",
    "GEMME D'EFFET",
    "САМОЦВЕТ ЭФФЕКТА",
    "ETKİ TAŞI"
  ],
  "GEM": [
    "EDELSTEIN",
    "GEMA",
    "EDELSTEEN",
    "GEMMA",
    "GEMME",
    "САМОЦВЕТ",
    "MÜCEVHER"
  ],
  "Raw": [
    "Roh",
    "En bruto",
    "Ruw",
    "Grezza",
    "Brute",
    "Сырой",
    "Ham"
  ],
  "{count} in Gem Pouch · Account-wide": [
    "{count} im Edelsteinbeutel · Kontoweit",
    "{count} en bolsa de gemas · Toda la cuenta",
    "{count} in edelsteenzak · Accountbreed",
    "{count} nella sacca · Tutto l'account",
    "{count} dans le sac · Tout le compte",
    "{count} в сумке самоцветов · Весь аккаунт",
    "Kesede {count} · Tüm hesap"
  ],
  "What it does": [
    "Wirkung",
    "Qué hace",
    "Wat het doet",
    "Cosa fa",
    "Effet",
    "Эффект",
    "Etkisi"
  ],
  "Gem material.": [
    "Edelsteinmaterial.",
    "Material de gema.",
    "Edelsteenmateriaal.",
    "Materiale da gemma.",
    "Matériau de gemme.",
    "Материал самоцвета.",
    "Taş malzemesi."
  ],
  "Unrefined gems are materials, not socketable. Refine them using Enchanting first.": [
    "Rohe Edelsteine sind Materialien und können nicht eingesetzt werden. Veredle sie zuerst durch Verzaubern.",
    "Las gemas sin refinar son materiales y no pueden engastarse. Refínalas primero mediante Encantamiento.",
    "Ruwe edelstenen zijn materialen en passen niet in sockets. Verfijn ze eerst via Betoveren.",
    "Le gemme grezze sono materiali e non possono essere incastonate. Raffinale prima con Incantamento.",
    "Les gemmes brutes sont des matériaux non sertissables. Raffinez-les d'abord par Enchantement.",
    "Необработанные самоцветы — материалы, их нельзя вставлять. Сначала обработайте их с помощью зачарования.",
    "Ham taşlar malzemedir, yuvalanamaz. Önce Büyüleme ile işle."
  ],
  "★ Protected: remove Favorite and Lock before selling or dismantling.": [
    "★ Geschützt: Entferne Favorit und Sperre vor Verkauf oder Zerlegen.",
    "★ Protegida: quita Favorito y Bloqueo antes de vender o desmantelar.",
    "★ Beschermd: verwijder Favoriet en Vergrendeling vóór verkoop of ontmanteling.",
    "★ Protetta: rimuovi Preferito e Blocco prima di vendere o smantellare.",
    "★ Protégée : retirez Favori et Verrou avant de vendre ou démonter.",
    "★ Защищено: снимите отметки Избранное и Блокировка перед продажей или разборкой.",
    "★ Korumalı: Satmadan veya parçalamadan önce Favori ve Kilit'i kaldır."
  ],
  "ACTIONS": [
    "AKTIONEN",
    "ACCIONES",
    "ACTIES",
    "AZIONI",
    "ACTIONS",
    "ДЕЙСТВИЯ",
    "İŞLEMLER"
  ],
  "★ Favorited": [
    "★ Favorisiert",
    "★ Favorita",
    "★ Favoriet",
    "★ Preferita",
    "★ En favori",
    "★ В избранном",
    "★ Favori"
  ],
  "☆ Favorite": [
    "☆ Favorisieren",
    "☆ Favorita",
    "☆ Favoriet maken",
    "☆ Preferito",
    "☆ Favori",
    "☆ В избранное",
    "☆ Favorilere ekle"
  ],
  "Unlock": [
    "Entsperren",
    "Desbloquear",
    "Ontgrendelen",
    "Sblocca",
    "Déverrouiller",
    "Разблокировать",
    "Kilidi aç"
  ],
  "Lock": [
    "Sperren",
    "Bloquear",
    "Vergrendelen",
    "Blocca",
    "Verrouiller",
    "Заблокировать",
    "Kilitle"
  ],
  "Enchanting · Grade {grade}": [
    "Verzaubern · Grad {grade}",
    "Encantamiento · Grado {grade}",
    "Betoveren · Graad {grade}",
    "Incantamento · Grado {grade}",
    "Enchantement · Grade {grade}",
    "Зачарование · Класс {grade}",
    "Büyüleme · Derece {grade}"
  ],
  "Requires Lv {level} · {gold} Gold · {materials}": [
    "Benötigt St. {level} · {gold} Gold · {materials}",
    "Requiere niv. {level} · {gold} de oro · {materials}",
    "Vereist niv. {level} · {gold} goud · {materials}",
    "Richiede liv. {level} · {gold} oro · {materials}",
    "Niveau {level} requis · {gold} or · {materials}",
    "Нужен ур. {level} · {gold} золота · {materials}",
    "Sv. {level} gerekli · {gold} altın · {materials}"
  ],
  "Refine 1 gem": [
    "1 Edelstein veredeln",
    "Refinar 1 gema",
    "1 edelsteen verfijnen",
    "Raffina 1 gemma",
    "Raffiner 1 gemme",
    "Обработать 1 самоцвет",
    "1 taşı işle"
  ],
  "Refinement unavailable": [
    "Veredelung nicht verfügbar",
    "Refinado no disponible",
    "Verfijnen niet beschikbaar",
    "Raffinazione non disponibile",
    "Raffinage indisponible",
    "Обработка недоступна",
    "İşleme kullanılamıyor"
  ],
  "Sell 1": [
    "1 verkaufen",
    "Vender 1",
    "Verkoop 1",
    "Vendi 1",
    "Vendre 1",
    "Продать 1",
    "1 sat"
  ],
  "Sell all": [
    "Alle verkaufen",
    "Vender todo",
    "Alles verkopen",
    "Vendi tutto",
    "Tout vendre",
    "Продать все",
    "Tümünü sat"
  ],
  "Dismantle 1": [
    "1 zerlegen",
    "Desmantelar 1",
    "1 ontmantelen",
    "Smantella 1",
    "Démonter 1",
    "Разобрать 1",
    "1 parçala"
  ],
  "Gems remain available for equipment socketing and crafting directly from shared storage.": [
    "Edelsteine bleiben aus dem gemeinsamen Lager direkt für Sockeln und Herstellung verfügbar.",
    "Las gemas del almacén compartido siguen disponibles para engastar y fabricar.",
    "Edelstenen blijven vanuit de gedeelde opslag beschikbaar voor sockets en vervaardigen.",
    "Le gemme del deposito condiviso restano disponibili per incastonatura e creazione.",
    "Les gemmes du stockage partagé restent utilisables pour le sertissage et la fabrication.",
    "Самоцветы из общего хранилища доступны для вставки в снаряжение и изготовления.",
    "Ortak depodaki taşlar yuvalama ve üretim için doğrudan kullanılabilir."
  ],
  "Sell gems from Gem Pouch?": [
    "Edelsteine aus dem Beutel verkaufen?",
    "¿Vender gemas de la bolsa?",
    "Edelstenen uit de zak verkopen?",
    "Vendere gemme dalla sacca?",
    "Vendre des gemmes du sac ?",
    "Продать самоцветы из сумки?",
    "Kesedeki taşlar satılsın mı?"
  ],
  "{count}× {name} · {gold} Gold. This cannot be undone.": [
    "{count}× {name} · {gold} Gold. Dies ist endgültig.",
    "{count}× {name} · {gold} de oro. No se puede deshacer.",
    "{count}× {name} · {gold} goud. Dit kan niet ongedaan gemaakt worden.",
    "{count}× {name} · {gold} oro. Operazione irreversibile.",
    "{count}× {name} · {gold} or. Action irréversible.",
    "{count}× {name} · {gold} золота. Отменить нельзя.",
    "{count}× {name} · {gold} altın. Geri alınamaz."
  ],
  "Sell gems": [
    "Edelsteine verkaufen",
    "Vender gemas",
    "Edelstenen verkopen",
    "Vendi gemme",
    "Vendre les gemmes",
    "Продать самоцветы",
    "Taşları sat"
  ],
  "Dismantle this gem?": [
    "Diesen Edelstein zerlegen?",
    "¿Desmantelar esta gema?",
    "Deze edelsteen ontmantelen?",
    "Smantellare questa gemma?",
    "Démonter cette gemme ?",
    "Разобрать этот самоцвет?",
    "Bu taş parçalansın mı?"
  ],
  "Convert 1× {name} into Gem Dust? This cannot be undone.": [
    "1× {name} in Edelsteinstaub umwandeln? Dies ist endgültig.",
    "¿Convertir 1× {name} en polvo de gemas? No se puede deshacer.",
    "1× {name} omzetten in edelsteenstof? Dit is onomkeerbaar.",
    "Convertire 1× {name} in polvere di gemme? Operazione irreversibile.",
    "Convertir 1× {name} en poussière de gemmes ? Action irréversible.",
    "Превратить 1× {name} в самоцветную пыль? Отменить нельзя.",
    "1× {name} mücevher tozuna dönüştürülsün mü? Geri alınamaz."
  ],
  "Dismantle": [
    "Zerlegen",
    "Desmantelar",
    "Ontmantelen",
    "Smantella",
    "Démonter",
    "Разобрать",
    "Parçala"
  ],
  "AFTER REFINING": ["NACH VEREDLUNG","TRAS REFINAR","NA VERFIJNEN","DOPO LA RAFFINAZIONE","APRÈS RAFFINAGE","ПОСЛЕ ОЧИСТКИ","ARITMADAN SONRA"],
  "POSSIBLE SOCKET ROLL": ["MÖGLICHER FASSUNGSWERT","BONIFICACIÓN POSIBLE","MOGELIJKE ROL","BONUS POSSIBILE","BONUS POSSIBLE","ВОЗМОЖНЫЙ БОНУС","OLASI YERLEŞTİRME BONUSU"],
  "Refine this gem before it can be socketed.": ["Veredle diesen Edelstein, bevor du ihn einsetzen kannst.","Refina esta gema antes de engastarla.","Verfijn deze edelsteen voordat je hem kunt plaatsen.","Raffina questa gemma prima di inserirla.","Raffinez cette gemme avant de l'enchâsser.","Очистите камень, прежде чем вставлять его.","Bu taşı takmadan önce arıt."],
  "One of nine equally likely rolls. Higher rolls give stronger bonuses.": ["Neun gleich wahrscheinliche Werte. Höhere Würfe geben stärkere Boni.","Nueve resultados igualmente probables. Los más altos dan mejores bonificaciones.","Negen even waarschijnlijke uitkomsten. Hogere rollen geven sterkere bonussen.","Nove risultati equiprobabili. I tiri più alti danno bonus migliori.","Neuf résultats équiprobables. Les jets élevés donnent de meilleurs bonus.","Девять равновероятных значений. Чем выше результат, тем сильнее бонус.","Dokuz eşit olasılıklı sonuç. Yüksek sonuçlar daha güçlü bonus verir."],
  "Resonance bonuses": ["Resonanzboni","Bonificaciones de resonancia","Resonantiebonussen","Bonus di risonanza","Bonus de résonance","Бонусы резонанса","Rezonans bonusları"],
  "Roll quality": ["Wurfqualität","Calidad del resultado","Rolkwaliteit","Qualità del tiro","Qualité du jet","Качество результата","Atış kalitesi"],
  "Original bonus": ["Ursprünglicher Bonus","Bonificación original","Oorspronkelijke bonus","Bonus originale","Bonus initial","Исходный бонус","Orijinal bonus"],
  "Maximum roll": ["Maximalwert","Resultado máximo","Maximale rol","Valore massimo","Jet maximal","Максимальный результат","Azami sonuç"],
  "Improve roll": ["Wert verbessern","Mejorar resultado","Rol verbeteren","Migliora il tiro","Améliorer le jet","Улучшить результат","Sonucu iyileştir"],
  "Improve gem roll?": ["Edelsteinwert verbessern?","¿Mejorar el resultado de la gema?","Edelsteenrol verbeteren?","Migliorare il tiro della gemma?","Améliorer le jet de la gemme ?","Улучшить значение камня?","Taşın sonucunu iyileştir?"],
  "Confirm reroll": ["Neuen Wurf bestätigen","Confirmar nueva tirada","Nieuwe rol bevestigen","Conferma nuovo tiro","Confirmer le nouveau jet","Подтвердить повторный бросок","Yeniden atmayı onayla"],
  "Reroll unavailable": ["Neuer Wurf nicht verfügbar","No se puede volver a tirar","Opnieuw rollen niet beschikbaar","Nuovo tiro non disponibile","Nouveau jet indisponible","Повторный бросок недоступен","Yeniden atma kullanılamıyor"],
  "GEM IMPROVED": ["EDELSTEIN VERBESSERT","GEMA MEJORADA","EDELSTEEN VERBETERD","GEMMA MIGLIORATA","GEMME AMÉLIORÉE","КАМЕНЬ УЛУЧШЕН","TAŞ İYİLEŞTİRİLDİ"],
  "Gem consumed. Your best roll was kept.": ["Edelstein verbraucht. Der beste Wert bleibt erhalten.","Gema consumida. Se conserva el mejor resultado.","Edelsteen verbruikt. Je beste rol blijft behouden.","Gemma consumata. Il risultato migliore resta.","Gemme consommée. Votre meilleur jet est conservé.","Камень потрачен. Лучший результат сохранён.","Taş tüketildi. En iyi sonucun korundu."],
  "One duplicate gem is consumed; the higher roll is kept.": ["Ein weiterer Edelstein wird verbraucht; der höhere Wert bleibt.","Se consume una gema duplicada y se conserva el mejor resultado.","Een extra edelsteen wordt verbruikt; de hoogste rol blijft behouden.","Si consuma una gemma duplicata e si mantiene il tiro migliore.","Une gemme identique est consommée ; le meilleur jet est conservé.","Одинаковый камень расходуется, сохраняется лучший результат.","Bir kopya taş tüketilir; daha yüksek sonuç korunur."],
  "The old gem returns to storage without its socket roll.": ["Der alte Edelstein kehrt ohne seinen Fassungswert ins Lager zurück.","La gema anterior vuelve al almacén sin su resultado.","De oude edelsteen gaat zonder zijn socketrol terug naar opslag.","La vecchia gemma torna nel deposito senza il tiro.","L'ancienne gemme retourne au stockage sans son jet.","Старый камень вернётся в хранилище без результата.","Eski taş, yuva sonucu olmadan depoya döner."],
  "The replaced gem returns to storage without its previous socket roll.": ["Der ersetzte Edelstein kehrt ohne seinen vorherigen Wert ins Lager zurück.","La gema sustituida vuelve al almacén sin su resultado anterior.","De vervangen edelsteen gaat zonder zijn vorige rol terug naar opslag.","La gemma sostituita torna nel deposito senza il tiro precedente.","La gemme remplacée retourne au stockage sans son ancien jet.","Заменённый камень вернётся без прежнего результата.","Değiştirilen taş, eski sonucu olmadan depoya döner."],
  "Returned to Gem Pouch or available storage.": ["Zurück im Edelsteinbeutel oder verfügbaren Lager.","Devuelta a la bolsa de gemas o al almacén disponible.","Terug naar de edelsteenzak of beschikbare opslag.","Restituita alla sacca delle gemme o al deposito disponibile.","Retournée dans la sacoche à gemmes ou le stockage disponible.","Возвращён в сумку камней или доступное хранилище.","Taş kesesine veya uygun depoya geri döndü."],
  "New gems roll a bonus within the displayed range. Reapplying the same gem spends one duplicate and keeps the better roll.": ["Neue Edelsteine erhalten einen Wert aus der angezeigten Spanne. Ein weiterer gleicher Stein wird verbraucht; der bessere Wert bleibt.","Las gemas nuevas obtienen una bonificación del intervalo mostrado. Usar otra igual consume una copia y conserva el mejor resultado.","Nieuwe edelstenen krijgen een bonus binnen het getoonde bereik. Dezelfde edelsteen opnieuw toepassen verbruikt één exemplaar en behoudt de betere rol.","Le nuove gemme ottengono un bonus nell'intervallo indicato. Riapplicare la stessa gemma ne consuma una e mantiene il risultato migliore.","Les nouvelles gemmes obtiennent un bonus dans la plage affichée. Réutiliser la même gemme consomme un exemplaire et conserve le meilleur jet.","Новые камни получают случайный бонус из указанного диапазона. Повторное применение тратит один камень и сохраняет лучший результат.","Yeni taşlar gösterilen aralıktan bonus alır. Aynı taşı yeniden kullanmak bir kopya harcar ve daha iyi sonucu korur."],

  "Merge gems": ["Edelsteine vereinen","Combinar gemas","Edelstenen samenvoegen","Unisci gemme","Fusionner les gemmes","Объединить самоцветы","Taşları birleştir"],
  "Combine 3 identical gems into 1 higher-grade gem.": ["Vereine 3 gleiche Edelsteine zu 1 höherwertigen Edelstein.","Combina 3 gemas iguales en 1 de grado superior.","Voeg 3 gelijke edelstenen samen tot 1 edelsteen van een hogere graad.","Unisci 3 gemme uguali in 1 gemma di grado superiore.","Fusionnez 3 gemmes identiques en 1 gemme de grade supérieur.","Объедините 3 одинаковых самоцвета в 1 самоцвет более высокого ранга.","3 aynı taşı birleştirerek 1 üst derece taş elde et."],
  "Discover this Effect Gem recipe first.": ["Entdecke zuerst das Rezept für diesen Effekt-Edelstein.","Descubre primero la receta de esta gema de efecto.","Ontdek eerst het recept voor deze effectedelsteen.","Scopri prima la ricetta di questa gemma effetto.","Découvrez d'abord la recette de cette gemme d'effet.","Сначала откройте рецепт этого самоцвета эффекта.","Önce bu etki taşının tarifini keşfet."],
  "Requires Enchanting level {level}": ["Erfordert Verzaubern Stufe {level}","Requiere Encantamiento nivel {level}","Vereist Betoveren niveau {level}","Richiede Incantamento livello {level}","Nécessite Enchantement niveau {level}","Требуется зачарование уровня {level}","Büyüleme seviyesi {level} gerekli"],
  "Missing: {materials}": ["Fehlt: {materials}","Falta: {materials}","Ontbreekt: {materials}","Mancano: {materials}","Manquant : {materials}","Не хватает: {materials}","Eksik: {materials}"],
  "Unfavorite and unlock this gem before merging.": ["Entferne den Favoritenstatus und die Sperre vor dem Vereinen.","Quita el favorito y desbloquea esta gema antes de combinarla.","Verwijder favoriet en ontgrendel deze edelsteen vóór het samenvoegen.","Rimuovi dai preferiti e sblocca la gemma prima di unirla.","Retirez la gemme des favoris et déverrouillez-la avant de la fusionner.","Перед объединением снимите отметку избранного и блокировку.","Birleştirmeden önce taşı favorilerden çıkar ve kilidini aç."],
  "+{xp} Enchanting XP on claim": ["+{xp} Verzaubern-EP beim Abholen","+{xp} EXP de Encantamiento al reclamar","+{xp} Betoveren-XP bij claimen","+{xp} PE Incantamento al ritiro","+{xp} XP d’Enchantement à la récupération","+{xp} опыта зачарования при получении","+{xp} Büyüleme XP (teslim alırken)"],
  "Merge 3 gems": ["3 Edelsteine vereinen","Combinar 3 gemas","3 edelstenen samenvoegen","Unisci 3 gemme","Fusionner 3 gemmes","Объединить 3 самоцвета","3 taşı birleştir"],
  "Merge gems?": ["Edelsteine vereinen?","¿Combinar gemas?","Edelstenen samenvoegen?","Unire le gemme?","Fusionner les gemmes ?","Объединить самоцветы?","Taşlar birleştirilsin mi?"],
  "Reserve {materials} and {gold} Gold to produce 1× {result} in the Forge queue.": ["Reserviere {materials} und {gold} Gold, um 1× {result} in der Schmiedewarteschlange herzustellen.","Reserva {materials} y {gold} de oro para crear 1× {result} en la cola de la Forja.","Reserveer {materials} en {gold} goud om 1× {result} via de smederijwachtrij te maken.","Riserva {materials} e {gold} oro per creare 1× {result} nella coda della Forgia.","Réservez {materials} et {gold} or pour fabriquer 1× {result} dans la file de la Forge.","Зарезервировать {materials} и {gold} золота для создания 1× {result} в очереди кузницы.","Demirhane kuyruğunda 1× {result} üretmek için {materials} ve {gold} Altın ayır."],
  "ENCHANTING · GEM MERGE": ["VERZAUBERN · EDELSTEINE VEREINEN","ENCANTAMIENTO · COMBINAR GEMAS","BETOVEREN · EDELSTENEN SAMENVOEGEN","INCANTAMENTO · UNIONE GEMME","ENCHANTEMENT · FUSION DE GEMMES","ЗАЧАРОВАНИЕ · ОБЪЕДИНЕНИЕ САМОЦВЕТОВ","BÜYÜLEME · TAŞ BİRLEŞTİRME"],
  "Merge refined gems": ["Veredelte Edelsteine vereinen","Combinar gemas refinadas","Verfijnde edelstenen samenvoegen","Unisci gemme raffinate","Fusionner des gemmes raffinées","Объединить обработанные самоцветы","İşlenmiş taşları birleştir"],
  "Combine 3 identical refined gems into 1 higher-grade gem. Merge can fail — review the odds, materials and Gold before starting.": ["Vereine 3 gleiche veredelte Edelsteine zu 1 höherwertigen Edelstein. Das Vereinen kann fehlschlagen – prüfe vorher Chance, Materialien und Gold.","Combina 3 gemas refinadas iguales en 1 de grado superior. La combinación puede fallar: revisa la probabilidad, los materiales y el oro antes de empezar.","Voeg 3 gelijke verfijnde edelstenen samen tot 1 van een hogere graad. Samenvoegen kan mislukken: controleer eerst de kans, materialen en het goud.","Unisci 3 gemme raffinate uguali in 1 di grado superiore. L’unione può fallire: controlla probabilità, materiali e oro prima di iniziare.","Fusionnez 3 gemmes raffinées identiques en 1 gemme de grade supérieur. La fusion peut échouer : vérifiez les chances, les matériaux et l’or avant de commencer.","Объедините 3 одинаковых обработанных самоцвета в 1 самоцвет более высокого ранга. Объединение может не удаться: сначала проверьте шанс, материалы и золото.","3 özdeş işlenmiş taşı daha yüksek dereceli 1 taşa birleştir. Birleştirme başarısız olabilir; başlamadan önce şansı, malzemeleri ve altını kontrol et."],
  "No mergeable gems owned": ["Keine vereinbaren Edelsteine vorhanden","No tienes gemas para combinar","Geen edelstenen om samen te voegen","Nessuna gemma da unire","Aucune gemme à fusionner","Нет самоцветов для объединения","Birleştirilebilir taş yok"],
  "Refine gems first, then collect 3 of the same family and grade to merge them into a higher grade.": ["Veredle zuerst Edelsteine und sammle dann 3 derselben Familie und desselben Grades, um sie zu einem höheren Grad zu vereinen.","Primero refina gemas y luego reúne 3 de la misma familia y grado para combinarlas en un grado superior.","Verfijn eerst edelstenen en verzamel er daarna 3 van dezelfde familie en graad om ze tot een hogere graad samen te voegen.","Prima raffina le gemme, poi raccogline 3 della stessa famiglia e dello stesso grado per unirle in un grado superiore.","Raffinez d’abord des gemmes, puis réunissez-en 3 de même famille et de même grade pour les fusionner en un grade supérieur.","Сначала обработайте самоцветы, затем соберите 3 одного семейства и ранга, чтобы объединить их в более высокий ранг.","Önce taşları işle, sonra daha yüksek dereceye birleştirmek için aynı aile ve dereceden 3 taş topla."],
  "Missing gems/reagents": ["Edelsteine/Reagenzien fehlen","Faltan gemas o reactivos","Edelstenen/reagentia ontbreken","Mancano gemme o reagenti","Gemmes ou réactifs manquants","Не хватает самоцветов или реагентов","Taş veya reaktif eksik"],
  "Start merge": ["Vereinen starten","Iniciar combinación","Samenvoegen starten","Avvia unione","Lancer la fusion","Начать объединение","Birleştirmeyi başlat"],
  // Batch quantity controls for refine, merge, sell and dismantle.
  "Refine": ["Veredeln","Refinar","Verfijnen","Raffina","Raffiner","Обработать","İşle"],
  "Refine ×{count}": ["Veredeln ×{count}","Refinar ×{count}","Verfijnen ×{count}","Raffina ×{count}","Raffiner ×{count}","Обработать ×{count}","İşle ×{count}"],
  "Refine · G{grade}": ["Veredeln · G{grade}","Refinar · G{grade}","Verfijnen · G{grade}","Raffina · G{grade}","Raffiner · G{grade}","Обработка · G{grade}","İşleme · G{grade}"],
  "Merge": ["Vereinen","Combinar","Samenvoegen","Unisci","Fusionner","Объединить","Birleştir"],
  "Merge ×{count}": ["Vereinen ×{count}","Combinar ×{count}","Samenvoegen ×{count}","Unisci ×{count}","Fusionner ×{count}","Объединить ×{count}","Birleştir ×{count}"],
  "{gems} gems · {jobs} jobs": ["{gems} Edelsteine · {jobs} Aufträge","{gems} gemas · {jobs} trabajos","{gems} edelstenen · {jobs} opdrachten","{gems} gemme · {jobs} lavori","{gems} gemmes · {jobs} tâches","Самоцветов: {gems} · заданий: {jobs}","{gems} taş · {jobs} iş"],
  "Merge gems ×{count}?": ["Edelsteine vereinen ×{count}?","¿Combinar gemas ×{count}?","Edelstenen samenvoegen ×{count}?","Unire le gemme ×{count}?","Fusionner les gemmes ×{count} ?","Объединить самоцветы ×{count}?","Taşlar birleştirilsin mi ×{count}?"],
  "Start {count} merges": ["{count} Vereinigungen starten","Iniciar {count} combinaciones","{count} samenvoegingen starten","Avvia {count} unioni","Lancer {count} fusions","Начать объединений: {count}","{count} birleştirme başlat"],
  "{gold} Gold needed": ["{gold} Gold benötigt","Se necesitan {gold} de oro","{gold} goud nodig","Servono {gold} oro","{gold} or requis","Нужно золота: {gold}","{gold} altın gerekli"],
  "{count}× gems": ["{count}× Edelsteine","{count}× gemas","{count}× edelstenen","{count}× gemme","{count}× gemmes","{count}× самоцветы","{count}× taş"],
  "Refined owned ×{owned} · G{from} → G{to} · {chance}% success · +{xp} XP": ["Veredelt im Besitz ×{owned} · G{from} → G{to} · {chance} % Erfolg · +{xp} EP","Refinadas en posesión ×{owned} · G{from} → G{to} · {chance} % de éxito · +{xp} EXP","Verfijnd in bezit ×{owned} · G{from} → G{to} · {chance}% succes · +{xp} XP","Raffinate possedute ×{owned} · G{from} → G{to} · {chance}% successo · +{xp} XP","Raffinées possédées ×{owned} · G{from} → G{to} · {chance} % de réussite · +{xp} XP","Огранённых: ×{owned} · G{from} → G{to} · шанс {chance}% · +{xp} опыта","İşlenmiş ×{owned} · G{from} → G{to} · %{chance} başarı · +{xp} XP"],
  "+{count} more mergeable gem stacks available.": ["+{count} weitere vereinbare Edelsteinstapel verfügbar.","+{count} montones de gemas combinables más.","+{count} extra samen te voegen edelsteenstapels.","+{count} altre pile di gemme unibili.","+{count} autres piles de gemmes fusionnables.","Ещё стопок для объединения: {count}.","+{count} birleştirilebilir taş yığını daha."],
  "Sell": ["Verkaufen","Vender","Verkopen","Vendi","Vendre","Продать","Sat"],
  "Sell ×{count} · {gold} Gold": ["Verkaufen ×{count} · {gold} Gold","Vender ×{count} · {gold} de oro","Verkopen ×{count} · {gold} goud","Vendi ×{count} · {gold} oro","Vendre ×{count} · {gold} or","Продать ×{count} · {gold} золота","Sat ×{count} · {gold} altın"],
  "each": ["pro Stück","cada una","per stuk","ciascuna","l'unité","за штуку","tanesi"],
  "Dismantle ×{count}": ["Zerlegen ×{count}","Desmantelar ×{count}","Ontmantelen ×{count}","Smantella ×{count}","Démonter ×{count}","Разобрать ×{count}","Parçala ×{count}"],
  "Dismantle {count} gems?": ["{count} Edelsteine zerlegen?","¿Desmantelar {count} gemas?","{count} edelstenen ontmantelen?","Smantellare {count} gemme?","Démonter {count} gemmes ?","Разобрать самоцветы: {count}?","{count} taş parçalansın mı?"],
  "Dismantle {count}": ["{count} zerlegen","Desmantelar {count}","{count} ontmantelen","Smantella {count}","Démonter {count}","Разобрать {count}","{count} tane parçala"],
  "Convert {count}× {name} into Gem Dust? This cannot be undone.": ["{count}× {name} in Edelsteinstaub umwandeln? Dies ist endgültig.","¿Convertir {count}× {name} en polvo de gemas? No se puede deshacer.","{count}× {name} omzetten in edelsteenstof? Dit is onomkeerbaar.","Convertire {count}× {name} in polvere di gemme? Operazione irreversibile.","Convertir {count}× {name} en poussière de gemmes ? Action irréversible.","Превратить {count}× {name} в самоцветную пыль? Отменить нельзя.","{count}× {name} mücevher tozuna dönüştürülsün mü? Geri alınamaz."],
  "Unrefined — refine before socketing.": ["Unveredelt – vor dem Einsetzen veredeln.","Sin refinar: refínala antes de engastarla.","Onverfijnd – verfijn vóór het inzetten.","Grezza: raffinala prima di incastonarla.","Brute : raffinez-la avant de la sertir.","Не обработан — обработайте перед вставкой.","İşlenmemiş — yuvaya takmadan önce işle."],
  "Enchanting Lv {level} required": ["Verzaubern St. {level} erforderlich","Requiere Encantamiento niv. {level}","Betoveren niv. {level} vereist","Richiede Incantesimi liv. {level}","Enchantement niveau {level} requis","Нужно Зачарование ур. {level}","Büyüleme Sv. {level} gerekli"],
  "Unfavorite and unlock first.": ["Entferne zuerst Favorit und Sperre.","Quita primero Favorito y Bloqueo.","Verwijder eerst Favoriet en Vergrendeling.","Rimuovi prima Preferito e Blocco.","Retirez d'abord Favori et Verrou.","Сначала снимите отметки Избранное и Блокировка.","Önce Favori ve Kilit'i kaldır."],
  // Bulk selection and legacy gem conversion.
  "Back to selection": ["Zurück zur Auswahl","Volver a la selección","Terug naar selectie","Torna alla selezione","Retour à la sélection","Назад к выбору","Seçime dön"],
  "Clear": ["Leeren","Borrar","Wissen","Cancella","Effacer","Сбросить","Temizle"],
  "Max": ["Max.","Máx.","Max.","Max","Max","Макс.","Maks."],
  "Close legacy conversion": ["Umwandlung alter Edelsteine schließen","Cerrar conversión de gemas antiguas","Omzetting van oude edelstenen sluiten","Chiudi conversione delle gemme precedenti","Fermer la conversion des anciennes gemmes","Закрыть преобразование старых самоцветов","Eski taş dönüştürmeyi kapat"],
  "Confirm conversion": ["Umwandlung bestätigen","Confirmar conversión","Omzetting bevestigen","Conferma conversione","Confirmer la conversion","Подтвердить преобразование","Dönüştürmeyi onayla"],
  "Convert legacy gems": ["Alte Edelsteine umwandeln","Convertir gemas antiguas","Oude edelstenen omzetten","Converti gemme precedenti","Convertir les anciennes gemmes","Преобразовать старые самоцветы","Eski taşları dönüştür"],
  "Convert {count} gems · Free · 100% success": ["{count} Edelsteine umwandeln · Kostenlos · 100 % Erfolg","Convertir {count} gemas · Gratis · 100 % de éxito","{count} edelstenen omzetten · Gratis · 100% succes","Converti {count} gemme · Gratis · 100% di successo","Convertir {count} gemmes · Gratuit · 100 % de réussite","Преобразовать самоцветы: {count} · Бесплатно · Успех 100%","{count} taşı dönüştür · Ücretsiz · %100 başarı"],
  "Converted gems use the usual gem storage. No gold or XP is exchanged.": ["Umgewandelte Edelsteine nutzen den üblichen Edelsteinspeicher. Es werden weder Gold noch EP getauscht.","Las gemas convertidas usan el almacenamiento habitual de gemas. No se intercambia oro ni EXP.","Omgezette edelstenen gebruiken de gewone edelsteenopslag. Er wordt geen goud of XP uitgewisseld.","Le gemme convertite usano il normale deposito delle gemme. Non vengono scambiati oro o XP.","Les gemmes converties utilisent le stockage habituel des gemmes. Aucun or ni XP n'est échangé.","Преобразованные самоцветы хранятся как обычно. Золото и опыт не меняются.","Dönüştürülen taşlar olağan taş deposunu kullanır. Altın veya XP alınıp verilmez."],
  "Dismantle eligible · {count}": ["Geeignete zerlegen · {count}","Desmantelar aptas · {count}","Geschikte ontmantelen · {count}","Smantella idonee · {count}","Démonter les éligibles · {count}","Разобрать подходящие · {count}","Uygunları parçala · {count}"],
  "Dismantle {count} gem stacks into {dust} Gem Dust? Materials go to Inventory or Bank.": ["{count} Edelsteinstapel in {dust} Edelsteinstaub zerlegen? Materialien gehen ins Inventar oder in die Bank.","¿Desmantelar {count} montones de gemas en {dust} de polvo de gemas? Los materiales van al inventario o al banco.","{count} edelsteenstapels ontmantelen tot {dust} edelsteenstof? Materialen gaan naar de inventaris of de bank.","Smantellare {count} pile di gemme in {dust} di polvere di gemme? I materiali vanno nell'inventario o in banca.","Démonter {count} piles de gemmes en {dust} de poussière de gemmes ? Les matériaux vont dans l'inventaire ou la banque.","Разобрать стопки самоцветов ({count}) на самоцветную пыль ({dust})? Материалы попадут в инвентарь или банк.","{count} taş yığını {dust} mücevher tozuna parçalansın mı? Malzemeler Envanter'e veya Banka'ya gider."],
  "Done selecting": ["Auswahl beenden","Terminar selección","Selectie afronden","Termina selezione","Terminer la sélection","Завершить выбор","Seçimi bitir"],
  "Free, 1:1 conversion. Grade and raw/refined status stay the same. Equipped gems are not converted. Conversion is permanent.": ["Kostenlose 1:1-Umwandlung. Grad und Status (unveredelt/veredelt) bleiben gleich. Ausgerüstete Edelsteine werden nicht umgewandelt. Die Umwandlung ist endgültig.","Conversión gratuita 1:1. El grado y el estado (sin refinar/refinada) no cambian. Las gemas equipadas no se convierten. La conversión es permanente.","Gratis 1:1-omzetting. Graad en status (onverfijnd/verfijnd) blijven gelijk. Uitgeruste edelstenen worden niet omgezet. De omzetting is definitief.","Conversione gratuita 1:1. Grado e stato (grezza/raffinata) restano invariati. Le gemme equipaggiate non vengono convertite. La conversione è permanente.","Conversion gratuite 1:1. Le grade et l'état (brute/raffinée) restent identiques. Les gemmes équipées ne sont pas converties. La conversion est définitive.","Бесплатное преобразование 1:1. Ранг и состояние (необработанный/обработанный) сохраняются. Надетые самоцветы не преобразуются. Отменить нельзя.","Ücretsiz, 1:1 dönüştürme. Derece ve işlenmiş/işlenmemiş durumu aynı kalır. Kuşanılan taşlar dönüştürülmez. Dönüştürme kalıcıdır."],
  "Pouch slots: {before} → {after}": ["Beutelplätze: {before} → {after}","Espacios de la bolsa: {before} → {after}","Buidelvakken: {before} → {after}","Slot della sacca: {before} → {after}","Emplacements de la bourse : {before} → {after}","Ячейки мешочка: {before} → {after}","Kese yuvaları: {before} → {after}"],
  "Protected gem · not eligible": ["Geschützter Edelstein · nicht geeignet","Gema protegida · no apta","Beschermde edelsteen · niet geschikt","Gemma protetta · non idonea","Gemme protégée · non éligible","Защищённый самоцвет · не подходит","Korumalı taş · uygun değil"],
  "Protected gems and gems needed for goals are excluded. Whole stacks only.": ["Geschützte Edelsteine und für Ziele benötigte Edelsteine sind ausgeschlossen. Nur ganze Stapel.","Se excluyen las gemas protegidas y las necesarias para objetivos. Solo montones completos.","Beschermde edelstenen en edelstenen die nodig zijn voor doelen zijn uitgesloten. Alleen hele stapels.","Sono escluse le gemme protette e quelle necessarie per gli obiettivi. Solo pile intere.","Les gemmes protégées et celles requises pour des objectifs sont exclues. Piles entières uniquement.","Защищённые самоцветы и самоцветы, нужные для целей, исключены. Только целые стопки.","Korumalı taşlar ve hedefler için gereken taşlar hariç tutulur. Yalnızca tam yığınlar."],
  "Review conversion": ["Umwandlung prüfen","Revisar conversión","Omzetting controleren","Rivedi conversione","Vérifier la conversion","Проверить преобразование","Dönüştürmeyi incele"],
  "Select all eligible": ["Alle geeigneten auswählen","Seleccionar todas las aptas","Alle geschikte selecteren","Seleziona tutte le idonee","Sélectionner toutes les éligibles","Выбрать все подходящие","Tüm uygunları seç"],
  "Select first 100 eligible": ["Erste 100 geeignete auswählen","Seleccionar las primeras 100 aptas","Eerste 100 geschikte selecteren","Seleziona le prime 100 idonee","Sélectionner les 100 premières éligibles","Выбрать первые 100 подходящих","İlk 100 uygunu seç"],
  "Select gems": ["Edelsteine auswählen","Seleccionar gemas","Edelstenen selecteren","Seleziona gemme","Sélectionner des gemmes","Выбрать самоцветы","Taş seç"],
  "Select shown": ["Angezeigte auswählen","Seleccionar las mostradas","Getoonde selecteren","Seleziona quelle mostrate","Sélectionner les affichées","Выбрать показанные","Gösterilenleri seç"],
  "Sell eligible · {count} · {gold}g": ["Geeignete verkaufen · {count} · {gold} G","Vender aptas · {count} · {gold} o","Geschikte verkopen · {count} · {gold}g","Vendi idonee · {count} · {gold} o","Vendre les éligibles · {count} · {gold} o","Продать подходящие · {count} · {gold} з","Uygunları sat · {count} · {gold}a"],
  "Sell {count} gem stacks for {gold} Gold? Gold is added to the active character.": ["{count} Edelsteinstapel für {gold} Gold verkaufen? Das Gold erhält der aktive Charakter.","¿Vender {count} montones de gemas por {gold} de oro? El oro se añade al personaje activo.","{count} edelsteenstapels verkopen voor {gold} goud? Het goud gaat naar het actieve personage.","Vendere {count} pile di gemme per {gold} oro? L'oro viene aggiunto al personaggio attivo.","Vendre {count} piles de gemmes pour {gold} or ? L'or est ajouté au personnage actif.","Продать стопки самоцветов ({count}) за {gold} золота? Золото получит активный персонаж.","{count} taş yığını {gold} altına satılsın mı? Altın aktif karaktere eklenir."],
  "You will receive": ["Du erhältst","Recibirás","Je ontvangt","Riceverai","Vous recevrez","Вы получите","Alacakların"],
  "{count} protected stacks are excluded.": ["{count} geschützte Stapel sind ausgeschlossen.","Se excluyen {count} montones protegidos.","{count} beschermde stapels zijn uitgesloten.","{count} pile protette sono escluse.","{count} piles protégées sont exclues.","Защищённых стопок исключено: {count}.","{count} korumalı yığın hariç tutuldu."],
  "{count} selected gem stacks": ["{count} ausgewählte Edelsteinstapel","{count} montones de gemas seleccionados","{count} geselecteerde edelsteenstapels","{count} pile di gemme selezionate","{count} piles de gemmes sélectionnées","Выбрано стопок самоцветов: {count}","{count} seçili taş yığını"],
  "{count} selected stacks · {protected} protected": ["{count} ausgewählte Stapel · {protected} geschützt","{count} montones seleccionados · {protected} protegidos","{count} geselecteerde stapels · {protected} beschermd","{count} pile selezionate · {protected} protette","{count} piles sélectionnées · {protected} protégées","Выбрано стопок: {count} · защищено: {protected}","{count} seçili yığın · {protected} korumalı"],
} as const satisfies Record<string,SevenLanguages>;
function gemPouchTextBase(language:Language,source:string,params:TranslationParams={}):string{
 if(language==='id')return interpolateTranslation(idText(source),params);
 if(isPackLanguage(language))return interpolateTranslation(packText(language,source),params);
 const index=SUPPORTED_LANGUAGES.indexOf(language)-1;
 const row=Object.prototype.hasOwnProperty.call(gemPouchUiRows,source)?gemPouchUiRows[source as keyof typeof gemPouchUiRows]:undefined;
 return interpolateTranslation(index>=0&&row?row[index]:source,params);
}
export function gemPouchText(language:Language,source:string,params:TranslationParams={}):string{return fillGap(language,source,gemPouchTextBase(language,source,params),params);}
