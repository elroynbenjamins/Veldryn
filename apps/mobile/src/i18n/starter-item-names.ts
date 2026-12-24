import {withIndonesian} from './indonesian';
import {idText} from './indonesian';
import type {Language} from './languages';
import {gapRow,gapText} from './gap-fill';
import {gearName} from './gear-names';
import {ITEMS,itemDef} from '../content/items';
import {germanCoverageText} from './german-coverage';
import {expandedItemNamesA} from './expanded-item-names-a';
import {equipmentV2MaterialNames} from './equipment-v2-material-names';
import {expandedItemNamesB} from './expanded-item-names-b';
import {alchemyItemNames} from './alchemy-item-names';

/** Source-guarded, ID-based names. These are UI-only, never item identities.
 * Unknown IDs and revised canonical English names retain their source wording. */
export const starterItemNames={
  "HOLY_WATER": withIndonesian({
    "en": "Holy Water",
    "de": "Heiliges Wasser",
    "es": "Agua bendita",
    "nl": "Heilig water",
    "it": "Acqua santa",
    "fr": "Eau bénite",
    "ru": "Святая вода",
    "tr": "Kutsal Su",pt:'Água benta'
  }),
  "GEM_DUST": withIndonesian({
    "en": "Gem Dust",
    "de": "Edelsteinstaub",
    "es": "Polvo de gema",
    "nl": "Edelsteenstof",
    "it": "Polvere di gemma",
    "fr": "Poussière de gemme",
    "ru": "Самоцветная пыль",
    "tr": "Mücevher Tozu",pt:'Pó de gema'
  }),
  "REGIONAL_CATALYST": withIndonesian({
    "en": "Regional Catalyst",
    "de": "Regionaler Katalysator",
    "es": "Catalizador regional",
    "nl": "Regionale katalysator",
    "it": "Catalizzatore regionale",
    "fr": "Catalyseur régional",
    "ru": "Региональный катализатор",
    "tr": "Bölgesel Katalizör",pt:'Catalisador regional'
  }),
  "RADIANT_CATALYST": withIndonesian({
    "en": "Radiant Catalyst",
    "de": "Strahlender Katalysator",
    "es": "Catalizador radiante",
    "nl": "Stralende katalysator",
    "it": "Catalizzatore radioso",
    "fr": "Catalyseur radieux",
    "ru": "Сияющий катализатор",
    "tr": "Işıltılı Katalizör",pt:'Catalisador radiante'
  }),
  "TEMPERING_DUST": withIndonesian({
    "en": "Tempering Dust",
    "de": "Härtungsstaub",
    "es": "Polvo de templado",
    "nl": "Hardingsstof",
    "it": "Polvere di tempra",
    "fr": "Poussière de trempe",
    "ru": "Закалочная пыль",
    "tr": "Sertleştirme Tozu",pt:'Pó de Têmpera'
  }),
  "ASTERFALL_MINERAL_ESSENCE": withIndonesian({
    "en": "Asterfall Mineral Essence",
    "de": "Asterfall-Mineralessenz",
    "es": "Esencia mineral de Asterfall",
    "nl": "Minerale essentie van Asterfall",
    "it": "Essenza minerale di Asterfall",
    "fr": "Essence minérale d'Asterfall",
    "ru": "Минеральная эссенция Asterfall",
    "tr": "Asterfall Maden Özü",pt:'Essência mineral de Asterfall'
  }),
  "TEMPERING_CORE": withIndonesian({
    "en": "Tempering Core",
    "de": "Härtungskern",
    "es": "Núcleo de templado",
    "nl": "Hardingskern",
    "it": "Nucleo di tempra",
    "fr": "Noyau de trempe",
    "ru": "Закалочное ядро",
    "tr": "Sertleştirme Çekirdeği",pt:'Núcleo de têmpera'
  }),
  "EMBER_SHARD": withIndonesian({
    "en": "Ember Shard",
    "de": "Glutsplitter",
    "es": "Fragmento de brasa",
    "nl": "Gloedscherf",
    "it": "Scheggia di brace",
    "fr": "Éclat de braise",
    "ru": "Осколок угля",
    "tr": "Kor Parçası",pt:'Fragmento de brasa'
  }),
  "EMBERHEART_GEM": withIndonesian({
    "en": "Emberheart Gem",
    "de": "Glutherz-Edelstein",
    "es": "Gema corazón de brasa",
    "nl": "Gloeiendehart-edelsteen",
    "it": "Gemma cuore di brace",
    "fr": "Gemme cœur de braise",
    "ru": "Самоцвет пылающего сердца",
    "tr": "Kor Yüreği Taşı",pt:'Gema Coração de Brasa'
  }),
  "WARD_SHARD": withIndonesian({
    "en": "Ward Shard",
    "de": "Schutzsplitter",
    "es": "Fragmento protector",
    "nl": "Wachtscherf",
    "it": "Scheggia protettiva",
    "fr": "Éclat protecteur",
    "ru": "Защитный осколок",
    "tr": "Koruma Parçası",pt:'Fragmento protetor'
  }),
  "WARDHEART_GEM": withIndonesian({
    "en": "Wardheart Gem",
    "de": "Schutzherz-Edelstein",
    "es": "Gema corazón protector",
    "nl": "Wachthart-edelsteen",
    "it": "Gemma cuore protettivo",
    "fr": "Gemme cœur protecteur",
    "ru": "Самоцвет сердца защиты",
    "tr": "Koruyucu Yürek Taşı",pt:'Gema Coração Protetor'
  }),
  "VITALITY_SHARD": withIndonesian({
    "en": "Vitality Shard",
    "de": "Vitalitätssplitter",
    "es": "Fragmento de vitalidad",
    "nl": "Vitaliteitsscherf",
    "it": "Scheggia di vitalità",
    "fr": "Éclat de vitalité",
    "ru": "Осколок жизненной силы",
    "tr": "Canlılık Parçası",pt:'Fragmento de vitalidade'
  }),
  "VITALITY_HEART_GEM": withIndonesian({
    "en": "Vitality Heart Gem",
    "de": "Vitalitätsherz-Edelstein",
    "es": "Gema corazón vital",
    "nl": "Vitaliteitshart-edelsteen",
    "it": "Gemma cuore vitale",
    "fr": "Gemme cœur de vitalité",
    "ru": "Самоцвет жизненного сердца",
    "tr": "Canlılık Yüreği Taşı",pt:'Gema Coração Vital'
  }),
  "SWIFT_SIGIL": withIndonesian({
    "en": "Swift Sigil",
    "de": "Schnelligkeitssiegel",
    "es": "Sello de rapidez",
    "nl": "Snelheidszegel",
    "it": "Sigillo della rapidità",
    "fr": "Sceau de rapidité",
    "ru": "Печать быстроты",
    "tr": "Hız Mührü",pt:'Sigilo da Rapidez'
  }),
  "BOSSBANE_SIGIL": withIndonesian({
    "en": "Bossbane Sigil",
    "de": "Bossbann-Siegel",
    "es": "Sello matador de jefes",
    "nl": "Baasdoderzegel",
    "it": "Sigillo flagello dei boss",
    "fr": "Sceau fléau des boss",
    "ru": "Печать убийцы боссов",
    "tr": "Boss Avcısı Mührü",pt:'Sigilo Mata-Chefes'
  }),
  "BULWARK_SIGIL": withIndonesian({
    "en": "Bulwark Sigil",
    "de": "Bollwerksiegel",
    "es": "Sello de baluarte",
    "nl": "Bolwerkzegel",
    "it": "Sigillo del baluardo",
    "fr": "Sceau du rempart",
    "ru": "Печать бастиона",
    "tr": "Siper Mührü",pt:'Sigilo do Baluarte'
  }),
  "RENEWAL_SIGIL": withIndonesian({
    "en": "Renewal Sigil",
    "de": "Erneuerungssiegel",
    "es": "Sello de renovación",
    "nl": "Vernieuwingszegel",
    "it": "Sigillo del rinnovamento",
    "fr": "Sceau du renouveau",
    "ru": "Печать обновления",
    "tr": "Yenilenme Mührü",pt:'Sigilo da Renovação'
  }),
  "TRAVEL_RATION": withIndonesian({
    "en": "Travel Ration",
    "de": "Reiseration",
    "es": "Ración de viaje",
    "nl": "Reisrantsoen",
    "it": "Razione da viaggio",
    "fr": "Ration de voyage",
    "ru": "Дорожный паёк",
    "tr": "Yol Azığı",pt:'Ração de viagem'
  }),
  "COOKED_MEADOW_PERCH": withIndonesian({
    "en": "Cooked Meadow Perch",
    "de": "Gegarter Wiesenbarsch",
    "es": "Perca de pradera cocinada",
    "nl": "Gebakken weidebaars",
    "it": "Persico di prato cotto",
    "fr": "Perche des prés cuite",
    "ru": "Приготовленный луговой окунь",
    "tr": "Pişmiş Çayır Levreği",pt:'Perca do prado cozida'
  }),
  "COOKED_SILVERFIN": withIndonesian({
    "en": "Cooked Silverfin",
    "de": "Gegarte Silberflosse",
    "es": "Aleta plateada cocinada",
    "nl": "Gebakken zilvervin",
    "it": "Pinna argentata cotta",
    "fr": "Nageoire argentée cuite",
    "ru": "Приготовленная серебропёрка",
    "tr": "Pişmiş Gümüşyüzgeç",pt:'Barbatana-prata cozida'
  }),
  "SEARED_RIVER_EEL": withIndonesian({
    "en": "Seared River Eel",
    "de": "Gebratener Flussaal",
    "es": "Anguila de río sellada",
    "nl": "Gebakken rivieraal",
    "it": "Anguilla di fiume scottata",
    "fr": "Anguille de rivière saisie",
    "ru": "Обжаренный речной угорь",
    "tr": "Mühürlenmiş Nehir Yılan Balığı",pt:'Enguia de rio selada'
  }),
  "COPPER_ORE": withIndonesian({
    "en": "Copper Ore",
    "de": "Kupfererz",
    "es": "Mineral de cobre",
    "nl": "Kopererts",
    "it": "Minerale di rame",
    "fr": "Minerai de cuivre",
    "ru": "Медная руда",
    "tr": "Bakır Cevheri",pt:'Minério de cobre'
  }),
  "COPPER_INGOT": withIndonesian({
    "en": "Copper Ingot",
    "de": "Kupferbarren",
    "es": "Lingote de cobre",
    "nl": "Koperstaaf",
    "it": "Lingotto di rame",
    "fr": "Lingot de cuivre",
    "ru": "Медный слиток",
    "tr": "Bakır Külçesi",pt:'Lingote de cobre'
  }),
  "GREENWOOD_LOG": withIndonesian({
    "en": "Greenwood Log",
    "de": "Grünholzscheit",
    "es": "Tronco de madera verde",
    "nl": "Groenhoutstam",
    "it": "Tronco di legno verde",
    "fr": "Bûche de bois vert",
    "ru": "Бревно зелёного дерева",
    "tr": "Yeşil Odun Kütüğü",pt:'Tora de madeira verde'
  }),
  "IRONWOOD_LOG": withIndonesian({
    "en": "Ironwood Log",
    "de": "Eisenholzscheit",
    "es": "Tronco de madera férrea",
    "nl": "IJzerhoutstam",
    "it": "Tronco di legnoferro",
    "fr": "Bûche de bois de fer",
    "ru": "Бревно железного дерева",
    "tr": "Demirağaç Kütüğü",pt:'Tora de pau-ferro'
  }),
  "MEADOW_PERCH": withIndonesian({
    "en": "Meadow Perch",
    "de": "Wiesenbarsch",
    "es": "Perca de pradera",
    "nl": "Weidebaars",
    "it": "Persico di prato",
    "fr": "Perche des prés",
    "ru": "Луговой окунь",
    "tr": "Çayır Levreği",pt:'Perca do prado'
  }),
  "ROOTSTREAM_TROUT": withIndonesian({
    "en": "Rootstream Trout",
    "de": "Wurzelbachforelle",
    "es": "Trucha del arroyo de raíces",
    "nl": "Wortelbeekforel",
    "it": "Trota del ruscello radicato",
    "fr": "Truite du ruisseau des racines",
    "ru": "Форель корневого ручья",
    "tr": "Kökdere Alabalığı",pt:'Truta do córrego das raízes'
  }),
  "SILVERFIN": withIndonesian({
    "en": "Silverfin",
    "de": "Silberflosse",
    "es": "Aleta plateada",
    "nl": "Zilvervin",
    "it": "Pinna argentata",
    "fr": "Nageoire argentée",
    "ru": "Серебропёрка",
    "tr": "Gümüşyüzgeç",pt:'Barbatana-prata'
  }),
  "RIVER_EEL": withIndonesian({
    "en": "River Eel",
    "de": "Flussaal",
    "es": "Anguila de río",
    "nl": "Rivieraal",
    "it": "Anguilla di fiume",
    "fr": "Anguille de rivière",
    "ru": "Речной угорь",
    "tr": "Nehir Yılan Balığı",pt:'Enguia de rio'
  }),
  "MOSS_FIBER": withIndonesian({
    "en": "Moss Fiber",
    "de": "Moosfaser",
    "es": "Fibra de musgo",
    "nl": "Mosvezel",
    "it": "Fibra di muschio",
    "fr": "Fibre de mousse",
    "ru": "Моховое волокно",
    "tr": "Yosun Lifi",pt:'Fibra de musgo'
  }),
  "WISP_DUST": withIndonesian({
    "en": "Wisp Dust",
    "de": "Irrlichtstaub",
    "es": "Polvo de fuego fatuo",
    "nl": "Dwaallichtstof",
    "it": "Polvere di fuoco fatuo",
    "fr": "Poussière de feu follet",
    "ru": "Пыль блуждающего огонька",
    "tr": "Peri Işığı Tozu",pt:'Pó de fogo-fátuo'
  }),
  "BOAR_HIDE": withIndonesian({
    "en": "Boar Hide",
    "de": "Eberhaut",
    "es": "Piel de jabalí",
    "nl": "Everzwijnhuid",
    "it": "Pelle di cinghiale",
    "fr": "Peau de sanglier",
    "ru": "Шкура кабана",
    "tr": "Yaban Domuzu Derisi",pt:'Couro de javali'
  }),
  "WOLF_PELT": withIndonesian({
    "en": "Wolf Pelt",
    "de": "Wolfspelz",
    "es": "Piel de lobo",
    "nl": "Wolfsvacht",
    "it": "Pelliccia di lupo",
    "fr": "Fourrure de loup",
    "ru": "Волчья шкура",
    "tr": "Kurt Postu",pt:'Pele de lobo'
  }),
  "IRONWOOD_FANG": withIndonesian({
    "en": "Ironwood Fang",
    "de": "Eisenholzfangzahn",
    "es": "Colmillo de Ironwood",
    "nl": "IJzerhoutslagtand",
    "it": "Zanna di Ironwood",
    "fr": "Croc d'Ironwood",
    "ru": "Клык Железного леса",
    "tr": "Demirağaç Dişi",pt:'Presa de Ironwood'
  }),
  "THORN_SAP": withIndonesian({
    "en": "Thorn Sap",
    "de": "Dornensaft",
    "es": "Savia de espina",
    "nl": "Doornsap",
    "it": "Linfa di rovo",
    "fr": "Sève d'épine",
    "ru": "Терновый сок",
    "tr": "Diken Özsuyu",pt:'Seiva de espinho'
  }),
  "TROLL_HIDE": withIndonesian({
    "en": "Troll Hide",
    "de": "Trollhaut",
    "es": "Piel de trol",
    "nl": "Trollenhuid",
    "it": "Pelle di troll",
    "fr": "Peau de troll",
    "ru": "Шкура тролля",
    "tr": "Trol Derisi",pt:'Couro de troll'
  }),
  "OATHGLASS_SHARD": withIndonesian({
    "en": "Oathglass Shard",
    "de": "Eidglassplitter",
    "es": "Fragmento de cristal jurado",
    "nl": "Eedglasscherf",
    "it": "Scheggia di vetro del giuramento",
    "fr": "Éclat de verre du serment",
    "ru": "Осколок клятвостекла",
    "tr": "Yemin Camı Parçası",pt:'Fragmento de vidrojura'
  }),
  "ECHO_TOUCHED_PELT": withIndonesian({
    "en": "Echo-Touched Pelt",
    "de": "Echoberührter Pelz",
    "es": "Piel tocada por el eco",
    "nl": "Echo-aangeraakte vacht",
    "it": "Pelliccia toccata dall'eco",
    "fr": "Fourrure marquée par l'écho",
    "ru": "Шкура, тронутая эхом",
    "tr": "Yankı Dokunmuş Post",pt:'Pele tocada pelo Eco'
  }),
  "TORN_OATHCLOTH": withIndonesian({
    "en": "Torn Oathcloth",
    "de": "Zerrissenes Eidtuch",
    "es": "Tela de juramento rasgada",
    "nl": "Gescheurd eeddoek",
    "it": "Tessuto del giuramento lacerato",
    "fr": "Étoffe du serment déchirée",
    "ru": "Разорванная ткань клятвы",
    "tr": "Yırtık Yemin Kumaşı",pt:'Pano de juramento rasgado'
  }),
  "LANTERNSTEEL_SHARD": withIndonesian({
    "en": "Lanternsteel Shard",
    "de": "Laternenstahlsplitter",
    "es": "Fragmento de acero de farol",
    "nl": "Lantaarnstaalscherf",
    "it": "Scheggia di acciaio-lanterna",
    "fr": "Éclat d'acier-lanterne",
    "ru": "Осколок фонарной стали",
    "tr": "Fener Çeliği Parçası",pt:'Fragmento de aço-lanterna'
  }),
  "FALLEN_KNIGHT_SIGIL": withIndonesian({
    "en": "Fallen Knight Sigil",
    "de": "Siegel des Gefallenen Ritters",
    "es": "Sello del Caballero Caído",
    "nl": "Zegel van de Gevallen Ridder",
    "it": "Sigillo del Cavaliere Caduto",
    "fr": "Sceau du Chevalier Déchu",
    "ru": "Печать Падшего рыцаря",
    "tr": "Düşmüş Şövalye Mührü",pt:'Sigilo do Cavaleiro Caído'
  })
} as const satisfies Record<string,Record<Language,string>>;

