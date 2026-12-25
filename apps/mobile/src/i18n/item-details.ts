import {CODEX_TEMPLATES,CODEX_USE_TEMPLATES} from './content-templates';
import {properName,templateText} from './gap-fill';
import {createSourceTranslator,type TranslationRow} from './source-catalog';
import type {Language} from './languages';
import {worldBossRollLineText} from './world-boss-live';

export const itemDetailRows={
 'gear':['Ausrüstung','Equipo','Uitrusting','Equipaggiamento','Équipement'],
 'tool':['Werkzeug','Herramienta','Gereedschap','Attrezzo','Outil'],
 'food':['Nahrung','Comida','Voedsel','Cibo','Nourriture'],
 'gem':['Edelstein','Gema','Edelsteen','Gemma','Gemme'],
 'material':['Material','Material','Materiaal','Materiale','Matériau'],
 'weapon':['Waffe','Arma','Wapen','Arma','Arme'],
 'equipment':['Ausrüstung','Equipo','Uitrusting','Equipaggiamento','Équipement'],
 'common':['Gewöhnlich','Común','Gewoon','Comune','Commun'],
 'uncommon':['Ungewöhnlich','Poco común','Ongewoon','Non comune','Peu commun'],
 'rare':['Selten','Raro','Zeldzaam','Raro','Rare'],
 'epic':['Episch','Épico','Episch','Epico','Épique'],
 'legendary':['Legendär','Legendario','Legendarisch','Leggendario','Légendaire'],
 'mythic':['Mythisch','Mítico','Mythisch','Mitico','Mythique'],
 'Attack':['Angriff','Ataque','Aanval','Attacco','Attaque'],
 'Defense':['Verteidigung','Defensa','Verdediging','Difesa','Défense'],
 'Hp':['LP','PV','LP','PV','PV'],
 'ATK':['ANG','ATQ','AAN','ATT','ATQ'],
 'DEF':['VER','DEF','VER','DIF','DÉF'],
 'HP':['LP','PV','LP','PV','PV'],
 'PWR':['KRAFT','POD','KRACHT','POT','PUIS'],
 'Owned · {total} total · {carried} carried · {banked} banked':['Besitz · {total} gesamt · {carried} im Inventar · {banked} in der Bank','En posesión · {total} en total · {carried} en inventario · {banked} en el banco','In bezit · {total} totaal · {carried} bij je · {banked} in de bank','Posseduti · {total} totali · {carried} in inventario · {banked} in banca','Possédés · {total} au total · {carried} en inventaire · {banked} en banque'],
 'Empty {slot} slot':['Leerer Platz: {slot}','Ranura vacía: {slot}','Leeg vak: {slot}','Slot vuoto: {slot}','Emplacement vide : {slot}'],
 'After equip · ATK {attack} · DEF {defense} · HP {hp} · PWR {power}':['Nach Ausrüsten · ANG {attack} · VER {defense} · LP {hp} · KRAFT {power}','Tras equipar · ATQ {attack} · DEF {defense} · PV {hp} · POD {power}','Na uitrusten · AAN {attack} · VER {defense} · LP {hp} · KRACHT {power}','Dopo equipaggiamento · ATT {attack} · DIF {defense} · PV {hp} · POT {power}','Après équipement · ATQ {attack} · DÉF {defense} · PV {hp} · PUIS {power}'],
 'TO +{rank} FROM CURRENT RANK':['VOM AKTUELLEN RANG AUF +{rank}','DEL RANGO ACTUAL A +{rank}','VAN HUIDIGE RANG NAAR +{rank}','DAL GRADO ATTUALE A +{rank}','DU RANG ACTUEL À +{rank}'],
 '{pieces} pieces · {bonus}':['{pieces} Teile · {bonus}','{pieces} piezas · {bonus}','{pieces} delen · {bonus}','{pieces} pezzi · {bonus}','{pieces} pièces · {bonus}'],
 'Next · {pieces} pieces · {bonus}':['Nächster Bonus · {pieces} Teile · {bonus}','Próxima bonificación · {pieces} piezas · {bonus}','Volgende · {pieces} delen · {bonus}','Prossimo · {pieces} pezzi · {bonus}','Suivant · {pieces} pièces · {bonus}'],
 'HOOK':['AUSLÖSER','ACTIVADOR','TRIGGER','ATTIVATORE','DÉCLENCHEUR'],
 '2/4/8/10 always-on V33 bonuses are live in stats/combat. 6pc conditional text is preserved as a trigger hook until its exact skill/ally/barrier event exists.':['Die dauerhaften V33-Boni für 2/4/8/10 Teile wirken auf Werte und Kampf. Der bedingte 6-Teile-Bonus ist vorgemerkt, bis das passende Fertigkeits-, Verbündeten- oder Barrierenereignis verfügbar ist.','Las bonificaciones permanentes V33 de 2/4/8/10 piezas se aplican a las estadísticas y al combate. La descripción de la bonificación condicional de 6 piezas se conserva como activador pendiente hasta que exista el evento correspondiente de habilidad, aliado o barrera.','De permanente V33-bonussen voor 2/4/8/10 delen werken in statistieken en gevechten. De voorwaardelijke bonus voor 6 delen wacht op de bijbehorende vaardigheids-, bondgenoot- of barrièregebeurtenis.','I bonus permanenti V33 da 2/4/8/10 pezzi sono attivi nelle statistiche e in combattimento. Il bonus condizionale da 6 pezzi resta in attesa del relativo evento di abilità, alleato o barriera.','Les bonus permanents V33 de 2/4/8/10 pièces sont actifs dans les statistiques et les combats. Le bonus conditionnel de 6 pièces reste en attente de son événement de compétence, allié ou barrière.'],
 '{skill} · Character Lv {level} · {gold} gold':['{skill} · Charakterstufe {level} · {gold} Gold','{skill} · Personaje niv. {level} · {gold} de oro','{skill} · Personageniveau {level} · {gold} goud','{skill} · Personaggio liv. {level} · {gold} oro','{skill} · Personnage niv. {level} · {gold} or'],
 'BLOCKERS: {count}':['HINDERNISSE: {count}','REQUISITOS PENDIENTES: {count}','BLOKKADES: {count}','OSTACOLI: {count}','OBSTACLES : {count}'],
 'Find {item}':['{item} finden','Buscar {item}','{item} vinden','Trova {item}','Trouver {item}'],
 '{count} missing · {source}':['{count} fehlen · {source}','Faltan {count} · {source}','{count} ontbreken · {source}','Ne mancano {count} · {source}','{count} manquants · {source}'],
 '{owned}/{required} owned':['{owned}/{required} im Besitz','{owned}/{required} disponibles','{owned}/{required} in bezit','{owned}/{required} posseduti','{owned}/{required} possédés'],
 'Current +{rank}':['Aktuell +{rank}','Actual +{rank}','Huidig +{rank}','Attuale +{rank}','Actuel +{rank}'],
 'Next attempt · {gold} gold · {dust} × Tempering Dust':['Nächster Versuch · {gold} Gold · {dust} × Härtungsstaub','Siguiente intento · {gold} de oro · {dust} × Polvo de templado','Volgende poging · {gold} goud · {dust} × Hardingsstof','Prossimo tentativo · {gold} oro · {dust} × Polvere da tempra','Prochaine tentative · {gold} or · {dust} × Poussière de trempe'],
 'Pity bonus active · failed attempts: {count}.':['Ausgleichsbonus aktiv · Fehlversuche: {count}.','Bonificación de compensación activa · intentos fallidos: {count}.','Compensatiebonus actief · mislukte pogingen: {count}.','Bonus di compensazione attivo · tentativi falliti: {count}.','Bonus de compensation actif · tentatives échouées : {count}.'],
 '{filled}/{capacity} filled · 1 Stat + 1 Effect':['{filled}/{capacity} belegt · 1 Wert + 1 Effekt','{filled}/{capacity} ocupados · 1 estadística + 1 efecto','{filled}/{capacity} gevuld · 1 statistiek + 1 effect','{filled}/{capacity} occupati · 1 statistica + 1 effetto','{filled}/{capacity} occupés · 1 statistique + 1 effet'],
 'Stat · {gem}':['Wert · {gem}','Estadística · {gem}','Statistiek · {gem}','Statistica · {gem}','Statistique · {gem}'],
 'Effect · {gem}':['Effekt · {gem}','Efecto · {gem}','Effect · {gem}','Effetto · {gem}','Effet · {gem}'],
 'Hide other sources for {item}':['Weitere Quellen für {item} ausblenden','Ocultar otras fuentes de {item}','Andere bronnen voor {item} verbergen','Nascondi altre fonti di {item}','Masquer les autres sources de {item}'],
 'Show other sources for {item}':['Weitere Quellen für {item} anzeigen','Mostrar otras fuentes de {item}','Andere bronnen voor {item} tonen','Mostra altre fonti di {item}','Afficher les autres sources de {item}'],
 'Other sources · {count}':['Weitere Quellen · {count}','Otras fuentes · {count}','Andere bronnen · {count}','Altre fonti · {count}','Autres sources · {count}'],
 'Open {name}':['{name} öffnen','Abrir {name}','{name} openen','Apri {name}','Ouvrir {name}'],
 '{skill} Lv {level} · needs {quantity}':['{skill} St. {level} · benötigt {quantity}','{skill} niv. {level} · requiere {quantity}','{skill} niv. {level} · vereist {quantity}','{skill} liv. {level} · richiede {quantity}','{skill} niv. {level} · nécessite {quantity}'],
 'More recipes: {count}':['Weitere Rezepte: {count}','Más recetas: {count}','Meer recepten: {count}','Altre ricette: {count}','Autres recettes : {count}'],
 'Sell value · {gold} gold each':['Verkaufswert · je {gold} Gold','Valor de venta · {gold} de oro por unidad','Verkoopwaarde · {gold} goud per stuk','Valore di vendita · {gold} oro ciascuno','Valeur de vente · {gold} or par unité'],
 'PRIMARY':['HAUPTQUELLE','PRINCIPAL','PRIMAIR','PRINCIPALE','PRINCIPALE'],
 '{type} source: {name}':['Quelle ({type}): {name}','Fuente ({type}): {name}','Bron ({type}): {name}','Fonte ({type}): {name}','Source ({type}) : {name}'],
 'Starting equipment':['Startausrüstung','Equipo inicial','Beginuitrusting','Equipaggiamento iniziale','Équipement de départ'],
 'Granted by a matching class loadout.':['Teil der Startausrüstung einer passenden Klasse.','Se obtiene con la configuración de equipo de una clase compatible.','Onderdeel van de uitrusting van een passende klasse.','Fornito con l’equipaggiamento di una classe compatibile.','Fourni avec l’équipement d’une classe compatible.'],
 'Requires character Lv {level}':['Erfordert Charakterstufe {level}','Requiere personaje de nivel {level}','Vereist personageniveau {level}','Richiede personaggio di liv. {level}','Nécessite un personnage de niv. {level}'],
 'Readiness +{value}':['Bereitschaft +{value}','Preparación +{value}','Paraatheid +{value}','Preparazione +{value}','Préparation +{value}'],
 'Restores {value} HP':['Stellt {value} LP wieder her','Restaura {value} PV','Herstelt {value} LP','Ripristina {value} PV','Restaure {value} PV'],
 '{skill} tool · Tier {tier}':['Werkzeug für {skill} · Stufe {tier}','Herramienta de {skill} · Categoría {tier}','Gereedschap voor {skill} · Klasse {tier}','Attrezzo per {skill} · Fascia {tier}','Outil de {skill} · Palier {tier}'],
 '{value}% shorter base action time':['{value}% kürzere Basisaktionszeit','Tiempo base de acción reducido un {value} %','{value}% kortere basisactietijd','Tempo base d’azione ridotto del {value}%','Durée de base des actions réduite de {value} %'],
 'Baseline action time':['Basisaktionszeit','Tiempo base de acción','Basisactietijd','Tempo base d’azione','Durée de base des actions'],
 'Stat Gem · +{value}% {stat} when socketed':['Werteedelstein · +{value}% {stat} beim Einsetzen','Gema de estadística · +{value} % de {stat} al engarzarla','Statistiekedelsteen · +{value}% {stat} na plaatsen','Gemma statistica · +{value}% {stat} se incastonata','Gemme de statistique · +{value} % {stat} une fois sertie'],
 'Effect Gem · {effect}':['Effektedelstein · {effect}','Gema de efecto · {effect}','Effectedelsteen · {effect}','Gemma effetto · {effect}','Gemme d’effet · {effect}'],
 'Salvage: {quantity}× {item}':['Verwertung: {quantity}× {item}','Desmontaje: {quantity}× {item}','Ontmantelen: {quantity}× {item}','Recupero: {quantity}× {item}','Recyclage : {quantity}× {item}'],
 '{skill} Lv {level} · {gold} gold':['{skill} St. {level} · {gold} Gold','{skill} niv. {level} · {gold} de oro','{skill} niv. {level} · {gold} goud','{skill} liv. {level} · {gold} oro','{skill} niv. {level} · {gold} or'],
 '{skill} Lv {level} · {region}':['{skill} St. {level} · {region}','{skill} niv. {level} · {region}','{skill} niv. {level} · {region}','{skill} liv. {level} · {region}','{skill} niv. {level} · {region}'],
 '{region} · Lv {level} · {chance} drop':['{region} · St. {level} · {chance} Beutechance','{region} · niv. {level} · {chance} de probabilidad de obtención','{region} · niv. {level} · {chance} buitkans','{region} · liv. {level} · {chance} bottino','{region} · niv. {level} · {chance} de butin'],
 'Open {name} in {region}.':['{name} in {region} öffnen.','Abrir {name} en {region}.','{name} in {region} openen.','Apri {name} in {region}.','Ouvrir {name} dans {region}.'],
 'Open {name}.':['{name} öffnen.','Abrir {name}.','{name} openen.','Apri {name}.','Ouvrir {name}.'],
} as const satisfies Record<string,TranslationRow>;

