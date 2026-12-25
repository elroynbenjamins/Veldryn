import type {Language} from './languages';

/** Composed texts: set bonuses, gem names, "Increases …" lines and other authored sentences that differ only in a
 * number or a name. One table per stat or one row per sentence replaces hundreds of nearly identical rows.
 * This module has no catalog imports: it is the last step of gapText and must never form an import cycle. */
type Target=Exclude<Language,'en'>;
/** One text per language in COLUMN order. Chinese has no column: it reads its pack by the English text. */
type Row=readonly [de:string,es:string,nl:string,it:string,fr:string,ru:string,tr:string,id:string,pt:string];
/** Reads the rows of one language by exact English text. */
export type RowReader=(english:string)=>string|undefined;

const COLUMN:Readonly<Record<Exclude<Target,'zh'>,number>>={de:0,es:1,nl:2,it:3,fr:4,ru:5,tr:6,id:7,pt:8};
/** The text of a composed sentence: Chinese by its English wording, every other language from its column. */
const cell=(language:Target,texts:Row,english:string,row:RowReader):string=>language==='zh'?row(english)??english:texts[COLUMN[language]];
const fill=(template:string,values:Readonly<Record<string,string>>)=>template.replace(/\{([a-zA-Z][a-zA-Z0-9_]*)\}/g,(placeholder,key:string)=>values[key]??placeholder);

/** "1,900" and "2.5" in the grouping and decimal style of the language. */
export function localizedNumeral(language:Language,numeral:string):string{
 if(language==='en'||language==='zh')return numeral;
 const [whole,fraction]=numeral.split('.'),group=language==='fr'||language==='ru'?'\u00a0':'.';
 return whole.replace(/,/g,group)+(fraction===undefined?'':','+fraction);
}
/** "+3%" the way the language writes a signed percentage. */
export function localizedPercent(language:Language,numeral:string,sign=''):string{return signedPercent(language,localizedNumeral(language,numeral),sign);}
/** The same for a number or range that already has the separators of the language. */
export function signedPercent(language:Language,value:string,sign=''):string{
 return language==='tr'?sign+'%'+value:sign+value+(language==='de'||language==='es'||language==='fr'?' %':'%');
}

