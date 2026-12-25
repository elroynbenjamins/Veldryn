import {idText} from './indonesian';
import {isPackLanguage,packText} from './keyed-pack';
import type {Language} from './languages';
import type {QuestActDef,QuestDef} from '../content/quests';
import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../core/progression';
import {chapterTwoActCopy,chapterTwoQuestCopy} from './quest-story-act-two';
import {chapterThreeActCopy,chapterThreeQuestCopy} from './quest-story-act-three';
import {withRebasedLevels} from './quest-level-copy';

/** Reviewed Chapter I source copy. IDs and exact English wording must both match.
 * Monster and region names stay untouched; unknown or revised text falls back verbatim.
 * Column order: en, de, es, nl, it, fr, ru, tr.
 */
type EightLanguages=readonly [string,string,string,string,string,string,string,string];
type StoryField='name'|'description'|'story';
const intoIronwoodLevel=rebaseLevel(10);
const languageColumn:Record<Language,number>={en:0,de:1,es:2,nl:3,it:4,fr:5,ru:6,tr:7,id:0,pt:0,zh:0};
export const chapterOneActCopy={
  1:{
  "name": [
    "Whispers in the Green",
    "Flüstern im Grünen",
    "Susurros entre el verdor",
    "Gefluister in het groen",
    "Sussurri nel verde",
    "Murmures dans la verdure",
    "Шёпот среди зелени",
    "Yeşillikte Fısıltılar"
  ],
  "subtitle": [
    "Earn a name beyond the safety of the first road.",
    "Verlasse den sicheren ersten Weg und mach dir einen Namen.",
    "Hazte un nombre más allá de la seguridad del primer camino.",
    "Maak naam buiten de veiligheid van de eerste weg.",
    "Fatti un nome oltre la sicurezza della prima strada.",
    "Faites-vous un nom au-delà de la sécurité de la première route.",
    "Заслужите себе имя за пределами безопасной первой дороги.",
    "İlk yolun güvenliğini geride bırakıp kendine bir isim yap."
  ]
}
} as const satisfies Partial<Record<QuestActDef['act'],Record<'name'|'subtitle',EightLanguages>>>;
const authoredChapterOneQuestCopy={
  "QST_001": {
    "name": [
      "A Name in the Ledger",
      "Ein Name im Register",
      "Un nombre en el registro",
      "Een naam in het register",
      "Un nome nel registro",
      "Un nom dans le registre",
      "Имя в реестре",
      "Defterde Bir İsim"
    ],
    "description": [
      "Defeat 5 Moss Rats.",
      "Besiege 5 Moosratten.",
      "Derrota a 5 ratas de musgo.",
      "Versla 5 mosratten.",
      "Sconfiggi 5 ratti del muschio.",
      "Vainquez 5 rats des mousses.",
      "Победите 5 моховых крыс.",
      "5 Yosun Faresi yen."
    ],
    "story": [
      "The local ledger has more missing names than living ones. A simple rat cull is hardly heroic, but it is the first chance to prove you can return from the road.",
      "Im örtlichen Register stehen mehr Vermisste als Lebende. Eine Handvoll Ratten zu erlegen ist kaum eine Heldentat, doch hier kannst du erstmals beweisen, dass du lebend von deinen Wegen zurückkehrst.",
      "En el registro local figuran más desaparecidos que vivos. Eliminar unas cuantas ratas no tiene nada de heroico, pero es tu primera oportunidad de demostrar que puedes regresar del camino con vida.",
      "In het plaatselijke register staan meer vermisten dan levenden. Een paar ratten uitroeien is niet bepaald heldhaftig, maar het is je eerste kans om te bewijzen dat je van de weg kunt terugkeren.",
      "Nel registro locale ci sono più nomi di dispersi che di vivi. Eliminare qualche ratto non è certo eroico, ma è la prima occasione per dimostrare che sai tornare dalla strada.",
      "Le registre local compte plus de disparus que de vivants. Éliminer quelques rats n'a rien d'héroïque, mais c'est une première occasion de prouver que vous pouvez revenir de la route.",
      "В местной книге пропавших имён больше, чем живых людей. Истребление крыс — не подвиг, но это первый шанс доказать, что вы способны вернуться с дороги.",
      "Yerel kayıt defterinde yaşayanlardan çok kayıpların adı var. Birkaç fareyi temizlemek kahramanlık sayılmaz ama yoldan sağ dönüp dönemeyeceğini kanıtlamak için ilk fırsatın."
    ]
  },
  "QST_002": {
    "name": [
      "First Blood, First Skill",
      "Erstes Blut, erste Fertigkeit",
      "Primera sangre, primera habilidad",
      "Eerste bloed, eerste vaardigheid",
      "Primo sangue, prima abilità",
      "Premier sang, première compétence",
      "Первая кровь, первый навык",
      "İlk Kan, İlk Beceri"
    ],
    "description": [
      "Complete 3 gathering actions in any gathering skill.",
      "Schließe 3 Sammelaktionen in einer beliebigen Sammelfertigkeit ab.",
      "Completa 3 acciones de recolección en cualquier habilidad de recolección.",
      "Voltooi 3 verzamelacties in een willekeurige verzamelvaardigheid.",
      "Completa 3 azioni di raccolta in una qualsiasi abilità di raccolta.",
      "Terminez 3 actions de récolte dans n’importe quelle compétence de récolte.",
      "Выполните 3 действия сбора в любом навыке сбора.",
      "Herhangi bir toplama becerisinde 3 toplama eylemi tamamla."
    ],
    "story": [
      "Steel alone will not carry you through Asterfall. The camp quartermaster sends you to learn the land, gather what it gives, and stop depending on supplies brought from safer places.",
      "Stahl allein wird dich nicht durch Asterfall tragen. Der Quartiermeister des Lagers schickt dich hinaus: Lerne das Land kennen, sammle seine Rohstoffe und mach dich unabhängig von Vorräten aus sichereren Gegenden.",
      "El acero no bastará para recorrer Asterfall. El intendente del campamento te envía a conocer estas tierras, aprovechar sus recursos y dejar de depender de los víveres que llegan de lugares más seguros.",
      "Met alleen staal kom je niet door Asterfall. De kwartiermeester stuurt je eropuit om het land te leren kennen, grondstoffen te verzamelen en niet langer te vertrouwen op voorraden uit veiligere gebieden.",
      "Il solo acciaio non ti basterà per attraversare Asterfall. Il quartiermastro ti manda a conoscere la terra, raccoglierne le risorse e smettere di dipendere dai rifornimenti delle zone più sicure.",
      "L'acier seul ne suffira pas à traverser Asterfall. L'intendant du camp vous envoie découvrir la région, récolter ses ressources et ne plus dépendre des provisions venues de lieux plus sûrs.",
      "Одной стали не хватит, чтобы пройти через Asterfall. Интендант лагеря велит изучить эти земли, собирать их дары и перестать зависеть от припасов из безопасных мест.",
      "Asterfall boyunca yalnızca çeliğe güvenemezsin. Kampın levazım subayı toprağı tanımanı, sunduğu kaynakları toplamanı ve güvenli bölgelerden gelen erzaklara bağımlı olmamanı istiyor."
    ]
  },
  "QST_003": {
    "name": [
      "A Hound's Trail",
      "Die Spur des Jagdhundes",
      "El rastro del sabueso",
      "Het spoor van de jachthond",
      "La pista del segugio",
      "La piste du chien de chasse",
      "След гончей",
      "Av Köpeğinin İzi"
    ],
    "description": [
      "Travel to Ironwood Forest, then trace its paths to discover the Ironwood Wolf encounter.",
      "Reise nach Ironwood Forest und erkunde die Pfade, um die Begegnung mit dem Eisenholzwolf freizuschalten.",
      "Viaja a Ironwood Forest y sigue sus senderos para descubrir el encuentro con el lobo férreo.",
      "Reis naar Ironwood Forest en verken de paden om het gevecht met de ijzerhoutwolf te ontdekken.",
      "Raggiungi Ironwood Forest e segui i sentieri per scoprire lo scontro con il lupo di Ironwood.",
      "Voyagez jusqu'à Ironwood Forest, puis explorez ses sentiers pour découvrir la rencontre avec le loup d’Ironwood.",
      "Отправьтесь в Ironwood Forest и исследуйте тропы, чтобы найти встречу с волком Ironwood.",
      "Ironwood Forest bölgesine git, ardından Demirağaç Kurdu karşılaşmasını keşfetmek için patikaları araştır."
    ],
    "story": [
      "The wardens have found wolf tracks along the Ironwood verge, but no reliable path to the pack. Travel to the forest first, then trace its old trails to reveal where the wolves are hunting and open the road for future expeditions.",
      "Die Waldhüter fanden Wolfsspuren am Rand von Ironwood, aber keinen sicheren Weg zum Rudel. Reise zuerst in den Wald, erkunde seine alten Pfade und finde heraus, wo die Wölfe jagen. So öffnest du den Weg für spätere Expeditionen.",
      "Los guardianes han encontrado huellas de lobo en los lindes de Ironwood, pero ninguna ruta fiable hasta la manada. Viaja primero al bosque y recorre sus antiguos senderos para descubrir dónde cazan los lobos y abrir el camino a futuras expediciones.",
      "De wachters vonden wolvensporen aan de rand van Ironwood, maar geen betrouwbare route naar de roedel. Reis eerst naar het bos en verken de oude paden om het jachtgebied te vinden en de weg voor toekomstige expedities vrij te maken.",
      "I guardiani hanno trovato tracce di lupi ai margini di Ironwood, ma nessun sentiero sicuro verso il branco. Raggiungi la foresta e segui gli antichi percorsi per trovare la zona di caccia e aprire la strada alle future spedizioni.",
      "Les gardiens ont repéré des traces de loups à la lisière d'Ironwood, mais aucune piste fiable vers la meute. Gagnez la forêt, puis suivez ses anciens sentiers pour découvrir où chassent les loups et ouvrir la voie aux prochaines expéditions.",
      "Стражи нашли волчьи следы на окраине Ironwood, но надёжного пути к стае нет. Сначала отправьтесь в лес, затем исследуйте старые тропы, найдите охотничьи угодья волков и откройте дорогу будущим экспедициям.",
      "Muhafızlar Ironwood kıyısında kurt izleri buldu ama sürüye giden güvenli bir yol yok. Önce ormana git, sonra eski patikaları izleyerek kurtların avlandığı yeri bul ve gelecek seferler için yolu aç."
    ]
  },
  "QST_004": {
    "name": [
      "Tools of the Trade",
      "Handwerkszeug",
      "Herramientas del oficio",
      "Gereedschap van het vak",
      "Gli attrezzi del mestiere",
      "Les outils du métier",
      "Инструменты ремесла",
      "Mesleğin Araçları"
    ],
    "description": [
      "Equip at least 2 pieces of gear.",
      "Lege mindestens 2 Ausrüstungsstücke an.",
      "Equipa al menos 2 piezas de equipo.",
      "Rust minstens 2 uitrustingsstukken uit.",
      "Equipaggia almeno 2 pezzi di equipaggiamento.",
      "Équipez au moins 2 pièces d'équipement.",
      "Наденьте минимум 2 предмета снаряжения.",
      "En az 2 ekipman parçası kuşan."
    ],
    "story": [
      "The smith laughs at the state of your equipment and refuses to call luck a fighting style. If you intend to push deeper, you will need a kit built for more than field vermin.",
      "Der Schmied lacht über deine Ausrüstung. Glück lässt er nicht als Kampfstil gelten. Wenn du tiefer vordringen willst, brauchst du Ausrüstung, die nicht nur gegen ein paar Feldschädlinge taugt.",
      "El herrero se burla del estado de tu equipo: la suerte, dice, no es un estilo de combate. Si pretendes adentrarte más, necesitarás equipo capaz de hacer frente a algo más que las alimañas del campo.",
      "De smid lacht om de staat van je uitrusting en weigert geluk een vechtstijl te noemen. Als je verder wilt trekken, heb je spullen nodig die tegen meer bestand zijn dan ongedierte op het veld.",
      "Il fabbro ride delle condizioni del tuo equipaggiamento e si rifiuta di chiamare la fortuna uno stile di combattimento. Per spingerti oltre, ti servirà qualcosa di più adatto ai parassiti dei campi.",
      "Le forgeron rit de l'état de votre équipement et refuse de considérer la chance comme une technique de combat. Pour aller plus loin, il vous faudra du matériel capable d'affronter autre chose que les nuisibles des champs.",
      "Кузнец смеётся над вашим снаряжением и отказывается считать удачу боевым стилем. Чтобы продвинуться дальше, понадобится экипировка, пригодная для сражений не только с полевыми вредителями.",
      "Demirci ekipmanının hâline gülüyor ve şansın bir dövüş tarzı sayılamayacağını söylüyor. Daha derine ilerlemek istiyorsan tarla haşerelerinden fazlasına dayanabilecek donanıma ihtiyacın var."
    ]
  },
  "QST_005": {
    "name": [
      "Into Ironwood",
      "Nach Ironwood",
      "Hacia Ironwood",
      "Ironwood in",
      "Verso Ironwood",
      "En route vers Ironwood",
      "В глубь Ironwood",
      "Ironwood'a Doğru"
    ],
    "description": [
      `Reach character level ${intoIronwoodLevel}.`,
      `Erreiche Charakterstufe ${intoIronwoodLevel}.`,
      `Alcanza el nivel de personaje ${intoIronwoodLevel}.`,
      `Bereik personageniveau ${intoIronwoodLevel}.`,
      `Raggiungi il livello personaggio ${intoIronwoodLevel}.`,
      `Atteignez le niveau de personnage ${intoIronwoodLevel}.`,
      `Достигните уровня персонажа ${intoIronwoodLevel}.`,
      `${intoIronwoodLevel}. karakter seviyesine ulaş.`
    ],
    "story": [
      "Rumours from the forest no longer sound like frightened farmers exaggerating. Something beneath the roots is stirring, and the wardens will only open the deeper paths to adventurers who have survived long enough to matter.",
      "Die Gerüchte aus dem Wald klingen nicht länger nach bloßen Übertreibungen verängstigter Bauern. Unter den Wurzeln regt sich etwas. Die Waldhüter öffnen die tieferen Pfade nur Abenteurern, die sich bereits im Kampf bewährt haben.",
      "Los rumores del bosque ya no parecen simples exageraciones de campesinos asustados. Algo se agita bajo las raíces, y los guardianes solo abrirán los senderos más recónditos a los aventureros que hayan sobrevivido lo suficiente para demostrar su valía.",
      "De geruchten uit het bos klinken niet langer als overdrijvingen van bange boeren. Onder de wortels ontwaakt iets, en de wachters openen de diepere paden alleen voor avonturiers die lang genoeg hebben overleefd.",
      "Le voci sulla foresta non sembrano più esagerazioni di contadini spaventati. Qualcosa si muove sotto le radici e i guardiani apriranno i sentieri più profondi solo agli avventurieri abbastanza esperti da sopravvivere.",
      "Les rumeurs venues de la forêt ne ressemblent plus aux exagérations de paysans effrayés. Quelque chose remue sous les racines, et les gardiens n'ouvriront les sentiers profonds qu'aux aventuriers ayant fait leurs preuves.",
      "Лесные слухи больше не похожи на выдумки перепуганных крестьян. Под корнями что-то пробуждается, и стражи откроют глубинные тропы лишь тем искателям приключений, кто сумел выжить достаточно долго.",
      "Ormandan gelen söylentiler artık korkmuş çiftçilerin abartıları gibi gelmiyor. Köklerin altında bir şey kıpırdanıyor; muhafızlar derin patikaları yalnızca hayatta kalmayı başarmış maceracılara açacak."
    ]
  }
} as const satisfies Record<string,Record<StoryField,EightLanguages>>;
export const chapterOneQuestCopy=withRebasedLevels(authoredChapterOneQuestCopy);

