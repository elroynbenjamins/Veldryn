import {packRow,packText} from './keyed-pack';
import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';

/** Names the World Boss server sends in English: Sigil Shop items, their bonuses and chest equipment.
 * Columns DE/ES/NL/IT/FR/RU/TR/ID/PT; English is the key and Chinese comes from its pack. Boss and player names stay as they are.
 * Anything not listed here is shown as the server sent it. */
export const worldBossShopNameRows:Readonly<Record<string,readonly string[]>>={
 "Rooted":["Verwurzelt","Enraizado","Geworteld","Radicato","Enraciné","Укоренён","Köklenmiş","Berakar","Enraizado"],
 "Living Roots Border":["Rahmen der lebenden Wurzeln","Marco de raíces vivas","Rand van levende wortels","Cornice di radici vive","Bordure de racines vivantes","Рамка живых корней","Canlı Kökler Çerçevesi","Bingkai Akar Hidup","Borda de Raízes Vivas"],
 "Heartwood Sanctuary":["Kernholz-Heiligtum","Santuario del duramen","Kernhout-heiligdom","Santuario del durame","Sanctuaire du bois de cœur","Святилище сердцевины","Özodun Tapınağı","Suaka Kayu Inti","Santuário do Cerne"],
 "Heartwood Sprout":["Kernholz-Spross","Brote del duramen","Kernhoutspruit","Germoglio del durame","Pousse du bois de cœur","Росток сердцевины","Özodun Filizi","Tunas Kayu Inti","Broto do Cerne"],
 "Sunforged Flex":["Sonnenpose","Pose forjada al sol","Zonnegesmede pose","Posa forgiata dal sole","Pose forgée au soleil","Солнечная стойка","Güneş Dövmesi Poz","Pose Tempaan Matahari","Pose Forjada ao Sol"],
 "Bronze and Ember Border":["Rahmen aus Bronze und Glut","Marco de bronce y ascuas","Rand van brons en sintels","Cornice di bronzo e braci","Bordure de bronze et de braises","Рамка бронзы и углей","Bronz ve Kor Çerçevesi","Bingkai Perunggu dan Bara","Borda de Bronze e Brasas"],
 "Scorched Dominion":["Versengtes Reich","Dominio abrasado","Verschroeid domein","Dominio riarso","Domaine calciné","Выжженные владения","Kavrulmuş Hükümdarlık","Wilayah Hangus","Domínio Calcinado"],
 "Sunscale Hatchling":["Sonnen-Schlüpfling","Cría de escamas solares","Zonneschub-jong","Cucciolo squamasole","Bébé écaille-soleil","Солнечный детёныш","Güneşpul Yavrusu","Bayi Sisik Surya","Filhote Escama-do-Sol"],
 "Frozen Tears":["Gefrorene Tränen","Lágrimas heladas","Bevroren tranen","Lacrime gelate","Larmes gelées","Замёрзшие слёзы","Donmuş Gözyaşları","Air Mata Beku","Lágrimas Congeladas"],
 "Ice Rune Border":["Eisrunen-Rahmen","Marco de runas de hielo","Rand van ijsrunen","Cornice di rune di ghiaccio","Bordure de runes de glace","Рамка ледяных рун","Buz Rünü Çerçevesi","Bingkai Rune Es","Borda de Runas de Gelo"],
 "Frozen Citadel":["Gefrorene Zitadelle","Ciudadela helada","Bevroren citadel","Cittadella ghiacciata","Citadelle gelée","Ледяная цитадель","Donmuş Hisar","Benteng Beku","Cidadela Congelada"],
 "Rimebound Wisp":["Reif-Irrlicht","Fuego fatuo de escarcha","Rijpgebonden dwaallicht","Fuoco fatuo di brina","Feu follet de givre","Инеевый огонёк","Kırağı Ruh Işığı","Arwah Embun Beku","Fogo-Fátuo de Geada"],
 "Basic Supply Crate":["Einfache Vorratskiste","Caja de suministros básica","Basisvoorraadkist","Cassa di rifornimenti base","Caisse de ravitaillement de base","Простой ящик припасов","Temel İkmal Sandığı","Peti Persediaan Dasar","Caixa de Suprimentos Básica"],
 "Advanced Resource Crate":["Erweiterte Ressourcenkiste","Caja de recursos avanzada","Geavanceerde grondstoffenkist","Cassa di risorse avanzata","Caisse de ressources avancée","Улучшенный ящик ресурсов","Gelişmiş Kaynak Sandığı","Peti Sumber Daya Lanjutan","Caixa de Recursos Avançada"],
 "Companion Essence Cache":["Gefährtenessenz-Vorrat","Reserva de esencia de compañero","Voorraad metgezel-essentie","Scorta di essenza del compagno","Réserve d'essence de compagnon","Запас эссенции спутника","Yoldaş Özü Zulası","Simpanan Esensi Companion","Reserva de Essência de Companheiro"],
 "Companion Essence":["Gefährtenessenz","Esencia de compañero","Metgezelessentie","Essenza del compagno","Essence de compagnon","Эссенция спутника","Yoldaş Özü","Esensi Rekan","Essência de companheiro"],
 "Gold":["Gold","Oro","Goud","Oro","Or","Золото","Altın","Gold","Ouro"],
 "Bondstone":["Bindungsstein","Piedra de vínculo","Bandsteen","Pietra del legame","Pierre de lien","Камень связи","Bağ Taşı","Bondstone","Pedra de vínculo"],
};
/** The stat part of a bonus such as "+2% Herbalism Speed"; the number is kept as sent. */
export const worldBossBonusStatRows:Readonly<Record<string,readonly string[]>>={
 "Herbalism Speed":["Kräutertempo","velocidad de herboristería","kruidenkundesnelheid","velocità di erboristeria","vitesse d'herboristerie","скорость травничества","bitki toplama hızı","Kecepatan Herbalism","velocidade de herbalismo"],
 "Gathering Yield":["Sammelertrag","rendimiento de recolección","verzamelopbrengst","resa di raccolta","rendement de récolte","добыча при сборе","toplama verimi","Hasil Gathering","rendimento de coleta"],
 "Maximum HP":["maximale LP","vida máxima","maximale HP","salute massima","PV maximum","максимальное здоровье","azami can","HP maksimum","HP máximo"],
 "Crafting Speed":["Herstellungstempo","velocidad de fabricación","maaksnelheid","velocità di creazione","vitesse d'artisanat","скорость ремесла","zanaat hızı","Kecepatan Crafting","velocidade de criação"],
 "combat Gold":["Kampfgold","oro de combate","gevechtsgoud","oro da combattimento","or de combat","золото в бою","savaş altını","Gold pertempuran","ouro de combate"],
 "Attack":["Angriff","ataque","aanval","attacco","attaque","атака","saldırı","Serangan","ataque"],
 "Defense":["Verteidigung","defensa","verdediging","difesa","défense","защита","savunma","Pertahanan","defesa"],
 "Fishing Speed":["Angeltempo","velocidad de pesca","vissnelheid","velocità di pesca","vitesse de pêche","скорость рыбалки","balıkçılık hızı","Kecepatan memancing","velocidade de pesca"],
 "Action Speed":["Aktionstempo","velocidad de acción","actiesnelheid","velocità d'azione","vitesse d'action","скорость действий","eylem hızı","Kecepatan aksi","velocidade de ação"],
};
/** Chest equipment is "<set> <slot>" in English. Other languages say "<slot> of the <owner>",
 * which avoids gendered adjectives; Turkish puts the owner first. */