/** Stat names as they follow a percentage: "+3 % Rüstung". */
const STATS:Readonly<Record<string,Row>>={
 'max hp':['Max. LP','PV máx.','max. HP','PS max','PV max','макс. здоровья','Azami Can','HP Maks','HP máx.'],
 armor:['Rüstung','Armadura','Pantser','Armatura','Armure','брони','Zırh','Zirah','Armadura'],
 ward:['Schutz','Protección','Bescherming','Protezione','Protection','магической защиты','Büyü Koruması','Proteksi','Proteção'],
 tenacity:['Zähigkeit','Tenacidad','Vasthoudendheid','Tenacia','Ténacité','стойкости','Direnç','Kegigihan','Tenacidade'],
 haste:['Tempo','Celeridad','Snelheid','Rapidità','Célérité','скорости действий','Hızlanma','Percepatan','Aceleração'],
 speed:['Geschwindigkeit','Velocidad','Snelheid','Velocità','Vitesse','скорости','Hız','Kecepatan','Velocidade'],
 power:['Kraft','Poder','Kracht','Potenza','Puissance','мощи','Güç','Kekuatan','Poder'],
 attack:['Angriff','Ataque','Aanval','Attacco','Attaque','атаки','Saldırı','Serangan','Ataque'],
 accuracy:['Trefferchance','Precisión','Nauwkeurigheid','Precisione','Précision','точности','İsabet','Akurasi','Precisão'],
 penetration:['Durchdringung','Penetración','Penetratie','Penetrazione','Pénétration','пробивания','Delme','Penetrasi','Penetração'],
 potency:['Wirksamkeit','Potencia','Potentie','Efficacia','Efficacité','силы эффектов','Etki Gücü','Potensi','Potência'],
 'crit rate':['Krit.-Chance','Prob. de crítico','Critkans','Prob. di critico','Taux critique','шанса критического удара','Kritik Şansı','Peluang Kritis','Chance de crítico'],
 'crit damage':['Krit. Schaden','Daño crítico','Critschade','Danni critici','Dégâts critiques','критического урона','Kritik Hasarı','Damage Kritis','Dano crítico'],
 evasion:['Ausweichen','Evasión','Ontwijking','Schivata','Esquive','уклонения','Kaçınma','Elakan','Evasão'],
 'ability damage':['Fähigkeitsschaden','Daño de habilidad','Vaardigheidsschade','Danni delle abilità','Dégâts des compétences','урона умений','Yetenek Hasarı','Damage Ability','Dano de habilidade'],
 'ability power':['Fähigkeitsstärke','Poder de habilidad','Vaardigheidskracht','Potere delle abilità','Puissance des compétences','силы умений','Yetenek Gücü','Kekuatan Ability','Poder de habilidade'],
 'healing power':['Heilkraft','Poder de curación','Genezingskracht','Potere curativo','Puissance de soin','силы лечения','İyileştirme Gücü','Kekuatan Penyembuhan','Poder de cura'],
 'dodge chance':['Ausweichchance','Prob. de esquivar','Ontwijkkans','Prob. di schivata','Chance d’esquive','шанса уклонения','Kaçınma Şansı','Peluang Menghindar','Chance de esquiva'],
};
const STAT_NAMES=Object.keys(STATS).sort((a,b)=>b.length-a.length).join('|');
export const isStatName=(english:string):boolean=>/^defense$/i.test(english)||Object.prototype.hasOwnProperty.call(STATS,english.toLowerCase());
const STAT_TERM=String.raw`\+(\d+(?:\.\d+)?)%\s+(${STAT_NAMES})`;
const STAT_LINE=new RegExp('^'+STAT_TERM+'(?:(?:\\s*(?:,|;|·|/|\\band\\b)\\s*|\\s+)'+STAT_TERM+')*(\\.?)$','i');
const FULL_SET=new RegExp('^Full Set Mastery: '+STAT_TERM+' and '+STAT_TERM+'\\.$','i');
const FULL_SET_ROW:Row=['Meisterschaft des kompletten Sets: {a} und {b}.','Maestría del conjunto completo: {a} y {b}.','Meesterschap van de volledige set: {a} en {b}.','Maestria del set completo: {a} e {b}.','Maîtrise de l’ensemble complet : {a} et {b}.','Мастерство полного комплекта: {a} и {b}.','Tam Set Ustalığı: {a} ve {b}.','Penguasaan Set Lengkap: {a} dan {b}.','Maestria do conjunto completo: {a} e {b}.'];
function setBonus(language:Target,english:string,row:RowReader):string|undefined{
 const term=(value:string,stat:string)=>{
  const name=cell(language,STATS[stat.toLowerCase()]!,stat.toLowerCase(),row),percent=localizedPercent(language,value,'+');
  return language==='zh'?name+percent:percent+' '+name;
 };
 const full=FULL_SET.exec(english);
 if(full)return fill(cell(language,FULL_SET_ROW,'Full Set Mastery: {a} and {b}.',row),{a:term(full[1],full[2]),b:term(full[3],full[4])});
 const line=STAT_LINE.exec(english);
 return line?[...english.matchAll(new RegExp(STAT_TERM,'gi'))].map(match=>term(match[1],match[2])).join(' · ')+(line[line.length-1]&&(language==='zh'?'。':'.')):undefined;
}