const localizedActCopy={1:chapterOneActCopy[1],2:chapterTwoActCopy[2],3:chapterThreeActCopy[3]} as const;
const localizedQuestCopy:Record<string,Record<StoryField,EightLanguages>>={...chapterOneQuestCopy,...chapterTwoQuestCopy,...chapterThreeQuestCopy};

export function localizedQuestActText(language:Language,act:QuestActDef,field:'name'|'subtitle'):string{
  if(language==='id')return idText(act[field]);
  if(!Object.prototype.hasOwnProperty.call(localizedActCopy,act.act))return act[field];
  const row=localizedActCopy[act.act as keyof typeof localizedActCopy][field];
  return row[0]===act[field]?(isPackLanguage(language)?packText(language,row[0]):row[languageColumn[language]]):act[field];
}
const firstScoutCopy:Partial<Record<StoryField,EightLanguages>>={
 description:["Send a companion to Greenfields and collect their first exploration report.","Schicke einen Gefährten nach Greenfields und hole seinen ersten Erkundungsbericht ab.","Envía un compañero a Greenfields y recoge su primer informe de exploración.","Stuur een metgezel naar Greenfields en haal het eerste verkenningsrapport op.","Invia un compagno a Greenfields e ritira il suo primo rapporto di esplorazione.","Envoyez un compagnon à Greenfields et récupérez son premier rapport d'exploration.","Отправьте спутника в Greenfields и заберите его первый отчёт о разведке.","Bir yoldaşı Greenfields'e gönder ve ilk keşif raporunu al."],
 story:["An idle companion can discover new routes and encounters while you hunt, gather or craft. Collect the first report to complete this quest. Silverbrook and Ironwood are later discoveries, with separate access requirements.","Ein freier Gefährte kann neue Routen und Begegnungen entdecken, während du jagst, sammelst oder herstellst. Hole den ersten Bericht ab, um diese Aufgabe abzuschließen. Silverbrook und Ironwood sind spätere Entdeckungen mit eigenen Zugangsvoraussetzungen.","Un compañero libre puede descubrir rutas y encuentros mientras cazas, recolectas o fabricas. Recoge el primer informe para completar la misión. Silverbrook e Ironwood tienen sus propios requisitos de acceso.","Een beschikbare metgezel kan nieuwe routes en ontmoetingen ontdekken terwijl je jaagt, verzamelt of voorwerpen maakt. Haal het eerste rapport op om deze missie te voltooien. Silverbrook en Ironwood ontdek je later; ze hebben eigen toegangsvereisten.","Un compagno libero può scoprire percorsi e incontri mentre cacci, raccogli o crei oggetti. Ritira il primo rapporto per completare la missione. Silverbrook e Ironwood hanno requisiti di accesso separati.","Un compagnon disponible peut découvrir des routes et des rencontres pendant que vous chassez, récoltez ou fabriquez. Récupérez le premier rapport pour terminer cette quête. Silverbrook et Ironwood seront découverts plus tard, avec leurs propres conditions d'accès.","Свободный спутник может открывать новые маршруты и встречи, пока вы охотитесь, собираете ресурсы или создаёте предметы. Заберите первый отчёт, чтобы завершить задание. Silverbrook и Ironwood имеют отдельные требования доступа.","Boştaki bir yoldaş sen avlanırken, kaynak toplarken veya eşya üretirken yeni rotalar ve karşılaşmalar keşfedebilir. Görevi bitirmek için ilk raporu al. Silverbrook ve Ironwood daha sonra kendi erişim koşullarıyla açılır."],
};
export function localizedQuestStoryText(language:Language,quest:Pick<QuestDef,'id'|StoryField>,field:StoryField):string{
  if(language==='id')return idText(quest[field]);
  if(!Object.prototype.hasOwnProperty.call(localizedQuestCopy,quest.id))return quest[field];
  const variant=quest.id==='QST_003'?firstScoutCopy[field]:undefined;
  if(variant?.[0]===quest[field])return isPackLanguage(language)?packText(language,variant[0]):variant[languageColumn[language]];
  const row=localizedQuestCopy[quest.id][field];
  return row[0]===quest[field]?(isPackLanguage(language)?packText(language,row[0]):row[languageColumn[language]]):quest[field];
}
/** Search both the existing English catalog and reviewed localized chapter prose.
 * Never translate names passed to the search or change Journal status filtering.
 */
export function questMatchesLocalizedSearch(language:Language,quest:QuestDef,query:string):boolean{
  const term=query.trim().toLocaleLowerCase(language);
  if(!term)return true;
  return [
    quest.name,quest.description,quest.location,quest.story,
    localizedQuestStoryText(language,quest,'name'),
    localizedQuestStoryText(language,quest,'description'),
    localizedQuestStoryText(language,quest,'story'),
  ].some(value=>value.toLocaleLowerCase(language).includes(term));
}