const GEAR_OWNER:Readonly<Record<string,readonly string[]>>={
 WB64_ROOTBOUND_HARVESTER:["des Ernters","del cosechador","van de oogster","del mietitore","du moissonneur","жнеца","Hasatçı","Pemanen","do Ceifador"],
 WB64_SUNFORGED_PROSPECTOR:["des Schürfers","del prospector","van de prospector","del cercatore","du prospecteur","старателя","Maden Arayıcı","Pendulang","do Garimpeiro"],
 WB64_RIMEBOUND_ANGLER:["des Anglers","del pescador","van de visser","del pescatore","du pêcheur","рыболова","Balıkçı","Pemancing","do Pescador"],
};
const GEAR_SLOT:Readonly<Record<string,readonly string[]>>={
 HELMET:["Krone","Corona","Kroon","Corona","Couronne","Корона","Tacı","Mahkota","Coroa"],
 CHEST:["Weste","Chaleco","Vest","Gilet","Veste","Жилет","Yeleği","Rompi","Colete"],
 GLOVES:["Griffe","Guantes","Handschoenen","Guanti","Gants","Перчатки","Eldivenleri","Sarung Tangan","Luvas"],
 LEGS:["Beinschützer","Grebas","Beenplaten","Gambali","Jambières","Поножи","Dizlikleri","Pelindung Kaki","Grevas"],
 BOOTS:["Pfadstiefel","Botas de sendero","Padlaarzen","Stivali da sentiero","Bottes de piste","Походные сапоги","Yol Çizmeleri","Sepatu Jejak","Botas de Trilha"],
 WEAPON:["Werkzeug","Herramienta","Werktuig","Attrezzo","Outil","Орудие","Aleti","Perkakas","Ferramenta"],
 OFFHAND:["Fokus","Foco","Focus","Focus","Focus","Фокус","Odağı","Fokus","Foco"],
 CAPE:["Mantel","Manto","Mantel","Mantello","Mante","Мантия","Pelerini","Mantel","Manto"],
 AMULET:["Talisman","Amuleto","Amulet","Amuleto","Charme","Амулет","Tılsımı","Jimat","Amuleto"],
 RING:["Ring","Anillo","Ring","Anello","Anneau","Кольцо","Yüzüğü","Cincin","Anel"],
};
const column=(language:Language)=>SUPPORTED_LANGUAGES.indexOf(language)-1;

export function worldBossShopName(language:Language,name:string):string{
 if(language==='zh')return packText(language,name);
 const index=column(language);return index>=0&&worldBossShopNameRows[name]?.[index]||name;
}
export function worldBossBonusText(language:Language,text:string):string{
 const index=column(language),match=/^(\+\d+(?:[.,]\d+)?)% (.+)$/.exec(text);
 if(language==='zh'){const stat=match?packRow(language,match[2]):undefined;return match&&stat?stat+match[1]+'%':text;}
 if(index<0||!match||!worldBossBonusStatRows[match[2]]?.[index])return text;
 return match[1]+(language==='de'||language==='fr'||language==='ru'||language==='es'?' % ':'% ')+worldBossBonusStatRows[match[2]][index];
}
/** `fallback` is the English name, under which the Chinese pack has a row for every piece. */
export function worldBossGearName(language:Language,itemId:string,fallback:string):string{
 if(language==='zh')return packText(language,fallback);
 const index=column(language),cut=itemId.lastIndexOf('_');
 const owner=GEAR_OWNER[itemId.slice(0,cut)]?.[index],slot=GEAR_SLOT[itemId.slice(cut+1)]?.[index];
 if(index<0||!owner||!slot)return fallback;
 return language==='tr'?owner+' '+slot:slot+' '+owner;
}
export const WORLD_BOSS_GEAR_NAME_PARTS={owners:GEAR_OWNER,slots:GEAR_SLOT};