/** Stat names as the object of "increases": article and accusative where the language needs them. */
const RAISED:Readonly<Record<string,Row>>={
 Attack:['den Angriff','el ataque','aanval','l’attacco','l’attaque','атаку','saldırıyı','serangan','o ataque'],
 'Max HP':['die maximalen LP','los PV máximos','de max. HP','i PS massimi','les PV max','максимальное здоровье','azami canı','HP maksimum','o HP máximo'],
 Defense:['die Verteidigung','la defensa','verdediging','la difesa','la défense','защиту','savunmayı','pertahanan','a defesa'],
 Armor:['die Rüstung','la armadura','pantser','l’armatura','l’armure','броню','zırhı','zirah','a armadura'],
 Ward:['den Schutz','la protección','bescherming','la protezione','la protection','магическую защиту','büyü korumasını','proteksi','a proteção'],
 'Critical Chance':['die kritische Trefferchance','la probabilidad de crítico','critkans','la probabilità di critico','les chances de critique','шанс критического удара','kritik şansını','peluang kritis','a chance de crítico'],
 'Critical Damage':['den kritischen Schaden','el daño crítico','critschade','i danni critici','les dégâts critiques','критический урон','kritik hasarını','damage kritis','o dano crítico'],
 Accuracy:['die Trefferchance','la precisión','nauwkeurigheid','la precisione','la précision','точность','isabeti','akurasi','a precisão'],
 Penetration:['die Durchdringung','la penetración','penetratie','la penetrazione','la pénétration','пробивание','delmeyi','penetrasi','a penetração'],
 Speed:['das Tempo','la velocidad','snelheid','la velocità','la vitesse','скорость','hızı','kecepatan','a velocidade'],
};
const RAISE_ONE:Row=['Erhöht {a}.','Aumenta {a}.','Verhoogt {a}.','Aumenta {a}.','Augmente {a}.','Повышает {a}.','{a} artırır.','Meningkatkan {a}.','Aumenta {a}.'];
const RAISE_TWO:Row=['Erhöht {a} und {b}.','Aumenta {a} y {b}.','Verhoogt {a} en {b}.','Aumenta {a} e {b}.','Augmente {a} et {b}.','Повышает {a} и {b}.','{a} ve {b} artırır.','Meningkatkan {a} dan {b}.','Aumenta {a} e {b}.'];
const RAISE_ALSO:Row=['Erhöht auch {a}.','También aumenta {a}.','Verhoogt ook {a}.','Aumenta anche {a}.','Augmente aussi {a}.','Также повышает {a}.','Ayrıca {a} artırır.','Juga meningkatkan {a}.','Também aumenta {a}.'];
function raises(language:Target,english:string,read:RowReader):string|undefined{
 const match=/^(Also increases|Increases) (.+?)(?: and (.+?))?\.$/.exec(english);
 if(!match||!RAISED[match[2]]||(match[3]&&!RAISED[match[3]]))return undefined;
 if(match[1]==='Also increases'&&match[3])return undefined;
 const [row,template]=match[1]==='Increases'?match[3]?[RAISE_TWO,'Increases {a} and {b}.'] as const:[RAISE_ONE,'Increases {a}.'] as const:[RAISE_ALSO,'Also increases {a}.'] as const;
 const stat=(name:string)=>cell(language,RAISED[name]!,name,read);
 const text=fill(cell(language,row,template,read),{a:stat(match[2]),b:match[3]?stat(match[3]):''});
 return text.charAt(0).toLocaleUpperCase(language)+text.slice(1);
}

