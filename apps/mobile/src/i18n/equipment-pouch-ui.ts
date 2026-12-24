import {idText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';
import {gemPouchText,gemPouchUiRows} from './gem-pouch-ui';
import {fillGap,interpolateTranslation,type TranslationParams} from './translator';

/** Fixed Equipment Pouch presentation copy. Exact-match fallback preserves unknown
 * server-generated sale reasons and canonical IDs/commands. DE/ES/NL/IT/FR/RU/TR. */
type SevenLanguages=readonly [string,string,string,string,string,string,string];
export const equipmentPouchUiRows={
  "Selected equipment": ["Ausgewählte Ausrüstung","Equipo seleccionado","Geselecteerde uitrusting","Equipaggiamento selezionato","Équipement sélectionné","Выбранное снаряжение","Seçilen ekipman"],
  "Choose equipment": ["Ausrüstung wählen","Elegir equipo","Uitrusting kiezen","Scegli equipaggiamento","Choisir un équipement","Выбрать снаряжение","Ekipman seç"],
  "Character power": ["Charakterkraft","Poder del personaje","Personagekracht","Potenza del personaggio","Puissance du personnage","Сила персонажа","Karakter gücü"],
  "After equip · ATK {attack} · DEF {defense} · HP {hp} · CP {power}": ["Nach Ausrüsten · ANG {attack} · VER {defense} · LP {hp} · CP {power}","Al equipar · ATQ {attack} · DEF {defense} · PV {hp} · CP {power}","Na uitrusten · AAN {attack} · VER {defense} · LP {hp} · CP {power}","Dopo equipaggiamento · ATT {attack} · DIF {defense} · PV {hp} · CP {power}","Après équipement · ATQ {attack} · DÉF {defense} · PV {hp} · CP {power}","После экипировки · АТК {attack} · ЗАЩ {defense} · ОЗ {hp} · CP {power}","Kuşanınca · SAL {attack} · SAV {defense} · CAN {hp} · CP {power}"],
  "Exact Combat Power is available after claiming the crafted equipment.": ["Die genaue Kampfkraft ist nach Abholung der gefertigten Ausrüstung verfügbar.","El poder de combate exacto está disponible al recoger el equipo fabricado.","De exacte gevechtskracht is beschikbaar zodra je de gemaakte uitrusting ophaalt.","La potenza di combattimento esatta è disponibile dopo aver ritirato l’equipaggiamento creato.","La puissance de combat exacte est disponible après récupération de l’équipement fabriqué.","Точная боевая мощь доступна после получения изготовленного снаряжения.","Kesin savaş gücü, üretilen ekipman teslim alındığında hesaplanabilir."],
  "Details & sources": ["Details & Quellen","Detalles y fuentes","Details en bronnen","Dettagli e fonti","Détails et sources","Сведения и источники","Ayrıntılar ve kaynaklar"],
  // Stat-first equipment inspection: all seven non-English locales.
  "INNATE TRAIT": ["ANGEBORENE EIGENSCHAFT","RASGO INNATO","AANGEBOREN EIGENSCHAP","TRATTO INNATO","TRAIT INNÉ","ВРОЖДЁННОЕ СВОЙСТВО","DOĞUŞTAN ÖZELLİK"],
  "RANDOM BONUS ROLLS": ["ZUFÄLLIGE BONUSWERTE","BONIFICACIONES ALEATORIAS","WILLEKEURIGE BONUSWAARDEN","BONUS CASUALI","BONUS ALÉATOIRES","СЛУЧАЙНЫЕ БОНУСЫ","RASTGELE BONUSLAR"],
  // Where one forged copy landed among every roll the same recipe can produce.
  "WHERE THIS ROLL LANDED": ["WO DIESER WURF LIEGT","DÓNDE CAYÓ ESTA TIRADA","WAAR DEZE WORP LANDDE","DOVE È CADUTO QUESTO TIRO","OÙ SE SITUE CE TIRAGE","ГДЕ ОКАЗАЛСЯ ЭТОТ БРОСОК","BU ATIŞ NEREYE DÜŞTÜ"],
  "Rarity picks the lane. Quality picks the place along it.": ["Die Seltenheit wählt die Spur, die Qualität den Platz darauf.","La rareza elige el carril; la calidad, el lugar dentro de él.","Zeldzaamheid kiest de baan, kwaliteit de plek erop.","La rarità sceglie la corsia, la qualità il punto lungo di essa.","La rareté choisit la voie, la qualité la place sur celle-ci.","Редкость выбирает дорожку, качество — место на ней.","Nadirlik şeridi seçer, kalite şerit üzerindeki yeri."],
  "Stat Gem": ["Attribut-Edelstein","Gema de atributo","Stat-edelsteen","Gemma statistica","Gemme de statistique","Самоцвет характеристик","Özellik Taşı"],
  "Effect Gem": ["Effekt-Edelstein","Gema de efecto","Effect-edelsteen","Gemma effetto","Gemme d’effet","Самоцвет эффектов","Etki Taşı"],
  "Empty":["Leer","Vacío","Leeg","Vuoto","Vide","Пусто","Boş"],
  "Better than {percent} of {rarity} crafts": ["Besser als {percent} aller Herstellungen dieser Seltenheit ({rarity})","Mejor que el {percent} de las fabricaciones de rareza {rarity}","Beter dan {percent} van de creaties van deze zeldzaamheid ({rarity})","Migliore del {percent} delle creazioni di rarità {rarity}","Meilleur que {percent} des fabrications de rareté {rarity}","Лучше, чем {percent} изделий редкости «{rarity}»","{rarity} nadirlikteki üretimlerin {percent} kadarından iyi"],
  "{multiplier} of base": ["{multiplier} des Grundwerts","{multiplier} del valor base","{multiplier} van de basis","{multiplier} del valore base","{multiplier} de la base","{multiplier} от базы","Temel değerin {multiplier} katı"],
  "Yours": ["Deins","Tuyo","Van jou","Tuo","Vous","Ваш","Seninki"],
  "EQUIPMENT IMPACT": ["AUSRÜSTUNGSVERGLEICH","IMPACTO DEL EQUIPO","EFFECT OP UITRUSTING","IMPATTO EQUIPAGGIAMENTO","IMPACT DE L'ÉQUIPEMENT","ВЛИЯНИЕ СНАРЯЖЕНИЯ","EKİPMAN ETKİSİ"],
  "POWER CHANGE": ["KRAFTÄNDERUNG","CAMBIO DE PODER","KRACHTVERSCHIL","VARIAZIONE POTENZA","VARIATION DE PUISSANCE","ИЗМЕНЕНИЕ СИЛЫ","GÜÇ DEĞİŞİMİ"],
  "Replacing {name}": ["Ersetzt {name}","Reemplaza a {name}","Vervangt {name}","Sostituisce {name}","Remplace {name}","Заменит: {name}","{name} yerine"],
  "Swap anyway": ["Trotzdem tauschen","Cambiar igualmente","Toch wisselen","Cambia comunque","Échanger quand même","Всё равно заменить","Yine de değiştir"],
  "CARRIES OVER": ["WIRD ÜBERNOMMEN","SE CONSERVA","BLIJFT BEHOUDEN","VIENE MANTENUTO","CE QUI EST CONSERVÉ","ЧТО СОХРАНИТСЯ","KORUNANLAR"],
  "Stats up": ["Werte höher","Atributos al alza","Waarden omhoog","Statistiche in aumento","Stats en hausse","Выше","Artan"],
  "Stats down": ["Werte niedriger","Atributos a la baja","Waarden omlaag","Statistiche in calo","Stats en baisse","Ниже","Azalan"],
  "Roll changes": ["Bonusänderungen","Cambios de bonificación","Bonuswijzigingen","Variazioni bonus","Changements de bonus","Изменения бонусов","Bonus değişimi"],
  "Set changes": ["Set-Änderungen","Cambios de conjunto","Setwijzigingen","Variazioni set","Changements d'ensemble","Изменения комплектов","Set değişimi"],
  "{count} unchanged": ["{count} unverändert","{count} sin cambios","{count} ongewijzigd","{count} invariate","{count} inchangés","Без изменений: {count}","{count} değişmedi"],
  "SET PIECES": ["SET-TEILE","PIEZAS DEL CONJUNTO","SETONDERDELEN","PEZZI DEL SET","PIÈCES D'ENSEMBLE","ПРЕДМЕТЫ КОМПЛЕКТА","SET PARÇALARI"],
  "Replacing equipped item": ["Ersetzt angelegten Gegenstand","Reemplaza el objeto equipado","Vervangt huidige uitrusting","Sostituisce l'oggetto equipaggiato","Remplace l'objet équipé","Заменит надетый предмет","Kuşanılan eşyanın yerine geçer"],
  "Withdraw to compare & equip.": ["Zum Vergleichen und Anlegen erst entnehmen.","Retira el objeto para compararlo y equiparlo.","Neem op om te vergelijken en uit te rusten.","Preleva per confrontare ed equipaggiare.","Retirez l'objet pour le comparer et l'équiper.","Заберите предмет, чтобы сравнить и надеть.","Karşılaştırıp kuşanmak için önce bankadan çekin."],
  "More actions": ["Weitere Aktionen","Más acciones","Meer acties","Altre azioni","Autres actions","Другие действия","Diğer işlemler"],
  "Less actions": ["Weniger Aktionen","Menos acciones","Minder acties","Meno azioni","Moins d’actions","Меньше действий","Daha az işlem"],
  "Store in Gear": ["In Ausrüstung lagern","Guardar en equipo","Opbergen bij uitrusting","Riponi nell'equipaggiamento","Ranger dans l'équipement","Убрать в снаряжение","Ekipmana koy"],
  "Move to Bank": ["Zur Bank verschieben","Mover al banco","Verplaatsen naar bank","Sposta in banca","Déplacer vers la banque","Переместить в банк","Bankaya taşı"],
  "Other item actions": ["Weitere Gegenstandsaktionen","Otras acciones del objeto","Andere voorwerpacties","Altre azioni sull'oggetto","Autres actions sur l'objet","Другие действия с предметом","Diğer eşya işlemleri"],
  "Hide other item actions": ["Weitere Gegenstandsaktionen schließen","Ocultar otras acciones del objeto","Andere voorwerpacties verbergen","Nascondi altre azioni sull'oggetto","Masquer les autres actions sur l'objet","Скрыть другие действия с предметом","Diğer eşya işlemlerini gizle"],
  "Store {count} in Gear": ["{count} in Ausrüstung lagern","Guardar {count} en equipo","{count} bij uitrusting opbergen","Riponi {count} nell'equipaggiamento","Ranger {count} dans l'équipement","Убрать {count} в снаряжение","{count} eşyayı ekipmana koy"],
  "Gear storage full": ["Ausrüstungslager voll","Almacén de equipo lleno","Uitrustingsopslag vol","Deposito equipaggiamento pieno","Stockage d'équipement plein","Хранилище снаряжения заполнено","Ekipman deposu dolu"],
  "Not enough Gear slots": ["Zu wenige Ausrüstungsplätze","No hay suficientes espacios de equipo","Niet genoeg uitrustingsvakken","Spazi equipaggiamento insufficienti","Pas assez d'emplacements d'équipement","Недостаточно ячеек снаряжения","Yeterli ekipman yuvası yok"],
  "Sell copy": ["Exemplar verkaufen","Vender ejemplar","Exemplaar verkopen","Vendi copia","Vendre l'exemplaire","Продать экземпляр","Kopyayı sat"],
  "Salvage copy": ["Exemplar zerlegen","Desguazar ejemplar","Exemplaar ontmantelen","Smonta copia","Recycler l'exemplaire","Разобрать экземпляр","Kopyayı sök"],

  "Estimated sale · {gold} Gold": ["Voraussichtlicher Verkauf · {gold} Gold","Venta estimada · {gold} de oro","Verwachte verkoop · {gold} goud","Vendita prevista · {gold} oro","Vente estimée · {gold} or","Ожидаемая продажа · {gold} золота","Tahmini satış · {gold} altın"],
  "Quick sell": ["Schnell verkaufen","Venta rápida","Snel verkopen","Vendita rapida","Vente rapide","Быстрая продажа","Hızlı sat"],
  "Equip best": ["Bestes ausrüsten","Equipar lo mejor","Beste uitrusten","Equipaggia il meglio","Équiper le meilleur","Надеть лучшее","En iyisini kuşan"],
  "Your best gear is already equipped.": ["Deine beste Ausrüstung ist bereits angelegt.","Ya llevas tu mejor equipo.","Je beste uitrusting is al uitgerust.","Il tuo equipaggiamento migliore è già indossato.","Votre meilleur équipement est déjà équipé.","Лучшее снаряжение уже надето.","En iyi ekipmanın zaten kuşanılmış."],
  "Equipped {count} upgrades · +{power} CP": ["{count} Verbesserungen angelegt · +{power} KK","{count} mejoras equipadas · +{power} PC","{count} verbeteringen uitgerust · +{power} CP","{count} miglioramenti equipaggiati · +{power} PC","{count} améliorations équipées · +{power} PC","Надето улучшений: {count} · +{power} БМ","{count} yükseltme kuşanıldı · +{power} SG"],
  "Equipped {count} upgrades": ["{count} Verbesserungen angelegt","{count} mejoras equipadas","{count} verbeteringen uitgerust","{count} miglioramenti equipaggiati","{count} améliorations équipées","Надето улучшений: {count}","{count} yükseltme kuşanıldı"],
  "Quick salvage": ["Schnell zerlegen","Desguace rápido","Snel ontmantelen","Smontaggio rapido","Recyclage rapide","Быстрая разборка","Hızlı sök"],

  "Safe selection excludes Epic, Legendary and Mythic.": [
    "Sichere Auswahl schließt epische, legendäre und mythische Ausrüstung aus.",
    "La selección segura excluye equipo épico, legendario y mítico.",
    "Veilig selecteren sluit epische, legendarische en mythische uitrusting uit.",
    "La selezione sicura esclude equipaggiamento epico, leggendario e mitico.",
    "La sélection sûre exclut les équipements épiques, légendaires et mythiques.",
    "Безопасный выбор исключает эпическое, легендарное и мифическое снаряжение.",
    "Güvenli seçim, Destansı, Efsanevi ve Mitik ekipmanı hariç tutar."
  ],
  "Tap a piece to inspect, equip or move it to Bank.": [
    "Tippe auf ein Stück, um es anzusehen, anzulegen oder zur Bank zu verschieben.",
    "Toca una pieza para inspeccionarla, equiparla o moverla al banco.",
    "Tik op een stuk om het te bekijken, uit te rusten of naar de bank te verplaatsen.",
    "Tocca un pezzo per esaminarlo, equipaggiarlo o spostarlo in banca.",
    "Touchez une pièce pour l'inspecter, l'équiper ou la déplacer à la banque.",
    "Нажмите на предмет, чтобы осмотреть, надеть или переместить его в банк.",
    "Bir parçaya dokunarak inceleyin, kuşanın veya bankaya taşıyın."
  ],
  "The action was not confirmed. Try again.": [
    "Aktion nicht bestätigt. Bitte erneut versuchen.",
    "No se confirmó la acción. Inténtalo de nuevo.",
    "De actie is niet bevestigd. Probeer het opnieuw.",
    "Azione non confermata. Riprova.",
    "Action non confirmée. Réessayez.",
    "Действие не подтверждено. Попробуйте снова.",
    "İşlem onaylanmadı. Tekrar deneyin."
  ],
  "High-rarity gear selected. Check each copy before confirming.": [
    "Hochwertige Ausrüstung ausgewählt. Prüfe jedes Stück vor der Bestätigung.",
    "Has seleccionado equipo de alta rareza. Revisa cada pieza antes de confirmar.",
    "Uitrusting met hoge zeldzaamheid geselecteerd. Controleer elk exemplaar vóór bevestiging.",
    "Equipaggiamento di alta rarità selezionato. Controlla ogni copia prima di confermare.",
    "Équipement de grande rareté sélectionné. Vérifiez chaque exemplaire avant de confirmer.",
    "Выбрано снаряжение высокой редкости. Проверьте каждый экземпляр перед подтверждением.",
    "Yüksek nadirlikte ekipman seçildi. Onaylamadan önce her parçayı kontrol edin."
  ],
  "Selected": ["Ausgewählt","Seleccionado","Geselecteerd","Selezionati","Sélectionnés","Выбрано","Seçilen"],
  "Sellable": ["Verkaufbar","Vendibles","Verkoopbaar","Vendibili","Vendables","Можно продать","Satılabilir"],
  "Salvageable": ["Zerlegbar","Reciclables","Te ontmantelen","Smontabili","Recyclables","Можно разобрать","Sökülebilir"],
  "Equipment Pouch": [
    "Ausrüstungsbeutel",
    "Bolsa de equipo",
    "Uitrustingszak",
    "Sacca equipaggiamento",
    "Sac d'équipement",
    "Сумка снаряжения",
    "Ekipman Kesesi"
  ],
  "{used}/{capacity} slots · {character} only": [
    "{used}/{capacity} Plätze · Nur für {character}",
    "{used}/{capacity} espacios · Solo para {character}",
    "{used}/{capacity} vakken · Alleen voor {character}",
    "{used}/{capacity} spazi · Solo per {character}",
    "{used}/{capacity} emplacements · Réservé à {character}",
    "{used}/{capacity} ячеек · Только для {character}",
    "{used}/{capacity} yuva · Yalnızca {character} için"
  ],
  "Character": [
    "Charakter",
    "Personaje",
    "Personage",
    "Personaggio",
    "Personnage",
    "Персонаж",
    "Karakter"
  ],
  "Crafted gear arrives here first. To share it with another character, select a piece and tap To Bank.": [
    "Hergestellte Ausrüstung landet zuerst hier. Um sie einem anderen Charakter zu geben, wähle ein Stück und tippe auf „Zur Bank“.",
    "El equipo fabricado llega aquí primero. Para compartirlo con otro personaje, selecciona una pieza y toca «Al Banco».",
    "Gemaakte uitrusting komt eerst hier terecht. Kies een stuk en tik op ‘Naar bank’ om het met een ander personage te delen.",
    "L’equipaggiamento creato arriva prima qui. Per condividerlo con un altro personaggio, seleziona un pezzo e tocca «Alla Banca».",
    "L’équipement fabriqué arrive d’abord ici. Pour le partager avec un autre personnage, choisissez une pièce puis « Vers la banque ».",
    "Созданное снаряжение сначала попадает сюда. Чтобы передать его другому персонажу, выберите предмет и нажмите «В банк».",
    "Üretilen ekipman önce buraya gelir. Başka bir karakterle paylaşmak için bir parça seçip Bankaya gönder’e dokun."
  ],
  "Select safe": [
    "Sichere auswählen",
    "Seleccionar seguros",
    "Veilige selecteren",
    "Seleziona sicuri",
    "Sélectionner les objets sûrs",
    "Выбрать безопасные",
    "Güvenlileri seç"
  ],
  "Clear": [
    "Auswahl löschen",
    "Limpiar",
    "Wissen",
    "Cancella",
    "Effacer",
    "Очистить",
    "Temizle"
  ],
  "Done": [
    "Fertig",
    "Listo",
    "Klaar",
    "Fatto",
    "Terminé",
    "Готово",
    "Bitti"
  ],
  "Select gear": [
    "Ausrüstung auswählen",
    "Seleccionar equipo",
    "Uitrusting selecteren",
    "Seleziona equipaggiamento",
    "Sélectionner l'équipement",
    "Выбрать снаряжение",
    "Ekipman seç"
  ],
  "Select safe to sell": [
    "Sichere zum Verkauf auswählen",
    "Seleccionar los seguros para vender",
    "Veilige items kiezen om te verkopen",
    "Seleziona oggetti sicuri da vendere",
    "Sélectionner les objets sûrs à vendre",
    "Выбрать безопасное для продажи",
    "Satılabilecek güvenlileri seç"
  ],
  "{count} selected · {gold} Gold": [
    "{count} ausgewählt · {gold} Gold",
    "{count} seleccionados · {gold} de oro",
    "{count} geselecteerd · {gold} goud",
    "{count} selezionati · {gold} oro",
    "{count} sélectionnés · {gold} or",
    "Выбрано: {count} · {gold} золота",
    "{count} seçildi · {gold} altın"
  ],
  " · {count} protected": [
    " · {count} geschützt",
    " · {count} protegidos",
    " · {count} beschermd",
    " · {count} protetti",
    " · {count} protégés",
    " · Защищено: {count}",
    " · {count} korumalı"
  ],
  "Sell selected · {gold}g": [
    "Auswahl verkaufen · {gold} G",
    "Vender selección · {gold} o",
    "Selectie verkopen · {gold} g",
    "Vendi selezione · {gold} o",
    "Vendre sélection · {gold} or",
    "Продать выбранное · {gold} з.",
    "Seçilenleri sat · {gold} a"
  ],
  "Quick-selects only eligible Common, Uncommon and Rare gear. Epic, Legendary and Mythic need manual selection.": [
    "Schnellauswahl umfasst nur zulässige gewöhnliche, ungewöhnliche und seltene Ausrüstung. Epische, legendäre und mythische Stücke musst du selbst wählen.",
    "La selección rápida solo incluye equipo común, poco común y raro apto. El épico, legendario y mítico debe elegirse manualmente.",
    "Snel selecteren kiest alleen geschikte gewone, ongewone en zeldzame uitrusting. Epische, legendarische en mythische spullen moet je handmatig kiezen.",
    "La selezione rapida include solo equipaggiamento comune, non comune e raro idoneo. Epico, leggendario e mitico vanno scelti manualmente.",
    "La sélection rapide ne prend que les équipements communs, peu communs et rares admissibles. Les pièces épiques, légendaires et mythiques se choisissent manuellement.",
    "Быстрый выбор включает только допустимое обычное, необычное и редкое снаряжение. Эпическое, легендарное и мифическое выбирайте вручную.",
    "Hızlı seçim yalnızca uygun Yaygın, Sıradışı ve Nadir ekipmanı seçer. Destansı, Efsanevi ve Mitik ekipmanı elle seçmelisin."
  ],
  "quality {quality}": [
    "Qualität {quality}",
    "calidad {quality}",
    "kwaliteit {quality}",
    "qualità {quality}",
    "qualité {quality}",
    "качество {quality}",
    "kalite {quality}"
  ],
  " · protected": [
    " · geschützt",
    " · protegido",
    " · beschermd",
    " · protetto",
    " · protégé",
    " · защищено",
    " · korumalı"
  ],
  "Empty equipment slot": [
    "Leerer Ausrüstungsplatz",
    "Espacio de equipo vacío",
    "Leeg uitrustingsvak",
    "Spazio equipaggiamento vuoto",
    "Emplacement d'équipement vide",
    "Пустая ячейка снаряжения",
    "Boş ekipman yuvası"
  ],
  "EQUIPMENT POUCH · SALE": [
    "AUSRÜSTUNGSBEUTEL · VERKAUF",
    "BOLSA DE EQUIPO · VENTA",
    "UITRUSTINGSZAK · VERKOOP",
    "SACCA EQUIPAGGIAMENTO · VENDITA",
    "SAC D'ÉQUIPEMENT · VENTE",
    "СУМКА СНАРЯЖЕНИЯ · ПРОДАЖА",
    "EKİPMAN KESESİ · SATIŞ"
  ],
  "Sell selected equipment?": [
    "Ausgewählte Ausrüstung verkaufen?",
    "¿Vender el equipo seleccionado?",
    "Geselecteerde uitrusting verkopen?",
    "Vendere l'equipaggiamento selezionato?",
    "Vendre l'équipement sélectionné ?",
    "Продать выбранное снаряжение?",
    "Seçili ekipman satılsın mı?"
  ],
  "{count} copy · {gold} Gold": [
    "{count} Stück · {gold} Gold",
    "{count} pieza · {gold} de oro",
    "{count} exemplaar · {gold} goud",
    "{count} copia · {gold} oro",
    "{count} exemplaire · {gold} or",
    "{count} экземпляр · {gold} золота",
    "{count} kopya · {gold} altın"
  ],
  "{count} copies · {gold} Gold": [
    "{count} Stück · {gold} Gold",
    "{count} piezas · {gold} de oro",
    "{count} exemplaren · {gold} goud",
    "{count} copie · {gold} oro",
    "{count} exemplaires · {gold} or",
    "{count} экземпляров · {gold} золота",
    "{count} kopya · {gold} altın"
  ],
  "Locked, favorited, loadout and Working Toward gear stays protected. Selling destroys installed gems and upgrades.": [
    "Gesperrte, favorisierte, in Ausrüstungssets oder für Ziele benötigte Gegenstände bleiben geschützt. Beim Verkauf werden eingesetzte Edelsteine und Verbesserungen zerstört.",
    "El equipo bloqueado, favorito, usado en configuraciones o reservado para objetivos sigue protegido. Al venderlo se destruyen las gemas y mejoras instaladas.",
    "Vergrendelde, favoriete, voor uitrustingssets of doelen gereserveerde voorwerpen blijven beschermd. Bij verkoop worden geplaatste edelstenen en upgrades vernietigd.",
    "L'equipaggiamento bloccato, preferito, presente nei set o necessario agli obiettivi resta protetto. La vendita distrugge gemme e potenziamenti inseriti.",
    "L'équipement verrouillé, favori, inclus dans une configuration ou réservé à un objectif reste protégé. La vente détruit les gemmes et améliorations installées.",
    "Заблокированное, избранное, сохранённое в комплекте или нужное для цели снаряжение защищено. При продаже вставленные камни и улучшения уничтожаются.",
    "Kilitli, favori, kayıtlı dizilimlerdeki veya hedefler için gerekli ekipman korunur. Satış, takılı taşları ve yükseltmeleri yok eder.",
  ],
  "Selection has changed. Close and review the equipment.": [
    "Auswahl geändert. Schließe das Fenster und prüfe die Ausrüstung erneut.",
    "La selección ha cambiado. Cierra y revisa el equipo.",
    "De selectie is gewijzigd. Sluit het venster en controleer de uitrusting.",
    "La selezione è cambiata. Chiudi e controlla l'equipaggiamento.",
    "La sélection a changé. Fermez et vérifiez l'équipement.",
    "Выбор изменился. Закройте окно и проверьте снаряжение.",
    "Seçim değişti. Pencereyi kapatıp ekipmanı kontrol et."
  ],
  "Cancel": [
    "Abbrechen",
    "Cancelar",
    "Annuleren",
    "Annulla",
    "Annuler",
    "Отмена",
    "İptal"
  ],
  "Confirm sale": [
    "Verkauf bestätigen",
    "Confirmar venta",
    "Verkoop bevestigen",
    "Conferma vendita",
    "Confirmer la vente",
    "Подтвердить продажу",
    "Satışı onayla"
  ],
  "Equipment Pouch equip is unavailable": [
    "Anlegen aus dem Ausrüstungsbeutel ist nicht verfügbar",
    "No se puede equipar desde la bolsa",
    "Uitrusten vanuit de uitrustingszak is niet beschikbaar",
    "Non è possibile equipaggiare dalla sacca",
    "Équipement depuis le sac indisponible",
    "Нельзя надеть снаряжение из сумки",
    "Keseden ekipman kuşanılamıyor"
  ],
  "Equipment was not equipped. Please try again.": [
    "Ausrüstung wurde nicht angelegt. Bitte erneut versuchen.",
    "No se ha equipado. Inténtalo de nuevo.",
    "De uitrusting is niet aangetrokken. Probeer opnieuw.",
    "Equipaggiamento non indossato. Riprova.",
    "L'équipement n'a pas été équipé. Réessayez.",
    "Снаряжение не надето. Попробуйте снова.",
    "Ekipman kuşanılamadı. Tekrar dene."
  ],
  "Close Equipment Pouch details": [
    "Ausrüstungsbeutel-Details schließen",
    "Cerrar detalles de la bolsa de equipo",
    "Details van uitrustingszak sluiten",
    "Chiudi i dettagli della sacca",
    "Fermer les détails du sac d'équipement",
    "Закрыть сведения о сумке снаряжения",
    "Ekipman kesesi ayrıntılarını kapat"
  ],
  "EQUIPMENT · CHARACTER STORAGE": [
    "AUSRÜSTUNG · CHARAKTERLAGER",
    "EQUIPO · ALMACÉN DEL PERSONAJE",
    "UITRUSTING · PERSONAGEOPSLAG",
    "EQUIPAGGIAMENTO · DEPOSITO PERSONAGGIO",
    "ÉQUIPEMENT · STOCKAGE DU PERSONNAGE",
    "СНАРЯЖЕНИЕ · ХРАНИЛИЩЕ ПЕРСОНАЖА",
    "EKİPMAN · KARAKTER DEPOSU"
  ],
  "Equipment": [
    "Ausrüstung",
    "Equipo",
    "Uitrusting",
    "Equipaggiamento",
    "Équipement",
    "Снаряжение",
    "Ekipman"
  ],
  "Stored on {character} · {slot}": [
    "Gelagert bei {character} · {slot}",
    "Guardado en {character} · {slot}",
    "Opgeslagen bij {character} · {slot}",
    "Conservato da {character} · {slot}",
    "Stocké sur {character} · {slot}",
    "Хранится у {character} · {slot}",
    "{character} üzerinde saklanıyor · {slot}"
  ],
  "this character": [
    "diesem Charakter",
    "este personaje",
    "dit personage",
    "questo personaggio",
    "ce personnage",
    "этого персонажа",
    "bu karakter"
  ],
  "Gear": [
    "Ausrüstung",
    "Equipo",
    "Uitrusting",
    "Equipaggiamento",
    "Équipement",
    "Снаряжение",
    "Ekipman"
  ],
  "Locked · ": [
    "Gesperrt · ",
    "Bloqueado · ",
    "Vergrendeld · ",
    "Bloccato · ",
    "Verrouillé · ",
    "Заблокировано · ",
    "Kilitli · "
  ],
  " enhanced · ": [
    " verbessert · ",
    " mejorado · ",
    " verbeterd · ",
    " potenziato · ",
    " amélioré · ",
    " улучшено · ",
    " güçlendirilmiş · "
  ],
  "Unique forged copy": [
    "Einzigartiges geschmiedetes Stück",
    "Pieza forjada única",
    "Uniek gesmeed exemplaar",
    "Copia forgiata unica",
    "Exemplaire forgé unique",
    "Уникальный выкованный экземпляр",
    "Benzersiz dövülmüş kopya"
  ],
  "Standard equipment": [
    "Normale Ausrüstung",
    "Equipo estándar",
    "Standaarduitrusting",
    "Equipaggiamento standard",
    "Équipement standard",
    "Стандартное снаряжение",
    "Standart ekipman"
  ],
  "Compare & Equip": [
    "Vergleichen & anlegen",
    "Comparar y equipar",
    "Vergelijken en uitrusten",
    "Confronta ed equipaggia",
    "Comparer et équiper",
    "Сравнить и надеть",
    "Karşılaştır ve Kuşan"
  ],
  "To Inventory": [
    "Ins Inventar",
    "Al inventario",
    "Naar inventaris",
    "All'inventario",
    "Vers l'inventaire",
    "В инвентарь",
    "Envantere"
  ],
  "To Bank": [
    "In die Bank",
    "Al banco",
    "Naar bank",
    "Alla banca",
    "Vers la banque",
    "В банк",
    "Bankaya"
  ],
  "Remove favorite": [
    "Favorit entfernen",
    "Quitar favorito",
    "Favoriet verwijderen",
    "Rimuovi preferito",
    "Retirer des favoris",
    "Убрать из избранного",
    "Favoriden çıkar"
  ],
  "Favorite": [
    "Favorisieren",
    "Favorito",
    "Favoriet",
    "Preferito",
    "Favori",
    "В избранное",
    "Favori"
  ],
  "Sell · {gold}g": [
    "Verkaufen · {gold} G",
    "Vender · {gold} o",
    "Verkopen · {gold} g",
    "Vendi · {gold} o",
    "Vendre · {gold} or",
    "Продать · {gold} з.",
    "Sat · {gold} a"
  ],
  "Protected": [
    "Geschützt",
    "Protegido",
    "Beschermd",
    "Protetto",
    "Protégé",
    "Защищено",
    "Korumalı"
  ],
  "Selling this copy adds Gold to this character.": [
    "Der Verkauf dieses Stücks bringt diesem Charakter Gold.",
    "Vender esta pieza da oro a este personaje.",
    "De verkoop van dit exemplaar levert dit personage goud op.",
    "La vendita di questa copia aggiunge oro al personaggio.",
    "Vendre cet exemplaire donne de l'or à ce personnage.",
    "Продажа этого экземпляра принесёт золото персонажу.",
    "Bu kopyayı satmak karaktere altın kazandırır."
  ],
  "This equipment is protected.": [
    "Diese Ausrüstung ist geschützt.",
    "Este equipo está protegido.",
    "Deze uitrusting is beschermd.",
    "Questo equipaggiamento è protetto.",
    "Cet équipement est protégé.",
    "Это снаряжение защищено.",
    "Bu ekipman korumalı."
  ],
  "Enhanced, socketed and loadout gear cannot be sold.": [
    "Verbesserte, mit Edelsteinen bestückte und in Sets genutzte Ausrüstung kann nicht verkauft werden.",
    "No se puede vender equipo mejorado, engastado ni de conjuntos guardados.",
    "Verbeterde uitrusting, uitrusting met edelstenen en opgeslagen sets kunnen niet worden verkocht.",
    "Non puoi vendere equipaggiamento potenziato, con gemme o incluso in configurazioni.",
    "L'équipement amélioré, serti ou inclus dans une configuration ne peut pas être vendu.",
    "Улучшенное снаряжение, с камнями и в комплектах нельзя продавать.",
    "Güçlendirilmiş, taşlı ve kayıtlı dizilimdeki ekipman satılamaz."
  ],
  "Protected equipment": [
    "Geschützte Ausrüstung",
    "Equipo protegido",
    "Beschermde uitrusting",
    "Equipaggiamento protetto",
    "Équipement protégé",
    "Защищённое снаряжение",
    "Korumalı ekipman"
  ],
  "Choose a character before selling equipment": [
    "Wähle einen Charakter, bevor du Ausrüstung verkaufst",
    "Elige un personaje antes de vender equipo",
    "Kies eerst een personage om uitrusting te verkopen",
    "Scegli un personaggio prima di vendere equipaggiamento",
    "Choisissez un personnage avant de vendre l'équipement",
    "Выберите персонажа перед продажей снаряжения",
    "Ekipman satmadan önce bir karakter seç"
  ],
  "Equipment Pouch changed; review your selection": [
    "Ausrüstungsbeutel geändert; Auswahl erneut prüfen",
    "La bolsa de equipo cambió; revisa la selección",
    "Uitrustingszak gewijzigd; controleer je selectie",
    "La sacca equipaggiamento è cambiata; verifica la selezione",
    "Le sac d'équipement a changé ; vérifiez la sélection",
    "Содержимое сумки изменилось; проверьте выбор",
    "Ekipman kesesi değişti; seçimini kontrol et"
  ],
  "This equipment cannot be sold": [
    "Diese Ausrüstung kann nicht verkauft werden",
    "Este equipo no se puede vender",
    "Deze uitrusting kan niet worden verkocht",
    "Questo equipaggiamento non può essere venduto",
    "Cet équipement ne peut pas être vendu",
    "Это снаряжение нельзя продать",
    "Bu ekipman satılamaz"
  ],
  "Favorite and locked equipment stays protected": [
    "Favorisierte und gesperrte Ausrüstung bleibt geschützt",
    "El equipo favorito y bloqueado sigue protegido",
    "Favoriete en vergrendelde uitrusting blijft beschermd",
    "Gli oggetti preferiti e bloccati restano protetti",
    "L'équipement favori et verrouillé reste protégé",
    "Избранное и заблокированное снаряжение защищено",
    "Favori ve kilitli ekipman korunur"
  ],
  "Keep the last copy reserved for legacy enhancements": [
    "Letztes Stück für alte Verbesserungen behalten",
    "Conserva la última pieza para mejoras antiguas",
    "Bewaar het laatste exemplaar voor oude verbeteringen",
    "Conserva l'ultima copia per i potenziamenti precedenti",
    "Conservez le dernier exemplaire pour les anciennes améliorations",
    "Оставьте последний экземпляр для старых улучшений",
    "Eski güçlendirmeler için son kopyayı sakla"
  ],
  "Saved loadouts protect this equipment": [
    "Gespeicherte Ausrüstungen schützen diesen Gegenstand",
    "Los conjuntos guardados protegen este equipo",
    "Opgeslagen uitrustingssets beschermen dit item",
    "Le configurazioni salvate proteggono questo equipaggiamento",
    "Les configurations enregistrées protègent cet équipement",
    "Сохранённые комплекты защищают это снаряжение",
    "Kaydedilmiş dizilimler bu ekipmanı korur"
  ],
  "Character Gold overflow": [
    "Goldgrenze des Charakters überschritten",
    "El oro del personaje supera el límite",
    "Goldlimiet van personage overschreden",
    "Superato il limite d'oro del personaggio",
    "Limite d'or du personnage dépassée",
    "Превышен лимит золота персонажа",
    "Karakter altın sınırı aşıldı"
  ],
  "Select 1–100 equipment copies": [
    "Wähle 1–100 Ausrüstungsstücke",
    "Selecciona entre 1 y 100 piezas",
    "Selecteer 1–100 uitrustingsexemplaren",
    "Seleziona 1–100 copie",
    "Sélectionnez de 1 à 100 exemplaires",
    "Выберите от 1 до 100 экземпляров",
    "1–100 ekipman kopyası seç"
  ],
  "Equipment needed for a Working Toward goal is protected": [
    "Ausrüstung für ein aktives Ziel bleibt geschützt",
    "Se protege el equipo necesario para un objetivo activo",
    "Uitrusting voor een actief doel blijft beschermd",
    "L'equipaggiamento necessario a un obiettivo resta protetto",
    "L'équipement nécessaire à un objectif en cours reste protégé",
    "Снаряжение для текущей цели защищено",
    "Etkin hedef için gereken ekipman korunur"
  ],
  "{count} eligible": ["{count} verkaufbar","{count} aptos","{count} verkoopbaar","{count} vendibili","{count} admissibles","Можно продать: {count}","{count} satılabilir"],
  "Sell eligible · {gold}g": ["Verkaufbare verkaufen · {gold} G","Vender aptos · {gold} o","Verkoop geschikte · {gold} g","Vendi idonei · {gold} o","Vendre les admissibles · {gold} or","Продать доступное · {gold} з.","Uygunları sat · {gold} a"],
  "Nothing sellable": ["Nichts verkaufbar","Nada que vender","Niets verkoopbaar","Niente da vendere","Rien à vendre","Нечего продавать","Satılacak eşya yok"],
  "Unlock selected · {count}": ["Auswahl entsperren · {count}","Desbloquear selección · {count}","Selectie ontgrendelen · {count}","Sblocca selezione · {count}","Déverrouiller la sélection · {count}","Разблокировать выбранное · {count}","Seçilenlerin kilidini aç · {count}"],
  "Protected copies are excluded from the sale. Unlock locked gear or open a copy to review other protections.": [
    "Geschützte Stücke werden nicht verkauft. Entsperre gesperrte Ausrüstung oder öffne ein Stück, um weitere Schutzgründe zu prüfen.",
    "Las piezas protegidas no se venden. Desbloquea el equipo o abre una pieza para ver otras protecciones.",
    "Beschermde exemplaren worden niet verkocht. Ontgrendel vergrendelde uitrusting of open een exemplaar om andere beveiligingen te bekijken.",
    "Le copie protette non vengono vendute. Sblocca l'equipaggiamento o apri una copia per verificare le altre protezioni.",
    "Les exemplaires protégés ne sont pas vendus. Déverrouillez-les ou ouvrez-en un pour voir les autres protections.",
    "Защищённые экземпляры не продаются. Снимите блокировку или откройте экземпляр, чтобы узнать причину защиты.",
    "Korumalı kopyalar satılmaz. Kilitleri aç veya diğer korumaları görmek için bir kopyayı aç."
  ],
  "Unlock to sell": ["Zum Verkauf entsperren","Desbloquear para vender","Ontgrendel om te verkopen","Sblocca per vendere","Déverrouiller pour vendre","Разблокировать для продажи","Satmak için kilidi aç"],
  "Select safe to salvage": ["Sichere zum Zerlegen auswählen","Seleccionar seguros para desguazar","Veilige items kiezen om te ontmantelen","Seleziona pezzi sicuri da smontare","Sélectionner les objets sûrs à recycler","Выбрать безопасное для разборки","Güvenle sökülecekleri seç"],
  "{count} salvageable": ["{count} zerlegbar","{count} reciclables","{count} te ontmantelen","{count} smontabili","{count} recyclables","Можно разобрать: {count}","{count} sökülebilir"],
  "Salvage eligible · {count}": ["Geeignete zerlegen · {count}","Desguazar aptos · {count}","Geschikte ontmantelen · {count}","Smonta idonei · {count}","Recycler les admissibles · {count}","Разобрать доступное · {count}","Uygunları sök · {count}"],
  "Nothing salvageable": ["Nichts zerlegbar","Nada que desguazar","Niets te ontmantelen","Niente da smontare","Rien à recycler","Нечего разбирать","Sökülecek eşya yok"],
  "EQUIPMENT POUCH · SALVAGE": ["AUSRÜSTUNGSBEUTEL · ZERLEGEN","BOLSA DE EQUIPO · DESGUACE","UITRUSTINGSZAK · ONTMANTELEN","SACCA EQUIPAGGIAMENTO · SMONTAGGIO","SAC D'ÉQUIPEMENT · RECYCLAGE","СУМКА СНАРЯЖЕНИЯ · РАЗБОРКА","EKİPMAN KESESİ · SÖKÜM"],
  "Salvage selected equipment?": ["Ausgewählte Ausrüstung zerlegen?","¿Desguazar el equipo seleccionado?","Geselecteerde uitrusting ontmantelen?","Smontare l'equipaggiamento selezionato?","Recycler l'équipement sélectionné ?","Разобрать выбранное снаряжение?","Seçilen ekipmanı sökmek istiyor musun?"],
  "{count} copies to salvage": ["{count} Stücke zum Zerlegen","{count} piezas para desguazar","{count} exemplaren om te ontmantelen","{count} copie da smontare","{count} exemplaires à recycler","Экземпляров для разборки: {count}","Sökülecek {count} kopya"],
  "Materials go to Inventory. Installed gems and upgrades are destroyed, not recovered. Locked, favorited and loadout gear stays protected.": [
    "Materialien landen im Inventar. Eingesetzte Edelsteine und Verbesserungen werden zerstört, nicht zurückgewonnen. Gesperrte, favorisierte und in Ausrüstungssets gespeicherte Gegenstände bleiben geschützt.",
    "Los materiales van al Inventario. Las gemas y mejoras instaladas se destruyen y no se recuperan. El equipo bloqueado, favorito o de configuraciones guardadas sigue protegido.",
    "Materialen gaan naar je Inventaris. Geplaatste edelstenen en upgrades worden vernietigd en niet teruggewonnen. Vergrendelde, favoriete en in sets bewaarde uitrusting blijft beschermd.",
    "I materiali vanno nell'Inventario. Le gemme e i potenziamenti inseriti vengono distrutti, non recuperati. Gli oggetti bloccati, preferiti o nei set salvati restano protetti.",
    "Les matériaux vont dans l'inventaire. Les gemmes et améliorations installées sont détruites, non récupérées. L'équipement verrouillé, favori ou inclus dans une configuration reste protégé.",
    "Материалы поступят в инвентарь. Вставленные камни и улучшения будут уничтожены без возврата. Заблокированное, избранное и сохранённое в комплекте снаряжение защищено.",
    "Malzemeler Envantere gider. Takılı taşlar ve yükseltmeler iade edilmeden yok edilir. Kilitli, favori ve kayıtlı dizilimlerdeki ekipman korunur.",
  ],
  "Confirm salvage": ["Zerlegen bestätigen","Confirmar desguace","Ontmantelen bevestigen","Conferma smontaggio","Confirmer le recyclage","Подтвердить разборку","Sökümü onayla"],
  "Salvage · {count}× {name}": ["Zerlegen · {count}× {name}","Desguazar · {count}× {name}","Ontmantelen · {count}× {name}","Smonta · {count}× {name}","Recycler · {count}× {name}","Разобрать · {count}× {name}","Sök · {count}× {name}"],
  "Choose a character before salvaging equipment": ["Wähle vor dem Zerlegen einen Charakter","Selecciona un personaje antes de desguazar","Kies een personage voordat je ontmantelt","Scegli un personaggio prima dello smontaggio","Choisissez un personnage avant le recyclage","Выберите персонажа перед разборкой","Sökümden önce bir karakter seç"],
  "This equipment cannot be salvaged": ["Diese Ausrüstung kann nicht zerlegt werden","Este equipo no se puede desguazar","Deze uitrusting kan niet worden ontmanteld","Questo equipaggiamento non può essere smontato","Cet équipement ne peut pas être recyclé","Это снаряжение нельзя разобрать","Bu ekipman sökülemez"],
  "Inventory is full; make space for salvage": ["Inventar voll; schaffe Platz zum Zerlegen","Inventario lleno; haz espacio para desguazar","Inventaris vol; maak ruimte voor ontmantelen","Inventario pieno; libera spazio per smontare","Inventaire plein ; libérez de la place pour recycler","Инвентарь полон; освободите место для разборки","Envanter dolu; söküm için yer aç"],
  "Salvage material quantity overflow": ["Materialmenge beim Zerlegen überschritten","Cantidad de materiales de desguace excedida","Te veel materialen bij ontmantelen","Quantità materiali da smontaggio eccessiva","Quantité de matériaux recyclés dépassée","Превышено количество материалов разборки","Söküm malzemesi miktarı sınırı aşıldı"],
  "Common": ["Gewöhnlich","Común","Gewoon","Comune","Commun","Обычный","Yaygın"],
  "Uncommon": ["Ungewöhnlich","Poco común","Ongewoon","Non comune","Peu commun","Необычный","Sıradışı"],
  "Rare": ["Selten","Raro","Zeldzaam","Raro","Rare","Редкий","Nadir"],
  "Epic": ["Episch","Épico","Episch","Epico","Épique","Эпический","Destansı"],
  "Legendary": ["Legendär","Legendario","Legendarisch","Leggendario","Légendaire","Легендарный","Efsanevi"],
  "Mythic": ["Mythisch","Mítico","Mythisch","Mitico","Mythique","Мифический","Mitik"],
} as const satisfies Record<string,SevenLanguages>;

function equipmentPouchTextBase(language:Language,source:string,params:TranslationParams={}):string{
 if(language==='id')return interpolateTranslation(idText(source),params);
 if(isPackLanguage(language))return interpolateTranslation(packText(language,source),params);
 const index=SUPPORTED_LANGUAGES.indexOf(language)-1;
 const entry=Object.prototype.hasOwnProperty.call(equipmentPouchUiRows,source)
  ?equipmentPouchUiRows[source as keyof typeof equipmentPouchUiRows]:undefined;
 if(entry&&index>=0)return interpolateTranslation(entry[index],params);
 // Reuse identical common terms already reviewed for the Gem Pouch.
 if(Object.prototype.hasOwnProperty.call(gemPouchUiRows,source))return gemPouchText(language,source,params);
 return interpolateTranslation(source,params);
}
export function equipmentPouchText(language:Language,source:string,params:TranslationParams={}):string{return fillGap(language,source,equipmentPouchTextBase(language,source,params),params);}