export const itemDetailText=createSourceTranslator(itemDetailRows);

// These patterns apply only to authored inspector descriptions, and leave the names of items, monsters and places to properName.
const patterns:ReadonlyArray<readonly [RegExp,keyof typeof itemDetailRows,readonly string[]]>=[
 [/^Requires character Lv (\d+)$/,'Requires character Lv {level}',['level']],
 [/^Readiness \+(\d+)$/,'Readiness +{value}',['value']],
 [/^Restores (\d+) HP$/,'Restores {value} HP',['value']],
 [/^(.+) tool · Tier (\d+)$/,'{skill} tool · Tier {tier}',['skill','tier']],
 [/^(\d+)% shorter base action time$/,'{value}% shorter base action time',['value']],
 [/^Stat Gem · \+(\d+)% (.+) when socketed$/,'Stat Gem · +{value}% {stat} when socketed',['value','stat']],
 [/^Effect Gem · (.+)$/,'Effect Gem · {effect}',['effect']],
 [/^Salvage: (\d+)× (.+)$/,'Salvage: {quantity}× {item}',['quantity','item']],
 [/^(.+) Lv (\d+) · (\d+) gold$/,'{skill} Lv {level} · {gold} gold',['skill','level','gold']],
 [/^(.+) · Lv (\d+) · ([\d.]+%) drop$/,'{region} · Lv {level} · {chance} drop',['region','level','chance']],
 [/^(.+) Lv (\d+) · (.+)$/,'{skill} Lv {level} · {region}',['skill','level','region']],
 [/^Open (.+) in (.+)\.$/,'Open {name} in {region}.',['name','region']],
 [/^Open ([A-Z][^.]*)\.$/,'Open {name}.',['name']],
];
export function itemDetailContent(language:Language,value:string,localize:(value:string)=>string):string{
 if(Object.prototype.hasOwnProperty.call(itemDetailRows,value))return itemDetailText(language,value);
 const label=Object.keys(itemDetailRows).find(key=>!key.includes('{')&&key.toLowerCase()===value.toLowerCase());
 if(label)return itemDetailText(language,label);
 const roll=worldBossRollLineText(language,value);
 if(roll)return roll;
 for(const [pattern,key,names] of patterns){
  const match=pattern.exec(value);
  if(!match)continue;
  const params:Record<string,string>={};
  // An item, a monster or a place takes its own name in this language; skills, stats and effects are texts of their own.
  names.forEach((name,index)=>{params[name]=['skill','stat','effect'].includes(name)?itemDetailContent(language,match[index+1],localize):['item','name','region'].includes(name)?properName(language,match[index+1]):match[index+1];});
  return itemDetailText(language,key,params);
 }
 return localize(value);
}

