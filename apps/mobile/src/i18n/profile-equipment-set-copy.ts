import type {Language} from './languages';

/** Exact current-stat variants of nine authored advanced set descriptions. Preserve existing
 * authored ellipses; never infer missing effect details. The rest uses the standard profile catalog. */
export const profileEquipmentSetCopy:Readonly<Record<string,Readonly<Record<Language,string>>>>={
  "Guard or Intercept grants +5% Armor and reduces the next heat/fire hit by 6%.": {
    "en": "Guard or Intercept grants +5% Armor and reduces the next heat/fire hit by 6%.",
    "de": "Deckung oder Abfangen gewährt +5 % Rüstung und verringert den nächsten Hitze-/Feuertreffer um 6 %.",
    "es": "Guardia o Interceptar otorga +5 % de Armadura y reduce un 6 % el siguiente golpe de calor o fuego.",
    "nl": "Dekking of Onderscheppen geeft +5% Pantser en vermindert de volgende hitte-/vuurtreffer met 6%.",
    "it": "Guardia o Intercettazione dà +5% Armatura e riduce del 6% il prossimo colpo di calore o fuoco.",
    "fr": "Garde ou Interception donne +5 % d’armure et réduit de 6 % le prochain coup de chaleur ou de feu.",
    "ru": "Защита или Перехват даёт +5% брони и ослабляет следующий удар жаром или огнём на 6%.",
    "tr": "Korunma veya Araya Girme +%5 Zırh verir ve sonraki ısı/ateş darbesini %6 azaltır.",
    "id": "Bertahan atau Mencegat memberi +5% Zirah dan mengurangi serangan panas/api berikutnya 6%.",
    "pt": "Guardar ou Interceptar concede +5% de Armadura e reduz o próximo golpe de calor/fogo em 6%.",
    "zh": "守护或拦截使护甲+5%，并使下一次高温/火焰攻击的伤害降低6%。"
  },
  "Guard or Intercept grants +6% Armor and reduces the next hazard-tagged hit...": {
    "en": "Guard or Intercept grants +6% Armor and reduces the next hazard-tagged hit...",
    "de": "Deckung oder Abfangen gewährt +6 % Rüstung und verringert den nächsten Gefahrentreffer ...",
    "es": "Guardia o Interceptar otorga +6 % de Armadura y reduce el siguiente golpe de peligro ...",
    "nl": "Dekking of Onderscheppen geeft +6% Pantser en vermindert de volgende gevarentreffer ...",
    "it": "Guardia o Intercettazione dà +6% Armatura e riduce il prossimo colpo ambientale…",
    "fr": "Garde ou Interception donne +6 % d’armure et réduit le prochain coup de danger ambiant…",
    "ru": "Защита или Перехват даёт +6% брони и ослабляет следующий удар опасной среды…",
    "tr": "Korunma veya Araya Girme +%6 Zırh verir ve sonraki tehlike türü darbeyi azaltır...",
    "id": "Bertahan atau Mencegat memberi +6% Zirah dan mengurangi serangan bertipe bahaya berikutnya...",
    "pt": "Guardar ou Interceptar concede +6% de Armadura e reduz o próximo golpe de perigo...",
    "zh": "守护或拦截使护甲+6%，并降低下一次险境攻击的伤害..."
  },
  "Guard or Intercept grants +7% Armor and reduces the next Ice/Physical heav...": {
    "en": "Guard or Intercept grants +7% Armor and reduces the next Ice/Physical heav...",
    "de": "Deckung oder Abfangen gewährt +7 % Rüstung und verringert den nächsten schweren Eis-/körperlichen Treffer ...",
    "es": "Guardia o Interceptar otorga +7 % de Armadura y reduce el siguiente golpe fuerte de hielo o físico ...",
    "nl": "Dekking of Onderscheppen geeft +7% Pantser en vermindert de volgende zware ijs-/fysieke treffer ...",
    "it": "Guardia o Intercettazione dà +7% Armatura e riduce il prossimo colpo pesante fisico o di ghiaccio…",
    "fr": "Garde ou Interception donne +7 % d’armure et réduit le prochain coup puissant physique ou de glace…",
    "ru": "Защита или Перехват даёт +7% брони и ослабляет следующий тяжёлый ледяной или физический удар…",
    "tr": "Korunma veya Araya Girme +%7 Zırh verir ve sonraki ağır Buz/Fiziksel darbeyi azaltır...",
    "id": "Bertahan atau Mencegat memberi +7% Zirah dan mengurangi serangan berat Es/Fisik berikutnya...",
    "pt": "Guardar ou Interceptar concede +7% de Armadura e reduz o próximo golpe pesado de Gelo/Físico...",
    "zh": "守护或拦截使护甲+7%，并降低下一次冰霜/物理重击..."
  },
  "Emergency heals/shields below 35% HP are 11% stronger; cleansing Dissonance makes your next shield gain +8% Ability Power.": {
    "en": "Emergency heals/shields below 35% HP are 11% stronger; cleansing Dissonance makes your next shield gain +8% Ability Power.",
    "de": "Notheilungen und -schilde unter 35 % LP sind 11 % stärker; reinigst du Dissonanz, erhält dein nächster Schild +8 % Fähigkeitskraft.",
    "es": "Las curaciones y escudos de emergencia por debajo del 35 % de PV son un 11 % más fuertes; purificar Disonancia da a tu siguiente escudo +8 % de Poder de habilidad.",
    "nl": "Noodgenezing en noodschilden onder 35% HP zijn 11% sterker; als je Dissonantie reinigt, krijgt je volgende schild +8% Vaardigheidskracht.",
    "it": "Cure e scudi d’emergenza sotto il 35% dei PS sono più forti dell’11%; purificare Dissonanza dà al prossimo scudo +8% Potere delle abilità.",
    "fr": "Les soins et boucliers d’urgence sous 35 % des PV sont 11 % plus forts ; purifier Dissonance donne à votre prochain bouclier +8 % de puissance des compétences.",
    "ru": "Экстренное лечение и щиты при здоровье ниже 35% сильнее на 11%; очищение Диссонанса даёт следующему щиту +8% силы умений.",
    "tr": "%35 Canın altındaki acil iyileştirme/kalkanlar %11 daha güçlüdür; Uyumsuzluğu arındırmak sonraki kalkanına +%8 Yetenek gücü verir.",
    "id": "Heal/perisai darurat di bawah 35% HP 11% lebih kuat; membersihkan Disonansi memberi perisai berikutnya +8% Kekuatan Ability.",
    "pt": "Curas/escudos de emergência abaixo de 35% de HP ficam 11% mais fortes; purificar Dissonância dá ao seu próximo escudo +8% de Poder de habilidade.",
    "zh": "对HP低于35%的目标，紧急治疗/护盾效果提高11%；净化不谐会使你的下一个护盾技能强度+8%。"
  },
  "Using a support skill reduces another eligible support cooldown by 8%; resolving the ordered-note mechanic grants +6% Armor for 5s.": {
    "en": "Using a support skill reduces another eligible support cooldown by 8%; resolving the ordered-note mechanic grants +6% Armor for 5s.",
    "de": "Eine Unterstützungsfertigkeit verkürzt eine andere geeignete Unterstützungs-Abklingzeit um 8 %; löst du die Mechanik der geordneten Töne, erhältst du 5 s lang +6 % Rüstung.",
    "es": "Usar una habilidad de apoyo reduce un 8 % la recarga de otra habilidad de apoyo válida; resolver la mecánica de las notas ordenadas otorga +6 % de Armadura durante 5 s.",
    "nl": "Een ondersteuningsvaardigheid verkort een andere geldige ondersteuningsafkoeltijd met 8%; als je de mechaniek van de geordende noten oplost, krijg je 5 s lang +6% Pantser.",
    "it": "Usare un’abilità di supporto riduce dell’8% un’altra ricarica di supporto valida; risolvere la sequenza di note dà +6% Armatura per 5 s.",
    "fr": "Utiliser une compétence de soutien réduit de 8 % une autre recharge de soutien éligible ; résoudre la suite de notes donne +6 % d’armure pendant 5 s.",
    "ru": "Умение поддержки сокращает перезарядку другого подходящего умения поддержки на 8%; верный порядок нот даёт +6% брони на 5 с.",
    "tr": "Destek becerisi kullanmak uygun başka bir desteğin bekleme süresini %8 azaltır; sıralı nota mekaniğini çözmek 5 sn boyunca +%6 Zırh verir.",
    "id": "Memakai skill dukungan mengurangi cooldown dukungan lain yang memenuhi syarat 8%; menuntaskan mekanik urutan nada memberi +6% Zirah selama 5 dtk.",
    "pt": "Usar uma habilidade de suporte reduz outra recarga de suporte válida em 8%; resolver a mecânica da sequência de notas concede +6% de Armadura por 5s.",
    "zh": "使用辅助技能会使另一个符合条件的辅助冷却时间缩短8%；完成音符顺序机制使护甲+6%，持续5秒。"
  },
  "Guard/Intercept grants +8% Armor; the next boss heavy or breath-line hit deals 8% less damage.": {
    "en": "Guard/Intercept grants +8% Armor; the next boss heavy or breath-line hit deals 8% less damage.",
    "de": "Deckung/Abfangen gewährt +8 % Rüstung; der nächste schwere Boss- oder Atemtreffer verursacht 8 % weniger Schaden.",
    "es": "Guardia/Interceptar otorga +8 % de Armadura; el siguiente golpe fuerte de jefe o de línea de aliento inflige un 8 % menos de daño.",
    "nl": "Dekking/Onderscheppen geeft +8% Pantser; de volgende zware baas- of ademtreffer doet 8% minder schade.",
    "it": "Guardia o Intercettazione dà +8% Armatura; il prossimo colpo pesante o soffio di un boss infligge l’8% di danni in meno.",
    "fr": "Garde ou Interception donne +8 % d’armure ; le prochain coup puissant ou souffle de boss inflige 8 % de dégâts en moins.",
    "ru": "Защита или Перехват даёт +8% брони; следующий тяжёлый удар или дыхание босса наносит на 8% меньше урона.",
    "tr": "Korunma/Araya Girme +%8 Zırh verir; bossun sonraki ağır darbesi veya nefes hattı %8 daha az hasar verir.",
    "id": "Bertahan/Mencegat memberi +8% Zirah; serangan berat atau garis napas boss berikutnya memberi 8% lebih sedikit damage.",
    "pt": "Guardar/Interceptar concede +8% de Armadura; o próximo golpe pesado ou linha de sopro do chefe causa 8% menos dano.",
    "zh": "守护/拦截使护甲+8%；下一次首领重击或吐息直线的伤害降低8%。"
  },
  "After a control skill, your next damaging skill restores 3% Max HP; against bosses it also grants +4% Armor for 4s.": {
    "en": "After a control skill, your next damaging skill restores 3% Max HP; against bosses it also grants +4% Armor for 4s.",
    "de": "Nach einer Kontrollfertigkeit stellt deine nächste Schadensfertigkeit 3 % der max. LP wieder her; gegen Bosse gewährt sie außerdem 4 s lang +4 % Rüstung.",
    "es": "Tras una habilidad de control, tu siguiente habilidad de daño restaura el 3 % de tus PV máx.; contra jefes también otorga +4 % de Armadura durante 4 s.",
    "nl": "Na een controlevaardigheid herstelt je volgende schadevaardigheid 3% van je max. HP; tegen bazen geeft ze ook 4 s lang +4% Pantser.",
    "it": "Dopo un’abilità di controllo, la prossima abilità offensiva ripristina il 3% dei PS max; contro i boss dà anche +4% Armatura per 4 s.",
    "fr": "Après une compétence de contrôle, votre prochaine compétence offensive rend 3 % des PV max ; contre les boss, elle donne aussi +4 % d’armure pendant 4 s.",
    "ru": "После умения контроля следующее атакующее умение восстанавливает 3% макс. здоровья; против боссов также даёт +4% брони на 4 с.",
    "tr": "Bir kontrol becerisinden sonra, hasar veren sonraki becerin Azami Canın %3 kadarını yeniler; bosslara karşı ayrıca 4 sn boyunca +%4 Zırh verir.",
    "id": "Setelah skill kontrol, skill damage berikutnya memulihkan 3% HP Maks; terhadap boss juga memberi +4% Zirah selama 4 dtk.",
    "pt": "Após uma habilidade de controle, sua próxima habilidade de dano restaura 3% do HP máx.; contra chefes, também concede +4% de Armadura por 4s.",
    "zh": "使用控制技能后，你的下一个伤害技能恢复3%最大HP；面对首领时还会使护甲+4%，持续4秒。"
  },
  "Applying a third distinct Hex extends your shortest active Hex by 3s and reduces boss Speed slightly for 4s.": {
    "en": "Applying a third distinct Hex extends your shortest active Hex by 3s and reduces boss Speed slightly for 4s.",
    "de": "Eine dritte unterschiedliche Verhexung verlängert deine kürzeste aktive Verhexung um 3 s und senkt das Tempo des Bosses 4 s lang leicht.",
    "es": "Aplicar un tercer Maleficio distinto alarga 3 s tu Maleficio activo más corto y reduce un poco la Velocidad del jefe durante 4 s.",
    "nl": "Een derde verschillende Vloek verlengt je kortste actieve Vloek met 3 s en verlaagt de Snelheid van de baas 4 s lang licht.",
    "it": "Applicare un terzo Maleficio diverso prolunga di 3 s il più breve tra quelli attivi e riduce un po’ la Velocità del boss per 4 s.",
    "fr": "Appliquer un troisième Maléfice distinct prolonge de 3 s votre Maléfice actif le plus court et réduit légèrement la vitesse du boss pendant 4 s.",
    "ru": "Третья отличная Порча продлевает самую короткую активную на 3 с и слегка снижает скорость босса на 4 с.",
    "tr": "Üçüncü bir farklı Lanet uygulamak, etkin en kısa Lanetini 3 sn uzatır ve bossun Hızını 4 sn boyunca biraz azaltır.",
    "id": "Memberi Kutukan ketiga yang berbeda memperpanjang Kutukan aktif terpendekmu 3 dtk dan sedikit mengurangi Kecepatan boss selama 4 dtk.",
    "pt": "Aplicar uma terceira Maldição distinta prolonga sua Maldição ativa mais curta em 3s e reduz um pouco a Velocidade do chefe por 4s.",
    "zh": "施加第三种不同的咒术时，剩余时间最短的生效咒术延长3秒，并使首领的速度略微降低，持续4秒。"
  },
  "Using a support skill reduces another eligible cooldown by 8%; surviving/avoiding an avalanche grants +6% Armor and +5% Speed for 5s.": {
    "en": "Using a support skill reduces another eligible cooldown by 8%; surviving/avoiding an avalanche grants +6% Armor and +5% Speed for 5s.",
    "de": "Eine Unterstützungsfertigkeit verkürzt eine andere geeignete Abklingzeit um 8 %; überlebst oder vermeidest du eine Lawine, erhältst du 5 s lang +6 % Rüstung und +5 % Tempo.",
    "es": "Usar una habilidad de apoyo reduce un 8 % otra recarga válida; sobrevivir a una avalancha o evitarla otorga +6 % de Armadura y +5 % de Velocidad durante 5 s.",
    "nl": "Een ondersteuningsvaardigheid verkort een andere geldige afkoeltijd met 8%; als je een lawine overleeft of ontwijkt, krijg je 5 s lang +6% Pantser en +5% Snelheid.",
    "it": "Usare un’abilità di supporto riduce dell’8% un’altra ricarica valida; superare o evitare una valanga dà +6% Armatura e +5% Velocità per 5 s.",
    "fr": "Utiliser une compétence de soutien réduit de 8 % une autre recharge éligible ; survivre à une avalanche ou l’éviter donne +6 % d’armure et +5 % de vitesse pendant 5 s.",
    "ru": "Умение поддержки сокращает другую подходящую перезарядку на 8%; пережив лавину или избежав её, вы получаете +6% брони и +5% скорости на 5 с.",
    "tr": "Destek becerisi kullanmak uygun başka bir bekleme süresini %8 azaltır; bir çığdan sağ çıkmak/kaçınmak 5 sn boyunca +%6 Zırh ve +%5 Hız verir.",
    "id": "Memakai skill dukungan mengurangi cooldown lain yang memenuhi syarat 8%; selamat dari/menghindari longsoran memberi +6% Zirah dan +5% Kecepatan selama 5 dtk.",
    "pt": "Usar uma habilidade de suporte reduz outra recarga válida em 8%; sobreviver/evitar uma avalanche concede +6% de Armadura e +5% de Velocidade por 5s.",
    "zh": "使用辅助技能会使另一个符合条件的冷却时间缩短8%；挺过/避开雪崩使护甲+6%，速度+5%，持续5秒。"
  }
};