/** The family is quoted, so its grammar never has to agree with the grade. Family names are ordinary rows. */
const GEM_GRADES:Readonly<Record<string,Row>>={
 Cut:['Geschliffener Edelstein „{family}“','Gema tallada «{family}»','Geslepen edelsteen ‘{family}’','Gemma tagliata «{family}»','Gemme taillée « {family} »','Огранённый самоцвет «{family}»','Kesilmiş “{family}” Taşı','Gem Potongan “{family}”','Gema lapidada “{family}”'],
 Polished:['Polierter Edelstein „{family}“','Gema pulida «{family}»','Gepolijste edelsteen ‘{family}’','Gemma lucidata «{family}»','Gemme polie « {family} »','Полированный самоцвет «{family}»','Cilalı “{family}” Taşı','Gem Poles “{family}”','Gema polida “{family}”'],
 Refined:['Veredelter Edelstein „{family}“','Gema refinada «{family}»','Verfijnde edelsteen ‘{family}’','Gemma raffinata «{family}»','Gemme raffinée « {family} »','Очищенный самоцвет «{family}»','İşlenmiş “{family}” Taşı','Gem Murni “{family}”','Gema refinada “{family}”'],
 Flawless:['Makelloser Edelstein „{family}“','Gema impecable «{family}»','Smetteloze edelsteen ‘{family}’','Gemma perfetta «{family}»','Gemme parfaite « {family} »','Безупречный самоцвет «{family}»','Kusursuz “{family}” Taşı','Gem Sempurna “{family}”','Gema impecável “{family}”'],
 Radiant:['Strahlender Edelstein „{family}“','Gema radiante «{family}»','Stralende edelsteen ‘{family}’','Gemma radiosa «{family}»','Gemme radieuse « {family} »','Сияющий самоцвет «{family}»','Işıltılı “{family}” Taşı','Gem Bercahaya “{family}”','Gema radiante “{family}”'],
 Unrefined:['Roher Edelstein „{family}“','Gema en bruto «{family}»','Ruwe edelsteen ‘{family}’','Gemma grezza «{family}»','Gemme brute « {family} »','Необработанный самоцвет «{family}»','İşlenmemiş “{family}” Taşı','Gem Mentah “{family}”','Gema bruta “{family}”'],
};
const GEM_PLAIN:Row=['Edelstein „{family}“','Gema «{family}»','Edelsteen ‘{family}’','Gemma «{family}»','Gemme « {family} »','Самоцвет «{family}»','“{family}” Taşı','Gem “{family}”','Gema “{family}”'];
function gemName(language:Target,english:string,row:RowReader):string|undefined{
 const match=/^(?:(Cut|Polished|Refined|Flawless|Radiant|Unrefined) )?(\S.*?) Gem( · G\d)?$/.exec(english);
 const family=match?row(match[2]):undefined;
 return match&&family!==undefined?fill(cell(language,match[1]?GEM_GRADES[match[1]]!:GEM_PLAIN,(match[1]?match[1]+' ':'')+'{family} Gem',row),{family})+(match[3]??''):undefined;
}

/** "+20% Veil Shards from combat": the currency name comes first where the language would otherwise have to decline it. */
const EVENT_BONUS:Readonly<Record<string,Row>>={
 combat:['+20 % {currency} aus Kämpfen','+20 % de {currency} en combate','+20% {currency} uit gevechten','+20% {currency} dal combattimento','{currency} : +20 % en combat','{currency}: +20% за бой','{currency}: savaştan +%20','+20% {currency} dari pertempuran','+20% de {currency} em combate'],
 gathering:['+20 % {currency} aus dem Sammeln','+20 % de {currency} en recolección','+20% {currency} uit verzamelen','+20% {currency} dalla raccolta','{currency} : +20 % en récolte','{currency}: +20% за сбор','{currency}: toplamadan +%20','+20% {currency} dari pengumpulan','+20% de {currency} na coleta'],
 crafting:['+20 % {currency} aus der Herstellung','+20 % de {currency} en fabricación','+20% {currency} uit vervaardigen','+20% {currency} dalla creazione','{currency} : +20 % en fabrication','{currency}: +20% за изготовление','{currency}: üretimden +%20','+20% {currency} dari pembuatan','+20% de {currency} na criação'],
 boss:['+20 % {currency} von Bossen','+20 % de {currency} de jefes','+20% {currency} van bazen','+20% {currency} dai boss','{currency} : +20 % sur les boss','{currency}: +20% за боссов','{currency}: bosslardan +%20','+20% {currency} dari bos','+20% de {currency} de chefes'],
};
function eventBonus(language:Target,english:string,row:RowReader):string|undefined{
 const match=/^\+20% (?:(boss) (.+)|(.+) from (combat|gathering|crafting))$/.exec(english);
 const currency=match?row(match[2]??match[3]):undefined;
 return match&&currency!==undefined?fill(cell(language,EVENT_BONUS[match[1]??match[4]]!,match[1]?'+20% boss {currency}':'+20% {currency} from '+match[4],row),{currency}):undefined;
}

