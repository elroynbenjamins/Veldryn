import {withIndonesian} from '../i18n/indonesian';
import {gapText} from '../i18n/gap-fill';
import type {Language} from '../i18n/languages';

export type GuildHallGuideSection='Overview'|'Construction'|'Bank'|'Skills'|'Legacy'|'Shop'|'Facilities'|'Trophies';
type LegacyGuideSection='Facilities'|'Skills'|'Trophies'|'Shop';
type Guide={title:string;body:string;detail:string};

/** Each Hall destination has its own first-visit tip, not a compulsory tour.
 * Construction is release-gated; do not suggest players can donate to unreleased tiers.
 */
const guides:Record<Exclude<Language,'ru'|'tr'>,Record<LegacyGuideSection,Guide>>=withIndonesian({
 en:{
  Facilities:{title:'Guild Hall & construction',body:'Review facility upgrades and the materials your Guild still needs.',detail:'Only released, active construction can receive donations in the Guild Bank. Completed tiers give shared benefits, not free cosmetics. Only already-unlocked name colors can be selected.'},
  Skills:{title:'Guild Skills',body:'Spend earned Guild skill points on shared progression branches.',detail:'Guilds earn 2 shared Skill Points per level gained after level 1. Guild Skills are separate from Hall construction; check the next cost before upgrading.'},
  Trophies:{title:'Guild Trophies',body:'Review your Guild history and major achievements here.',detail:'Future Guild Legacy records are not claimable rewards yet.'},
  Shop:{title:'Guild Token Shop',body:'Earn Guild Tokens from eligible activity and spend them on account cosmetics.',detail:'Guild Hall tiers can unlock access to higher-quality offers, but never give the items for free. Shop requirements and your balance still apply.'},
 },
 de:{
  Facilities:{title:'Gildenhalle & Bauprojekte',body:'Sieh dir Einrichtungen und die noch benötigten Baumaterialien an.',detail:'Nur freigegebene, aktive Bauprojekte nehmen Spenden in der Gildenbank an. Boni gelten für die Gilde, Kosmetik gibt es nicht gratis. Nur bereits freigeschaltete Namensfarben sind wählbar.'},
  Skills:{title:'Gildenfertigkeiten',body:'Nutze verdiente Fertigkeitspunkte für gemeinsame Fortschrittszweige.',detail:'Fertigkeiten sind getrennt von Bauprojekten. Prüfe Bonus und Kosten der nächsten Stufe.'},
  Trophies:{title:'Gildentrophäen',body:'Sieh dir die Geschichte und Erfolge deiner Gilde an.',detail:'Zukünftige Gildenchronik-Einträge sind noch keine einlösbaren Belohnungen.'},
  Shop:{title:'Gildenmarken-Shop',body:'Verdiene Gildenmarken durch berechtigte Aktivitäten und kaufe Account-Kosmetik.',detail:'Hallenstufen öffnen höherwertige Angebote, geben aber keine Gratisgegenstände. Kosten und Freischaltbedingungen bleiben gültig.'},
 },
 es:{
  Facilities:{title:'Salón y construcción',body:'Consulta las mejoras del salón y los materiales que necesita tu gremio.',detail:'Solo los proyectos activos y publicados aceptan donaciones en el banco. Las mejoras dan beneficios compartidos, no cosméticos gratis. Solo puedes elegir colores de nombre ya desbloqueados.'},
  Skills:{title:'Habilidades del gremio',body:'Gasta puntos obtenidos en las ramas de progreso compartido.',detail:'Las habilidades son independientes de la construcción. Revisa el bono y el coste de cada nivel.'},
  Trophies:{title:'Trofeos del gremio',body:'Consulta la historia y los logros destacados del gremio.',detail:'Los futuros registros del Legado no ofrecen recompensas reclamables todavía.'},
  Shop:{title:'Tienda de fichas del gremio',body:'Gana fichas del gremio jugando y compra cosméticos para tu cuenta.',detail:'Las mejoras del salón permiten comprar ofertas de mayor calidad, pero no regalan artículos. Se mantienen los requisitos y precios.'},
 },
 nl:{
  Facilities:{title:'Gildehal & bouwprojecten',body:'Bekijk de upgrades en welke materialen je gilde nog nodig heeft.',detail:'Alleen vrijgegeven, actieve projecten accepteren donaties via de Gildebank. Upgrades geven gezamenlijke bonussen, geen gratis cosmetica. Alleen eerder ontgrendelde naamkleuren zijn te kiezen.'},
  Skills:{title:'Gildevaardigheden',body:'Besteed verdiende vaardigheidspunten aan gezamenlijke upgrades.',detail:'Vaardigheden staan los van de bouwprojecten. Controleer de bonus en kosten voor de volgende rang.'},
  Trophies:{title:'Gildetrofeeën',body:'Bekijk de geschiedenis en belangrijke prestaties van je gilde.',detail:'Toekomstige Guild Legacy-records zijn nog geen beloningen die je kunt claimen.'},
  Shop:{title:'Gildemuntenwinkel',body:'Verdien gildemunten met geldige activiteiten en koop cosmetica voor je account.',detail:'Gildehal-upgrades openen aanbiedingen van hogere kwaliteit, maar geven geen gratis items. Prijzen en voorwaarden blijven gelden.'},
 },
 it:{
  Facilities:{title:'Sala della gilda e costruzioni',body:'Controlla le migliorie e i materiali ancora necessari alla gilda.',detail:'Solo i progetti attivi e pubblicati accettano donazioni nella banca. Le migliorie danno bonus condivisi, non cosmetici gratis. Puoi scegliere soltanto colori del nome già sbloccati.'},
  Skills:{title:'Abilità della gilda',body:'Spendi i punti ottenuti nei rami di progresso condiviso.',detail:'Le abilità sono separate dalle costruzioni. Controlla il bonus e il costo del prossimo livello.'},
  Trophies:{title:'Trofei della gilda',body:'Consulta storia e traguardi della gilda.',detail:'I futuri registri del retaggio non sono ancora ricompense riscattabili.'},
  Shop:{title:'Negozio gettoni della gilda',body:'Guadagna gettoni tramite attività valide e acquista cosmetici per il tuo account.',detail:'Le migliorie della sala aprono offerte migliori senza regalare oggetti. Restano validi costi e requisiti.'},
 },
 fr:{
  Facilities:{title:'Hall et constructions',body:'Consultez les améliorations et les matériaux nécessaires à votre guilde.',detail:'Seuls les projets actifs et publiés acceptent les dons en banque. Les améliorations donnent des bonus communs, pas de cosmétiques gratuits. Seules les couleurs de nom déjà débloquées sont disponibles.'},
  Skills:{title:'Compétences de guilde',body:'Utilisez les points gagnés dans les branches de progression communes.',detail:'Les compétences sont distinctes des constructions. Vérifiez le bonus et le coût du rang suivant.'},
  Trophies:{title:'Trophées de guilde',body:'Consultez les succès et l’histoire de votre guilde.',detail:'Les futures archives de guilde ne donnent pas encore de récompenses à réclamer.'},
  Shop:{title:'Boutique des jetons de guilde',body:'Gagnez des jetons avec les activités éligibles et achetez des cosmétiques de compte.',detail:'Les niveaux du Hall ouvrent des offres de qualité supérieure, sans donner d’objets gratuits. Les conditions et les prix restent applicables.'},
 },pt:{Facilities:{title:'Salão da Guilda e construção',body:'Veja as melhorias e os materiais que sua Guilda ainda precisa.',detail:'Só construções liberadas e ativas aceitam doações no Banco da Guilda. Níveis concluídos dão benefícios compartilhados, não cosméticos grátis. Só cores de nome já desbloqueadas podem ser escolhidas.'},Skills:{title:'Habilidades da Guilda',body:'Gaste pontos de habilidade da Guilda em ramos de progresso compartilhado.',detail:'Guildas ganham 2 Pontos de Habilidade por nível após o 1º. As habilidades são separadas da construção do Salão; veja o custo antes de melhorar.'},Trophies:{title:'Troféus da Guilda',body:'Veja a história e as grandes conquistas da sua Guilda.',detail:'Os futuros registros do Legado da Guilda ainda não são recompensas resgatáveis.'},Shop:{title:'Loja de Fichas da Guilda',body:'Ganhe Fichas da Guilda jogando e gaste em cosméticos para a conta.',detail:'Níveis do Salão podem liberar ofertas de maior qualidade, mas nunca dão itens de graça. Requisitos e saldo continuam valendo.'}},
});
export function guildHallSectionGuide(language:Language,section:GuildHallGuideSection):Guide{
 const guide=sectionGuide(language,section),text=(value:string)=>gapText(language,value)??value;
 return {title:text(guide.title),body:text(guide.body),detail:text(guide.detail)};
}
function sectionGuide(language:Language,section:GuildHallGuideSection):Guide{
 const oldSection:LegacyGuideSection=section==='Legacy'||section==='Trophies'?'Trophies':section==='Skills'||section==='Shop'?section:'Facilities';
 // Russian, Turkish, Indonesian and Chinese have no tables here: the shared rows translate the English sections.
 const guideLanguage=language==='ru'||language==='tr'||language==='id'||language==='zh'?'en':language;
 const guide=guides[guideLanguage][oldSection];
 if(guideLanguage!=='en')return guide;
 if(section==='Overview')return {title:'Guild Headquarters',body:'Track Hall progression, construction priorities and active guild benefits in one place.',detail:'Hall facilities progress automatically through Projects. Construction and Guild Skills have separate upgrades.'};
 if(section==='Construction')return {title:'Guild Construction',body:'Choose a building and fund released upgrades with shared Guild Bank materials.',detail:'Deposit to the bank first, then allocate only what a project still needs. Completed upgrades grant benefits, not free items.'};
 if(section==='Bank')return {title:'Guild Bank',body:'Deposit only supplies needed for eligible, released construction.',detail:'Deposits are permanent. All deductions and allocation limits are verified by the server.'};
 return guide;
}
