import {indonesianText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import type {Language} from './languages';

// Localized fixed Companion guidance and source-help labels. Names and gameplay IDs remain unchanged.
// Ordered de, es, nl, it, fr, ru, tr; unknown strings fall back to the existing catalog or English.
export const companionGuidanceRows={
  "Buy Sanctuary supplies": [
    "Sanctuary-Vorräte kaufen",
    "Comprar suministros del santuario",
    "Sanctuariumvoorraden kopen",
    "Acquista scorte del Santuario",
    "Acheter des provisions du Sanctuaire",
    "Купить припасы святилища",
    "Sığınak malzemeleri satın al"
  ],
  "5 Supplies for 250 Gold · Expedition Pens required": [
    "5 Vorräte für 250 Gold · Expeditionsgehege nötig",
    "5 suministros por 250 de oro · requiere corrales de expedición",
    "5 voorraden voor 250 goud · expeditieverblijven vereist",
    "5 scorte per 250 oro · richiesti recinti spedizione",
    "5 provisions pour 250 pièces d'or · enclos d'expédition requis",
    "5 припасов за 250 золота · нужны загоны экспедиций",
    "250 Altın karşılığı 5 malzeme · Sefer Bölmeleri gerekli"
  ],
  "Clear Companion Trial bosses": [
    "Bosse in Gefährtenprüfungen besiegen",
    "Derrotar a los jefes de las pruebas de compañeros",
    "Versla bazen in metgezelproeven",
    "Sconfiggi i boss delle Prove compagni",
    "Battre les boss des Épreuves de compagnon",
    "Побеждайте боссов Испытаний спутников",
    "Yoldaş Denemesi bosslarını yen"
  ],
  "First-clear Trial boss rewards": [
    "Erstbelohnungen für Prüfungsbosse",
    "Recompensas por la primera victoria contra los jefes de las pruebas",
    "Beloningen voor eerste overwinning op proefbazen",
    "Ricompense per la prima vittoria sui boss delle Prove",
    "Récompenses de première victoire contre les boss d'Épreuve",
    "Награды за первую победу над боссами Испытаний",
    "Deneme bosslarının ilk zafer ödülleri"
  ],
  "Open the active event": [
    "Aktives Event öffnen",
    "Abrir el evento activo",
    "Open het actieve evenement",
    "Apri l'evento attivo",
    "Ouvrir l'événement en cours",
    "Открыть активное событие",
    "Etkin etkinliği aç"
  ],
  "Event companion acquisition grants a starter Bondbloom bundle": [
    "Ein Event-Gefährte gewährt ein erstes Bindungsblüten-Paket",
    "Al conseguir un compañero de evento, recibes un lote inicial de Flores del vínculo",
    "Een evenementmetgezel geeft een startpakket Bandbloesem",
    "Ottenere un compagno evento dà un pacchetto iniziale di Bondbloom",
    "Obtenir un compagnon d'événement donne un lot initial de Bondbloom",
    "Получение спутника события даёт стартовый набор Bondbloom",
    "Etkinlik yoldaşı edinmek başlangıç Bondbloom paketi verir"
  ],
  "Available while you own an event companion": [
    "Verfügbar, solange du einen Event-Gefährten besitzt",
    "Disponible mientras tengas un compañero de evento",
    "Beschikbaar zolang je een evenementmetgezel bezit",
    "Disponibile se possiedi un compagno evento",
    "Disponible tant que vous possédez un compagnon d'événement",
    "Доступно, пока у вас есть спутник события",
    "Etkinlik yoldaşına sahipken kullanılabilir"
  ],
  "Event prestige rewards": [
    "Prestige-Belohnungen des Events",
    "Recompensas de prestigio del evento",
    "Prestigebeloningen van het evenement",
    "Ricompense prestigio evento",
    "Récompenses prestige de l'événement",
    "Престижные награды события",
    "Etkinlik prestij ödülleri"
  ],
  "Returning events can offer additional Bondbloom": [
    "Wiederkehrende Events können zusätzliche Bindungsblüten bieten",
    "Los eventos recurrentes pueden ofrecer más Flores del vínculo",
    "Terugkerende evenementen kunnen extra Bandbloesem bieden",
    "Gli eventi ricorrenti possono offrire altro Bondbloom",
    "Les événements récurrents peuvent offrir plus de Bondbloom",
    "Повторные события могут дать дополнительный Bondbloom",
    "Tekrarlanan etkinlikler ek Bondbloom sunabilir"
  ],
  "Check Sanctuary Expeditions": [
    "Sanctuary-Expeditionen prüfen",
    "Revisar expediciones del santuario",
    "Bekijk sanctuariumexpedities",
    "Controlla spedizioni del Santuario",
    "Consulter les expéditions du Sanctuaire",
    "Проверить экспедиции святилища",
    "Sığınak Seferlerini kontrol et"
  ],
  "Assignment rewards or later-region companion content can provide this material": [
    "Dieses Material gibt es bei Aufträgen oder in späteren Gefährtenregionen",
    "Puedes conseguir este material como recompensa de misiones o en contenido de compañeros de regiones posteriores",
    "Dit materiaal komt uit opdrachten of latere metgezelregio's",
    "Materiale ottenibile da incarichi o contenuti delle regioni successive",
    "Matériau obtenu via les missions ou les régions suivantes",
    "Материал можно получить из заданий или в следующих регионах спутников",
    "Bu malzeme görevlerden veya ileri bölge yoldaş içeriklerinden çıkar"
  ],
  "Continue the campaign": [
    "Kampagne fortsetzen",
    "Continuar la campaña",
    "Ga verder met de campagne",
    "Continua la campagna",
    "Poursuivre la campagne",
    "Продолжить кампанию",
    "Hikâyeye devam et"
  ],
  "Explore Silverbrook fishing spots": [
    "Angelstellen in Silverbrook erkunden",
    "Explorar los puntos de pesca de Silverbrook",
    "Verken visplekken in Silverbrook",
    "Esplora i luoghi di pesca di Silverbrook",
    "Explorer les lieux de pêche de Silverbrook",
    "Исследуйте места рыбалки в Silverbrook",
    "Silverbrook balıkçılık noktalarını keşfet"
  ],
  "Fish at Silverbrook Shoal and River Eel Pool once each (Fishing 8).": [
    "Angle einmal an der Silberbach-Untiefe und im Flussaal-Tümpel (Angeln 8).",
    "Pesca una vez en el Bajío de Silverbrook y otra en la Charca de anguilas de río (pesca nivel 8).",
    "Vis eenmaal bij de Ondiepte van Silverbrook en in de Poel met rivieralen (Vissen 8).",
    "Pesca una volta alla Secca di Silverbrook e alla Pozza delle anguille di fiume (Pesca 8).",
    "Pêchez une fois au Haut-fond de Silverbrook et au Bassin d’anguilles de rivière (Pêche 8).",
    "Порыбачьте по разу на отмели Silverbrook и в заводи речных угрей (Рыбалка 8).",
    "Silverbrook Sığlığı ve Nehir Yılan Balığı Havuzu’nda birer kez balık tut (Balıkçılık 8)."
  ],
  "Run Sanctuary Expeditions": [
    "Sanctuary-Expeditionen durchführen",
    "Realizar expediciones del santuario",
    "Voer sanctuariumexpedities uit",
    "Svolgi spedizioni del Santuario",
    "Effectuer des expéditions du Sanctuaire",
    "Отправляйте экспедиции святилища",
    "Sığınak Seferlerine çık"
  ],
  "Improve Expedition teams": [
    "Expeditionsteams verbessern",
    "Mejorar los equipos de expedición",
    "Verbeter expeditieteams",
    "Migliora le squadre spedizione",
    "Améliorer les équipes d'expédition",
    "Улучшайте команды экспедиций",
    "Sefer takımlarını geliştir"
  ],
  "Complete its Special Companion Challenge": [
    "Besondere Gefährtenherausforderung abschließen",
    "Completar su desafío especial de compañero",
    "Voltooi de speciale metgezeluitdaging",
    "Completa la sua Sfida speciale compagno",
    "Terminer son défi spécial de compagnon",
    "Завершите особое испытание спутника",
    "Özel Yoldaş Mücadelesini tamamla"
  ],
  "All unlock requirements are complete.": [
    "Alle Freischaltbedingungen erfüllt.",
    "Has cumplido todos los requisitos de desbloqueo.",
    "Alle ontgrendelvereisten zijn voltooid.",
    "Tutti i requisiti di sblocco sono completati.",
    "Toutes les conditions de déblocage sont remplies.",
    "Все условия разблокировки выполнены.",
    "Tüm kilit açma koşulları tamamlandı."
  ],
  "Mastered": [
    "Gemeistert",
    "Dominado",
    "Beheerst",
    "Padroneggiato",
    "Maîtrisé",
    "Освоено",
    "Ustalaşıldı"
  ],
  "Complete mastery requirements": [
    "Meisterschaftsbedingungen erfüllen",
    "Cumplir los requisitos de maestría",
    "Voltooi meesterschapsvereisten",
    "Completa i requisiti di maestria",
    "Remplir les conditions de maîtrise",
    "Выполните условия мастерства",
    "Ustalık gereksinimlerini tamamla"
  ],
  "Recruit companion": [
    "Gefährten rekrutieren",
    "Reclutar compañero",
    "Metgezel rekruteren",
    "Recluta compagno",
    "Recruter un compagnon",
    "Нанять спутника",
    "Yoldaş al"
  ],
  "Recruited": [
    "Rekrutiert",
    "Reclutado",
    "Gerekruteerd",
    "Reclutato",
    "Recruté",
    "Нанят",
    "Alındı"
  ],
  "Permanent account unlock": [
    "Dauerhafte Kontofreischaltung",
    "Desbloqueo permanente para toda la cuenta",
    "Permanente accountontgrendeling",
    "Sblocco permanente account",
    "Déblocage permanent du compte",
    "Постоянная разблокировка аккаунта",
    "Kalıcı hesap kilidi açma"
  ],
  "Final rarity ascension": [
    "Letzter Seltenheitsaufstieg",
    "Ascensión final de rareza",
    "Laatste zeldzaamheidsverheffing",
    "Ascensione finale della rarità",
    "Ascension finale de rareté",
    "Последнее возвышение редкости",
    "Son nadirlik yükselişi"
  ],
  "Reach Level 35 after Ascension III": [
    "Erreiche Stufe 35 nach Aufstieg III",
    "Alcanza el nivel 35 tras la ascensión III",
    "Bereik niveau 35 na Verheffing III",
    "Raggiungi livello 35 dopo Ascensione III",
    "Atteignez le niveau 35 après l'Ascension III",
    "Достигните уровня 35 после Возвышения III",
    "III. Yükselişten sonra 35. seviyeye ulaş"
  ],
  "Final Prestige mastery marker": [
    "Abschlussmarke der Prestige-Meisterschaft",
    "Hito final de maestría de prestigio",
    "Laatste prestigemeesterschapsmijlpaal",
    "Traguardo finale maestria prestigio",
    "Jalon final de maîtrise prestige",
    "Финальная отметка престижного мастерства",
    "Son Prestij Ustalığı aşaması"
  ],
  "First Bond reward": [
    "Erste Bindungsbelohnung",
    "Primera recompensa de vínculo",
    "Eerste bandbeloning",
    "Prima ricompensa legame",
    "Première récompense de lien",
    "Первая награда за связь",
    "İlk Bağ ödülü"
  ],
  "Passive improvement milestone": [
    "Meilenstein für passive Verbesserung",
    "Hito de mejora pasiva",
    "Mijlpaal voor passieve verbetering",
    "Traguardo miglioramento passivo",
    "Palier d'amélioration passive",
    "Этап улучшения пассивного эффекта",
    "Pasif gelişim aşaması"
  ],
  "Continue companion progression": [
    "Gefährten weiterentwickeln",
    "Seguir avanzando con el compañero",
    "Ga verder met metgezelvoortgang",
    "Continua la progressione del compagno",
    "Poursuivre la progression du compagnon",
    "Продолжить развитие спутника",
    "Yoldaş gelişimine devam et"
  ]
} as const satisfies Record<string,readonly [string,string,string,string,string,string,string]>;

/** German exact-source collection UI gaps; other locales retain their existing fallback. */
export const germanCollectionGuidance:Readonly<Record<string,string>>={
  // Exact authored pet and profile collection sources; canonical names and IDs remain unchanged.
  "Discovery while mining Copper Veins": "Fund beim Kupfererzabbau",
  "Discovery while mining Aster-Iron Veins": "Fund beim Aster-Eisenerzabbau",
  "Discovery while cutting Greenwood Trees": "Fund beim Fällen von Grünholzbäumen",
  "Rare drop from Ironwood Wolf": "Seltene Beute vom Eisenholzwolf",
  "Discovery while fishing Silverbrook Shoals": "Fund beim Angeln in Silverbrook",
  "Discovery while fishing Oathscale Pools": "Fund beim Angeln in Eidschuppentümpeln",
  "Discovery while gathering Ironbloom": "Fund beim Sammeln von Eisenblüten",
  "Discovery while gathering Cavelichen": "Fund beim Sammeln von Höhlenflechten",
  "Drop from Roadside Boar": "Beute vom Wegrand-Keiler",
  "Discovery while scouting the Greenfields": "Fund beim Erkunden der Greenfields",
  "Rare discovery while mining Oathstone Seams": "Seltener Fund beim Abbau von Eidstein",
  "Rare drop from Lantern Wretch": "Seltene Beute vom Laternenelenden",
  "Discovery while surveying the King's Road": "Fund beim Erkunden der Königsstraße",
  "Epic discovery while surveying the Old Mines": "Epischer Fund beim Erkunden der alten Minen",
  "Discovery while mapping Silverbrook": "Fund beim Kartografieren von Silverbrook",
  "Epic drop from Echo Bat": "Epische Beute von der Echofledermaus",
  "Discovery while tracing Ironwood paths": "Fund beim Erkunden der Ironwood-Pfade",
  "0.025% drop from Oathglass Revenant": "0,025 % Beutechance beim Eidglas-Wiedergänger",
  "Rare drop from Sunscar Scorpion": "Seltene Beute vom Sunscar-Skorpion",
  "Discovery while charting the Sunscar glasslands": "Fund beim Erkunden der Glaslande von Sunscar",
  "Rare discovery while gathering Sunscale Bloom": "Seltener Fund beim Sammeln von Sonnenschuppenblüten",
  "Epic drop from Dune Oracle": "Epische Beute vom Dünenorakel",
  "0.025% drop from Glassbound Sentinel": "0,025 % Beutechance bei der Glasgebundenen Schildwache",
  "Drop from Glass Dune Strider": "Beute vom Glasdünenläufer",
  "Rare discovery while gathering Mirage Saltbloom": "Seltener Fund beim Sammeln von Fata-Morgana-Salzblüten",
  "Epic drop from Royal Sandguard in Tyrant's Crown": "Epische Beute von der Königlichen Sandwache in Tyrant's Crown",
  "Discovery while following the Frostmarch bells": "Fund beim Folgen der Glocken von Frostmarch",
  "Rare discovery while gathering Frostbell Flowers": "Seltener Fund beim Sammeln von Frostglockenblumen",
  "Rare drop from Frostwolf": "Seltene Beute vom Frostwolf",
  "Epic drop from Bellwraith": "Epische Beute vom Glockengeist",
  "0.025% drop from Choir Hunter": "0,025 % Beutechance beim Chorjäger",
  "Rare drop from Snow Treant": "Seltene Beute vom Schneebaumhirten",
  "Epic drop from Lakebound Specter in Shiverlake": "Epische Beute vom Seegebundenen Gespenst in Shiverlake",
  "Discovery while fishing the Shiverlake Icefin Pool": "Fund beim Angeln im Eisflossen-Tümpel von Shiverlake",
  "Rare drop from Blackglass Mireling": "Seltene Beute vom Schwarzglas-Sumpfling",
  "Rare discovery while gathering Ashen Myrrh": "Seltener Fund beim Sammeln von Aschenmyrrhe",
  "Discovery while reading the Ashlands smoke": "Fund beim Deuten des Rauchs der Ashlands",
  "Epic drop from Cinder Titan": "Epische Beute vom Aschentitan",
  "0.025% drop from Ashen Revenant": "0,025 % Beutechance beim Aschenen Wiedergänger",
  "Discovery while fishing Emberfin Deepwater": "Fund beim Angeln im Glutflossen-Tiefwasser",
  "Rare discovery while mining Deep Blackglass Veins": "Seltener Fund beim Abbau tiefer Schwarzglasadern",
  "Epic discovery while cutting Heartfire Cinderwood": "Epischer Fund beim Fällen von Herzfeuer-Aschenholz",
  "A permanent Asterfall pet collectible.": "Dauerhaft sammelbares Haustier aus Asterfall.",
  "A permanent Sunscar pet collectible.": "Dauerhaft sammelbares Haustier aus Sunscar.",
  "A permanent Frostmarch pet collectible.": "Dauerhaft sammelbares Haustier aus Frostmarch.",
  "A permanent Ashlands pet collectible.": "Dauerhaft sammelbares Haustier aus Ashlands.",
  "Guild Token Shop · Guild Level 3": "Gildenmarken-Shop · Gildenstufe 3",
  "Guild Token Shop · Guild Level 7": "Gildenmarken-Shop · Gildenstufe 7",
  "A loyal guild scout with a watchful silver tail.": "Ein treuer Späher der Gilde mit silbernem Schweif, der stets wachsam ist.",
  "A tiny guardian hatched under an ancient guild oath.": "Ein winziger Wächter, der unter einem uralten Gildeneid geschlüpft ist.",
  "Dungeon Marks Shop · Asterfall": "Dungeonmarken-Shop · Asterfall",
  "Dungeon Marks Shop · Sunscar": "Dungeonmarken-Shop · Sunscar",
  "Dungeon Marks Shop · Frostmarch": "Dungeonmarken-Shop · Frostmarch",
  "A permanent Asterfall Dungeon Marks collectible.": "Dauerhaftes Sammlerstück aus dem Dungeonmarken-Shop in Asterfall.",
  "A permanent Sunscar Dungeon Marks collectible.": "Dauerhaftes Sammlerstück aus dem Dungeonmarken-Shop in Sunscar.",
  "A permanent Frostmarch Dungeon Marks collectible.": "Dauerhaftes Sammlerstück aus dem Dungeonmarken-Shop in Frostmarch.",
  "Frostfall Festival · December": "Frostfall-Fest · Dezember",
  "The Veilbreak · October": "Schleierbruch · Oktober",
  "A fluffy winter pup with a bell collar and scarf.": "Ein flauschiger Winterwelpe mit Glockenhalsband und Schal.",
  "A luminous frost fox wrapped in aurora ribbons and ice crystal ornaments.": "Ein leuchtender Frostfuchs mit Polarlichtbändern und Eiskristallschmuck.",
  "A playful void kitten carrying a small spectral lantern.": "Ein verspieltes Kätzchen der Leere mit einer kleinen Geisterlaterne.",
  "A compact mimic filled with ghost-fire and lantern light.": "Ein kleiner Mimic, erfüllt von Geisterfeuer und Laternenlicht.",
  "Guild Token Shop · Guild Level 2": "Gildenmarken-Shop · Gildenstufe 2",
  "Guild Token Shop · Guild Level 8": "Gildenmarken-Shop · Gildenstufe 8",
  "Guild Token Shop · Guild Level 14": "Gildenmarken-Shop · Gildenstufe 14",
  "Guild Token Shop · Guild Level 4": "Gildenmarken-Shop · Gildenstufe 4",
  "Available from the start.": "Von Anfang an verfügbar.",
  "Your account character class.": "Klasse eines Charakters deines Kontos.",
  "Cosmetics set · Account ownership": "Kosmetikset · Kontobesitz",
  "Cosmetics set · Tester access": "Kosmetikset · Testzugang",
  "Private account grant.": "Exklusiv für dieses Konto freigeschaltet.",
  "Earned festival reward.": "Verdiente Festbelohnung.",
  "Defeat the Fallen Knight.": "Besiege den Gefallenen Ritter.",
  "Guild": "Gilde",
  "Cosmetics": "Kosmetik",
  "Starter": "Startauswahl",
  "Normal": "Normal",
  "core": "Basis",
  "event": "Event",
  "legacy": "Älterer Inhalt",
  "profile": "Profil",
  "Collection progress": "Sammlungsfortschritt",
  "Currently equipped": "Aktuell ausgerüstet",
  "Search collection": "Sammlung durchsuchen",
  "Search collection…": "Sammlung durchsuchen…",
  "results": "Ergebnisse",
  "source": "Quelle",
  "Try another search or clear your filters.": "Versuche einen anderen Suchbegriff oder setze die Filter zurück.",
  "Clear filters": "Filter zurücksetzen",
  "UNLOCK SOURCE": "FREISCHALTQUELLE",
  "Cosmetic only": "Rein kosmetisch",
  "No stat bonuses": "Keine Werteboni",
  "COLLECTION BONUS": "SAMMLUNGSBONUS",
  "Owned collectibles contribute passive bonuses. Equipping adds the active bonus, subject to account caps.": "Freigeschaltete Sammlerstücke gewähren passive Boni. Durch Ausrüsten kommt der aktive Bonus hinzu. Dabei gelten die kontoweiten Obergrenzen."
};

const indexByLanguage:Partial<Record<Language,number>>={de:0,es:1,nl:2,it:3,fr:4,ru:5,tr:6};
export function companionGuidanceText(language:Language,source:string):string|undefined{
 if(language==='de'&&Object.prototype.hasOwnProperty.call(germanCollectionGuidance,source))return germanCollectionGuidance[source];
 if(language==='id')return indonesianText(source);
 const row=Object.prototype.hasOwnProperty.call(companionGuidanceRows,source)
  ? companionGuidanceRows[source as keyof typeof companionGuidanceRows]:undefined;
 if(!row)return undefined;
 const index=indexByLanguage[language];
 return isPackLanguage(language)?packText(language,source):index===undefined?source:row[index];
}
