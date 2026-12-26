import type {Language} from './languages';
/** Advisory, source-grounded preparation topics; the current Finder controls admission. */
export const DUNGEON_BUILD_TOPICS=[
  {
    "id": "lineups",
    "title": "Party lineups",
    "body": "One Tank, two different Damage classes, one Support. First clear: Bastion / Ravager / Wayfinder / Dawnkeeper. Shields and damage: Ironwarden / Ravager / Hexweaver / Stonecaller. Aggressive: Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. These are suggestions, not guaranteed wins."
  },
  {
    "id": "companions",
    "title": "Choose a companion",
    "body": "Pick an owned, available companion for the threat. Runebound Sentry or Oathbound Page help against heavy hits; Silverbrook Sprite or Dawnwing against sustained pressure; Lantern Wisp interrupts dangerous interruptible casts; Briarhorn Cub or Forge Automaton help against barriers. Any class may equip any companion role. Room bonuses vary."
  },
  {
    "id": "tonics",
    "title": "Tonics and healing",
    "body": "Tank: Ward (5/10/15% less damage taken). Damage: Vigor (5/10/15% more damage). Support: Harmony (2/4/6% damage and 10/20/30% Ability Power). One tonic before the first room, spent even on failure. Draughts heal 20/35/50% max HP, with 3/3/4 uses in Tiers I/II/III. Food is disabled."
  },
  {
    "id": "counters",
    "title": "Boss counterplay",
    "body": "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch and Sphinx: Radiant Collapse; Bellbeast: Bellquake. A tank or Lantern Wisp helps against interruptible casts. Heliarch has a barrier; Frozen Cantor pressures healing and applies damage over time. Plan for both possible bosses. No tactic guarantees victory."
  }
] as const;
export const DUNGEON_REGIONAL_TOPIC={"id":"regional","title":"Regional unlocks","body":"Rootbound Vault opens at combat level 10. Buried Observatory requires level 25 and defeating the Fallen Knight. Shiverlake Descent requires level 45 and defeating the Sand Tyrant. Tiers I–III share the region’s level gate. CP is recommended in Solo and required in Live. Check the current Finder."} as const;
export const DUNGEON_PREP_GUIDE={title:"Prepare your party",body:"Choose your team and supplies for the fight, not just its rating.",topics:DUNGEON_BUILD_TOPICS} as const;
const translations:Record<Exclude<Language,'en'>,readonly string[]>={
  "de": [
    "Gruppe vorbereiten",
    "Wähle Team und Vorräte passend zum Kampf, nicht nur nach der Wertung.",
    "Gruppenzusammensetzung",
    "Ein Tank, zwei verschiedene Schadensklassen, ein Support. Erster Abschluss, Schilde/Schaden, offensiv: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Vorschläge, keine Sieggarantie.",
    "Gefährten auswählen",
    "Eigene, verfügbare Gefährten wählen: Runebound Sentry/Oathbound Page bei schweren Treffern, Silverbrook Sprite/Dawnwing bei Dauerdruck, Lantern Wisp bei unterbrechbaren Zaubern, Briarhorn Cub/Forge Automaton gegen Barrieren. Jede Klasse darf jede Gefährtenrolle nutzen. Raum-Boni variieren.",
    "Tonika und Heilung",
    "Tank Ward: 5/10/15% weniger erlittener Schaden; Schaden Vigor: 5/10/15% mehr Schaden; Support Harmony: 2/4/6% Schaden und 10/20/30% Fähigkeitsstärke. Ein Tonikum vor Raum 1, auch bei Niederlage verbraucht. Tränke heilen 20/35/50% max. LP; I/II/III erlauben 3/3/4 Anwendungen. Kein Essen.",
    "Boss-Gegenmaßnahmen",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Tank oder Lantern Wisp helfen bei unterbrechbaren Zaubern. Heliarch hat eine Barriere; Frozen Cantor erschwert Heilung und verursacht Dauerschaden. Plane für beide möglichen Bosse. Kein sicherer Sieg.",
    "Regionale Freischaltungen",
    "Rootbound Vault: Kampfstufe 10; Buried Observatory: Stufe 25 und Fallen Knight besiegen; Shiverlake Descent: Stufe 45 und Sand Tyrant besiegen. I–III haben dieselbe Levelgrenze. CP in Solo empfohlen, in Live Pflicht. Prüfe die aktuelle Suche."
  ],
  "es": [
    "Prepara tu grupo",
    "Elige equipo y suministros según el combate, no solo su puntuación.",
    "Composiciones de grupo",
    "Un tanque, dos clases de daño distintas y un apoyo. Primera victoria, escudos/daño, ofensiva: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Sugerencias, no victorias garantizadas.",
    "Elige un compañero",
    "Usa un compañero propio y disponible: Runebound Sentry/Oathbound Page contra golpes fuertes, Silverbrook Sprite/Dawnwing contra presión sostenida, Lantern Wisp contra lanzamientos interrumpibles, Briarhorn Cub/Forge Automaton contra barreras. Cualquier clase puede usar cualquier rol. Los bonos varían por sala.",
    "Tónicos y curación",
    "Tanque Ward: 5/10/15% menos daño recibido; Damage Vigor: 5/10/15% más daño; Support Harmony: 2/4/6% daño y 10/20/30% poder de habilidad. Un tónico antes de la primera sala, se consume incluso al perder. Pociones: 20/35/50% PV máx., 3/3/4 usos en I/II/III. Sin comida.",
    "Contrarrestar jefes",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Tanque o Lantern Wisp ayudan contra lanzamientos interrumpibles. Heliarch tiene barrera; Frozen Cantor dificulta la curación y aplica daño periódico. Prepárate para ambos jefes. No hay victoria garantizada.",
    "Desbloqueos regionales",
    "Rootbound Vault: nivel de combate 10; Buried Observatory: nivel 25 y derrotar a Fallen Knight; Shiverlake Descent: nivel 45 y derrotar a Sand Tyrant. I–III comparten requisito de nivel. CP recomendado en Solo, obligatorio en Live. Consulta el buscador actual."
  ],
  "nl": [
    "Bereid je groep voor",
    "Kies je team en voorraden voor het gevecht, niet alleen op basis van de score.",
    "Groepssamenstellingen",
    "Eén Tank, twee verschillende Damage-klassen, één Support. Eerste overwinning, schilden/schade, aanvallend: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Suggesties, geen garanties.",
    "Kies een companion",
    "Kies een eigen, beschikbare companion: Runebound Sentry/Oathbound Page bij zware treffers, Silverbrook Sprite/Dawnwing bij aanhoudende druk, Lantern Wisp bij onderbreekbare spreuken, Briarhorn Cub/Forge Automaton tegen barrières. Elke klasse kan elke companionrol gebruiken. Bonussen verschillen per kamer.",
    "Tonics en genezing",
    "Tank Ward: 5/10/15% minder ontvangen schade; Damage Vigor: 5/10/15% meer schade; Support Harmony: 2/4/6% schade en 10/20/30% Ability Power. Eén tonic vóór kamer 1, ook verbruikt bij verlies. Draughts genezen 20/35/50% maximale HP, 3/3/4 keer gebruik in I/II/III. Voedsel staat uit.",
    "Bazen counteren",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Een tank of Lantern Wisp helpt tegen onderbreekbare spreuken. Heliarch heeft een barrière; Frozen Cantor belemmert genezing en geeft schade over tijd. Bereid je op beide mogelijke bazen voor. Geen gegarandeerde winst.",
    "Regionale ontgrendelingen",
    "Rootbound Vault: gevechtsniveau 10; Buried Observatory: niveau 25 en Fallen Knight verslaan; Shiverlake Descent: niveau 45 en Sand Tyrant verslaan. Tier I–III hebben dezelfde niveau-eis. CP aanbevolen in Solo, verplicht in Live. Bekijk de huidige Finder."
  ],
  "it": [
    "Prepara il gruppo",
    "Scegli squadra e provviste per il combattimento, non solo il punteggio.",
    "Composizioni del gruppo",
    "Un Tank, due classi Damage diverse, un Support. Prima vittoria, scudi/danno, offensiva: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Suggerimenti, non vittorie garantite.",
    "Scegli un compagno",
    "Usa un compagno posseduto e disponibile: Runebound Sentry/Oathbound Page contro colpi pesanti, Silverbrook Sprite/Dawnwing contro pressione continua, Lantern Wisp per lanci interrompibili, Briarhorn Cub/Forge Automaton contro barriere. Ogni classe può usare ogni ruolo. I bonus variano per stanza.",
    "Tonici e cure",
    "Tank Ward: 5/10/15% danni subiti in meno; Damage Vigor: 5/10/15% danni in più; Support Harmony: 2/4/6% danni e 10/20/30% potenza abilità. Un tonico prima della prima stanza, consumato anche in sconfitta. Pozioni: 20/35/50% PF max, 3/3/4 usi in I/II/III. Niente cibo.",
    "Contromisure ai boss",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Tank o Lantern Wisp aiutano contro lanci interrompibili. Heliarch ha una barriera; Frozen Cantor ostacola le cure e infligge danni periodici. Preparati a entrambi i boss. Nessuna vittoria garantita.",
    "Sblocchi regionali",
    "Rootbound Vault: livello combattimento 10; Buried Observatory: livello 25 e sconfiggere Fallen Knight; Shiverlake Descent: livello 45 e sconfiggere Sand Tyrant. I–III condividono il livello richiesto. CP consigliato in Solo, obbligatorio in Live. Controlla la ricerca attuale."
  ],
  "fr": [
    "Préparez votre groupe",
    "Choisissez équipe et provisions pour le combat, pas uniquement selon le score.",
    "Compositions du groupe",
    "Un Tank, deux classes Damage distinctes, un Support. Premier succès, boucliers/dégâts, offensif : Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Suggestions, pas de victoire garantie.",
    "Choisir un compagnon",
    "Utilisez un compagnon possédé et disponible : Runebound Sentry/Oathbound Page contre les coups puissants, Silverbrook Sprite/Dawnwing contre la pression continue, Lantern Wisp pour les incantations interruptibles, Briarhorn Cub/Forge Automaton contre les barrières. Toute classe peut choisir tout rôle. Bonus variables selon la salle.",
    "Toniques et soins",
    "Tank Ward : 5/10/15% de dégâts subis en moins ; Damage Vigor : 5/10/15% de dégâts en plus ; Support Harmony : 2/4/6% de dégâts et 10/20/30% de puissance de capacité. Un tonique avant la première salle, consommé même en cas d’échec. Potions : 20/35/50% PV max, 3/3/4 usages en I/II/III. Pas de nourriture.",
    "Contrer les boss",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Tank ou Lantern Wisp aident contre les incantations interruptibles. Heliarch a une barrière ; Frozen Cantor gêne les soins et inflige des dégâts périodiques. Préparez les deux boss. Pas de victoire garantie.",
    "Accès régionaux",
    "Rootbound Vault : niveau 10 ; Buried Observatory : niveau 25 et vaincre Fallen Knight ; Shiverlake Descent : niveau 45 et vaincre Sand Tyrant. I–III partagent le niveau régional. CP conseillé en Solo, obligatoire en Live. Vérifiez le Finder actuel."
  ],
  "ru": [
    "Подготовьте группу",
    "Выбирайте команду и припасы для боя, а не только по рейтингу.",
    "Состав группы",
    "Один танк, два разных класса урона и поддержка. Первый успех, щиты/урон, атака: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Рекомендации, не гарантия победы.",
    "Выберите спутника",
    "Выберите доступного своего спутника: Runebound Sentry/Oathbound Page против сильных ударов, Silverbrook Sprite/Dawnwing при постоянном давлении, Lantern Wisp против прерываемых заклинаний, Briarhorn Cub/Forge Automaton против барьеров. Любой класс может выбрать любую роль. Бонусы зависят от комнаты.",
    "Тоники и лечение",
    "Танк Ward: на 5/10/15% меньше получаемого урона; урон Vigor: на 5/10/15% больше урона; поддержка Harmony: 2/4/6% урона и 10/20/30% силы способностей. Один тоник до первой комнаты, расходуется даже при поражении. Зелья: 20/35/50% макс. HP, 3/3/4 применения на I/II/III. Еда отключена.",
    "Противодействие боссам",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Танк или Lantern Wisp помогают против прерываемых заклинаний. Heliarch имеет барьер; Frozen Cantor ослабляет лечение и наносит периодический урон. Готовьтесь к обоим боссам. Победа не гарантирована.",
    "Доступ к регионам",
    "Rootbound Vault: боевой уровень 10; Buried Observatory: уровень 25 и победа над Fallen Knight; Shiverlake Descent: уровень 45 и победа над Sand Tyrant. I–III имеют один региональный порог. CP рекомендован в Solo, обязателен в Live. Проверьте текущий список."
  ],
  "tr": [
    "Grubunu hazırla",
    "Takımı ve erzakı yalnızca puana değil, savaşa göre seç.",
    "Grup dizilimleri",
    "Bir Tank, iki farklı Hasar sınıfı, bir Destek. İlk zafer, kalkan/hasar, saldırgan: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Öneridir, zafer garantisi değildir.",
    "Yoldaş seç",
    "Sahip olduğun müsait yoldaş seç: Runebound Sentry/Oathbound Page ağır vuruşlara, Silverbrook Sprite/Dawnwing sürekli baskıya, Lantern Wisp kesilebilir büyülere, Briarhorn Cub/Forge Automaton bariyerlere karşı. Her sınıf tüm yoldaş rollerini kullanabilir. Oda bonusları değişir.",
    "Tonikler ve iyileştirme",
    "Tank Ward: %5/10/15 daha az alınan hasar; Hasar Vigor: %5/10/15 daha fazla hasar; Destek Harmony: %2/4/6 hasar ve %10/20/30 yetenek gücü. İlk odadan önce bir tonik, yenilgide de harcanır. İksirler %20/35/50 azami canı yeniler; I/II/III için 3/3/4 kullanım. Yiyecek kapalı.",
    "Boss karşı hamleleri",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Tank veya Lantern Wisp kesilebilir büyülere karşı yardımcı olur. Heliarch bariyerlidir; Frozen Cantor iyileştirmeyi zorlaştırır ve süreli hasar verir. İki olası bossa da hazırlan. Zafer garantisi yoktur.",
    "Bölgesel açılışlar",
    "Rootbound Vault: savaş seviyesi 10; Buried Observatory: seviye 25 ve Fallen Knight yenilmeli; Shiverlake Descent: seviye 45 ve Sand Tyrant yenilmeli. I–III bölgesel seviye şartı aynıdır. CP Solo için önerilir, Canlı için zorunludur. Mevcut listeyi kontrol et."
  ],
  "id": [
    "Siapkan kelompok",
    "Pilih tim dan persediaan sesuai pertarungan, bukan hanya nilainya.",
    "Komposisi kelompok",
    "Satu Tank, dua kelas Damage berbeda, satu Support. Kemenangan pertama, perisai/damage, agresif: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Saran, bukan jaminan menang.",
    "Pilih pendamping",
    "Pilih pendamping milikmu yang tersedia: Runebound Sentry/Oathbound Page melawan pukulan berat, Silverbrook Sprite/Dawnwing melawan tekanan berkelanjutan, Lantern Wisp melawan mantra yang bisa diinterupsi, Briarhorn Cub/Forge Automaton melawan penghalang. Semua kelas dapat memakai semua peran. Bonus berbeda tiap ruangan.",
    "Tonik dan penyembuhan",
    "Tank Ward: 5/10/15% pengurangan damage diterima; Damage Vigor: 5/10/15% damage tambahan; Support Harmony: 2/4/6% damage dan 10/20/30% Ability Power. Satu tonik sebelum ruangan pertama, habis meski gagal. Ramuan memulihkan 20/35/50% HP maksimum, 3/3/4 penggunaan di I/II/III. Makanan dinonaktifkan.",
    "Menghadapi boss",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Tank atau Lantern Wisp membantu melawan mantra yang bisa diinterupsi. Heliarch punya penghalang; Frozen Cantor mengganggu penyembuhan dan memberi damage berkala. Siapkan diri untuk kedua boss. Kemenangan tidak dijamin.",
    "Buka wilayah",
    "Rootbound Vault: level combat 10; Buried Observatory: level 25 dan kalahkan Fallen Knight; Shiverlake Descent: level 45 dan kalahkan Sand Tyrant. Tier I–III sama syarat levelnya. CP disarankan di Solo dan wajib di Live. Periksa Finder saat ini."
  ],
  "pt": [
    "Prepare seu grupo",
    "Escolha equipe e suprimentos para a luta, não apenas pela pontuação.",
    "Composições do grupo",
    "Um Tank, duas classes Damage diferentes, um Support. Primeira vitória, escudos/dano, agressivo: Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. Sugestões, não vitórias garantidas.",
    "Escolha um companheiro",
    "Escolha um companheiro próprio e disponível: Runebound Sentry/Oathbound Page contra golpes pesados, Silverbrook Sprite/Dawnwing contra pressão contínua, Lantern Wisp contra conjurações interrompíveis, Briarhorn Cub/Forge Automaton contra barreiras. Qualquer classe pode usar qualquer função. Bônus variam por sala.",
    "Tônicos e cura",
    "Tank Ward: 5/10/15% menos dano recebido; Damage Vigor: 5/10/15% mais dano; Support Harmony: 2/4/6% dano e 10/20/30% poder de habilidade. Um tônico antes da primeira sala, consumido mesmo na derrota. Poções curam 20/35/50% vida máxima, 3/3/4 usos em I/II/III. Comida desativada.",
    "Contra-ataques aos chefes",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. Tank ou Lantern Wisp ajudam contra conjurações interrompíveis. Heliarch tem barreira; Frozen Cantor dificulta cura e causa dano periódico. Prepare-se para os dois chefes. Nenhuma vitória garantida.",
    "Desbloqueios regionais",
    "Rootbound Vault: nível de combate 10; Buried Observatory: nível 25 e derrotar Fallen Knight; Shiverlake Descent: nível 45 e derrotar Sand Tyrant. I–III têm o mesmo requisito regional. CP recomendado no Solo e obrigatório no Live. Confira o buscador atual."
  ],
  "zh": [
    "准备队伍",
    "根据战斗选择队伍和补给，而不是只看评分。",
    "队伍搭配",
    "一名坦克、两名不同输出职业、一名辅助。首次通关、护盾与伤害、进攻型：Bastion / Ravager / Wayfinder / Dawnkeeper; Ironwarden / Ravager / Hexweaver / Stonecaller; Dreadguard / Wayfinder / Knife Dancer / Dawnkeeper. 仅为建议，不保证胜利。",
    "选择伙伴",
    "选择已拥有且可用的伙伴：Runebound Sentry/Oathbound Page 应对重击；Silverbrook Sprite/Dawnwing 应对持续压力；Lantern Wisp 打断可打断施法；Briarhorn Cub/Forge Automaton 应对屏障。所有职业均可使用任意伙伴角色。房间加成不同。",
    "药剂与治疗",
    "坦克 Ward：受伤减少5/10/15%；输出 Vigor：伤害增加5/10/15%；辅助 Harmony：伤害增加2/4/6%，技能强度增加10/20/30%。首个房间前使用一瓶药剂，失败也消耗。治疗药恢复20/35/50%最大生命值，I/II/III难度可用3/3/4次。食物禁用。",
    "首领应对",
    "Rootbound Heart: Briar Pulse; Bell-Warden: Funeral Toll; Heliarch / Sphinx: Radiant Collapse; Bellbeast: Bellquake. 坦克或 Lantern Wisp 可应对可打断施法。Heliarch 有屏障；Frozen Cantor 抑制治疗并造成持续伤害。为两种首领做好准备。不保证胜利。",
    "区域解锁",
    "Rootbound Vault 战斗等级10；Buried Observatory 等级25并击败 Fallen Knight；Shiverlake Descent 等级45并击败 Sand Tyrant。I–III难度使用相同区域等级门槛。CP 在单人模式仅供建议，实时模式为必需。查看当前地下城列表。"
  ]
};
const keys=[DUNGEON_PREP_GUIDE.title,DUNGEON_PREP_GUIDE.body,...DUNGEON_BUILD_TOPICS.flatMap(t=>[t.title,t.body]),DUNGEON_REGIONAL_TOPIC.title,DUNGEON_REGIONAL_TOPIC.body];
export function dungeonBuildGuideText(language:Language,value:string):string|undefined{const i=keys.indexOf(value as typeof keys[number]);return i<0?undefined:language==='en'?value:translations[language][i]??value;}
