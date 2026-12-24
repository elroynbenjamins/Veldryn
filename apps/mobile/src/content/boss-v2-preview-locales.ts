import {withIndonesian} from '../i18n/indonesian';
/**
 * Unmounted Boss 2.0 presentation catalogue. Only translated, fixed IDs are
 * shown; never render client-authored casts, RNG, stat coefficients or rewards.
 * Server must authenticate and verify the persisted snapshot first.
 */
export const BOSS_V2_PREVIEW_PUBLIC_ENABLED=false as const;
export const BOSS_V2_CAST_IDS=[
 'ROOT_V2_LIVING_BARK','BELL_V2_SOUL_CURSE','BELL_V2_VEIL_MIRROR',
 'SOLAR_V2_SUNFALL','SPHINX_V2_MIRAGE',
 'BELLBEAST_V2_SHATTER','CANTOR_V2_DISSONANCE',
 // World Boss V2
 'WB_HOLLOWROOT_V2_ROOT_GRASP','WB_HOLLOWROOT_V2_BARK_SHELL',
 'WB_SUNSCAR_V2_MOLTEN_ERUPTION',
 'WB_FROSTMARCH_V2_GLACIAL_HOWL','WB_FROSTMARCH_V2_PERMAFROST',
 // Party Event Boss V2
 'PE_V2_RALLY_CLEAVE','PE_V2_IRON_BARRICADE',
 'PE_V2_RENDING_HOWL','PE_V2_HUNTER_LUNGE',
 'PE_V2_RUNE_STORM','PE_V2_STONE_HEART',
 'PE_V2_SHADOW_ECHO','PE_V2_MIRROR_VEIL',
] as const;
export type BossV2CastId=typeof BOSS_V2_CAST_IDS[number];
export type BossV2Locale='en'|'es'|'de'|'ru'|'tr'|'id'|'zh';
type CounterType='shield'|'curse'|'interrupt';
const COUNTER_TYPE:Readonly<Record<BossV2CastId,CounterType>>={
 ROOT_V2_LIVING_BARK:'shield',BELL_V2_SOUL_CURSE:'curse',
 BELL_V2_VEIL_MIRROR:'shield',SOLAR_V2_SUNFALL:'interrupt',
 SPHINX_V2_MIRAGE:'shield',BELLBEAST_V2_SHATTER:'interrupt',
 CANTOR_V2_DISSONANCE:'interrupt',
 // World Boss V2
 WB_HOLLOWROOT_V2_ROOT_GRASP:'interrupt',WB_HOLLOWROOT_V2_BARK_SHELL:'shield',
 WB_SUNSCAR_V2_MOLTEN_ERUPTION:'interrupt',
 WB_FROSTMARCH_V2_GLACIAL_HOWL:'interrupt',WB_FROSTMARCH_V2_PERMAFROST:'shield',
 // Party Event Boss V2
 PE_V2_RALLY_CLEAVE:'interrupt',PE_V2_IRON_BARRICADE:'shield',
 PE_V2_RENDING_HOWL:'interrupt',PE_V2_HUNTER_LUNGE:'interrupt',
 PE_V2_RUNE_STORM:'interrupt',PE_V2_STONE_HEART:'shield',
 PE_V2_SHADOW_ECHO:'interrupt',PE_V2_MIRROR_VEIL:'shield',
};
type Words={
 title:string;phase:string;interruptible:string;uninterruptible:string;
 upcoming:string;remaining:string;resolving:string;complete:string;legacyMoves:string;idleCast:string;idleTiming:string;
 casts:Record<BossV2CastId,readonly [string,string]>;
 responses:Record<CounterType,readonly [string,string]>;
};
const LANG:Record<BossV2Locale,Words>=withIndonesian<Record<Exclude<BossV2Locale,'id'|'zh'>,Words>>({
 en:{
  idleCast:'No incoming cast',idleTiming:'Waiting for enemy action',title:'Boss mechanics',phase:'Phase',interruptible:'Interruptible',
  uninterruptible:'Cannot interrupt',upcoming:'Watch for',remaining:'Cast remaining',
  resolving:'Cast resolving',complete:'Latest phase',
  legacyMoves:'Existing boss attacks and phases still apply.',
  casts:{
   ROOT_V2_LIVING_BARK:['Living Bark','Roots harden around the boss.'],
   BELL_V2_SOUL_CURSE:['Soul Curse','The bell marks its next target.'],
   BELL_V2_VEIL_MIRROR:['Veil Mirror','A mirror forms around the bell.'],
   SOLAR_V2_SUNFALL:['Sunfall','The buried sun begins to flare.'],
   SPHINX_V2_MIRAGE:['Mirage Veil','Reflections gather around the Sphinx.'],
   BELLBEAST_V2_SHATTER:['Glacial Shatter','The Bellbeast prepares a heavy strike.'],
   CANTOR_V2_DISSONANCE:['Deep Dissonance','The Cantor begins a dissonant chorus.'],
   // World Boss V2
   WB_HOLLOWROOT_V2_ROOT_GRASP:['Deep Root Grasp','Ancient roots stir beneath the battlefield.'],
   WB_HOLLOWROOT_V2_BARK_SHELL:['Ironbark Shell','The ancient hardens its bark.'],
   WB_SUNSCAR_V2_MOLTEN_ERUPTION:['Molten Eruption','Magma pools beneath the titan.'],
   WB_FROSTMARCH_V2_GLACIAL_HOWL:['Glacial Howl','The sentinel draws a frigid breath.'],
   WB_FROSTMARCH_V2_PERMAFROST:['Permafrost Shell','Frost crystallizes around the sentinel.'],
   // Party Event Boss V2
   PE_V2_RALLY_CLEAVE:['Rallying Cleave','The captain raises a blade.'],
   PE_V2_IRON_BARRICADE:['Iron Barricade','The captain braces behind a shield.'],
   PE_V2_RENDING_HOWL:['Rending Howl','The alpha throws back its head.'],
   PE_V2_HUNTER_LUNGE:['Hunter Lunge','The alpha crouches low.'],
   PE_V2_RUNE_STORM:['Rune Storm','Runes ignite in the air.'],
   PE_V2_STONE_HEART:['Stone Heart','Stone hardens over the guardian.'],
   PE_V2_SHADOW_ECHO:['Shadow Echo','Shadows ripple outward.'],
   PE_V2_MIRROR_VEIL:['Mirror Veil','Light twists into a mirror.'],
  },
  responses:{
   shield:['Break the shield with steady attacks.','Save a strong hit for the next opening.'],
   curse:['Ward or cleanse the weakening curse.','Stay defensive until the effect expires.'],
   interrupt:['Interrupt the cast if you can.','Guard, recover, and time your healing if you cannot.'],
  },
 },
 es:{
  idleCast:'Sin ataque en preparación',idleTiming:'Esperando la acción del enemigo',title:'Mecánicas del jefe',phase:'Fase',interruptible:'Se puede interrumpir',
  uninterruptible:'No se puede interrumpir',upcoming:'Presta atención a',
  remaining:'Tiempo de lanzamiento',resolving:'Resolviendo lanzamiento',complete:'Última fase',
  legacyMoves:'Los ataques y fases anteriores del jefe siguen activos.',
  casts:{
   ROOT_V2_LIVING_BARK:['Corteza viviente','Las raíces endurecen al jefe.'],
   BELL_V2_SOUL_CURSE:['Maldición del alma','La campana marca a su próximo objetivo.'],
   BELL_V2_VEIL_MIRROR:['Espejo del velo','Un espejo rodea la campana.'],
   SOLAR_V2_SUNFALL:['Caída solar','El sol enterrado empieza a brillar.'],
   SPHINX_V2_MIRAGE:['Velo de espejismos','Aparecen reflejos en torno a la esfinge.'],
   BELLBEAST_V2_SHATTER:['Fractura glacial','La bestia prepara un fuerte golpe.'],
   CANTOR_V2_DISSONANCE:['Disonancia profunda','El cantor comienza un coro disonante.'],
   WB_HOLLOWROOT_V2_ROOT_GRASP:['Agarre de raíces','Las raíces se agitan bajo el campo de batalla.'],
   WB_HOLLOWROOT_V2_BARK_SHELL:['Escudo de corteza','El ancestral endurece su corteza.'],
   WB_SUNSCAR_V2_MOLTEN_ERUPTION:['Erupción fundida','El magma se acumula bajo el titán.'],
   WB_FROSTMARCH_V2_GLACIAL_HOWL:['Aullido glacial','El centinela aspira un aliento gélido.'],
   WB_FROSTMARCH_V2_PERMAFROST:['Escudo de permafrost','El hielo cristaliza alrededor del centinela.'],
   PE_V2_RALLY_CLEAVE:['Golpe de reagrupamiento','El capitán levanta su espada.'],
   PE_V2_IRON_BARRICADE:['Barricada de hierro','El capitán se atrinchera.'],
   PE_V2_RENDING_HOWL:['Aullido desgarrador','El alfa echa la cabeza atrás.'],
   PE_V2_HUNTER_LUNGE:['Embestida del cazador','El alfa se agacha.'],
   PE_V2_RUNE_STORM:['Tormenta de runas','Las runas se encienden en el aire.'],
   PE_V2_STONE_HEART:['Corazón de piedra','La piedra endurece al guardián.'],
   PE_V2_SHADOW_ECHO:['Eco de sombra','Las sombras se expanden.'],
   PE_V2_MIRROR_VEIL:['Velo espejo','La luz se retuerce en un espejo.'],
  },
  responses:{
   shield:['Rompe el escudo con ataques constantes.','Reserva un golpe fuerte para la próxima apertura.'],
   curse:['Protege o disipa la maldición.','Defiéndete hasta que termine el efecto.'],
   interrupt:['Interrumpe el lanzamiento si puedes.','Bloquea, recupérate y cura a tiempo si no puedes.'],
  },
 },
 de:{
  idleCast:'Kein bevorstehender Zauber',idleTiming:'Warte auf die Gegneraktion',title:'Bossmechaniken',phase:'Phase',interruptible:'Unterbrechbar',
  uninterruptible:'Nicht unterbrechbar',upcoming:'Achte auf',
  remaining:'Verbleibende Zauberzeit',resolving:'Zauber wird ausgelöst',complete:'Letzte Phase',
  legacyMoves:'Bisherige Bossangriffe und Phasen bleiben aktiv.',
  casts:{
   ROOT_V2_LIVING_BARK:['Lebende Rinde','Wurzeln verhärten den Boss.'],
   BELL_V2_SOUL_CURSE:['Seelenfluch','Die Glocke markiert ihr nächstes Ziel.'],
   BELL_V2_VEIL_MIRROR:['Schleierspiegel','Ein Spiegel umhüllt die Glocke.'],
   SOLAR_V2_SUNFALL:['Sonnensturz','Die vergrabene Sonne beginnt zu glühen.'],
   SPHINX_V2_MIRAGE:['Trugbildschleier','Spiegelbilder sammeln sich um die Sphinx.'],
   BELLBEAST_V2_SHATTER:['Gletscherbruch','Das Glockenbiest holt zu einem schweren Schlag aus.'],
   CANTOR_V2_DISSONANCE:['Tiefe Dissonanz','Der Kantor stimmt einen schiefen Chor an.'],
   WB_HOLLOWROOT_V2_ROOT_GRASP:['Tiefe Wurzelumklammerung','Uralte Wurzeln rühren sich unter dem Schlachtfeld.'],
   WB_HOLLOWROOT_V2_BARK_SHELL:['Eisenrindenpanzer','Der Alte verhärtet seine Rinde.'],
   WB_SUNSCAR_V2_MOLTEN_ERUPTION:['Glutausbruch','Magma sammelt sich unter dem Titan.'],
   WB_FROSTMARCH_V2_GLACIAL_HOWL:['Gletschergeheul','Der Wächter holt eisig Atem.'],
   WB_FROSTMARCH_V2_PERMAFROST:['Dauerfrostpanzer','Eis kristallisiert um den Wächter.'],
   PE_V2_RALLY_CLEAVE:['Sammelhieb','Der Kapitän hebt seine Klinge.'],
   PE_V2_IRON_BARRICADE:['Eiserne Barrikade','Der Kapitän verschanzt sich.'],
   PE_V2_RENDING_HOWL:['Zerreißendes Heulen','Das Alpha wirft den Kopf zurück.'],
   PE_V2_HUNTER_LUNGE:['Jägersprung','Das Alpha duckt sich.'],
   PE_V2_RUNE_STORM:['Runensturm','Runen entzünden sich in der Luft.'],
   PE_V2_STONE_HEART:['Steinherz','Stein verhärtet den Wächter.'],
   PE_V2_SHADOW_ECHO:['Schattenecho','Schatten breiten sich aus.'],
   PE_V2_MIRROR_VEIL:['Spiegelschleier','Licht formt sich zu einem Spiegel.'],
  },
  responses:{
   shield:['Durchbrich den Schild mit stetigen Treffern.','Spare einen starken Treffer für das nächste Zeitfenster.'],
   curse:['Schütze dich oder entferne den Fluch.','Verteidige dich, bis der Effekt endet.'],
   interrupt:['Unterbrich den Zauber, wenn möglich.','Sonst blocken, erholen und rechtzeitig heilen.'],
  },
 },
 ru:{
  idleCast:'Нет готовящегося умения',idleTiming:'Ожидание действия противника',title:'Механики босса',phase:'Фаза',interruptible:'Можно прервать',
  uninterruptible:'Нельзя прервать',upcoming:'Ожидайте',
  remaining:'Осталось до применения',resolving:'Применение умения',complete:'Последняя фаза',
  legacyMoves:'Прежние атаки и фазы босса остаются активными.',
  casts:{
   ROOT_V2_LIVING_BARK:['Живая кора','Корни укрепляют защиту босса.'],
   BELL_V2_SOUL_CURSE:['Проклятие души','Колокол отмечает следующую цель.'],
   BELL_V2_VEIL_MIRROR:['Зеркало завесы','Колокол окружает зеркальная завеса.'],
   SOLAR_V2_SUNFALL:['Падение солнца','Погребённое солнце разгорается.'],
   SPHINX_V2_MIRAGE:['Завеса миражей','Вокруг сфинкса собираются отражения.'],
   BELLBEAST_V2_SHATTER:['Ледяной раскол','Зверь готовит мощный удар.'],
   CANTOR_V2_DISSONANCE:['Глубокий диссонанс','Певец начинает мрачный хор.'],
   WB_HOLLOWROOT_V2_ROOT_GRASP:['Хватка древних корней','Корни шевелятся под полем боя.'],
   WB_HOLLOWROOT_V2_BARK_SHELL:['Железная кора','Древний укрепляет свою кору.'],
   WB_SUNSCAR_V2_MOLTEN_ERUPTION:['Расплавленное извержение','Магма скапливается под титаном.'],
   WB_FROSTMARCH_V2_GLACIAL_HOWL:['Ледяной вой','Страж вдыхает морозный воздух.'],
   WB_FROSTMARCH_V2_PERMAFROST:['Вечная мерзлота','Лёд кристаллизуется вокруг стража.'],
   PE_V2_RALLY_CLEAVE:['Сплачивающий удар','Капитан поднимает клинок.'],
   PE_V2_IRON_BARRICADE:['Железная баррикада','Капитан прячется за щитом.'],
   PE_V2_RENDING_HOWL:['Раздирающий вой','Альфа запрокидывает голову.'],
   PE_V2_HUNTER_LUNGE:['Выпад охотника','Альфа пригибается.'],
   PE_V2_RUNE_STORM:['Рунный шторм','Руны вспыхивают в воздухе.'],
   PE_V2_STONE_HEART:['Каменное сердце','Камень укрепляет стража.'],
   PE_V2_SHADOW_ECHO:['Теневое эхо','Тени расходятся волнами.'],
   PE_V2_MIRROR_VEIL:['Зеркальная завеса','Свет формирует зеркало.'],
  },
  responses:{
   shield:['Пробивайте щит регулярными атаками.','Приберегите сильный удар для следующего окна.'],
   curse:['Защититесь или снимите проклятие.','Обороняйтесь, пока эффект не исчезнет.'],
   interrupt:['Прервите умение, если можете.','Иначе защититесь, восстановитесь и вовремя лечитесь.'],
  },
 },
 tr:{
  idleCast:'Hazırlanan yetenek yok',idleTiming:'Düşman eylemi bekleniyor',title:'Boss mekanikleri',phase:'Aşama',interruptible:'Kesilebilir',
  uninterruptible:'Kesilemez',upcoming:'Dikkat et',remaining:'Kalan kullanım süresi',
  resolving:'Yetenek gerçekleşiyor',complete:'Son aşama',
  legacyMoves:'Önceki boss saldırıları ve aşamaları da etkin.',
  casts:{
   ROOT_V2_LIVING_BARK:['Canlı Kabuk','Kökler bossun etrafında sertleşiyor.'],
   BELL_V2_SOUL_CURSE:['Ruh Laneti','Çan sonraki hedefini işaretliyor.'],
   BELL_V2_VEIL_MIRROR:['Perde Aynası','Çanın çevresinde bir ayna oluşuyor.'],
   SOLAR_V2_SUNFALL:['Güneş Düşüşü','Gömülü güneş parlamaya başlıyor.'],
   SPHINX_V2_MIRAGE:['Serap Perdesi','Sfenksin çevresinde yansımalar beliriyor.'],
   BELLBEAST_V2_SHATTER:['Buzul Parçalanması','Çan canavarı ağır bir darbeye hazırlanıyor.'],
   CANTOR_V2_DISSONANCE:['Derin Uyumsuzluk','Kantor uyumsuz bir ezgiye başlıyor.'],
   WB_HOLLOWROOT_V2_ROOT_GRASP:['Derin Kök Kavrayışı','Kadim kökler savaş alanının altında kıpırdıyor.'],
   WB_HOLLOWROOT_V2_BARK_SHELL:['Demir Kabuk Zırhı','Kadim kabuğunu sertleştiriyor.'],
   WB_SUNSCAR_V2_MOLTEN_ERUPTION:['Eriyik Patlama','Magma titanın altında birikiyor.'],
   WB_FROSTMARCH_V2_GLACIAL_HOWL:['Buzul Uluması','Nöbetçi buz gibi bir nefes çekiyor.'],
   WB_FROSTMARCH_V2_PERMAFROST:['Kalıcı Don Kabuğu','Buz nöbetçinin çevresinde kristalleşiyor.'],
   PE_V2_RALLY_CLEAVE:['Toplayıcı Darbe','Kaptan kılıcını kaldırıyor.'],
   PE_V2_IRON_BARRICADE:['Demir Barikat','Kaptan kalkanının arkasına sığınıyor.'],
   PE_V2_RENDING_HOWL:['Parçalayıcı Uluma','Alfa başını geriye atıyor.'],
   PE_V2_HUNTER_LUNGE:['Avcı Atılışı','Alfa eğiliyor.'],
   PE_V2_RUNE_STORM:['Rün Fırtınası','Havada rünler tutuşuyor.'],
   PE_V2_STONE_HEART:['Taş Kalp','Taş koruyucuyu sertleştiriyor.'],
   PE_V2_SHADOW_ECHO:['Gölge Yankısı','Gölgeler dalgalanarak yayılıyor.'],
   PE_V2_MIRROR_VEIL:['Ayna Perdesi','Işık bir aynaya dönüşüyor.'],
  },
  responses:{
   shield:['Düzenli saldırılarla kalkanı kır.','Güçlü saldırını sonraki açık için sakla.'],
   curse:['Lanetten korun veya onu temizle.','Etki bitene kadar savunmada kal.'],
   interrupt:['Mümkünse yeteneği kes.','Kesemiyorsan savun, toparlan ve zamanında iyileş.'],
  },
 },
});
export const bossV2Locale=(raw:string):BossV2Locale=>{
 const value=raw.toLowerCase().split(/[-_]/)[0];
 return (['en','es','de','ru','tr','id','zh'] as string[]).includes(value)
  ?value as BossV2Locale:'en';
};
export function bossV2Words(locale:string){return LANG[bossV2Locale(locale)];}
export function bossV2LocalizedCast(id:string,locale:string){
 if(!(BOSS_V2_CAST_IDS as readonly string[]).includes(id))return null;
 const key=id as BossV2CastId,words=bossV2Words(locale);
 const [name,tell]=words.casts[key];
 const [counter,fallback]=words.responses[COUNTER_TYPE[key]];
 return {name,tell,counter,fallback};
}
