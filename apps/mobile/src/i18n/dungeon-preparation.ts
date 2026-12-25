import {fillGap} from './translator';
import {idText} from './indonesian';
import {accountText} from './account';
import {earlyLocaleText} from './early-locales';
import {dungeonPreparationEarlyText} from './dungeon-preparation-early-locales';
import type {Language} from './languages';
const rows:Record<string,readonly [string,string,string,string,string]>={
 'Combat level':['Kampfstufe','Nivel de combate','Gevechtslevel','Livello di combattimento','Niveau de combat'],
 'Entry requirements':['Zugangsvoraussetzungen','Requisitos de acceso','Toegangseisen','Requisiti di accesso','Conditions d’accès'],
 'Required Combat Power':['Erforderliche Kampfkraft','Poder de combate requerido','Vereiste Combat Power','Potenza di combattimento richiesta','Puissance de combat requise'],
 'Recommended Combat Power':['Empfohlene Kampfkraft','Poder de combate recomendado','Aanbevolen Combat Power','Potenza di combattimento consigliata','Puissance de combat conseillée'],
 'Review requirements':['Voraussetzungen ansehen','Ver requisitos','Bekijk vereisten','Controlla i requisiti','Voir les conditions'],
 'Refresh requirements':['Voraussetzungen aktualisieren','Actualizar requisitos','Vernieuw vereisten','Aggiorna i requisiti','Actualiser les conditions'],
 'Combat Power is recommended for Solo, not required.':['Kampfkraft ist für Solo empfohlen, nicht erforderlich.','El poder de combate se recomienda para Solo, no es obligatorio.','Combat Power is aanbevolen voor Solo, niet verplicht.','La potenza di combattimento è consigliata per Solo, non obbligatoria.','La puissance de combat est conseillée en Solo, pas obligatoire.'],
 'Gain Combat XP to increase your Combat level.':['Sammle Kampf-EP, um deine Kampfstufe zu erhöhen.','Gana EXP de combate para subir tu nivel de combate.','Verdien Combat XP om je gevechtslevel te verhogen.','Ottieni PE di combattimento per aumentare il livello.','Gagnez de l’EXP de combat pour augmenter votre niveau de combat.'],
 'Upgrade your combat gear or choose Solo.':['Verbessere deine Kampfausrüstung oder wähle Solo.','Mejora tu equipo de combate o elige Solo.','Verbeter je gevechtsuitrusting of kies Solo.','Migliora l’equipaggiamento da combattimento o scegli Solo.','Améliorez votre équipement de combat ou choisissez Solo.'],
 'Live also verifies your combat loadout and role.':['Live prüft auch deine Kampfausrüstung und Rolle.','El modo en vivo también verifica tu equipo y rol de combate.','Live controleert ook je gevechtsuitrusting en rol.','Live verifica anche il tuo equipaggiamento e ruolo.','Live vérifie aussi votre équipement et votre rôle.'],
 'Available dungeons':['Verfügbare Dungeons','Mazmorras disponibles','Beschikbare kerkers','Dungeon disponibili','Donjons disponibles'],
 'Live difficulty is selected automatically':['Die Live-Schwierigkeit wird automatisch gewählt','La dificultad en vivo se selecciona automáticamente','Live-moeilijkheid wordt automatisch gekozen','La difficoltà live viene selezionata automaticamente','La difficulté en direct est choisie automatiquement'],
 'Other':['Andere','Otros','Overig','Altro','Autres'],
 'Choose a dungeon and plan your route.':['Wähle einen Dungeon und plane deine Route.','Elige una mazmorra y planifica tu ruta.','Kies een kerker en plan je route.','Scegli un dungeon e pianifica il percorso.','Choisissez un donjon et préparez votre parcours.'],
 'Ready now':['Jetzt verfügbar','Disponibles ahora','Nu beschikbaar','Disponibili ora','Disponibles maintenant'],
 'Clear reward':['Belohnung für Abschluss','Recompensa por victoria','Beloning bij voltooiing','Ricompensa di completamento','Récompense de victoire'],
 "NPC or Echo allies fill the missing roles":["NPCs oder Echos füllen fehlende Rollen.","Los PNJ o Ecos cubren los roles que faltan.","NPC's of Echo's vullen ontbrekende rollen.","PNG o Echi coprono i ruoli mancanti.","Des PNJ ou des Échos complètent les rôles manquants."],
 "Find an eligible party automatically":["Automatisch eine passende Gruppe finden","Encuentra un grupo apto automáticamente","Vind automatisch een geschikte groep","Trova automaticamente un gruppo idoneo","Trouver automatiquement un groupe admissible"],
 "Group finder & options":["Gruppensuche & Optionen","Buscador de grupos y opciones","Groepszoeker en opties","Ricerca gruppo e opzioni","Recherche de groupe et options"],
 "My Echo & sharing":["Mein Echo & Freigabe","Mi Eco y compartir","Mijn Echo en delen","Il mio Eco e condivisione","Mon Écho et partage"],
 'Solo':["Solo","Solo","Solo","Solo","Solo"],
 'Live':["Live","En vivo","Live","Live","En direct"],
 'Play with three other players':["Spiele mit drei anderen Spielern","Juega con otros tres jugadores","Speel met drie andere spelers","Gioca con altri tre giocatori","Jouez avec trois autres joueurs"],
 'Play with three Echo allies':["Spiele mit drei Echo-Verbündeten","Juega con tres aliados Eco","Speel met drie Echo-bondgenoten","Gioca con tre alleati Eco","Jouez avec trois alliés Écho"],
 'Locked dungeons':["Gesperrte Dungeons","Mazmorras bloqueadas","Vergrendelde kerkers","Dungeon bloccati","Donjons verrouillés"],
 'Hide locked dungeons':["Gesperrte Dungeons ausblenden","Ocultar mazmorras bloqueadas","Vergrendelde kerkers verbergen","Nascondi dungeon bloccati","Masquer les donjons verrouillés"],
 'Find Party':["Gruppe suchen","Buscar grupo","Groep zoeken","Trova gruppo","Trouver un groupe"],
 'Start Dungeon':["Dungeon starten","Iniciar mazmorra","Kerkertocht starten","Avvia dungeon","Commencer le donjon"],
 'Prepare Loadout':["Ausrüstung vorbereiten","Preparar equipo","Uitrusting voorbereiden","Prepara equipaggiamento","Préparer l'équipement"],
 'More information':["Weitere Informationen","Más información","Meer informatie","Altre informazioni","Plus d'informations"],
 'Recommended power':["Empfohlene Stärke","Poder recomendado","Aanbevolen kracht","Potenza consigliata","Puissance recommandée"],
 'rooms before the boss':["Räume vor dem Boss","salas antes del jefe","kamers voor de baas","stanze prima del boss","salles avant le boss"],
 'Prepare expedition':['Expedition vorbereiten','Preparar expedición','Expeditie voorbereiden','Prepara spedizione','Préparer l’expédition'],
 'View expedition':['Expedition ansehen','Ver expedición','Expeditie bekijken','Vedi spedizione','Voir l’expédition'],
 'Base completion reward':['Grundbelohnung für den Abschluss','Recompensa base al completar','Basisbeloning voor voltooiing','Ricompensa base al completamento','Récompense de base à la réussite'],
 'Expedition preparation':['Expeditionsvorbereitung','Preparación de expedición','Expeditievoorbereiding','Preparazione spedizione','Préparation de l’expédition'],
 'Mechanics & objectives':['Mechaniken & Ziele','Mecánicas y objetivos','Mechanieken en doelen','Meccaniche e obiettivi','Mécaniques et objectifs'],
 'Rewards & entry rules':['Belohnungen & Zugangsregeln','Recompensas y reglas de entrada','Beloningen en toegangsregels','Ricompense e regole di accesso','Récompenses et conditions d’entrée'],
 'Reward rules':['Belohnungsregeln','Reglas de recompensas','Beloningsregels','Regole ricompense','Règles des récompenses'],
 'Route & encounters':['Route & Begegnungen','Ruta y encuentros','Route en ontmoetingen','Percorso e incontri','Parcours et rencontres'],
 'Expedition Marks':['Expeditionsmarken','Marcas de expedición','Expeditiemerken','Marchi spedizione','Marques d’expédition'],
 'Enhanced rewards · unlimited runs':['Verstärkte Belohnungen · unbegrenzte Durchläufe','Recompensas mejoradas · intentos ilimitados','Verbeterde beloningen · onbeperkte runs','Ricompense potenziate · tentativi illimitati','Récompenses améliorées · tentatives illimitées'],
 'Choose a difficulty to continue.':['Wähle eine Schwierigkeit.','Elige una dificultad para continuar.','Kies een moeilijkheid om door te gaan.','Scegli una difficoltà per continuare.','Choisissez une difficulté pour continuer.'],
 'themed stages + final boss':['thematische Etappen + Endboss','etapas temáticas + jefe final','thematische etappes + eindbaas','tappe a tema + boss finale','étapes thématiques + boss final'],
 'non-boss rooms · final boss follows':['Räume ohne Boss · danach der Endboss','salas sin jefe · después el jefe final','kamers zonder baas · daarna de eindbaas','stanze senza boss · poi il boss finale','salles sans boss · puis le boss final'],
 'Your verified character + three eligible Echo recruits':['Dein verifizierter Charakter + drei geeignete Echo-Rekruten','Tu personaje verificado + tres reclutas Eco aptos','Je geverifieerde personage + drie geschikte Echo-rekruten','Il tuo personaggio verificato + tre reclute Eco idonee','Votre personnage vérifié + trois recrues Écho admissibles'],
};
function dungeonTextBase(language:Language,text:string){
 const index=['de','es','nl','it','fr'].indexOf(language);
 if(language==='id')return idText(text);
 // The five legacy columns are complete. Starter RU/TR must look up their
 // own dictionary rather than silently routing through Account's fallback.
 return (index>=0?rows[text]?.[index]:dungeonPreparationEarlyText(language,text)??earlyLocaleText(language,text))??accountText(language,text);
}
export function dungeonText(language:Language,text:string):string{return fillGap(language,text,dungeonTextBase(language,text));}
