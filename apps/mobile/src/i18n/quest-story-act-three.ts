import type {QuestActDef} from '../content/quests';
import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from '../core/progression';
import {withRebasedLevels} from './quest-level-copy';

/** Act III authored copy. English + DE/ES/NL/IT/FR/RU/TR; keep monster names, quest IDs, counts and rewards authoritative. */
type EightLanguages=readonly [string,string,string,string,string,string,string,string];
type StoryField='name'|'description'|'story';
const guildQuestLevel=rebaseLevel(20);
const beyondTheGreenLevel=rebaseLevel(25);
export const chapterThreeActCopy={
  "3": {
    "name": [
      "The Broken Oath",
      "Der gebrochene Eid",
      "El juramento roto",
      "De gebroken eed",
      "Il giuramento infranto",
      "Le serment brisé",
      "Нарушенная клятва",
      "Bozulan Yemin"
    ],
    "subtitle": [
      "Walk the King’s Road and confront what Asterfall buried.",
      "Folge der King’s Road und stelle dich dem, was Asterfall begraben hat.",
      "Recorre King's Road y enfréntate a lo que Asterfall enterró.",
      "Volg King's Road en confronteer wat Asterfall heeft begraven.",
      "Percorri King's Road e affronta ciò che Asterfall ha sepolto.",
      "Parcourez King's Road et affrontez ce qu'Asterfall a enfoui.",
      "Пройди по King's Road и столкнись с тем, что похоронил Asterfall.",
      "King's Road boyunca ilerle ve Asterfall'ın gömdüğü şeyle yüzleş."
    ]
  }
} as const satisfies Partial<Record<QuestActDef['act'],Record<'name'|'subtitle',EightLanguages>>>;
const authoredChapterThreeQuestCopy={
  "QST_011": {
    "name": [
      "Place Among Guilds",
      "Ein Platz unter den Gilden",
      "Un lugar entre los gremios",
      "Een plek tussen de gildes",
      "Un posto tra le gilde",
      "Une place parmi les guildes",
      "Место среди гильдий",
      "Loncalar Arasında Bir Yer"
    ],
    "description": [
      `Reach character level ${guildQuestLevel}.`,
      `Erreiche Charakterstufe ${guildQuestLevel}.`,
      `Alcanza el nivel de personaje ${guildQuestLevel}.`,
      `Bereik personageniveau ${guildQuestLevel}.`,
      `Raggiungi il livello personaggio ${guildQuestLevel}.`,
      `Atteignez le niveau ${guildQuestLevel} de personnage.`,
      `Достигните уровня персонажа ${guildQuestLevel}.`,
      `${guildQuestLevel}. karakter seviyesine ulaş.`
    ],
    "story": [
      "The guilds stop treating you as a passing sword. Reports from the King’s Road now carry your name, and older adventurers begin speaking openly of the oathbound host gathering beyond the fog.",
      "Für die Gilden bist du längst kein umherziehender Kämpfer mehr. In Berichten von der King's Road fällt nun dein Name. Erfahrene Abenteurer sprechen offen von dem eidgebundenen Heer, das sich jenseits des Nebels sammelt.",
      "Los gremios ya no te consideran una espada de paso. Tu nombre figura ahora en los informes de King's Road, y los aventureros veteranos empiezan a hablar abiertamente del ejército atado por el juramento que se congrega más allá de la niebla.",
      "De gildes zien je niet langer als zomaar een rondtrekkende zwaardvechter. Berichten van King's Road noemen nu je naam, en ervaren avonturiers spreken openlijk over het eedgebonden leger dat zich achter de mist verzamelt.",
      "Le gilde non ti trattano più come una lama di passaggio. I rapporti dalla King's Road riportano ormai il tuo nome e gli avventurieri esperti parlano apertamente dell'esercito vincolato al giuramento che si raduna oltre la nebbia.",
      "Les guildes ne vous voient plus comme une simple épée de passage. Les rapports de King's Road portent désormais votre nom, et les anciens aventuriers parlent ouvertement de l'armée liée au serment qui se rassemble au-delà du brouillard.",
      "Гильдии больше не считают вас случайным наёмником. Вести с King’s Road уже содержат ваше имя, а опытные искатели приключений открыто говорят о связанном клятвой воинстве, что собирается за туманом.",
      "Loncalar seni artık gelip geçici bir kılıç olarak görmüyor. King's Road'dan gelen raporlarda adın geçiyor ve deneyimli maceracılar sisin ardında toplanan, yemine bağlı ordudan açıkça söz ediyor."
    ]
  },
  "QST_012": {
    "name": [
      "Fallen Procession",
      "Der Zug der Gefallenen",
      "La procesión de los caídos",
      "De stoet van de gevallenen",
      "La processione dei caduti",
      "La procession des déchus",
      "Шествие павших",
      "Düşenlerin Alayı"
    ],
    "description": [
      "Defeat 8 Oathbound Squires.",
      "Besiege 8 Eidgebundene Knappen.",
      "Derrota a 8 escuderos juramentados.",
      "Versla 8 eedgebonden schildknapen.",
      "Sconfiggi 8 scudieri giurati.",
      "Vainquez 8 écuyers jurés.",
      "Победите 8 оруженосцев клятвы.",
      "8 Yeminli Silahtar yen."
    ],
    "story": [
      "Armoured dead march in formation toward Asterfall, still obeying an order issued generations ago. Breaking the procession may reveal who—or what—has called the old soldiers back to duty.",
      "Gepanzerte Tote marschieren in Formation auf Asterfall zu. Noch immer gehorchen sie einem Befehl, der vor Generationen erteilt wurde. Hältst du ihren Zug auf, erfährst du vielleicht, wer – oder was – die alten Soldaten erneut zum Dienst gerufen hat.",
      "Los muertos, revestidos de armadura, marchan en formación hacia Asterfall, todavía obedientes a una orden impartida hace generaciones. Detener la procesión podría revelar quién —o qué— ha vuelto a llamar al deber a aquellos soldados.",
      "Gepantserde doden marcheren in formatie naar Asterfall en gehoorzamen nog altijd een bevel van generaties geleden. Door hun stoet te breken ontdek je misschien wie, of wat, de oude soldaten opnieuw heeft opgeroepen.",
      "Morti in armatura marciano in formazione verso Asterfall, obbedendo ancora a un ordine impartito generazioni fa. Spezzare la processione potrebbe rivelare chi, o cosa, ha richiamato i vecchi soldati.",
      "Des morts en armure marchent en formation vers Asterfall, obéissant toujours à un ordre vieux de plusieurs générations. Briser leur procession pourrait révéler qui, ou quoi, a rappelé ces anciens soldats.",
      "Закованные в броню мертвецы строем идут к Asterfall, всё ещё подчиняясь приказу, отданному многие поколения назад. Остановив шествие, вы можете узнать, кто — или что — вновь призвал этих солдат.",
      "Zırhlı ölüler, nesiller önce verilmiş bir emre hâlâ uyarak Asterfall'a doğru düzenli saflar hâlinde yürüyor. Alayı durdurmak, eski askerleri kimin ya da neyin geri çağırdığını ortaya çıkarabilir."
    ]
  },
  "QST_013": {
    "name": [
      "Oathglass Road",
      "Die Eidglasstraße",
      "El camino de cristal jurado",
      "De Eedglasweg",
      "La strada del vetro del giuramento",
      "La route du verre du serment",
      "Дорога клятвостекла",
      "Yemin Camı Yolu"
    ],
    "description": [
      "Defeat 10 Fallen Sentinels.",
      "Besiege 10 Gefallene Schildwachen.",
      "Derrota a 10 centinelas caídos.",
      "Versla 10 gevallen schildwachten.",
      "Sconfiggi 10 sentinelle cadute.",
      "Vainquez 10 sentinelles déchues.",
      "Победите 10 падших часовых.",
      "10 Düşmüş Nöbetçi yen."
    ],
    "story": [
      "Fallen Sentinels guard the causeway in disciplined silence. Beyond them stands the shattered command post where the last royal defense made its final oath and where its commander never truly left.",
      "Gefallene Schildwachen bewachen den Dammweg in diszipliniertem Schweigen. Dahinter liegt der zerstörte Kommandoposten, an dem die letzten königlichen Verteidiger ihren letzten Eid schworen – und den ihr Kommandant nie wirklich verlassen hat.",
      "Los centinelas caídos custodian la calzada en riguroso silencio. Más allá se alzan las ruinas del puesto de mando donde los últimos defensores de la corona prestaron su juramento final y del que su comandante nunca se marchó realmente.",
      "Gevallen schildwachten bewaken de verhoogde weg in gedisciplineerde stilte. Daarachter ligt de verwoeste commandopost waar de laatste koninklijke verdedigers hun eed zwoeren en waar hun bevelhebber nooit echt vertrok.",
      "Le sentinelle cadute sorvegliano la strada rialzata in disciplinato silenzio. Oltre sorge il posto di comando distrutto, dove l'ultima difesa reale prestò il suo giuramento e dove il comandante non se ne andò mai davvero.",
      "Les sentinelles déchues gardent la chaussée dans un silence discipliné. Au-delà se trouve le poste de commandement en ruine où la dernière défense royale prêta serment et que son commandant ne quitta jamais vraiment.",
      "Падшие часовые молча и дисциплинированно охраняют дамбу. За ней стоит разрушенный командный пункт, где последние защитники короны дали свою клятву, а их командир так и не ушёл по-настоящему.",
      "Düşmüş Nöbetçiler geçidi sessiz ve disiplinli biçimde koruyor. Ötede, son kraliyet savunmasının yemin ettiği ve komutanlarının aslında hiç ayrılmadığı yıkık karargâh bulunuyor."
    ]
  },
  "QST_014": {
    "name": [
      "Fallen Knight",
      "Der gefallene Ritter",
      "El caballero caído",
      "De gevallen ridder",
      "Il cavaliere caduto",
      "Le chevalier déchu",
      "Падший рыцарь",
      "Düşmüş Şövalye"
    ],
    "description": [
      "Defeat the Fallen Knight.",
      "Besiege den Gefallenen Ritter.",
      "Derrota al Caballero Caído.",
      "Versla de Gevallen Ridder.",
      "Sconfiggi il Cavaliere Caduto.",
      "Vainquez le Chevalier déchu.",
      "Победите Падшего рыцаря.",
      "Düşmüş Şövalyeyi yen."
    ],
    "story": [
      "The echoes finally have a face. The Fallen Knight still holds the gate as though the kingdom behind him survives, bound to an oath that has outlived everyone it was meant to protect.",
      "Die Echos haben endlich ein Gesicht. Der Gefallene Ritter hält das Tor, als bestünde das Königreich dahinter noch immer. Ihn bindet ein Eid, der all jene überdauert hat, die er einst schützen sollte.",
      "Los ecos tienen por fin un rostro. El Caballero Caído aún custodia la puerta como si el reino a sus espaldas siguiera en pie, atado a un juramento que ha perdurado más que todos aquellos a quienes debía proteger.",
      "De echo's hebben eindelijk een gezicht. De Gevallen Ridder houdt de poort nog steeds alsof het koninkrijk erachter bestaat, gebonden aan een eed die iedereen die hij moest beschermen heeft overleefd.",
      "Gli echi hanno finalmente un volto. Il Cavaliere Caduto presidia ancora il cancello come se il regno alle sue spalle esistesse tuttora, vincolato a un giuramento sopravvissuto a tutti coloro che doveva proteggere.",
      "Les échos ont enfin un visage. Le Chevalier déchu tient toujours la porte comme si le royaume derrière lui existait encore, lié à un serment qui a survécu à tous ceux qu'il devait protéger.",
      "У эха наконец появилось лицо. Падший рыцарь всё ещё держит ворота, словно королевство за ними существует, связанный клятвой, пережившей всех, кого она должна была защищать.",
      "Yankıların sonunda bir yüzü var. Düşmüş Şövalye, ardındaki krallık hâlâ ayaktaymış gibi kapıyı tutuyor; koruması gereken herkesten uzun yaşamış bir yemine bağlı."
    ]
  },
  "QST_015": {
    "name": [
      "Beyond the Green",
      "Jenseits des Grünen",
      "Más allá del verdor",
      "Voorbij het groen",
      "Oltre il verde",
      "Au-delà de la verdure",
      "За пределами зелёных земель",
      "Yeşilliğin Ötesinde"
    ],
    "description": [
      `Claim victory over the Fallen Knight and reach level ${beyondTheGreenLevel}.`,
      `Besiege den Gefallenen Ritter und erreiche Stufe ${beyondTheGreenLevel}.`,
      `Vence al Caballero Caído y alcanza el nivel ${beyondTheGreenLevel}.`,
      `Versla de Gevallen Ridder en bereik niveau ${beyondTheGreenLevel}.`,
      `Sconfiggi il Cavaliere Caduto e raggiungi il livello ${beyondTheGreenLevel}.`,
      `Triomphez du Chevalier déchu et atteignez le niveau ${beyondTheGreenLevel}.`,
      `Победите Падшего рыцаря и достигните уровня ${beyondTheGreenLevel}.`,
      `Fallen Knight'ı yen ve ${beyondTheGreenLevel}. seviyeye ulaş.`
    ],
    "story": [
      "With the Knight defeated, the sealed routes beyond Asterfall begin to open. The victory ends one chapter, but the echoes carried on the wind make it clear the broken oath was never confined to the green lands.",
      "Mit dem Sieg über den Ritter öffnen sich nach und nach die versiegelten Wege jenseits von Asterfall. Ein Kapitel endet, doch die Echos im Wind machen deutlich: Der gebrochene Eid reichte schon immer über die grünen Lande hinaus.",
      "Con el caballero derrotado, las rutas selladas más allá de Asterfall empiezan a abrirse. La victoria cierra un capítulo, pero los ecos que trae el viento dejan claro que el juramento roto nunca estuvo confinado a las tierras verdes.",
      "Nu de ridder is verslagen, beginnen de afgesloten routes voorbij Asterfall zich te openen. De overwinning sluit een hoofdstuk af, maar de echo's in de wind maken duidelijk dat de gebroken eed nooit tot de groene landen beperkt was.",
      "Sconfitto il cavaliere, le vie sigillate oltre Asterfall iniziano ad aprirsi. La vittoria chiude un capitolo, ma gli echi portati dal vento chiariscono che il giuramento infranto non era mai rimasto confinato alle terre verdi.",
      "Le chevalier vaincu, les routes scellées au-delà d'Asterfall commencent à s'ouvrir. Cette victoire clôt un chapitre, mais les échos portés par le vent montrent que le serment brisé n'a jamais été limité aux terres verdoyantes.",
      "После победы над рыцарем запечатанные пути за пределами Asterfall начинают открываться. Эта победа завершает главу, но эхо на ветру ясно говорит: нарушенная клятва никогда не ограничивалась зелёными землями.",
      "Şövalye yenilince Asterfall'ın ötesindeki mühürlü yollar açılmaya başlıyor. Zafer bir bölümü bitiriyor ama rüzgârdaki yankılar, bozulan yeminin hiçbir zaman yalnızca yeşil topraklarla sınırlı olmadığını gösteriyor."
    ]
  }
} as const satisfies Record<string,Record<StoryField,EightLanguages>>;
export const chapterThreeQuestCopy=withRebasedLevels(authoredChapterThreeQuestCopy);