/** One gap row per composed Codex sentence; a list of resource uses is translated part by part. */
function codexTemplateContent(language:Language,value:string,localize:(value:string)=>string):string{
 const exact=itemDetailContent(language,value,localize);
 if(exact!==value)return exact;
 // Codex sources name crafts and materials in lower case ("Only warrior characters …").
 const name=(source:string):string=>{
  const parts=source.split(' · ');
  if(parts.length>1)return parts.map(name).join(' · ');
  const direct=itemDetailContent(language,source,localize);
  if(direct!==source)return direct;
  const title=source.replace(/\b\w/g,letter=>letter.toUpperCase());
  const titled=title===source?source:itemDetailContent(language,title,localize);
  return titled===title?source:titled;
 };
 const whole=templateText(language,CODEX_TEMPLATES,value,name);
 if(whole!==undefined)return whole;
 const parts=value.split(' · ').map(part=>{const translated=name(part);return translated!==part?translated:templateText(language,CODEX_USE_TEMPLATES,part,name);});
 return parts.every(part=>part!==undefined)?parts.join(' · '):value;
}
// The Codex assembles these descriptions from authoritative source metadata.
// These patterns apply to authored Codex copy only, never to player text or source identifiers.
// German keeps its reviewed wording; every other language follows the shared templates.
export function codexDetailContent(language:Language,value:string,localize:(value:string)=>string):string{
 if(language==='en')return value;
 if(language!=='de')return codexTemplateContent(language,value,localize);
 const exact=localize(value);
 if(exact!==value)return exact;
 const name=(source:string)=>localize(source);
 const percent=(source:string)=>source.replace('.',',')+' %';
 const skill=(source:string)=>name(source)!==source?name(source):({
  Mining:'Bergbau',Woodcutting:'Holzfällen',Fishing:'Angeln',Herbalism:'Kräuterkunde',
  Hunting:'Jagen',Smithing:'Schmieden',Tailoring:'Schneiderei',Cooking:'Kochen',
  Alchemy:'Alchemie',Enchanting:'Verzauberkunst',Faith:'Glaube',
 } as Record<string,string>)[source]??name(source);
 const number=(source:string)=>Number(source).toLocaleString('de-DE');
 let m:RegExpExecArray|null;
 if((m=/^(.+) is still in development$/.exec(value)))return name(m[1])+' ist noch in Entwicklung';
 if((m=/^Reach Level (\d+) to travel to (.+)$/.exec(value)))return 'Erreiche Charakterstufe '+m[1]+', um nach '+name(m[2])+' zu reisen';
 if((m=/^Defeat the Fallen Knight to unlock (.+)$/.exec(value)))return 'Besiege den Gefallenen Ritter, um '+name(m[1])+' freizuschalten';
 if((m=/^Complete (.+) scouting to discover the route to (.+)$/.exec(value)))return 'Schließe die Erkundung von '+name(m[1])+' ab, um den Weg nach '+name(m[2])+' zu entdecken';
 if((m=/^(.+) in (.+) · (\d+(?:–\d+)?)\/action\.$/.exec(value)))return name(m[1])+' in '+name(m[2])+' · '+m[3]+' pro Aktion.';
 if((m=/^(.+) in (.+) · ([\d.]+)% drop · (\d+(?:–\d+)?) on hit\.$/.exec(value)))return name(m[1])+' in '+name(m[2])+' · '+percent(m[3])+' Beutechance · '+m[4]+' bei erfolgreichem Fund.';
 if((m=/^(.+) · makes (\d+) per craft · (.+) Lv (\d+)\.$/.exec(value)))return name(m[1])+' · '+number(m[2])+' pro Herstellung · '+skill(m[3])+' Stufe '+m[4]+'.';
 if((m=/^(.+) · ([\d.]+)% boss reward chance\.$/.exec(value)))return name(m[1])+' · '+percent(m[2])+' Chance auf eine Bossbelohnung.';
 if((m=/^(.+) is a rare secondary find from Herbalism in (.+)\. Careful Harvest improves the chance\.$/.exec(value)))return name(m[1])+' ist ein seltener Nebenfund bei der Kräuterkunde in '+name(m[2])+'. Sorgfältiges Ernten erhöht die Chance.';
 if((m=/^Rare (.+) from Mining at (.+) in (.+) · ([\d.]+)% base chance per completed action\.$/.exec(value)))return 'Seltener Bergbaufund: '+name(m[1].replace(/\b\w/g,c=>c.toUpperCase()))+' bei '+name(m[2])+' in '+name(m[3])+' · '+percent(m[4])+' Grundchance pro abgeschlossener Aktion.';
 if((m=/^Dismantle spare refined gems in Inventory → Gem Pouch to obtain Gem Dust \((G\d+: \d+(?: · G\d+: \d+)*) Dust per gem\)\. Socketed gems cannot be dismantled\.$/.exec(value)))return 'Zerlege überschüssige veredelte Edelsteine im Inventar → Edelsteinbeutel, um Edelsteinstaub zu erhalten ('+m[1]+' Staub pro Edelstein). Eingesetzte Edelsteine können nicht zerlegt werden.';
 if((m=/^Requires Level (\d+|\?)\.$/.exec(value)))return 'Benötigt Charakterstufe '+m[1]+'.';
 if((m=/^Requires (Mining|Woodcutting|Fishing|Herbalism|Hunting|Smithing|Tailoring|Cooking|Alchemy|Enchanting|Faith) (\d+)\.$/.exec(value)))return 'Benötigt '+skill(m[1])+' Stufe '+m[2]+'.';
 if((m=/^Travel to (.+) first\.$/.exec(value)))return 'Reise zuerst nach '+name(m[1])+'.';
 if((m=/^Find (.+) first\.$/.exec(value)))return 'Finde zuerst '+(m[1]==='the required blueprint'?'den benötigten Bauplan':name(m[1]))+'.';
 if((m=/^Only (.+) characters can use this recipe\.$/.exec(value)))return 'Dieses Rezept ist nur für Charaktere der Klasse '+name(m[1].replace(/\b\w/g,c=>c.toUpperCase()))+' verfügbar.';
 if((m=/^(.+) \((rotation-dependent|chance-based)\)\.$/.exec(value)))return m[1].split(' · ').map(name).join(' · ')+' ('+(m[2]==='rotation-dependent'?'abhängig von der Rotation':'zufallsabhängig')+').';
 // Resource consumers are emitted as a dot-separated list of authored labels.
 const use=(part:string):string|undefined=>{
  let match:RegExpExecArray|null;
  if((match=/^(.+) ascensions$/.exec(part)))return 'Aufstiege: '+name(match[1]);
  if((match=/^(.+) Ascension (\d+)$/.exec(part)))return 'Aufstieg '+match[2]+': '+name(match[1]);
  if((match=/^(.+) Mastery$/.exec(part)))return 'Meisterschaft: '+name(match[1]);
  if((match=/^(.+) upgrade$/.exec(part)))return 'Verbesserung: '+name(match[1]);
  if((match=/^\+(\d+) more$/.exec(part)))return '+'+number(match[1])+' weitere';
  if(part==='Sanctuary Expedition provisions')return 'Vorräte für Heiligtumsexpeditionen';
  return undefined;
 };
 const parts=value.split(' · ').map(use);
 if(parts.every(part=>part!==undefined))return parts.join(' · ');
 return itemDetailContent(language,value,localize);
}
