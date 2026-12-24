import type {QuestActDef} from '../content/quests';
import {withRebasedLevels} from './quest-level-copy';

/** Act II authored copy. English + DE/ES/NL/IT/FR/RU/TR; game content IDs and names stay authoritative. */
type EightLanguages=readonly [string,string,string,string,string,string,string,string];
type StoryField='name'|'description'|'story';
export const chapterTwoActCopy={
  "2": {
    "name": [
      "Roots, River & Ruin",
      "Wurzeln, Fluss und Ruinen",
      "Raíces, río y ruinas",
      "Wortels, rivier en ruïnes",
      "Radici, fiume e rovine",
      "Racines, rivière et ruines",
      "Корни, река и руины",
      "Kökler, Nehir ve Harabeler"
    ],
    "subtitle": [
      "Follow the spreading echoes through forest, river and mine.",
      "Folge den Echos, die sich durch Wald, Fluss und Mine ausbreiten.",
      "Sigue el rastro de los ecos que se propagan por el bosque, el río y la mina.",
      "Volg de zich verspreidende echo's door bos, rivier en mijn.",
      "Segui gli echi che si diffondono tra foresta, fiume e miniera.",
      "Suivez les échos qui se propagent à travers forêt, rivière et mine.",
      "Иди по следу разрастающегося эха через лес, реку и шахту.",
      "Ormana, nehre ve madene yayılan yankıların izini sür."
    ]
  }
} as const satisfies Partial<Record<QuestActDef['act'],Record<'name'|'subtitle',EightLanguages>>>;
const authoredChapterTwoQuestCopy={
  "QST_006": {
    "name": [
      "Thorn Beneath",
      "Dornen unter den Wurzeln",
      "Espinas bajo las raíces",
      "Doornen onder de wortels",
      "Spine sotto le radici",
      "Des épines sous les racines",
      "Шипы под корнями",
      "Köklerin Altındaki Dikenler"
    ],
    "description": [
      "Defeat 8 Thornlings.",
      "Besiege 8 Dornlinge.",
      "Derrota a 8 espinillos.",
      "Versla 8 doornlingen.",
      "Sconfiggi 8 rovetti.",
      "Vainquez 8 épineux.",
      "Победите 8 шипунов.",
      "8 Dikencik yen."
    ],
    "story": [
      "Thornlings are gathering around trees marked with old oath-runes. Their growth is too deliberate to be natural, as if the forest is remembering a command nobody living can hear.",
      "Dornlinge versammeln sich um Bäume, in die alte Eidrunen geritzt sind. Ihr Wachstum folgt einem unnatürlichen Muster – als erinnere sich der Wald an einen Befehl, den kein Lebender mehr vernehmen kann.",
      "Los espinillos se congregan alrededor de árboles marcados con antiguas runas de juramento. Crecen con un propósito demasiado evidente para ser natural, como si el bosque recordara una orden que ningún ser vivo puede oír.",
      "Doornlingen verzamelen zich rond bomen met oude eedrunen. Ze groeien te doelgericht om natuurlijk te zijn, alsof het bos zich een bevel herinnert dat niemand die nog leeft kan horen.",
      "I rovetti si radunano attorno ad alberi segnati da antiche rune del giuramento. La loro crescita è troppo ordinata per essere naturale, come se la foresta ricordasse un comando che nessun vivente può più udire.",
      "Les épineux se rassemblent autour d'arbres marqués d'anciennes runes de serment. Leur croissance semble trop délibérée pour être naturelle, comme si la forêt se souvenait d'un ordre qu'aucun vivant n'entend plus.",
      "Шипуны собираются вокруг деревьев с древними рунами клятвы. Их рост слишком упорядочен для обычной природы, словно лес помнит приказ, который уже никто из живых не слышит.",
      "Dikencikler, eski yemin rünleriyle işaretlenmiş ağaçların etrafında toplanıyor. Büyümeleri doğal olamayacak kadar düzenli; sanki orman, yaşayan hiç kimsenin duyamadığı bir emri hatırlıyor."
    ]
  },
  "QST_007": {
    "name": [
      "Silver on the Water",
      "Silber auf dem Wasser",
      "Plata sobre el agua",
      "Zilver op het water",
      "Argento sull'acqua",
      "De l'argent sur l'eau",
      "Серебро на воде",
      "Suyun Üstündeki Gümüş"
    ],
    "description": [
      "Collect 6 River Eels.",
      "Sammle 6 Flussaale.",
      "Recoge 6 anguilas de río.",
      "Verzamel 6 rivieralen.",
      "Raccogli 6 anguille di fiume.",
      "Récoltez 6 anguilles de rivière.",
      "Соберите 6 речных угрей.",
      "6 Nehir Yılan Balığı topla."
    ],
    "story": [
      "Silverbrook’s ferrymen report pale lights moving beneath the current at night. The village needs food, but the catch may also reveal why the river has begun carrying fragments of echo-touched debris downstream.",
      "Die Fährleute von Silverbrook berichten von blassen Lichtern, die nachts unter der Wasseroberfläche treiben. Das Dorf braucht Nahrung, doch dein Fang könnte auch erklären, warum der Fluss neuerdings echoberührte Trümmer mit sich führt.",
      "Los barqueros de Silverbrook cuentan que, por la noche, luces pálidas se deslizan bajo la corriente. La aldea necesita alimento, pero la pesca también podría revelar por qué el río ha empezado a arrastrar cauce abajo fragmentos de escombros impregnados de ecos.",
      "De veerlieden van Silverbrook zien 's nachts bleke lichten onder de stroming bewegen. Het dorp heeft voedsel nodig, maar de vangst kan ook onthullen waarom de rivier sinds kort door echo's aangeraakt puin meevoert.",
      "I traghettatori di Silverbrook raccontano di pallide luci che si muovono sotto la corrente di notte. Il villaggio ha bisogno di cibo, ma la pesca potrebbe anche spiegare perché il fiume trasporta ora detriti sfiorati dagli echi.",
      "Les passeurs de Silverbrook aperçoivent la nuit des lueurs pâles sous le courant. Le village a besoin de nourriture, mais la pêche pourrait aussi révéler pourquoi la rivière charrie désormais des débris imprégnés d'échos.",
      "Перевозчики Silverbrook рассказывают о бледных огнях, движущихся ночью под водой. Деревне нужна еда, но улов может объяснить, почему река вдруг стала нести вниз по течению обломки, затронутые эхом.",
      "Silverbrook'un kayıkçıları, geceleri akıntının altında dolaşan soluk ışıklardan söz ediyor. Köyün yiyeceğe ihtiyacı var, ancak avlananlar nehrin neden artık yankıların dokunduğu enkaz parçalarını aşağı taşıdığını da açıklayabilir."
    ]
  },
  "QST_008": {
    "name": [
      "Old Mine Bell",
      "Die Glocke der alten Mine",
      "La campana de la vieja mina",
      "De bel van de oude mijn",
      "La campana della vecchia miniera",
      "La cloche de l'ancienne mine",
      "Колокол старой шахты",
      "Eski Madenin Çanı"
    ],
    "description": [
      "Defeat 10 Cave Skitters.",
      "Besiege 10 Höhlenhuscher.",
      "Derrota a 10 correcuevas.",
      "Versla 10 grotkruipers.",
      "Sconfiggi 10 zampettatori di grotta.",
      "Vainquez 10 trotteuses des cavernes.",
      "Победите 10 пещерных бегунцов.",
      "10 Mağara Böceği yen."
    ],
    "story": [
      "A bell rings below the abandoned mine despite its rope having rotted decades ago. Skitters flood the upper shafts whenever it sounds. Clearing them is the only way to reach the sealed workings below.",
      "Tief unter der verlassenen Mine läutet eine Glocke, obwohl ihr Seil schon vor Jahrzehnten verrottet ist. Bei jedem Läuten strömen Höhlenhuscher in die oberen Schächte. Erst wenn du sie besiegst, kannst du die versiegelten Stollen darunter erreichen.",
      "Una campana repica en las profundidades de la mina abandonada, aunque su cuerda se pudrió hace décadas. Cada vez que suena, los correcuevas inundan los pozos superiores. Eliminarlos es la única forma de alcanzar las galerías selladas de abajo.",
      "Diep in de verlaten mijn klinkt een bel, hoewel het touw al tientallen jaren verrot is. Telkens als hij luidt, stromen grotkruipers de bovenste schachten in. Alleen door ze te verjagen bereik je de afgesloten gangen eronder.",
      "Sotto la miniera abbandonata suona una campana, anche se la sua corda è marcita decenni fa. Ogni rintocco richiama gli zampettatori nei pozzi superiori. Eliminarli è l'unico modo per raggiungere le gallerie sigillate.",
      "Une cloche sonne sous la mine abandonnée, bien que sa corde ait pourri depuis des décennies. À chaque tintement, les trotteuses envahissent les galeries supérieures. Les éliminer est le seul moyen d'atteindre les tunnels scellés.",
      "Под заброшенной шахтой звонит колокол, хотя его верёвка сгнила десятилетия назад. Каждый раз на звук в верхние штольни устремляются бегунцы. Только избавившись от них, можно добраться до запечатанных выработок.",
      "Terk edilmiş madenin altında bir çan çalıyor; oysa ipi onlarca yıl önce çürüdü. Çan her çaldığında Skitters üst galerilere doluşuyor. Aşağıdaki mühürlü tünellere ulaşmanın tek yolu onları temizlemek."
    ]
  },
  "QST_009": {
    "name": [
      "Rootbound Vault",
      "Das Gewölbe der Verwurzelten",
      "La bóveda de las raíces",
      "De kluis tussen de wortels",
      "La volta delle radici",
      "Le caveau des racines",
      "Хранилище под корнями",
      "Köklere Bağlı Mahzen"
    ],
    "description": [
      "Defeat 6 Ancient Treants.",
      "Besiege 6 Uralte Baumhirten.",
      "Derrota a 6 arbóreos ancestrales.",
      "Versla 6 oeroude boomwachters.",
      "Sconfiggi 6 treant antichi.",
      "Vainquez 6 tréants anciens.",
      "Победите 6 древних энтов.",
      "6 Kadim Ağaç Devi yen."
    ],
    "story": [
      "The oldest treants have rooted themselves around a buried stone vault. Their bark carries the same oath-marks found deeper in Ironwood, turning a forest mystery into a trail toward something deliberately hidden.",
      "Die ältesten Treants haben ihre Wurzeln um ein verschüttetes Steingewölbe geschlungen. Ihre Rinde trägt dieselben Eidzeichen wie die Bäume tief in Ironwood. Das Rätsel des Waldes führt dich auf die Spur von etwas, das bewusst verborgen wurde.",
      "Los treants más antiguos han echado raíces alrededor de una cámara de piedra sepultada. En su corteza aparecen las mismas marcas de juramento halladas en las profundidades de Ironwood. El misterio del bosque se convierte así en una pista hacia algo ocultado a propósito.",
      "De oudste treants hebben wortel geschoten rond een begraven stenen kluis. Hun bast draagt dezelfde eedtekens als die diep in Ironwood. Zo leidt het raadsel van het bos naar iets dat doelbewust verborgen werd.",
      "I treants più antichi hanno messo radici attorno a una volta di pietra sepolta. La loro corteccia reca gli stessi segni del giuramento trovati nel cuore di Ironwood. Il mistero della foresta diventa così una pista verso qualcosa di nascosto di proposito.",
      "Les plus anciens tréants ont pris racine autour d'un caveau de pierre enfoui. Leur écorce porte les mêmes marques de serment que celles découvertes au fond d'Ironwood. Le mystère de la forêt mène ainsi vers un secret délibérément dissimulé.",
      "Древнейшие треанты укоренились вокруг погребённого каменного хранилища. На их коре те же знаки клятвы, что встречаются в глубине Ironwood. Лесная тайна превращается в след, ведущий к чему-то намеренно сокрытому.",
      "En yaşlı treantlar, toprağa gömülü taş bir mahzenin çevresine kök salmış. Kabuklarında Ironwood'un derinliklerindeki yemin işaretlerinin aynısı var. Ormanın gizemi, bilerek saklanmış bir şeye uzanan iz hâline geliyor."
    ]
  },
  "QST_010": {
    "name": [
      "Lanterns in Fog",
      "Laternen im Nebel",
      "Faroles en la niebla",
      "Lantaarns in de mist",
      "Lanterne nella nebbia",
      "Des lanternes dans la brume",
      "Фонари в тумане",
      "Sisteki Fenerler"
    ],
    "description": [
      "Defeat 10 Lantern Wretches.",
      "Besiege 10 Laternenelende.",
      "Derrota a 10 desdichados del farol.",
      "Versla 10 lantaarnstakkers.",
      "Sconfiggi 10 reietti della lanterna.",
      "Vainquez 10 hères à la lanterne.",
      "Победите 10 горемык с фонарями.",
      "10 Fener Sefili yen."
    ],
    "story": [
      "Lanterns appear along the abandoned royal road after sunset. Travelers who follow them vanish. The things carrying those lights wear scraps of an army that should have died with the old oath.",
      "Nach Sonnenuntergang erscheinen Laternen an der verlassenen Königsstraße. Wer ihnen folgt, verschwindet. Die Gestalten, die diese Lichter tragen, sind in die Überreste der Ausrüstung einer Armee gehüllt, die mit dem alten Eid hätte untergehen müssen.",
      "Al caer el sol, aparecen faroles a lo largo de la calzada real abandonada. Los viajeros que los siguen desaparecen. Las criaturas que portan esas luces visten los jirones de un ejército que debería haber perecido con el antiguo juramento.",
      "Na zonsondergang verschijnen lantaarns langs de verlaten koningsweg. Reizigers die ze volgen verdwijnen. De wezens die de lichten dragen, hebben resten aan van een leger dat met de oude eed had moeten sterven.",
      "Dopo il tramonto compaiono lanterne lungo la strada reale abbandonata. I viaggiatori che le seguono scompaiono. Le creature che le portano indossano i resti di un esercito che avrebbe dovuto morire con l'antico giuramento.",
      "Après le coucher du soleil, des lanternes apparaissent le long de l'ancienne route royale. Les voyageurs qui les suivent disparaissent. Les êtres qui les portent arborent les vestiges d'une armée qui aurait dû périr avec le vieux serment.",
      "После заката вдоль заброшенной королевской дороги появляются фонари. Путники, идущие за ними, исчезают. Те, кто несёт огни, одеты в обрывки доспехов армии, которая должна была погибнуть вместе с древней клятвой.",
      "Gün batınca terk edilmiş kral yolunda fenerler beliriyor. Işıkları izleyen yolcular kayboluyor. Fenerleri taşıyan yaratıklar, eski yeminle birlikte yok olması gereken bir ordudan kalma parçalar giyiyor."
    ]
  }
} as const satisfies Record<string,Record<StoryField,EightLanguages>>;
export const chapterTwoQuestCopy=withRebasedLevels(authoredChapterTwoQuestCopy);
