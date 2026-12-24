import {idText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';
import {interpolateTranslation,type TranslationParams} from './translator';

/** World Boss fight-screen copy. Columns DE/ES/NL/IT/FR/RU/TR; English is the key.
 * Boss and region names are proper nouns and are not translated here. */
export const worldBossBattleRows={
 "WORLD HP":["WELT-LP","VIDA MUNDIAL","WERELD-HP","SALUTE MONDIALE","PV MONDIAUX","ЗДОРОВЬЕ МИРА","DÜNYA CANI"],
 "YOUR PARTY":["DEINE GRUPPE","TU GRUPO","JOUW GROEP","IL TUO GRUPPO","VOTRE GROUPE","ВАШ ОТРЯД","GRUBUN"],
 "Armored":["Gepanzert","Acorazado","Gepantserd","Corazzato","Cuirassé","В броне","Zırhlı"],
 "Exposed":["Entblößt","Expuesto","Blootgesteld","Esposto","Exposé","Уязвим","Savunmasız"],
 "Enraged":["Rasend","Enfurecido","Woedend","Infuriato","Enragé","В ярости","Öfkeli"],
 "Tonic active":["Tonikum aktiv","Tónico activo","Tonicum actief","Tonico attivo","Tonique actif","Тоник действует","Tonik etkin"],
 "Incoming: {ability}":["Gleich: {ability}","Se acerca: {ability}","Komt eraan: {ability}","In arrivo: {ability}","Imminent : {ability}","Готовится: {ability}","Geliyor: {ability}"],
 "Guarded!":["Abgeschirmt!","¡Protegido!","Afgeschermd!","Protetto!","Protégé !","Прикрыт!","Korundu!"],
 "Cleansed!":["Gereinigt!","¡Purificado!","Gereinigd!","Purificato!","Purifié !","Очищен!","Arındı!"],
 "Interrupted!":["Unterbrochen!","¡Interrumpido!","Onderbroken!","Interrotto!","Interrompu !","Прервано!","Kesildi!"],
 "Guard broken!":["Schutz gebrochen!","¡Guardia rota!","Verdediging gebroken!","Guardia spezzata!","Garde brisée !","Защита сломлена!","Savunma kırıldı!"],
 "Weak point exposed!":["Schwachstelle freigelegt!","¡Punto débil expuesto!","Zwakke plek blootgelegd!","Punto debole esposto!","Point faible exposé !","Слабое место открыто!","Zayıf nokta açığa çıktı!"],
 "Special cancelled":["Spezialangriff abgebrochen","Ataque especial cancelado","Speciale aanval geannuleerd","Attacco speciale annullato","Attaque spéciale annulée","Особая атака отменена","Özel saldırı iptal edildi"],
 "{name} has fallen":["{name} ist gefallen","{name} ha caído","{name} is gevallen","{name} è caduto","{name} est tombé","{name} пал","{name} düştü"],
 "World HP below {percent}%":["Welt-LP unter {percent} %","Vida mundial por debajo del {percent} %","Wereld-HP onder {percent}%","Salute mondiale sotto il {percent}%","PV mondiaux sous {percent} %","Здоровье мира ниже {percent}%","Dünya canı %{percent} altında"],
 "Final blow!":["Letzter Schlag!","¡Golpe final!","Genadeslag!","Colpo finale!","Coup de grâce !","Последний удар!","Son vuruş!"],
 "Residual Echo: no world HP damage":["Nachhall: kein Schaden an Welt-LP","Eco residual: sin daño a la vida mundial","Restecho: geen schade aan wereld-HP","Eco residuo: nessun danno alla salute mondiale","Écho résiduel : aucun dégât aux PV mondiaux","Остаточное эхо: урона здоровью мира нет","Kalıntı Yankı: dünya canına hasar yok"],
 "BATTLE RESULTS":["KAMPFERGEBNIS","RESULTADO DEL COMBATE","GEVECHTSRESULTAAT","RISULTATO DELLA BATTAGLIA","RÉSULTAT DU COMBAT","ИТОГИ БИТВЫ","SAVAŞ SONUCU"],
 "World HP credit":["Welt-LP-Gutschrift","Vida mundial acreditada","Toegekende wereld-HP","Salute mondiale accreditata","PV mondiaux crédités","Засчитано здоровья мира","Dünya canı katkısı"],
 "Party damage":["Gruppenschaden","Daño del grupo","Groepsschade","Danni del gruppo","Dégâts du groupe","Урон отряда","Grup hasarı"],
 "PARTY HONORS":["GRUPPENEHREN","HONORES DEL GRUPO","GROEPSEERBEWIJZEN","ONORI DEL GRUPPO","HONNEURS DU GROUPE","НАГРАДЫ ОТРЯДА","GRUP ONURLARI"],
 "Vanguard":["Vorhut","Vanguardia","Voorhoede","Avanguardia","Avant-garde","Авангард","Öncü"],
 "Bulwark":["Bollwerk","Baluarte","Bolwerk","Baluardo","Rempart","Оплот","Siper"],
 "Lifebinder":["Lebensbinder","Atavidas","Levensbinder","Legavita","Lieur de vie","Хранитель жизни","Can Bağlayıcı"],
 "Spellbreaker":["Bannbrecher","Rompehechizos","Spreukbreker","Spezzaincanti","Brise-sort","Разрушитель чар","Büyü Kıran"],
 "Purifier":["Läuterer","Purificador","Zuiveraar","Purificatore","Purificateur","Очиститель","Arındırıcı"],
 "Continue":["Weiter","Continuar","Doorgaan","Continua","Continuer","Продолжить","Devam"],
} as const satisfies Record<string,readonly [string,string,string,string,string,string,string]>;
export type WorldBossBattleKey=keyof typeof worldBossBattleRows;

export function worldBossBattleText(language:Language,key:WorldBossBattleKey,params:TranslationParams={}):string{
 if(language==='id')return interpolateTranslation(idText(key),params);
 if(isPackLanguage(language))return interpolateTranslation(packText(language,key),params);
 const index=SUPPORTED_LANGUAGES.indexOf(language)-1;
 const row=worldBossBattleRows[key] as readonly string[];
 return interpolateTranslation(index>=0&&row[index]?row[index]:key,params);
}

/** The bosses' own moves. English is the ID in readable form. */
const ABILITIES:Readonly<Record<string,Readonly<Record<Exclude<Language,'en'|'zh'>,string>>>>={
 ROOT_SLAM:{de:'Wurzelschlag',es:'Golpe de raíz',nl:'Wortelslag',it:'Colpo di radice',fr:'Coup de racine',ru:'Удар корнем',tr:'Kök Darbesi',id:'Hantaman Akar',pt:'Golpe de Raiz'},
 THORN_SWEEP:{de:'Dornenhieb',es:'Barrido de espinas',nl:'Doornzwaai',it:'Spazzata di spine',fr:"Balayage d'épines",ru:'Взмах шипов',tr:'Diken Savuruşu',id:'Sapuan Duri',pt:'Varredura de Espinhos'},
 SPOREBURST:{de:'Sporenausbruch',es:'Estallido de esporas',nl:'Sporenuitbarsting',it:'Esplosione di spore',fr:'Explosion de spores',ru:'Взрыв спор',tr:'Spor Patlaması',id:'Ledakan Spora',pt:'Explosão de Esporos'},
 VINES:{de:'Greifende Ranken',es:'Enredaderas prensiles',nl:'Grijpende ranken',it:'Rampicanti avvinghianti',fr:'Lianes agrippantes',ru:'Цепкие лозы',tr:'Kavrayan Sarmaşıklar',id:'Sulur Pencengkeram',pt:'Vinhas Agarradoras'},
 SPLINTERSTORM:{de:'Splittersturm',es:'Tormenta de astillas',nl:'Splinterstorm',it:'Tempesta di schegge',fr:"Tempête d'échardes",ru:'Буря щепок',tr:'Kıymık Fırtınası',id:'Badai Serpihan',pt:'Tempestade de Farpas'},
 SANDBREAKER:{de:'Sandbrecher',es:'Rompearenas',nl:'Zandbreker',it:'Spezzasabbia',fr:'Brise-sable',ru:'Крушитель песков',tr:'Kum Kıran',id:'Pemecah Pasir',pt:'Quebra-areia'},
 HEAT_HAZE:{de:'Hitzeflimmern',es:'Calima',nl:'Hittewaas',it:'Foschia rovente',fr:'Brume de chaleur',ru:'Знойное марево',tr:'Sıcak Pusu',id:'Kabut Panas',pt:'Névoa de Calor'},
 BURNING_TEMPEST:{de:'Brennender Sturm',es:'Tempestad ardiente',nl:'Brandende storm',it:'Tempesta ardente',fr:'Tempête ardente',ru:'Пылающая буря',tr:'Yakıcı Fırtına',id:'Badai Membara',pt:'Tempestade Ardente'},
 SCORCH_MARK:{de:'Brandmal',es:'Marca abrasadora',nl:'Schroeimerk',it:'Marchio rovente',fr:'Marque brûlante',ru:'Метка ожога',tr:'Kavurucu Mühür',id:'Tanda Hangus',pt:'Marca Abrasadora'},
 SOLAR_COLLAPSE:{de:'Sonnenkollaps',es:'Colapso solar',nl:'Zonne-instorting',it:'Collasso solare',fr:'Effondrement solaire',ru:'Солнечный коллапс',tr:'Güneş Çöküşü',id:'Keruntuhan Surya',pt:'Colapso Solar'},
 DESERT_FURY:{de:'Wüstenzorn',es:'Furia del desierto',nl:'Woestijnwoede',it:'Furia del deserto',fr:'Fureur du désert',ru:'Ярость пустыни',tr:'Çöl Öfkesi',id:'Amukan Gurun',pt:'Fúria do Deserto'},
 ICE_SPEAR:{de:'Eisspeer',es:'Lanza de hielo',nl:'IJsspeer',it:'Lancia di ghiaccio',fr:'Lance de glace',ru:'Ледяное копьё',tr:'Buz Mızrağı',id:'Tombak Es',pt:'Lança de Gelo'},
 SHARD_VOLLEY:{de:'Splittersalve',es:'Andanada de esquirlas',nl:'Scherfsalvo',it:'Raffica di frammenti',fr:"Volée d'éclats",ru:'Залп осколков',tr:'Buz Kırığı Yağmuru',id:'Rentetan Pecahan',pt:'Saraivada de Estilhaços'},
 FREEZING_CHAINS:{de:'Frostketten',es:'Cadenas gélidas',nl:'Vriesketens',it:'Catene gelide',fr:'Chaînes glaciales',ru:'Ледяные цепи',tr:'Dondurucu Zincirler',id:'Rantai Beku',pt:'Correntes Congelantes'},
 FROSTBITE:{de:'Erfrierung',es:'Congelación',nl:'Bevriezing',it:'Congelamento',fr:'Gelure',ru:'Обморожение',tr:'Ayaz Isırığı',id:'Radang Dingin',pt:'Congelamento'},
 WHITEOUT:{de:'Schneeblindheit',es:'Ventisca cegadora',nl:'Sneeuwblindheid',it:'Bufera accecante',fr:'Blizzard aveuglant',ru:'Белая мгла',tr:'Beyaz Körlük',id:'Badai Putih',pt:'Nevasca Cegante'},
 GLACIAL_REPRISAL:{de:'Eisige Vergeltung',es:'Represalia glacial',nl:'IJzige vergelding',it:'Rappresaglia glaciale',fr:'Représailles glaciales',ru:'Ледяное возмездие',tr:'Buzul Misillemesi',id:'Pembalasan Glasial',pt:'Represália Glacial'},
};
export const WORLD_BOSS_ABILITY_IDS_TRANSLATED:readonly string[]=Object.keys(ABILITIES);
export function worldBossAbilityName(language:Language,abilityId:string):string{
 const row=language!=='en'&&Object.prototype.hasOwnProperty.call(ABILITIES,abilityId)?ABILITIES[abilityId]:undefined;
 // "Vines" alone says too little for a move name.
 const english=abilityId==='VINES'?'Grasping Vines':abilityId.split('_').filter(Boolean).map(part=>part[0]+part.slice(1).toLowerCase()).join(' ');
 return language==='zh'?packText(language,english):row&&language!=='en'?row[language]:english;
}
