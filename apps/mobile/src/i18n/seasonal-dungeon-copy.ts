import {gapText} from './gap-fill';
import {idText} from './indonesian';
import type {Language} from './languages';

/** Season-specific room choices, reviewed against authored EVENT_EXPEDITIONS special nodes. */
export const SEASONAL_ROOM_TITLE_ROWS={
  "Champion's Trial": [
    "Prüfung des Champions",
    "Prueba del campeón",
    "Proef van de kampioen",
    "Prova del campione",
    "Épreuve du champion",
    "Испытание чемпиона",
    "Şampiyonun Sınavı","Provação do Campeão"
  ],
  "Honor the Sun Shrine": [
    "Ehre den Sonnenschrein",
    "Honra el santuario solar",
    "Eer het zonneheiligdom",
    "Onora il santuario solare",
    "Honorer le sanctuaire solaire",
    "Почтить святилище Солнца",
    "Güneş Tapınağı'nı Onurlandır","Honrar o santuário solar"
  ],
  "Take the Crowd Challenge": [
    "Nimm die Herausforderung der Menge an",
    "Acepta el desafío del público",
    "Ga de uitdaging van het publiek aan",
    "Accetta la sfida della folla",
    "Relever le défi de la foule",
    "Принять вызов толпы",
    "Kalabalığın Meydan Okumasını Kabul Et","Aceitar o desafio do público"
  ],
  "Take the Daring Sea Route": [
    "Wähle die gewagte Seeroute",
    "Toma la arriesgada ruta marítima",
    "Neem de gewaagde zeeroute",
    "Prendi l'audace rotta marina",
    "Prendre la route maritime risquée",
    "Выбрать опасный морской путь",
    "Tehlikeli Deniz Rotasına Gir","Pegar a rota marítima ousada"
  ],
  "Recover the Champion Laurels": [
    "Hole die Lorbeeren des Champions zurück",
    "Recupera los laureles del campeón",
    "Vind de lauwerkrans van de kampioen",
    "Recupera gli allori del campione",
    "Récupérer les lauriers du champion",
    "Вернуть лавры чемпиона",
    "Şampiyonun Defne Çelengini Geri Al","Recuperar os Louros do Campeão"
  ],
  "Defeat the Shoreline Colossus": [
    "Besiege den Küstenkoloss",
    "Derrota al coloso costero",
    "Versla de kustkolos",
    "Sconfiggi il colosso costiero",
    "Vaincre le colosse du rivage",
    "Победить прибрежного колосса",
    "Kıyı Devi'ni Yen","Derrotar o Colosso do litoral"
  ],
  "Anchor the Meteor Tear": [
    "Verankere den Meteorriss",
    "Ancla la grieta meteórica",
    "Veranker de meteorscheur",
    "Ancora lo squarcio meteoritico",
    "Ancrer la déchirure météorique",
    "Закрепить метеоритный разлом",
    "Meteor Yırtığını Sabitle","Ancorar a Fenda do Meteoro"
  ],
  "Cross the Meteor Surge": [
    "Durchquere den Meteorstrom",
    "Cruza la oleada meteórica",
    "Doorkruis de meteorengolf",
    "Attraversa l'ondata meteoritica",
    "Traverser la vague météorique",
    "Пересечь метеоритный поток",
    "Meteor Dalgasını Aş","Cruzar a onda de meteoros"
  ],
  "Align the Star Shrine": [
    "Richte den Sternenschrein aus",
    "Alinea el santuario estelar",
    "Lijn het sterrenheiligdom uit",
    "Allinea il santuario stellare",
    "Aligner le sanctuaire stellaire",
    "Настроить звёздное святилище",
    "Yıldız Tapınağı'nı Hizala","Alinhar o santuário estelar"
  ],
  "Break the Riftbound Herald": [
    "Besiege den rissgebundenen Herold",
    "Derrota al heraldo de la grieta",
    "Versla de aan de scheur gebonden heraut",
    "Sconfiggi l'araldo del varco",
    "Vaincre le héraut lié à la faille",
    "Победить вестника разлома",
    "Yarığa Bağlı Habercinin Direncini Kır","Derrotar o Arauto da Fenda"
  ],
  "Seal a Minor Rift": [
    "Versiegle einen kleinen Riss",
    "Sella una grieta menor",
    "Verzegel een kleine scheur",
    "Sigilla un varco minore",
    "Sceller une faille mineure",
    "Запечатать малый разлом",
    "Küçük Bir Yarığı Mühürle","Selar uma fenda menor"
  ],
  "Cross the Void Bridge": [
    "Überquere die Brücke der Leere",
    "Cruza el puente del vacío",
    "Steek de leegtebrug over",
    "Attraversa il ponte del vuoto",
    "Traverser le pont du Néant",
    "Пересечь мост Пустоты",
    "Boşluk Köprüsü'nü Aş","Cruzar a ponte do vazio"
  ],
  "Rest at the Observatory": [
    "Raste am Observatorium",
    "Descansa en el observatorio",
    "Rust bij het observatorium",
    "Riposa all'osservatorio",
    "Se reposer à l'observatoire",
    "Отдохнуть в обсерватории",
    "Gözlemevinde Dinlen","Descansar no observatório"
  ],
  "Destroy the Meteoric Sentinel": [
    "Vernichte den Meteorwächter",
    "Destruye al centinela meteórico",
    "Vernietig de meteoorwachter",
    "Distruggi la sentinella meteoritica",
    "Détruire la sentinelle météorique",
    "Уничтожить метеоритного стража",
    "Meteor Nöbetçisini Yok Et","Destruir a Sentinela Meteórica"
  ],
  "Stabilize the Rift Gate": [
    "Stabilisiere das Risstor",
    "Estabiliza la puerta de la grieta",
    "Stabiliseer de scheurpoort",
    "Stabilizza il portale del varco",
    "Stabiliser la porte de la faille",
    "Стабилизировать врата разлома",
    "Yarık Kapısını Sabitle","Estabilizar o portão da fenda"
  ],
  "Rush the Rift Nexus": [
    "Stürme zum Rissnexus",
    "Corre hacia el nexo de la grieta",
    "Storm naar de scheurnexus",
    "Corri verso il nodo del varco",
    "Foncer vers le nexus de la faille",
    "Устремиться к узлу разлома",
    "Yarık Merkezi'ne Atıl","Correr até o nexo da fenda"
  ],
  "Relight the Lantern Ward": [
    "Entzünde die Schutzlaterne erneut",
    "Reenciende el farol protector",
    "Steek de beschermlantaarn opnieuw aan",
    "Riaccendi la lanterna protettiva",
    "Rallumer la lanterne protectrice",
    "Вновь зажечь защитный фонарь",
    "Koruma Fenerini Yeniden Yak","Reacender a lanterna protetora"
  ],
  "Take the Gloam Shortcut": [
    "Nimm die Dämmerabkürzung",
    "Toma el atajo del Crepúsculo",
    "Neem de Schemerafsteek",
    "Prendi la scorciatoia del Crepuscolo",
    "Prendre le raccourci du Crépuscule",
    "Воспользоваться тропой Мрака",
    "Kasvet Kestirmesine Gir","Pegar o atalho sombrio"
  ],
  "Consecrate the Hollow Chapel": [
    "Weihe die leere Kapelle",
    "Consagra la capilla hueca",
    "Wijd de holle kapel in",
    "Consacra la cappella cava",
    "Consacrer la chapelle creuse",
    "Освятить Пустую часовню",
    "Issız Şapeli Kutsallaştır","Consagrar a capela oca"
  ],
  "Clear the Lantern-Eater Nest": [
    "Säubere das Nest der Laternenfresser",
    "Despeja el nido de devorafaroles",
    "Ruim het nest van lantaarneters op",
    "Ripulisci il nido dei mangialanterne",
    "Nettoyer le nid des dévoreurs de lanternes",
    "Зачистить гнездо пожирателей фонарей",
    "Fener Yiyenlerin Yuvasını Temizle","Limpar o ninho dos devora-lanternas"
  ],
  "Restore the Street Lantern Chain": [
    "Setze die Straßenlaternen wieder instand",
    "Restaura la cadena de faroles",
    "Herstel de reeks straatlantaarns",
    "Ripristina la catena di lanterne stradali",
    "Rétablir la chaîne de lanternes",
    "Восстановить цепь уличных фонарей",
    "Sokak Fenerleri Zincirini Onar","Restaurar os lampiões da rua"
  ],
  "Cross Blackout Alley": [
    "Durchquere die finstere Gasse",
    "Cruza el callejón a oscuras",
    "Steek de verduisterde steeg over",
    "Attraversa il vicolo buio",
    "Traverser l'allée plongée dans le noir",
    "Пересечь Тёмный переулок",
    "Karanlık Sokağı Aş","Cruzar o beco do apagão"
  ],
  "Rest at the Keeper's Refuge": [
    "Raste in der Zuflucht des Hüters",
    "Descansa en el refugio del guardián",
    "Rust in het toevluchtsoord van de bewaker",
    "Riposa al rifugio del custode",
    "Se reposer au refuge du gardien",
    "Отдохнуть в убежище хранителя",
    "Muhafızın Sığınağında Dinlen","Descansar no refúgio do guardião"
  ],
  "Break the Hollow Warden Patrol": [
    "Zerschlage die Patrouille der Leerenwächter",
    "Desbarata la patrulla de guardianes huecos",
    "Versla de patrouille van holle wachters",
    "Sconfiggi la pattuglia dei guardiani cavi",
    "Briser la patrouille des gardiens creux",
    "Разгромить патруль Пустых стражей",
    "Issız Muhafız Devriyesini Dağıt","Romper a patrulha do Guardião Oco"
  ],
  "Repair the Damaged Wagons": [
    "Repariere die beschädigten Wagen",
    "Repara los carros dañados",
    "Repareer de beschadigde wagens",
    "Ripara i carri danneggiati",
    "Réparer les chariots endommagés",
    "Починить повреждённые повозки",
    "Hasarlı Arabaları Onar","Consertar as carroças danificadas"
  ],
  "Stop at the Guild Supply Wagon": [
    "Halte am Gildenversorgungswagen",
    "Detente en el carro de suministros del gremio",
    "Stop bij de bevoorradingswagen van het gilde",
    "Fermati al carro rifornimenti della gilda",
    "Faire halte au chariot de ravitaillement de guilde",
    "Остановиться у обозной повозки гильдии",
    "Lonca İkmal Arabasında Dur","Parar na carroça de suprimentos da guilda"
  ],
  "Form a Caravan Escort": [
    "Stelle eine Eskorte für die Karawane zusammen",
    "Forma una escolta para la caravana",
    "Stel een karavaanescorte samen",
    "Forma una scorta per la carovana",
    "Former une escorte de caravane",
    "Собрать охрану каравана",
    "Kervan Eskortu Oluştur","Formar uma escolta de caravana"
  ],
  "Take the Unsafe Toll Road": [
    "Nimm die gefährliche Mautstraße",
    "Toma el camino de peaje peligroso",
    "Neem de onveilige tolweg",
    "Prendi la strada a pedaggio pericolosa",
    "Emprunter la route à péage dangereuse",
    "Выбрать опасную платную дорогу",
    "Tehlikeli Ücretli Yola Gir","Pegar a estrada de pedágio perigosa"
  ],
  "Fortify the Guard Camp": [
    "Verstärke das Wachlager",
    "Fortifica el campamento de guardia",
    "Versterk het wachterskamp",
    "Fortifica l'accampamento delle guardie",
    "Fortifier le camp des gardes",
    "Укрепить сторожевой лагерь",
    "Muhafız Kampını Güçlendir","Fortificar o acampamento da guarda"
  ],
  "Break the Iron Tollkeeper Ambush": [
    "Vereitle den Hinterhalt des Eisenzöllners",
    "Desbarata la emboscada del cobrador de hierro",
    "Verijdel de hinderlaag van de ijzeren tolwachter",
    "Sventa l'imboscata dell'esattore di ferro",
    "Déjouer l'embuscade du percepteur de fer",
    "Сорвать засаду Железного сборщика пошлин",
    "Demir Geçiş Görevlisinin Pusunu Boz","Romper a emboscada do Cobrador de Ferro"
  ],
  "Resupply at the Guild Quarter": [
    "Versorge dich im Gildenviertel",
    "Reabastécete en el barrio del gremio",
    "Bevoorraad je in het gildekwartier",
    "Rifornisciti nel quartiere della gilda",
    "Se ravitailler au quartier de guilde",
    "Пополнить припасы в квартале гильдии",
    "Lonca Mahallesinde İkmal Yap","Reabastecer no bairro da guilda"
  ],
  "Secure the Final Tollgate": [
    "Sichere die letzte Zollstation",
    "Asegura el último puesto de peaje",
    "Beveilig de laatste tolpoort",
    "Metti in sicurezza l'ultimo casello",
    "Sécuriser le dernier péage",
    "Обезопасить последнюю заставу",
    "Son Geçiş Kapısını Güvenceye Al","Proteger o último portão de pedágio"
  ],
  "Restore the Festival Hearth": [
    "Entzünde den Festherd erneut",
    "Restaura el hogar del festival",
    "Herstel de feesthaard",
    "Ripristina il focolare della festa",
    "Rallumer le foyer du festival",
    "Восстановить праздничный очаг",
    "Festival Ocağını Onar","Restaurar a Lareira do Festival"
  ],
  "Cross the Frozen Shortcut": [
    "Durchquere die eisige Abkürzung",
    "Cruza el atajo helado",
    "Neem de bevroren sluiproute",
    "Attraversa la scorciatoia gelata",
    "Traverser le raccourci gelé",
    "Пересечь ледяной короткий путь",
    "Donmuş Kestirmeyi Aş","Cruzar o atalho congelado"
  ],
  "Build a Snowbreak Shelter": [
    "Baue einen Schutz vor dem Schneesturm",
    "Construye un refugio contra la nieve",
    "Bouw een schuilplaats tegen de sneeuw",
    "Costruisci un riparo dalla neve",
    "Construire un abri contre la neige",
    "Построить снежное укрытие",
    "Kar Sığınağı İnşa Et","Construir um abrigo contra a neve"
  ],
  "Drive Off the Bellfrost Spirits": [
    "Vertreibe die Glockenfrost-Geister",
    "Ahuyenta a los espíritus de la escarcha",
    "Verjaag de klokvorstgeesten",
    "Scaccia gli spiriti del gelo",
    "Chasser les esprits du givre",
    "Прогнать духов морозных колоколов",
    "Çan Ayazı Ruhlarını Kov","Expulsar os espíritos da geada"
  ],
  "Kindle the Aurora Brazier": [
    "Entzünde das Aurora-Feuerbecken",
    "Enciende el brasero de la aurora",
    "Ontsteek de aurora-vuurkorf",
    "Accendi il braciere dell'aurora",
    "Allumer le brasero de l'aurore",
    "Зажечь жаровню полярного сияния",
    "Kutup Işığı Mangalını Yak","Acender o braseiro da aurora"
  ],
  "Push Through the Whiteout": [
    "Dringe durch das Schneegestöber",
    "Atraviesa la ventisca blanca",
    "Baan je een weg door de sneeuwstorm",
    "Attraversa la bufera bianca",
    "Traverser la tempête blanche",
    "Прорваться сквозь снежную мглу",
    "Tipiyi Aş","Atravessar a nevasca cega"
  ],
  "Prepare a Festival Hot Meal": [
    "Bereite ein warmes Festmahl zu",
    "Prepara una comida caliente de fiesta",
    "Bereid een warme feestmaaltijd",
    "Prepara un pasto caldo festivo",
    "Préparer un repas chaud de fête",
    "Приготовить горячую праздничную еду",
    "Sıcak Festival Yemeği Hazırla","Preparar uma refeição quente de festa"
  ],
  "Ring the Warming Bells": [
    "Läute die Wärmeglocken",
    "Haz sonar las campanas cálidas",
    "Luid de verwarmende klokken",
    "Suona le campane del calore",
    "Faire sonner les cloches de chaleur",
    "Зазвонить в согревающие колокола",
    "Isınma Çanlarını Çal","Tocar os sinos do aquecimento"
  ],
  "Repair the Chronicle Seal": [
    "Repariere das Chroniksiegel",
    "Repara el sello de la crónica",
    "Herstel het kroniekzegel",
    "Ripara il sigillo della cronaca",
    "Réparer le sceau des chroniques",
    "Восстановить печать хроники",
    "Kronik Mührünü Onar","Reparar o selo da crônica"
  ],
  "Cross a Broken Hour": [
    "Durchquere eine zerbrochene Stunde",
    "Cruza una hora fracturada",
    "Doorkruis een gebroken uur",
    "Attraversa un'ora spezzata",
    "Traverser une heure brisée",
    "Пересечь расколотый час",
    "Kırık Bir Saati Aş","Cruzar uma hora partida"
  ],
  "Anchor a First Dawn Memory": [
    "Verankere eine Erinnerung an den ersten Morgen",
    "Ancla un recuerdo del primer amanecer",
    "Veranker een herinnering aan de eerste dageraad",
    "Ancora un ricordo della prima alba",
    "Ancrer un souvenir de la première aube",
    "Закрепить память о Первом рассвете",
    "İlk Şafak Anısını Sabitle","Ancorar uma memória da Primeira Alvorada"
  ],
  "Resolve the Closing-Age Echo": [
    "Bändige das Echo des endenden Zeitalters",
    "Resuelve el eco de la era final",
    "Herstel de echo van het eindigende tijdperk",
    "Risolvi l'eco della fine dell'era",
    "Apaiser l'écho de l'âge finissant",
    "Успокоить эхо уходящей эпохи",
    "Biten Çağın Yankısını Gider","Resolver o eco da era final"
  ],
  "Restore the Shattered Archive": [
    "Stelle das zerbrochene Archiv wieder her",
    "Restaura el archivo fracturado",
    "Herstel het verbrijzelde archief",
    "Ripristina l'archivio infranto",
    "Restaurer les archives brisées",
    "Восстановить разрушенный архив",
    "Parçalanmış Arşivi Onar","Restaurar o arquivo estilhaçado"
  ],
  "Force a Time Skip": [
    "Erzwinge einen Zeitsprung",
    "Fuerza un salto temporal",
    "Forceer een tijdsprong",
    "Forza un salto temporale",
    "Forcer un saut dans le temps",
    "Совершить принудительный скачок во времени",
    "Zaman Atlamasını Zorla","Forçar um salto no tempo"
  ],
  "Rest at the First Dawn Observatory": [
    "Raste am Observatorium der ersten Morgenröte",
    "Descansa en el observatorio del primer amanecer",
    "Rust bij het observatorium van de eerste dageraad",
    "Riposa all'osservatorio della prima alba",
    "Se reposer à l'observatoire de la première aube",
    "Отдохнуть в обсерватории Первого рассвета",
    "İlk Şafak Gözlemevinde Dinlen","Descansar no Observatório da Primeira Alvorada"
  ],
  "Defeat the Dawnless Warden": [
    "Besiege den dämmerungslosen Wächter",
    "Derrota al guardián sin alba",
    "Versla de dageraadloze wachter",
    "Sconfiggi il guardiano senza alba",
    "Vaincre le gardien sans aube",
    "Победить стража без рассвета",
    "Şafaksız Muhafızı Yen","Derrotar o Guardião Sem Alvorada"
  ],
  "Mend the Vow Shrine": [
    "Repariere den Schwurschrein",
    "Repara el santuario de los votos",
    "Herstel het gelofteheiligdom",
    "Ripara il santuario dei voti",
    "Réparer le sanctuaire des vœux",
    "Восстановить святилище клятв",
    "Yemin Tapınağı'nı Onar","Reparar o santuário dos votos"
  ],
  "Cross the Severed Bridge": [
    "Überquere die zerrissene Brücke",
    "Cruza el puente roto",
    "Steek de gebroken brug over",
    "Attraversa il ponte spezzato",
    "Traverser le pont brisé",
    "Пересечь разрушенный мост",
    "Kopmuş Köprüyü Aş","Cruzar a ponte partida"
  ],
  "Renew the Rose Oath": [
    "Erneuere den Rosenschwur",
    "Renueva el juramento de la rosa",
    "Vernieuw de rozenbelofte",
    "Rinnova il giuramento della rosa",
    "Renouveler le serment de la rose",
    "Возобновить розовую клятву",
    "Gül Yeminini Yenile","Renovar o juramento da rosa"
  ],
  "Defeat the Sorrowbound Shade": [
    "Besiege den trauergebundenen Schatten",
    "Derrota a la sombra del dolor",
    "Versla de aan verdriet gebonden schim",
    "Sconfiggi l'ombra del dolore",
    "Vaincre l'ombre liée au chagrin",
    "Победить тень скорби",
    "Kedere Bağlı Gölgeyi Yen","Derrotar a Sombra da Mágoa"
  ],
  "Relight the Bond Lanterns": [
    "Entzünde die Bindungslaternen erneut",
    "Reenciende los faroles del vínculo",
    "Steek de verbondenheidslantaarns opnieuw aan",
    "Riaccendi le lanterne del legame",
    "Rallumer les lanternes du lien",
    "Вновь зажечь фонари уз",
    "Bağ Fenerlerini Yeniden Yak","Reacender as lanternas do laço"
  ],
  "Rest at the Lantern Promenade": [
    "Raste an der Laternenpromenade",
    "Descansa en el paseo de los faroles",
    "Rust bij de lantaarnpromenade",
    "Riposa sulla passeggiata delle lanterne",
    "Se reposer sur la promenade des lanternes",
    "Отдохнуть на Фонарной аллее",
    "Fener Gezinti Yolunda Dinlen","Descansar no passeio das lanternas"
  ],
  "Prune the Feral Growth": [
    "Beschneide den wilden Wuchs",
    "Poda el crecimiento salvaje",
    "Snoei de wilde begroeiing",
    "Pota la crescita selvaggia",
    "Tailler la végétation sauvage",
    "Подрезать дикую поросль",
    "Azgın Büyümeyi Budama","Podar o crescimento selvagem"
  ],
  "Rush Through Pollen Hollow": [
    "Eile durch die Pollenmulde",
    "Corre por la hondonada de polen",
    "Ren door de stuifmeelvallei",
    "Corri attraverso la conca del polline",
    "Foncer à travers le creux du pollen",
    "Пронестись через Пыльцевую лощину",
    "Polen Çukurundan Hızla Geç","Correr pelo Vale do Pólen"
  ],
  "Awaken the Old Grove Shrine": [
    "Erwecke den alten Hainschrein",
    "Despierta el santuario de la arboleda antigua",
    "Wek het oude bosheiligdom",
    "Risveglia il santuario dell'antico bosco",
    "Éveiller le sanctuaire du vieux bosquet",
    "Пробудить святилище старой рощи",
    "Eski Koru Tapınağı'nı Uyandır","Despertar o santuário do bosque antigo"
  ],
  "Calm the Rootbound Stag": [
    "Beruhige den wurzelgebundenen Hirsch",
    "Calma al ciervo de las raíces",
    "Kalmeer het wortelgebonden hert",
    "Calma il cervo legato alle radici",
    "Apaiser le cerf lié aux racines",
    "Усмирить оленя корней",
    "Köke Bağlı Geyiği Sakinleştir","Acalmar o Cervo das Raízes"
  ],
  "Bind the Heartroot": [
    "Binde die Herzwurzel",
    "Vincula la raíz del corazón",
    "Bind de hartwortel",
    "Lega la radice del cuore",
    "Lier la racine-cœur",
    "Связать сердечный корень",
    "Kalp Kökünü Bağla","Prender a Raiz do Coração"
  ],
  "Cut Through the Thorn Tunnel": [
    "Schlage dich durch den Dornentunnel",
    "Ábrete paso por el túnel de espinas",
    "Baan je een weg door de doorntunnel",
    "Apriti la strada nel tunnel di spine",
    "Se frayer un chemin dans le tunnel d'épines",
    "Прорубиться через терновый тоннель",
    "Diken Tünelinden Geç","Abrir caminho pelo túnel de espinhos"
  ],
  "Rescue the Sacred Seed Cache": [
    "Rette den Vorrat heiliger Samen",
    "Rescata el alijo de semillas sagradas",
    "Red de heilige zaadvoorraad",
    "Salva la scorta di semi sacri",
    "Sauver la réserve de graines sacrées",
    "Спасти тайник священных семян",
    "Kutsal Tohum Zulasını Kurtar","Resgatar o esconderijo de sementes sagradas"
  ],
  "Perform the Balance Rite": [
    "Vollziehe das Gleichgewichtsritual",
    "Realiza el rito del equilibrio",
    "Voer het evenwichtsritueel uit",
    "Esegui il rito dell'equilibrio",
    "Accomplir le rite d'équilibre",
    "Провести ритуал равновесия",
    "Denge Ayinini Gerçekleştir","Realizar o rito do equilíbrio"
  ]
} as const satisfies Record<string,readonly [string,string,string,string,string,string,string,string]>;

const LANGUAGE_COLUMN:Record<Language,number>={en:-1,de:0,es:1,nl:2,it:3,fr:4,ru:5,tr:6,id:-1,pt:7,zh:-1};
/** Known English titles only; all user or future server-provided names pass through verbatim. */
export function seasonalDungeonRoomTitle(language:Language,englishTitle:string):string{
 if(language==='en')return englishTitle;
 if(language==='id')return idText(englishTitle);
 const translations=Object.prototype.hasOwnProperty.call(SEASONAL_ROOM_TITLE_ROWS,englishTitle)
  ?SEASONAL_ROOM_TITLE_ROWS[englishTitle as keyof typeof SEASONAL_ROOM_TITLE_ROWS]:undefined;
 return translations?.[LANGUAGE_COLUMN[language]]??gapText(language,englishTitle)??englishTitle;
}
