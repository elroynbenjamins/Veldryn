import {withIndonesian} from './indonesian';
import type {Language} from './languages';

/** Additional base catalog item names, part A. All eight UI languages;
 * English source checks happen inside localizedItemName, not in game state. */
export const expandedItemNamesA={
  "SUNSCAR_SPICED_PLATTER": withIndonesian({
    "en": "Sunscar Spiced Platter",
    "de": "Gewürzte Sunscar-Platte",
    "es": "Bandeja especiada de Sunscar",
    "nl": "Gekruide Sunscar-schotel",
    "it": "Piatto speziato di Sunscar",
    "fr": "Assiette épicée de Sunscar",
    "ru": "Пряное блюдо Sunscar",
    "tr": "Sunscar Baharatlı Tabağı",pt:'Travessa apimentada de Sunscar'
  }),
  "basic_sword": withIndonesian({
    "en": "Basic Sword",
    "de": "Einfaches Schwert",
    "es": "Espada básica",
    "nl": "Basiszwaard",
    "it": "Spada base",
    "fr": "Épée de base",
    "ru": "Простой меч",
    "tr": "Temel Kılıç",pt:'Espada básica'
  }),
  "basic_tower_shield": withIndonesian({
    "en": "Basic Tower Shield",
    "de": "Einfacher Turmschild",
    "es": "Escudo de torre básico",
    "nl": "Basis-torenschild",
    "it": "Scudo a torre base",
    "fr": "Grand bouclier de base",
    "ru": "Простой башенный щит",
    "tr": "Temel Kule Kalkanı",pt:'Escudo de torre básico'
  }),
  "basic_chained_weapon": withIndonesian({
    "en": "Basic Chained Weapon",
    "de": "Einfache Kettenwaffe",
    "es": "Arma de cadena básica",
    "nl": "Basis-kettingwapen",
    "it": "Arma a catena base",
    "fr": "Arme à chaîne de base",
    "ru": "Простое цепное оружие",
    "tr": "Temel Zincirli Silah",pt:'Arma de corrente básica'
  }),
  "basic_mace": withIndonesian({
    "en": "Basic Mace",
    "de": "Einfacher Streitkolben",
    "es": "Maza básica",
    "nl": "Basisknots",
    "it": "Mazza base",
    "fr": "Masse de base",
    "ru": "Простая булава",
    "tr": "Temel Gürz",pt:'Maça básica'
  }),
  "basic_bow": withIndonesian({
    "en": "Basic Bow",
    "de": "Einfacher Bogen",
    "es": "Arco básico",
    "nl": "Basisboog",
    "it": "Arco base",
    "fr": "Arc de base",
    "ru": "Простой лук",
    "tr": "Temel Yay",pt:'Arco básico'
  }),
  "basic_two_handed_weapon": withIndonesian({
    "en": "Basic Two-Handed Weapon",
    "de": "Einfache Zweihandwaffe",
    "es": "Arma a dos manos básica",
    "nl": "Basis-tweehandig wapen",
    "it": "Arma a due mani base",
    "fr": "Arme à deux mains de base",
    "ru": "Простое двуручное оружие",
    "tr": "Temel Çift Elli Silah",pt:'Arma de duas mãos básica'
  }),
  "basic_wand": withIndonesian({
    "en": "Basic Wand",
    "de": "Einfacher Zauberstab",
    "es": "Varita básica",
    "nl": "Basis-toverstaf",
    "it": "Bacchetta base",
    "fr": "Baguette de base",
    "ru": "Простая волшебная палочка",
    "tr": "Temel Asa",pt:'Varinha básica'
  }),
  "basic_main_hand_blade": withIndonesian({
    "en": "Basic Main-Hand Blade",
    "de": "Einfache Haupthandklinge",
    "es": "Hoja principal básica",
    "nl": "Basis-mes voor hoofdhand",
    "it": "Lama principale base",
    "fr": "Lame principale de base",
    "ru": "Простой клинок для основной руки",
    "tr": "Temel Ana El Kılıcı",pt:'Lâmina principal básica'
  }),
  "basic_staff": withIndonesian({
    "en": "Basic Staff",
    "de": "Einfacher Stab",
    "es": "Bastón básico",
    "nl": "Basisstaf",
    "it": "Bastone base",
    "fr": "Bâton de base",
    "ru": "Простой посох",
    "tr": "Temel Değnek",pt:'Cajado básico'
  }),
  "ROASTED_ROOTSTREAM_TROUT": withIndonesian({
    "en": "Roasted Rootstream Trout",
    "de": "Gebratene Wurzelbachforelle",
    "es": "Trucha de arroyo asada",
    "nl": "Geroosterde wortelbeekforel",
    "it": "Trota del ruscello arrosto",
    "fr": "Truite du ruisseau grillée",
    "ru": "Жареная форель корневого ручья",
    "tr": "Közlenmiş Kökdere Alabalığı",pt:'Truta de Rootstream assada'
  }),
  "IRONWOOD_STEW": withIndonesian({
    "en": "Ironwood Hunter Stew",
    "de": "Eisenholz-Jägereintopf",
    "es": "Estofado de cazador de Ironwood",
    "nl": "IJzerhout-jagersstoofpot",
    "it": "Stufato del cacciatore di Ironwood",
    "fr": "Ragoût du chasseur d'Ironwood",
    "ru": "Похлёбка охотника из Железного леса",
    "tr": "Demirağaç Avcı Yahnisi",pt:'Ensopado de caçador de Ironwood'
  }),
  "OATHSTONE_ORE": withIndonesian({
    "en": "Oathstone Ore",
    "de": "Eidsteinerz",
    "es": "Mineral de piedra del juramento",
    "nl": "Eedsteenerts",
    "it": "Minerale di pietra del giuramento",
    "fr": "Minerai de pierre du serment",
    "ru": "Руда камня клятвы",
    "tr": "Yemintaşı Cevheri",pt:'Minério de pedra jurada'
  }),
  "CROWNWOOD_LOG": withIndonesian({
    "en": "Crownwood Log",
    "de": "Kronenholzscheit",
    "es": "Tronco de madera de corona",
    "nl": "Kroonhoutstam",
    "it": "Tronco di legno della corona",
    "fr": "Bûche de bois couronné",
    "ru": "Бревно коронного дерева",
    "tr": "Taç Ağacı Kütüğü",pt:'Tora de Crownwood'
  }),
  "OATHSCALE_PIKE": withIndonesian({
    "en": "Oathscale Pike",
    "de": "Eidschuppen-Hecht",
    "es": "Lucio de escamas juradas",
    "nl": "Eedschub-snoek",
    "it": "Luccio squama del giuramento",
    "fr": "Brochet aux écailles du serment",
    "ru": "Щука клятвенной чешуи",
    "tr": "Yeminpullu Turna",pt:'Lúcio Escama-Jurada'
  }),
  "ASTER_IRON_INGOT": withIndonesian({
    "en": "Aster-Iron Ingot",
    "de": "Aster-Eisenbarren",
    "es": "Lingote de hierro de Aster",
    "nl": "Aster-ijzerstaaf",
    "it": "Lingotto di ferro Aster",
    "fr": "Lingot de fer d'Aster",
    "ru": "Астер-железный слиток",
    "tr": "Aster-Demir Külçesi",pt:'Lingote de Aster-Iron'
  }),
  "OATHSTONE_INGOT": withIndonesian({
    "en": "Oathstone Ingot",
    "de": "Eidsteinbarren",
    "es": "Lingote de piedra jurada",
    "nl": "Eedsteenstaaf",
    "it": "Lingotto di pietra del giuramento",
    "fr": "Lingot de pierre du serment",
    "ru": "Слиток камня клятвы",
    "tr": "Yemintaşı Külçesi",pt:'Lingote de pedra jurada'
  }),
  "REINFORCED_FITTING": withIndonesian({
    "en": "Reinforced Fitting",
    "de": "Verstärkter Beschlag",
    "es": "Herraje reforzado",
    "nl": "Verstevigd beslag",
    "it": "Rinforzo metallico",
    "fr": "Ferrure renforcée",
    "ru": "Усиленное крепление",
    "tr": "Güçlendirilmiş Bağlantı",pt:'Encaixe reforçado'
  }),
  "BAKED_CAVE_LOACH": withIndonesian({
    "en": "Baked Cave Loach",
    "de": "Gebackene Höhlenschmerle",
    "es": "Locha de cueva al horno",
    "nl": "Gebakken grottemodderkruiper",
    "it": "Cobite di grotta al forno",
    "fr": "Loche des cavernes cuite",
    "ru": "Запечённый пещерный вьюн",
    "tr": "Fırında Mağara Çöpçü Balığı",pt:'Locha de caverna assada'
  }),
  "ROASTED_CROWN_CARP": withIndonesian({
    "en": "Roasted Crown Carp",
    "de": "Gebratener Kronenkarpfen",
    "es": "Carpa real asada",
    "nl": "Geroosterde kroonkarper",
    "it": "Carpa della corona arrosto",
    "fr": "Carpe royale rôtie",
    "ru": "Жареный коронный карп",
    "tr": "Közlenmiş Taç Sazanı",pt:'Carpa-coroa assada'
  }),
  "ROASTED_OATHSCALE": withIndonesian({
    "en": "Roasted Oathscale Pike",
    "de": "Gebratener Eidschuppen-Hecht",
    "es": "Lucio de escamas juradas asado",
    "nl": "Geroosterde eedschub-snoek",
    "it": "Luccio del giuramento arrosto",
    "fr": "Brochet aux écailles du serment rôti",
    "ru": "Жареная щука клятвенной чешуи",
    "tr": "Közlenmiş Yeminpullu Turna",pt:'Lúcio Escama-Jurada assado'
  }),
  "ASTER_IRON_ORE": withIndonesian({
    "en": "Aster-Iron Ore",
    "de": "Aster-Eisenerz",
    "es": "Mineral de hierro de Aster",
    "nl": "Aster-ijzererts",
    "it": "Minerale di ferro Aster",
    "fr": "Minerai de fer d'Aster",
    "ru": "Астер-железная руда",
    "tr": "Aster-Demir Cevheri",pt:'Minério de Aster-Iron'
  }),
  "SUNSTONE_ORE": withIndonesian({
    "en": "Sunstone Ore",
    "de": "Sonnensteinerz",
    "es": "Mineral de piedra solar",
    "nl": "Zonnesteenerts",
    "it": "Minerale di pietra solare",
    "fr": "Minerai de pierre solaire",
    "ru": "Руда солнечного камня",
    "tr": "Güneştaşı Cevheri",pt:'Minério de pedra solar'
  }),
  "AMBERGLASS": withIndonesian({
    "en": "Amberglass",
    "de": "Bernsteinglas",
    "es": "Cristal ámbar",
    "nl": "Amberglas",
    "it": "Vetro d’ambra",
    "fr": "Verre d’ambre",
    "ru": "Янтарное стекло",
    "tr": "Kehribar Camı",pt:'Vidro-âmbar'
  }),
  "ASTRAL_SCRIPT": withIndonesian({
    "en": "Astral Script",
    "de": "Astralschrift",
    "es": "Escritura astral",
    "nl": "Astraal schrift",
    "it": "Scrittura astrale",
    "fr": "Écriture astrale",
    "ru": "Астральное письмо",
    "tr": "Astral Yazıt",pt:'Escrita astral'
  }),
  "GLASSBOUND_CORE": withIndonesian({
    "en": "Glassbound Core",
    "de": "Glasgebundener Kern",
    "es": "Núcleo ligado al cristal",
    "nl": "Glasgebonden kern",
    "it": "Nucleo legato al vetro",
    "fr": "Noyau lié au verre",
    "ru": "Ядро стеклянных уз",
    "tr": "Cam Bağlı Çekirdek",pt:'Núcleo de vidro'
  }),
  "FROSTIRON": withIndonesian({
    "en": "Frostiron",
    "de": "Frosteisen",
    "es": "Hierro helado",
    "nl": "Vorstijzer",
    "it": "Ferro gelido",
    "fr": "Fer de givre",
    "ru": "Морозное железо",
    "tr": "Ayaz Demiri",pt:'Ferro-gelo'
  }),
  "BLACKGLASS_ORE": withIndonesian({
    "en": "Blackglass Ore",
    "de": "Schwarzglaserz",
    "es": "Mineral de cristal negro",
    "nl": "Zwartglaserts",
    "it": "Minerale di vetro nero",
    "fr": "Minerai de verre noir",
    "ru": "Руда чёрного стекла",
    "tr": "Kara Cam Cevheri",pt:'Minério de vidro negro'
  }),
  "RIMEGLASS": withIndonesian({
    "en": "Rimeglass",
    "de": "Reifglas",
    "es": "Cristal escarchado",
    "nl": "Rijpglas",
    "it": "Vetro brinato",
    "fr": "Verre givré",
    "ru": "Инистое стекло",
    "tr": "Kırağı Camı",pt:'Vidro de geada'
  }),
  "CHOIR_BLOOM": withIndonesian({
    "en": "Choir Bloom",
    "de": "Chorblüte",
    "es": "Flor del coro",
    "nl": "Koorbloem",
    "it": "Fiore del coro",
    "fr": "Fleur du chœur",
    "ru": "Цветок хора",
    "tr": "Koro Çiçeği",pt:'Flor do Coro'
  }),
  "SAFFRON_REED": withIndonesian({
    "en": "Saffron Reed",
    "de": "Safranschilf",
    "es": "Junco azafrán",
    "nl": "Saffraanriet",
    "it": "Giunco zafferano",
    "fr": "Roseau safrané",
    "ru": "Шафрановый тростник",
    "tr": "Safran Kamışı",pt:'Junco-açafrão'
  }),
  "MIRAGE_BLOOM": withIndonesian({
    "en": "Mirage Bloom",
    "de": "Trugbildblüte",
    "es": "Flor del espejismo",
    "nl": "Drogbeeldbloem",
    "it": "Fiore del miraggio",
    "fr": "Fleur du mirage",
    "ru": "Цветок миража",
    "tr": "Serap Çiçeği",pt:'Flor de miragem'
  }),
  "DUNEWOOD": withIndonesian({
    "en": "Dunewood",
    "de": "Dünenholz",
    "es": "Madera de duna",
    "nl": "Duinhout",
    "it": "Legno di duna",
    "fr": "Bois des dunes",
    "ru": "Дюнное дерево",
    "tr": "Kumul Odunu",pt:'Madeira das dunas'
  }),
  "CHARBARK": withIndonesian({
    "en": "Charbark",
    "de": "Kohlenrinde",
    "es": "Corteza carbonizada",
    "nl": "Koolschors",
    "it": "Corteccia carbonizzata",
    "fr": "Écorce calcinée",
    "ru": "Обугленная кора",
    "tr": "Kömür Kabuğu",pt:'Casca carbonizada'
  }),
  "CINDERWOOD_LOG": withIndonesian({
    "en": "Cinderwood Log",
    "de": "Aschenholzscheit",
    "es": "Tronco de madera de ceniza",
    "nl": "Sintelhoutstam",
    "it": "Tronco di legno di brace",
    "fr": "Bûche de bois de cendre",
    "ru": "Бревно пепельного дерева",
    "tr": "Köz Odunu Kütüğü",pt:'Tora de madeira-cinza'
  })
} as const satisfies Record<string,Record<Language,string>>;