/** Consolidated presentation registry; the original 41-row export is retained for compatibility. */
export const seasonalItemNames={FROSTFALL_CHRISTMAS_LIGHTS_2026:withIndonesian({en:'Christmas Lights',de:'Weihnachtslichter',es:'Luces navideñas',nl:'Kerstverlichting',it:'Luci di Natale',fr:'Guirlandes lumineuses de Noël',ru:'Рождественские огни',tr:'Noel Işıkları',pt:'Luzes de Natal'})} as const satisfies Record<string,Record<Language,string>>;
export const allItemNames={...starterItemNames,...expandedItemNamesA,...expandedItemNamesB,...alchemyItemNames,...equipmentV2MaterialNames,...seasonalItemNames} as const;

/** The item a tool or equipment blueprint teaches, by its authored "<item> Blueprint" name. */
const blueprintItemIds=new Map(ITEMS.filter(item=>item.name.endsWith(' Blueprint')).flatMap(item=>{
 const taught=ITEMS.find(row=>row.name+' Blueprint'===item.name);
 return taught?[[item.id,taught.id] as const]:[];
}));
export function localizedItemName(language:Language,itemId:string):string{
 // A reward from a newer server may not yet exist in this client's catalog.
 // Presentation falls back to the raw ID; gameplay operations still validate it.
 let item:ReturnType<typeof itemDef>;
 try{item=itemDef(itemId)}catch{return itemId.replace(/_/g,' ');}
 const row=Object.prototype.hasOwnProperty.call(allItemNames,itemId)?allItemNames[itemId as keyof typeof allItemNames]:undefined;
 if(language==='en')return item.name;
 const known=language==='id'?idText(item.name):row&&row.en===item.name?row[language]:language==='de'?germanCoverageText(item.name):undefined;
 if(known!==undefined&&known!==item.name)return known;
 // A name with a row of its own keeps it; every other gear name is put together from its theme and item type.
 const gear=item.type==='gear'?gapRow(language,item.name)??gearName(language,item.name):undefined;
 if(gear!==undefined)return gear;
 const taught=blueprintItemIds.get(itemId),blueprint=taught?gapText(language,'{name} Blueprint'):undefined;
 return taught&&blueprint?blueprint.replace('{name}',localizedItemName(language,taught)):gapText(language,item.name)??item.name;
}