/** Authored sentences around one name. The row is keyed by the template itself, so translators see and own the wording.
 * The caller translates `name`; regions, classes and people stay English on purpose. */
export const NAME_TEMPLATES=[
 '{name} Blueprint','Drop from {name}','Epic drop from {name}','A permanent {name} pet collectible.','A permanent {name} Dungeon Marks collectible.',
 'Dungeon Marks Shop · {name}','World Sigil Shop · {name}','{name} name color','{name} name style','{name} Echo',
] as const;
const NAME_PATTERNS=NAME_TEMPLATES.map(template=>({template,pattern:new RegExp('^'+template.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace('{name}','(.+?)')+'$')}));
function namedSentence(english:string,row:RowReader,translateName:(name:string)=>string):string|undefined{
 for(const {template,pattern} of NAME_PATTERNS){
  const match=pattern.exec(english),translated=match?row(template):undefined;
  if(!match||translated===undefined)continue;
  const name=translateName(match[1]);
  // The echo of a dungeon enemy: "Road Reaver Echo". Around a word that is no name, "Echo" is something else.
  if(template==='{name} Echo'&&name===match[1])continue;
  return fill(translated,{name});
 }
 return undefined;
}

const NUMERAL=/\d+(?:,\d{3})*(?:\.\d+)?/g;
/** "Defeat 1,900 enemies." -> "Defeat {n} enemies."; several numbers become {n1}, {n2}, … in reading order. */
export function numeralTemplate(english:string):{template:string;values:Record<string,string>}|undefined{
 const numerals=english.match(NUMERAL);
 if(!numerals)return undefined;
 let index=0;const values:Record<string,string>={};
 const template=english.replace(NUMERAL,numeral=>{index++;const key=numerals.length===1?'n':'n'+index;values[key]=numeral;return '{'+key+'}';});
 return {template,values};
}
/** "Complete 2,500 profession actions." from the row "Complete {n} profession actions." */
export function numeralSentence(language:Target,english:string,row:RowReader):string|undefined{
 const source=numeralTemplate(english),translated=source?row(source.template):undefined;
 return source&&translated!==undefined?fill(translated,Object.fromEntries(Object.entries(source.values).map(([key,value])=>[key,localizedNumeral(language,value)]))):undefined;
}

/** The translation of a composed text, or undefined when no pattern or template row covers it. */
export function patternText(language:Language,english:string,row:RowReader,translateName=(name:string)=>row(name)??name):string|undefined{
 if(language==='en')return undefined;
 return setBonus(language,english,row)??raises(language,english,row)??gemName(language,english,row)??eventBonus(language,english,row)
  ??numeralSentence(language,english,row)??namedSentence(english,row,translateName);
}

/** The rows a composed text is built from, for the coverage check: adding exactly these translates it. */
export function patternRowKeys(english:string):readonly string[]{
 const gem=/^(?:(?:Cut|Polished|Refined|Flawless|Radiant|Unrefined) )?(\S.*?) Gem(?: · G\d)?$/.exec(english);
 if(gem)return [gem[1]];
 const event=/^\+20% (?:boss (.+)|(.+) from (?:combat|gathering|crafting))$/.exec(english);
 if(event)return [event[1]??event[2]];
 const named=NAME_PATTERNS.find(({pattern})=>pattern.test(english));
 return named?[named.template]:[];
}
