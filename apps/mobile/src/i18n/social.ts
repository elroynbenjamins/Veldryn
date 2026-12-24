import {idText} from './indonesian';
import {portuguese} from './pt-br';
import {useMemo} from 'react';
import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';
import {useGameLanguage} from './GameLanguageProvider';
import {fillGap,createTranslator,type TranslationParams} from './translator';
import {socialEarlyText} from './social-early-coverage';

// Columns are German, Spanish, Dutch, Italian and French; keys are the English catalog.
export const socialTranslationRows = {
  "{name} crafted": ["{name} hat hergestellt","{name} ha fabricado","{name} heeft gemaakt","{name} ha creato","{name} a fabriqué"],
  "+{count} more Epic+ crafts": ["+{count} weitere epische Gegenstände","+{count} creaciones épicas más","+{count} extra epische creaties","+{count} altre creazioni epiche","+{count} créations épiques de plus"],
  "Show crafting announcements": ["Herstellungsmitteilungen anzeigen","Mostrar avisos de fabricación","Maakmeldingen tonen","Mostra annunci di creazione","Afficher les annonces de fabrication"],
  "Hide crafting announcements": ["Herstellungsmitteilungen ausblenden","Ocultar avisos de fabricación","Maakmeldingen verbergen","Nascondi annunci di creazione","Masquer les annonces de fabrication"],
  "Show crafting": ["Herstellung anzeigen","Mostrar fabricación","Maken tonen","Mostra creazioni","Afficher fabrication"],
  "Hide crafting": ["Herstellung ausblenden","Ocultar fabricación","Maken verbergen","Nascondi creazioni","Masquer fabrication"],
  "Inspect crafted equipment": ["Hergestellte Ausrüstung ansehen","Inspeccionar equipo fabricado","Gemaakte uitrusting bekijken","Esamina equipaggiamento creato","Examiner l’équipement fabriqué"],
  "System · Crafting": ["System · Herstellung","Sistema · Fabricación","Systeem · Maken","Sistema · Creazione","Système · Fabrication"],
  "Crafted equipment ({count})": ["Hergestellte Ausrüstung ({count})","Equipo fabricado ({count})","Gemaakte uitrusting ({count})","Equipaggiamento creato ({count})","Équipement fabriqué ({count})"],
  "Crafted by {name}": ["Hergestellt von {name}","Fabricado por {name}","Gemaakt door {name}","Creato da {name}","Fabriqué par {name}"],
  "Base stats unavailable for this equipment.": ["Basiswerte für diese Ausrüstung nicht verfügbar.","Estadísticas básicas no disponibles para este equipo.","Basiswaarden niet beschikbaar voor deze uitrusting.","Statistiche base non disponibili per questo equipaggiamento.","Statistiques de base indisponibles pour cet équipement."],
  "Detailed rolls unavailable for this announcement.": ["Detaillierte Werte für diese Mitteilung nicht verfügbar.","Detalles de atributos no disponibles para este aviso.","Gedetailleerde waarden niet beschikbaar voor deze melding.","Valori dettagliati non disponibili per questo annuncio.","Valeurs détaillées indisponibles pour cette annonce."],
  "This is your profile": ["Das ist dein Profil","Este es tu perfil","Dit is je profiel","Questo è il tuo profilo","Ceci est votre profil"],
  "Player actions": ["Spieleraktionen","Acciones del jugador","Spelersacties","Azioni giocatore","Actions du joueur"],
  "Player profile": ["Spielerprofil","Perfil del jugador","Spelersprofiel","Profilo giocatore","Profil du joueur"],
  "Loading profile": ["Profil wird geladen","Cargando perfil","Profiel laden","Caricamento profilo","Chargement du profil"],
  "Profile bio": ["Profilbiografie","Biografía","Profielbiografie","Biografia","Biographie"],
  "Next room available in {seconds}s":["Nächster Raum in {seconds} s verfügbar","Siguiente sala disponible en {seconds}s","Volgende kamer beschikbaar over {seconds}s","Prossima stanza disponibile tra {seconds}s","Prochaine salle disponible dans {seconds}s"],
  "Minimize battle": ["Kampf minimieren","Minimizar combate","Gevecht minimaliseren","Riduci battaglia","Réduire le combat"],
  "Materials": ["Materialien","Materiales","Materialen","Materiali","Matériaux"],
  "Guild XP": ["Gilden-EP","EXP del gremio","Gilde-XP","PE di gilda","XP de guilde"],
  "Guild Bank": ["Gildenbank","Banco del gremio","Gildebank","Banca di gilda","Banque de guilde"],
  "Title": ["Titel","Título","Titel","Titolo","Titre"],
  "Party language and minimum level follow your Party settings.": ["Sprache und Mindeststufe entsprechen deinen Gruppeneinstellungen.","El idioma y el nivel mínimo se ajustan a la configuración de tu grupo.","Taal en minimumniveau volgen je groepsinstellingen.","Lingua e livello minimo seguono le impostazioni del gruppo.","La langue et le niveau minimum suivent les paramètres du groupe."],
  "Tell others what you're looking for...": ["Sag anderen, wonach du suchst …","Cuéntales a otros qué buscas…","Vertel anderen wat je zoekt…","Spiega agli altri cosa cerchi…","Dis aux autres ce que tu recherches…"],
  "Automatically expires after 24 hours": ["Verfällt automatisch nach 24 Stunden","Caduca automáticamente tras 24 horas","Verloopt automatisch na 24 uur","Scade automaticamente dopo 24 ore","Expire automatiquement après 24 heures"],
  "Looking for active adventurers": ["Aktive Abenteurer gesucht","Buscamos aventureros activos","Actieve avonturiers gezocht","Cerchiamo avventurieri attivi","Recherche d’aventuriers actifs"],
  "Automatically expires after 3 days": ["Verfällt automatisch nach 3 Tagen","Caduca automáticamente tras 3 días","Verloopt automatisch na 3 dagen","Scade automaticamente dopo 3 giorni","Expire automatiquement après 3 jours"],
  "Main interest": ["Hauptinteresse","Interés principal","Hoofdinteresse","Interesse principale","Intérêt principal"],
  "Expected activity": ["Erwartete Aktivität","Actividad esperada","Verwachte activiteit","Attività prevista","Activité attendue"],
  "Crafting": ["Handwerk","Fabricación","Vervaardiging","Creazione","Artisanat"],
  "Mixed": ["Gemischt","Mixto","Gemengd","Misto","Mixte"],
  "Occasional play, no pressure.": ["Gelegentlich spielen, ohne Druck.","Juega de vez en cuando, sin presión.","Af en toe spelen, zonder druk.","Gioca occasionalmente, senza pressioni.","Joue de temps en temps, sans pression."],
  "Plays several times a week.": ["Spielt mehrmals pro Woche.","Juega varias veces por semana.","Speelt meerdere keren per week.","Gioca più volte a settimana.","Joue plusieurs fois par semaine."],
  "Plays most days.": ["Spielt an den meisten Tagen.","Juega casi todos los días.","Speelt op de meeste dagen.","Gioca quasi tutti i giorni.","Joue la plupart des jours."],
  "Very dedicated, frequent play.": ["Sehr engagiert, spielt häufig.","Muy dedicado, juega con frecuencia.","Zeer toegewijd, speelt vaak.","Molto impegnato, gioca spesso.","Très investi, joue souvent."],
  "Guild Tokens": ["Gildenmarken","Fichas de gremio","Gildetokens","Gettoni di gilda","Jetons de guilde"],
  // Short Party identity, six-month name cooldown and ranking-ready labels.
  "Party name": ["Gruppenname","Nombre del grupo","Partynaam","Nome del gruppo","Nom du groupe"],
  "Choose Party name": ["Gruppennamen wählen","Elegir nombre del grupo","Partynaam kiezen","Scegli il nome del gruppo","Choisir un nom de groupe"],
  "PARTY IDENTITY": ["GRUPPENIDENTITÄT","IDENTIDAD DEL GRUPO","PARTYIDENTITEIT","IDENTITÀ DEL GRUPPO","IDENTITÉ DU GROUPE"],
  "3–5 letters, unique across active Parties. The name can only be changed once every six months.": ["3–5 Buchstaben, einmalig unter aktiven Gruppen. Änderungen sind nur alle sechs Monate möglich.","Entre 3 y 5 letras, único entre grupos activos. Solo se puede cambiar cada seis meses.","3–5 letters, uniek onder actieve party's. Wijzigen kan maar eens per zes maanden.","3–5 lettere, univoco tra i gruppi attivi. Può essere cambiato solo ogni sei mesi.","3 à 5 lettres, unique parmi les groupes actifs. Modification possible tous les six mois."],
  "Choose a unique Party name in Party options.": ["Wähle in den Gruppenoptionen einen einmaligen Namen.","Elige un nombre único en las opciones del grupo.","Kies een unieke naam bij Partyopties.","Scegli un nome univoco nelle opzioni del gruppo.","Choisissez un nom unique dans les options du groupe."],
  "Choose 3–5 letters (A–Z). Names must be unique across active Parties. Your Party keeps the same members and ranking history.": ["Wähle 3–5 Buchstaben (A–Z). Der Name muss unter aktiven Gruppen einmalig sein. Mitglieder und Ranglistenverlauf bleiben erhalten.","Elige 3–5 letras (A–Z). El nombre debe ser único entre grupos activos. Se conservan los miembros y el historial de clasificación.","Kies 3–5 letters (A–Z). De naam moet uniek zijn onder actieve party's. Leden en ranglijstgeschiedenis blijven behouden.","Scegli 3–5 lettere (A–Z). Il nome deve essere unico tra i gruppi attivi. Membri e cronologia delle classifiche restano invariati.","Choisissez 3 à 5 lettres (A–Z). Le nom doit être unique parmi les groupes actifs. Les membres et l'historique des classements sont conservés."],
  "Letters only": ["Nur Buchstaben","Solo letras","Alleen letters","Solo lettere","Lettres uniquement"],
  "After saving, this name is locked for six months.": ["Nach dem Speichern ist dieser Name sechs Monate gesperrt.","Después de guardar, el nombre quedará bloqueado seis meses.","Na opslaan staat deze naam zes maanden vast.","Dopo il salvataggio, il nome è bloccato per sei mesi.","Après l'enregistrement, ce nom sera verrouillé pendant six mois."],
  "Existing Parties can claim their first name now. It is then locked for six months.": ["Bestehende Gruppen können ihren ersten Namen jetzt wählen. Danach gilt eine Sperre von sechs Monaten.","Los grupos existentes pueden elegir ahora su primer nombre. Después quedará bloqueado seis meses.","Bestaande party's kunnen nu hun eerste naam kiezen. Daarna staat die zes maanden vast.","I gruppi esistenti possono scegliere ora il primo nome. Poi sarà bloccato per sei mesi.","Les groupes existants peuvent choisir leur premier nom maintenant. Il sera ensuite verrouillé six mois."],
  "Next name change:": ["Nächste Namensänderung:","Próximo cambio de nombre:","Volgende naamswijziging:","Prossimo cambio nome:","Prochain changement de nom :"],
  "That Party name is already taken.": ["Dieser Gruppenname ist bereits vergeben.","Ese nombre de grupo ya está ocupado.","Deze partynaam is al bezet.","Questo nome di gruppo è già in uso.","Ce nom de groupe est déjà pris."],
  "This Party name cannot be changed yet.": ["Dieser Gruppenname kann noch nicht geändert werden.","Este nombre de grupo todavía no se puede cambiar.","Deze partynaam kan nog niet worden gewijzigd.","Questo nome di gruppo non può ancora essere cambiato.","Ce nom de groupe ne peut pas encore être modifié."],
  "Use 3–5 letters and choose a different name.": ["Verwende 3–5 Buchstaben und wähle einen anderen Namen.","Usa entre 3 y 5 letras y elige otro nombre.","Gebruik 3–5 letters en kies een andere naam.","Usa 3–5 lettere e scegli un altro nome.","Utilisez 3 à 5 lettres et choisissez un autre nom."],
  "Save new name": ["Neuen Namen speichern","Guardar nuevo nombre","Nieuwe naam opslaan","Salva nuovo nome","Enregistrer le nouveau nom"],
  "Claim Party name": ["Gruppennamen sichern","Registrar nombre del grupo","Partynaam vastleggen","Registra il nome del gruppo","Réserver le nom du groupe"],
  // Compact dungeon victory Marks: claimable versus already credited.
  "To claim": ["Noch abzuholen","Por reclamar","Nog te claimen","Da riscattare","À récupérer"],
  "Already earned": ["Bereits erhalten","Ya obtenido","Al verdiend","Già ottenuti","Déjà obtenus"],
  "Completion reward": ["Abschlussbelohnung","Recompensa final","Eindbeloning","Ricompensa finale","Récompense finale"],
  "Total from this run": ["Gesamt aus diesem Durchlauf","Total de esta expedición","Totaal van deze tocht","Totale della spedizione","Total de cette expédition"],
  "Estimated until claimed.": ["Bis zur Abholung geschätzt.","Estimado hasta reclamarlo.","Geschat totdat je claimt.","Stima fino al riscatto.","Estimation avant récupération."],
  "Reward details": ["Belohnungsdetails","Detalles de la recompensa","Beloningsdetails","Dettagli ricompensa","Détails de la récompense"],
  "{count} claims remaining": ["Noch {count} Belohnungen abzuholen","Quedan {count} recompensas por reclamar","Nog {count} beloningen te claimen","Restano {count} ricompense da riscattare","{count} récompenses à récupérer"],
  "Combat Marks capped": ["Kampfmarken-Limit erreicht","Límite de marcas de combate alcanzado","Limiet gevechtsmarken bereikt","Limite marchi da combattimento raggiunto","Plafond de marques de combat atteint"],
  // Dungeon Endurance: visible effects, boss exits and replay rewards.
  "Boon gained": ["Segen erhalten","Bendición obtenida","Zegen ontvangen","Benedizione ottenuta","Bénédiction obtenue"],
  "Choose an artifact": ["Artefakt wählen","Elige un artefacto","Kies een artefact","Scegli un manufatto","Choisissez un artefact"],
  "BOSS EXIT AVAILABLE": ["BOSSAUSGANG VERFÜGBAR","SALIDA CON JEFE DISPONIBLE","UITGANG NAAR BAAS BESCHIKBAAR","USCITA VERSO IL BOSS DISPONIBILE","SORTIE VERS LE BOSS DISPONIBLE"],
  "Choose your artifact above to continue.": ["Wähle oben dein Artefakt aus, um fortzufahren.","Elige tu artefacto de arriba para continuar.","Kies hierboven je artefact om verder te gaan.","Scegli il manufatto qui sopra per continuare.","Choisissez l’artefact ci-dessus pour continuer."],
  "Vote to finish with the boss, or continue deeper together.": ["Stimmt ab, ob ihr beim Boss abschließt oder gemeinsam tiefer vordringt.","Votad si queréis terminar con el jefe o adentraros más juntos.","Stem om af te sluiten bij de baas of samen dieper te gaan.","Votate se terminare con il boss o scendere ancora insieme.","Votez pour finir avec le boss ou continuer plus loin ensemble."],
  "Fight the boss to finish now, or continue deeper for a harder challenge.": ["Besiege jetzt den Boss oder gehe für eine größere Herausforderung tiefer.","Lucha contra el jefe para terminar o sigue más adentro para un reto mayor.","Versla nu de baas of ga verder voor een grotere uitdaging.","Affronta il boss per finire o prosegui più in profondità per una sfida maggiore.","Affrontez le boss pour terminer ou continuez plus loin pour un défi accru."],
  "Combat Marks": ["Kampfmarken","Marcas de combate","Gevechtsmarken","Marchi da combattimento","Marques de combat"],
  "Run Build": ["Laufbonus","Mejoras de expedición","Opbouw van de run","Bonus della spedizione","Bonus d’expédition"],
  "boons": ["Segnungen","bendiciones","zegeningen","benedizioni","bénédictions"],
  "artifacts": ["Artefakte","artefactos","artefacten","manufatti","artefacts"],
  "final capped award": ["letzte begrenzte Belohnung","recompensa final limitada","laatste begrensde beloning","ricompensa finale limitata","récompense finale plafonnée"],
  // Online roster: compact, accessible social discovery across supported languages.
  "VELDRYN COMMUNITY": ["VELDRYN-GEMEINSCHAFT","COMUNIDAD DE VELDRYN","VELDRYN-GEMEENSCHAP","COMUNITÀ DI VELDRYN","COMMUNAUTÉ VELDRYN"],
  "Online players": ["Spieler online","Jugadores conectados","Online spelers","Giocatori online","Joueurs en ligne"],
  "Total character level": ["Gesamtcharakterstufe","Nivel total de personajes","Totaal personageniveau","Livello totale personaggi","Niveau total des personnages"],
  "Active (30m)": ["Aktiv (30 Min.)","Activo (30 min)","Actief (30 min)","Attivi (30 min)","Actifs (30 min)"],
  "Active in Last 30 Minutes": ["Aktiv in den letzten 30 Minuten","Activos en los últimos 30 minutos","Actief in de afgelopen 30 minuten","Attivi negli ultimi 30 minuti","Actifs ces 30 dernières minutes"],
  "View players active in the last 30 minutes": ["Spieler ansehen, die in den letzten 30 Minuten aktiv waren","Ver jugadores activos en los últimos 30 minutos","Bekijk spelers die de afgelopen 30 minuten actief waren","Vedi i giocatori attivi negli ultimi 30 minuti","Voir les joueurs actifs ces 30 dernières minutes"],
  "Close active players": ["Liste aktiver Spieler schließen","Cerrar lista de jugadores activos","Lijst actieve spelers sluiten","Chiudi elenco giocatori attivi","Fermer la liste des joueurs actifs"],
  "Search active players": ["Aktive Spieler suchen","Buscar jugadores activos","Actieve spelers zoeken","Cerca giocatori attivi","Rechercher des joueurs actifs"],
  "Recently active, not necessarily online now": ["Kürzlich aktiv, möglicherweise gerade offline","Actividad reciente; podrían no estar conectados","Recent actief, mogelijk nu offline","Attivi di recente; potrebbero essere offline","Récemment actifs, pas forcément en ligne"],
  "Unable to refresh active players.": ["Aktive Spieler konnten nicht aktualisiert werden.","No se pudo actualizar la lista de jugadores activos.","Actieve spelers konden niet worden vernieuwd.","Impossibile aggiornare i giocatori attivi.","Impossible d'actualiser les joueurs actifs."],
  "Active list unavailable": ["Aktivitätsliste nicht verfügbar","Lista de actividad no disponible","Lijst met actieve spelers niet beschikbaar","Elenco attività non disponibile","Liste des actifs indisponible"],
  "No recently active players": ["Keine kürzlich aktiven Spieler","No hay jugadores activos recientemente","Geen recent actieve spelers","Nessun giocatore attivo di recente","Aucun joueur actif récemment"],
  "Players appear here after activity within the last 30 minutes.": ["Spieler erscheinen hier, wenn sie in den letzten 30 Minuten aktiv waren.","Los jugadores aparecen aquí tras haber estado activos en los últimos 30 minutos.","Spelers verschijnen hier als ze in de afgelopen 30 minuten actief waren.","I giocatori compaiono qui quando sono stati attivi negli ultimi 30 minuti.","Les joueurs apparaissent ici après une activité au cours des 30 dernières minutes."],
  "Online": ["Online","En línea","Online","Online","En ligne"],
  "loading": ["lädt","cargando","laden","caricamento","chargement"],
  "View the list of players online": ["Online-Spielerliste ansehen","Ver jugadores conectados","Bekijk de online spelers","Mostra i giocatori online","Voir les joueurs en ligne"],
  "Close online players": ["Spielerliste schließen","Cerrar lista de jugadores","Online spelers sluiten","Chiudi elenco giocatori","Fermer la liste des joueurs"],
  "Search online players": ["Online-Spieler suchen","Buscar jugadores conectados","Online spelers zoeken","Cerca giocatori online","Rechercher des joueurs en ligne"],
  "Search players...": ["Spieler suchen ...","Buscar jugadores...","Spelers zoeken...","Cerca giocatori...","Rechercher des joueurs..."],
  "Clear search": ["Suche löschen","Borrar búsqueda","Zoekopdracht wissen","Cancella ricerca","Effacer la recherche"],
  "Active within the last few minutes": ["In den letzten Minuten aktiv","Activo en los últimos minutos","Actief in de afgelopen minuten","Attivi negli ultimi minuti","Actifs ces dernières minutes"],
  "Unable to refresh online players.": ["Online-Spieler konnten nicht aktualisiert werden.","No se pudo actualizar la lista de jugadores.","Online spelers konden niet worden vernieuwd.","Impossibile aggiornare i giocatori online.","Impossible d'actualiser les joueurs en ligne."],
  "View player profile and social actions": ["Spielerprofil und Aktionen öffnen","Ver perfil y acciones sociales","Spelersprofiel en sociale acties bekijken","Apri profilo e azioni sociali","Voir le profil et les actions sociales"],
  " (You)": [" (Du)"," (Tú)"," (Jij)"," (Tu)"," (Vous)"],
  "Lv.": ["St.","Nv.","Lv.","Liv.","Niv."],
  "Friend": ["Freund","Amigo","Vriend","Amico","Ami"],
  "Loading players...": ["Spieler werden geladen ...","Cargando jugadores...","Spelers laden...","Caricamento giocatori...","Chargement des joueurs..."],
  "Online list unavailable": ["Online-Liste nicht verfügbar","Lista de jugadores no disponible","Onlinelijst niet beschikbaar","Elenco online non disponibile","Liste en ligne indisponible"],
  "No matching players": ["Keine passenden Spieler","No se encontraron jugadores","Geen overeenkomende spelers","Nessun giocatore corrispondente","Aucun joueur correspondant"],
  "No players online": ["Keine Spieler online","No hay jugadores conectados","Geen spelers online","Nessun giocatore online","Aucun joueur en ligne"],
  "Try another search or filter.": ["Andere Suche oder Filter versuchen.","Prueba otra búsqueda o filtro.","Probeer een andere zoekterm of filter.","Prova un'altra ricerca o filtro.","Essayez une autre recherche ou un filtre."],
  "Players appear here when they are active in Veldryn.": ["Aktive Veldryn-Spieler erscheinen hier.","Los jugadores activos en Veldryn aparecerán aquí.","Actieve Veldryn-spelers verschijnen hier.","Qui compaiono i giocatori attivi in Veldryn.","Les joueurs actifs de Veldryn apparaissent ici."],
  "Showing the first {count} players.": ["Die ersten {count} Spieler werden angezeigt.","Mostrando los primeros {count} jugadores.","De eerste {count} spelers worden getoond.","Visualizzati i primi {count} giocatori.","Affichage des {count} premiers joueurs."],
  // Hidden Leaderboards guided help.
  "Showing last verified standings. Retry to update.": ["Letzter bestätigter Stand wird angezeigt. Zum Aktualisieren erneut versuchen.","Se muestra la última clasificación verificada. Vuelve a intentarlo para actualizar.","Laatste geverifieerde stand wordt getoond. Probeer opnieuw om bij te werken.","Visualizzazione dell'ultima classifica verificata. Riprova per aggiornare.","Dernier classement vérifié affiché. Réessayez pour actualiser."],
  "{count} more": ["{count} weitere","{count} más","{count} meer","altri {count}","{count} de plus"],
  "Your rank {rank}": ["Dein Rang {rank}","Tu puesto {rank}","Jouw positie {rank}","La tua posizione {rank}","Votre rang {rank}"],
  "Unranked": ["Ohne Rang","Sin clasificar","Geen positie","Non in classifica","Non classé"],
  "top {percent}%": ["Top {percent} %","{percent}% superior","top {percent}%","top {percent}%","top {percent} %"],
  "{amount} more passes {count} players": ["{amount} mehr überholt {count} Spieler","{amount} más adelanta a {count} jugadores","{amount} meer passeert {count} spelers","{amount} in più supera {count} giocatori","{amount} de plus dépasse {count} joueurs"],
  "Updated {time}": ["Aktualisiert {time}","Actualizado {time}","Bijgewerkt {time}","Aggiornato {time}","Mis à jour {time}"],
  "Privacy and tied ranks": ["Privatsphäre und Ranggleichheit","Privacidad y empates","Privacy en gedeelde posities","Privacy e pari merito","Confidentialité et égalités"],
  "Equal scores may share a rank. Hidden or blocked players never promote other players into a higher official rank.": ["Gleiche Werte können denselben Rang haben. Ausgeblendete oder blockierte Spieler erhöhen nie den offiziellen Rang anderer.","Las puntuaciones iguales pueden compartir puesto. Los perfiles ocultos o bloqueados no elevan el puesto oficial de otros.","Gelijke scores kunnen dezelfde positie delen. Verborgen of geblokkeerde spelers verhogen de officiële positie van anderen niet.","Punteggi uguali possono condividere il rango. I giocatori nascosti o bloccati non fanno salire altri nella classifica ufficiale.","Des scores égaux peuvent partager un rang. Les profils masqués ou bloqués ne font jamais monter les autres au classement officiel."],
  "HALL OF RENOWN": ["HALLE DES RUHMS","SALÓN DE LA GLORIA","HAL DER ROEM","SALA DELLA GLORIA","PANThÉON"],
  "LEADER": ["SPITZENREITER","LÍDER","KOPLOPER","PRIMO","EN TÊTE"],
  "GLOBAL": ["GLOBAL","GLOBAL","WERELDWIJD","GLOBALE","MONDIAL"],
  "Current rank": ["Aktueller Rang","Puesto actual","Huidige positie","Posizione attuale","Rang actuel"],
  "Verified score": ["Bestätigter Wert","Puntuación verificada","Geverifieerde score","Punteggio verificato","Score vérifié"],
  "RANKED PLAYERS": ["PLATZIERTE SPIELER","JUGADORES CLASIFICADOS","GERANGSCHIKTE SPELERS","GIOCATORI IN CLASSIFICA","JOUEURS CLASSÉS"],
  "Server-ranked · Privacy protected": ["Serverrangliste · Datenschutz","Clasificación del servidor · Privacidad protegida","Serverranglijst · Privacy beschermd","Classifica del server · Privacy protetta","Classement serveur · Vie privée protégée"],
  "Leaderboards guide": ["Bestenlistenhilfe","Guía de clasificaciones","Ranglijstgids","Guida alle classifiche","Guide des classements"],
  // Read-only Rankings pagination.
  "No further ranked entries": ["Keine weiteren Ranglisteneinträge","No hay más entradas en la clasificación","Geen verdere ranglijstvermeldingen","Nessun'altra voce in classifica","Aucune autre entrée au classement"],
  "Return to the previous page to view ranked entries.": ["Kehre zur vorherigen Seite zurück, um Ranglisteneinträge anzusehen.","Vuelve a la página anterior para consultar la clasificación.","Ga terug naar de vorige pagina om de ranglijst te bekijken.","Torna alla pagina precedente per vedere la classifica.","Revenez à la page précédente pour consulter le classement."],
  "Previous": ["Zurück","Anterior","Vorige","Precedente","Précédent"],
  "Next": ["Weiter","Siguiente","Volgende","Successiva","Suivant"],
  "Page": ["Seite","Página","Pagina","Pagina","Page"],
  "Entries {first}–{last}": ["Einträge {first}–{last}","Entradas {first}–{last}","Posities {first}–{last}","Voci {first}–{last}","Entrées {first}–{last}"],
  "Live leaderboards can change while players progress.": ["Live-Bestenlisten können sich ändern, während Spieler Fortschritte machen.","Las clasificaciones en vivo pueden cambiar a medida que progresan los jugadores.","Live-ranglijsten kunnen veranderen terwijl spelers vooruitgang boeken.","Le classifiche in tempo reale possono cambiare mentre i giocatori avanzano.","Les classements en direct peuvent évoluer à mesure que les joueurs progressent."],
  // Dungeon tonic / healing setup: explicit five-language translations.
  "Choose the healing potion type to use in this dungeon.": ["Wähle den Heiltranktyp für dieses Dungeon.","Elige la poción curativa para esta mazmorra.","Kies de genezingsdrank voor deze kerker.","Scegli la pozione curativa per questo dungeon.","Choisissez la potion de soin pour ce donjon."],
  "Tap to choose potion ›": ["Tippen, um einen Trank zu wählen ›","Toca para elegir una poción ›","Tik om een drankje te kiezen ›","Tocca per scegliere una pozione ›","Touchez pour choisir une potion ›"],
  "Choose one buff tonic for the run. It is spent before the first room, never while queueing.": ["Wähle ein Verstärkungstonikum. Es wird vor dem ersten Raum verbraucht, nicht in der Warteschlange.","Elige un tónico. Se consume antes de la primera sala, nunca en cola.","Kies een tonicum. Het wordt vóór de eerste kamer verbruikt, nooit in de wachtrij.","Scegli un tonico. Si consuma prima della prima stanza, mai in coda.","Choisissez un tonique. Il est consommé avant la première salle, jamais dans la file."],
  "Tap to choose your dungeon tonic": ["Dungeon-Tonikum wählen","Elige tu tónico de mazmorra","Kies je kerkertonicum","Scegli il tonico del dungeon","Choisissez votre tonique de donjon"],
  "Select one buff tonic for your dungeon. It is consumed before the first room, lasts the whole run, and is not refunded on failure.": ["Wähle ein Tonikum. Es wird vor dem ersten Raum verbraucht, wirkt den ganzen Lauf und wird bei Niederlage nicht erstattet.","Elige un tónico. Se consume antes de la primera sala, dura toda la incursión y no se devuelve al fracasar.","Kies een tonicum. Het wordt voor de eerste kamer verbruikt, duurt de hele tocht en wordt niet teruggegeven.","Scegli un tonico. Si consuma prima della prima stanza, dura tutta la spedizione e non viene restituito.","Choisissez un tonique. Consommé avant la première salle, il dure toute l'expédition et n'est pas remboursé."],
  "No tonic for this run": ["Kein Tonikum für diesen Lauf","Sin tónico para esta incursión","Geen tonicum voor deze tocht","Nessun tonico per questa spedizione","Aucun tonique pour cette expédition"],
  "No buff tonic will be consumed. You can still prepare one manually before the first room.": ["Kein Tonikum wird verbraucht. Vor dem ersten Raum kannst du eines vorbereiten.","No se consumirá ningún tónico. Puedes preparar uno antes de la primera sala.","Er wordt geen tonicum verbruikt. Je kunt er vóór de eerste kamer een voorbereiden.","Nessun tonico verrà consumato. Puoi prepararne uno prima della prima stanza.","Aucun tonique ne sera consommé. Vous pouvez en préparer un avant la première salle."],
  "One buff tonic per run, plus one selected healing potion type. You can use multiple carried healing potions between rooms.": ["Ein Verstärkungstonikum pro Lauf plus ein Heiltranktyp. Zwischen Räumen kannst du mehrere Heiltränke benutzen.","Un tónico por incursión y un tipo de poción curativa. Puedes usar varias pociones entre salas.","Eén tonicum per tocht en één soort genezingsdrank. Tussen kamers kun je meerdere drankjes gebruiken.","Un tonico per spedizione e un tipo di pozione curativa. Puoi usare più pozioni tra le stanze.","Un tonique par expédition et un type de potion de soin. Plusieurs potions peuvent être utilisées entre les salles."],
  "Choose healing potion": ["Heiltrank wählen","Elegir poción curativa","Genezingsdrank kiezen","Scegli pozione curativa","Choisir une potion de soin"],
  "Select one healing potion type. Potions are only consumed when you heal during the dungeon; choosing one is free.": ["Wähle einen Heiltranktyp. Er wird nur beim Heilen verbraucht; die Auswahl ist kostenlos.","Elige una poción curativa. Solo se consume al curarte; elegirla es gratis.","Kies een soort genezingsdrank. Die wordt alleen bij genezing verbruikt; kiezen is gratis.","Scegli una pozione curativa. Si consuma solo quando ti curi; scegliere è gratuito.","Choisissez une potion de soin. Elle n'est consommée qu'en vous soignant ; le choix est gratuit."],
  "Restores {percent}% maximum HP": ["Stellt {percent}% der maximalen LP wieder her","Restaura el {percent}% de los PV máximos","Herstelt {percent}% van maximale HP","Ripristina il {percent}% dei PS massimi","Restaure {percent}% des PV maximum"],
  "No healing potion": ["Kein Heiltrank","Sin poción curativa","Geen genezingsdrank","Nessuna pozione curativa","Aucune potion de soin"],
  "Keep your healing potion slot empty for this dungeon.": ["Lass den Heiltrankplatz für dieses Dungeon frei.","Deja vacía la ranura de poción curativa.","Laat de genezingsdrankplek leeg voor deze kerker.","Lascia vuoto lo slot della pozione curativa.","Laissez l'emplacement de potion de soin vide."],
  "Saving healing potion selection…": ["Heiltrankauswahl wird gespeichert…","Guardando selección de poción curativa…","Genezingsdrankkeuze opslaan…","Salvataggio della pozione curativa…","Enregistrement de la potion de soin…"],
  "Healing potion charges still follow dungeon difficulty limits. Food is disabled.": ["Heiltrankladungen unterliegen dem Dungeonlimit. Essen ist deaktiviert.","Las pociones siguen los límites de dificultad. La comida está desactivada.","Genezingsdranken volgen de moeilijkheidslimiet. Eten is uitgeschakeld.","Le pozioni rispettano il limite di difficoltà. Il cibo è disattivato.","Les potions restent limitées par la difficulté. La nourriture est désactivée."],
  "Dungeon Finder": ["Dungeon-Suche","Buscador de mazmorras","Kerkervinder","Ricerca dungeon","Recherche de donjons"],
  "Shop": ["Laden","Tienda","Winkel","Negozio","Boutique"],
  "World Chat": ["Weltchat","Chat mundial","Wereldchat","Chat globale","Chat mondial"],
  "Back to Dungeons": ["Zurück zu den Dungeons","Volver a las mazmorras","Terug naar kerkers","Torna ai dungeon","Retour aux donjons"],
  "Only your Party leader can invite other players.": ["Nur der Gruppenleiter kann andere Spieler einladen.","Solo el líder de tu grupo puede invitar a otros jugadores.","Alleen je groepsleider kan andere spelers uitnodigen.","Solo il capogruppo può invitare altri giocatori.","Seul le chef de votre groupe peut inviter d'autres joueurs."],
  "This player already belongs to another Party.": ["Dieser Spieler gehört bereits einer anderen Gruppe an.","Este jugador ya pertenece a otro grupo.","Deze speler zit al in een andere groep.","Questo giocatore fa già parte di un altro gruppo.","Ce joueur appartient déjà à un autre groupe."],
  "Your Party recruitment post expired": ["Die Rekrutierungsanzeige deiner Gruppe ist abgelaufen","El anuncio de reclutamiento de tu grupo caducó","De wervingsoproep van je groep is verlopen","L'annuncio di reclutamento del tuo gruppo è scaduto","L'annonce de recrutement de votre groupe a expiré"],
  "Your Party is hidden from recruitment until the post is renewed.": ["Deine Gruppe wird erst wieder in der Rekrutierung angezeigt, wenn du die Anzeige erneuerst.","Tu grupo no aparecerá en el tablón de reclutamiento hasta que renueves el anuncio.","Je groep is verborgen in werving totdat je de oproep vernieuwt.","Il tuo gruppo non apparirà nel reclutamento finché non rinnovi l'annuncio.","Votre groupe reste masqué dans le recrutement jusqu'au renouvellement de l'annonce."],
  "Renew post": ["Anzeige erneuern","Renovar anuncio","Oproep vernieuwen","Rinnova annuncio","Renouveler l'annonce"],
  "Your recruitment posts": ["Deine Rekrutierungsanzeigen","Tus anuncios de reclutamiento","Je wervingsoproepen","I tuoi annunci di reclutamento","Vos annonces de recrutement"],
  "EXPIRED": ["ABGELAUFEN","CADUCADO","VERLOPEN","SCADUTO","EXPIRÉ"],
  "This post is no longer visible in Recruitment. Renew it to reopen.": ["Diese Anzeige ist in der Rekrutierung nicht mehr sichtbar. Erneuere sie zum Wiederöffnen.","Este anuncio ya no aparece en el tablón de reclutamiento. Renuévalo para volver a publicarlo.","Deze oproep is niet meer zichtbaar bij werving. Vernieuw hem om hem te heropenen.","Questo annuncio non è più visibile nel reclutamento. Rinnovalo per riaprirlo.","Cette annonce n'est plus visible dans le recrutement. Renouvelez-la pour la rouvrir."],
  "Renewal is available only while you can recruit for this group.": ["Eine Erneuerung ist nur möglich, solange du für diese Gruppe rekrutieren darfst.","Solo puedes renovar el anuncio si conservas el permiso para reclutar miembros para este grupo.","Vernieuwen kan alleen als je voor deze groep leden mag werven.","Puoi rinnovarlo solo se hai il permesso di reclutare per questo gruppo.","Le renouvellement est possible uniquement si vous pouvez recruter pour ce groupe."],
  "No recruitment posts": ["Keine Rekrutierungsanzeigen","Sin anuncios de reclutamiento","Geen wervingsoproepen","Nessun annuncio di reclutamento","Aucune annonce de recrutement"],
  "Selected tonic prepared automatically for this dungeon.": ["Ausgewähltes Tonikum für diesen Dungeon automatisch vorbereitet.","El tónico elegido se ha preparado automáticamente para esta mazmorra.","Gekozen tonic automatisch voorbereid voor deze kerker.","Tonico selezionato preparato automaticamente per questo dungeon.","Tonique sélectionné préparé automatiquement pour ce donjon."],
  "Invalid active dungeon run response.": ["Ungültige Antwort zum aktiven Dungeon-Durchlauf.","Respuesta no válida de la expedición activa.","Ongeldig antwoord voor de actieve kerker.","Risposta non valida della spedizione attiva.","Réponse invalide pour le donjon en cours."],
  "This dungeon run cannot be restarted.": ["Dieser Dungeonlauf kann nicht neu gestartet werden.","Esta expedición de mazmorra no se puede reiniciar.","Deze kerkertocht kan niet opnieuw worden gestart.","Questa spedizione nel dungeon non può essere riavviata.","Cette expédition de donjon ne peut pas être relancée."],
  "This dungeon or difficulty is no longer available.": ["Dieser Dungeon oder Schwierigkeitsgrad ist nicht mehr verfügbar.","Esta mazmorra o dificultad ya no está disponible.","Deze kerker of moeilijkheidsgraad is niet meer beschikbaar.","Questo dungeon o livello di difficoltà non è più disponibile.","Ce donjon ou ce niveau de difficulté n’est plus disponible."],
  "Your dungeon loadout changed. Refresh your equipment before running again.": ["Deine Dungeon-Ausrüstung hat sich geändert. Aktualisiere sie vor dem nächsten Lauf.","Tu equipamiento de mazmorra ha cambiado. Actualízalo antes de volver a empezar.","Je kerkeruitrusting is gewijzigd. Vernieuw die voordat je opnieuw begint.","L'equipaggiamento del dungeon è cambiato. Aggiornalo prima di riprovare.","Votre équipement de donjon a changé. Actualisez-le avant de relancer."],
  "Could not create a fresh dungeon run.": ["Neuer Dungeonlauf konnte nicht erstellt werden.","No se pudo iniciar una nueva expedición de mazmorra.","Er kon geen nieuwe kerkertocht worden gestart.","Impossibile avviare una nuova spedizione nel dungeon.","Impossible de démarrer une nouvelle expédition de donjon."],
  "Choose dungeon tonic": ["Dungeon-Tonikum wählen","Elige tónico de mazmorra","Kies kerker-tonic","Scegli il tonico del dungeon","Choisir un tonique de donjon"],
  "Select a tonic from your inventory. Selection does not spend it.": ["Wähle ein Tonikum aus deinem Inventar. Die Auswahl verbraucht es nicht.","Elige un tónico del inventario. Elegirlo no lo consume.","Kies een tonic uit je inventaris. De selectie verbruikt hem niet.","Scegli un tonico dall'inventario. Selezionarlo non lo consuma.","Choisissez un tonique de votre inventaire. La sélection ne le consomme pas."],
  "Choose enhancement tonic": ["Verstärkungstonikum wählen","Elige tónico de mejora","Kies versterkende tonic","Scegli tonico potenziante","Choisir un tonique d'amélioration"],
  "Select a tonic for this dungeon": ["Tonikum für diesen Dungeon auswählen","Elige un tónico para esta mazmorra","Kies een tonic voor deze kerker","Seleziona un tonico per questo dungeon","Choisir un tonique pour ce donjon"],
  "{count} total": ["Insgesamt {count}","{count} en total","{count} totaal","{count} in totale","{count} au total"],
  "Auto-use selected tonic": ["Ausgewähltes Tonikum automatisch verwenden","Usar automáticamente el tónico elegido","Gekozen tonic automatisch gebruiken","Usa automaticamente il tonico scelto","Utiliser automatiquement le tonique choisi"],
  "Out of stock — select or craft more before the run.": ["Nicht vorrätig – vor dem Lauf weitere wählen oder herstellen.","Sin existencias: elige o fabrica más antes de entrar.","Niet op voorraad — kies of maak er meer vóór de kerker.","Scorte esaurite: seleziona o crea altri tonici prima della spedizione.","Rupture de stock : sélectionnez ou fabriquez-en avant le départ."],
  "Uses one before the first room, never while queueing.": ["Verbraucht eines vor dem ersten Raum, niemals in der Warteschlange.","Consume uno antes de la primera sala, nunca durante la espera.","Verbruikt er één vóór de eerste kamer, nooit tijdens het wachten.","Ne consuma uno prima della prima stanza, mai durante l'attesa.","En consomme un avant la première salle, jamais dans la file d'attente."],
  "Select a tonic now; it will not be consumed until the dungeon begins.": ["Wähle jetzt ein Tonikum; es wird erst beim Dungeon-Start verbraucht.","Elige un tónico ahora; no se consumirá hasta iniciar la mazmorra.","Kies nu een tonic; hij wordt pas verbruikt als de kerker begint.","Scegli ora un tonico; verrà consumato solo all'inizio del dungeon.","Choisissez un tonique maintenant ; il ne sera consommé qu'au début du donjon."],
  "No automatic tonic": ["Kein automatisches Tonikum","Sin tónico automático","Geen automatische tonic","Nessun tonico automatico","Aucun tonique automatique"],
  "You can still prepare a tonic manually during the run.": ["Du kannst im Lauf weiterhin manuell ein Tonikum vorbereiten.","Aún puedes preparar un tónico manualmente durante la expedición.","Je kunt tijdens de kerker nog handmatig een tonic voorbereiden.","Puoi comunque preparare un tonico manualmente durante la spedizione.","Vous pouvez toujours préparer un tonique manuellement pendant le parcours."],
  "One tonic per run. Availability is verified when used.": ["Ein Tonikum pro Lauf. Der Bestand wird bei Verwendung geprüft.","Un tónico por expedición. Se comprueba la disponibilidad al usarlo.","Eén tonic per kerker. De voorraad wordt gecontroleerd bij gebruik.","Un tonico per spedizione. La disponibilità viene verificata all'uso.","Un tonique par parcours. La disponibilité est vérifiée à l'utilisation."],
  "On Expedition": ["Auf Expedition","En expedición","Op expeditie","In spedizione","En expédition"],
  "In Trial · Available": ["In der Prüfung · Verfügbar","En prueba · Disponible","In proef · Beschikbaar","In prova · Disponibile","En épreuve · Disponible"],
  "Trial companions can assist. Expedition companions remain unavailable.": ["Begleiter in Prüfungen können helfen. Begleiter auf Expeditionen sind nicht verfügbar.","Los compañeros en pruebas pueden ayudar. Los que están en expedición no están disponibles.","Metgezellen in proeven kunnen helpen. Metgezellen op expeditie zijn niet beschikbaar.","I compagni nelle prove possono aiutare. Quelli in spedizione non sono disponibili.","Les compagnons en épreuve peuvent aider. Ceux en expédition restent indisponibles."],
  "Open party chat": ["Gruppenchat öffnen","Abrir chat del grupo","Groepschat openen","Apri chat del gruppo","Ouvrir le chat de groupe"],
  "Live": ["Live","En directo","Live","Dal vivo","En direct"],
  "Message could not be sent. Try again.": ["Nachricht konnte nicht gesendet werden. Erneut versuchen.","No se pudo enviar el mensaje. Vuelve a intentarlo.","Bericht kon niet worden verzonden. Probeer opnieuw.","Impossibile inviare il messaggio. Riprova.","Impossible d'envoyer le message. Réessayez."],
  "Visual preview · calculating battle": ["Visuelle Vorschau · Kampf wird berechnet","Vista previa · calculando el combate","Visuele preview · gevecht wordt berekend","Anteprima visiva · calcolo della battaglia","Aperçu visuel · calcul du combat"],
  "Marks": ["Marken","Marcas","Marken","Marchi","Marques"],
  "You are already friends with {name}.": ["Du bist bereits mit {name} befreundet.","Ya eres amigo de {name}.","Je bent al bevriend met {name}.","Sei già amico di {name}.","Vous êtes déjà ami avec {name}."],
  "You already have a friend request from {name}. Check Requests.": ["Du hast bereits eine Freundschaftsanfrage von {name}. Prüfe deine Anfragen.","Ya tienes una solicitud de amistad de {name}. Revisa Solicitudes.","Je hebt al een vriendschapsverzoek van {name}. Bekijk Verzoeken.","Hai già una richiesta di amicizia da {name}. Controlla le richieste.","Vous avez déjà une demande d’ami de {name}. Vérifiez les demandes."],
  "Your friend request is already pending.": ["Deine Freundschaftsanfrage ist bereits ausstehend.","Tu solicitud de amistad ya está pendiente.","Je vriendschapsverzoek staat al open.","La tua richiesta di amicizia è già in attesa.","Votre demande d’ami est déjà en attente."],
  "Already friends": ["Bereits befreundet","Ya sois amigos","Al vrienden","Già amici","Déjà amis"],
  "+{marks} Expedition Marks earned": ["+{marks} Expeditionsmarken verdient","+{marks} marcas de expedición ganadas","+{marks} expeditiemarken verdiend","+{marks} marchi spedizione ottenuti","+{marks} marques d’expédition gagnées"],
  "Reward amount is being prepared.": ["Belohnungsmenge wird vorbereitet.","Preparando la recompensa.","Het beloningsaantal wordt voorbereid.","La quantità della ricompensa è in preparazione.","Le montant de la récompense est en préparation."],
  "Estimated · final Marks confirmed when claimed.": ["Geschätzt · endgültige Marken beim Abholen bestätigt.","Estimado · las marcas definitivas se confirman al reclamar.","Geschat · definitieve marken worden bevestigd bij het claimen.","Stima · i marchi definitivi sono confermati al riscatto.","Estimation · marques définitives confirmées lors de la récupération."],
  "Refresh battle status": ["Kampfstatus aktualisieren","Actualizar el estado del combate","Gevechtsstatus vernieuwen","Aggiorna stato battaglia","Actualiser l’état du combat"],
  // Dungeon companion preparation, server-projected situational matchups.
  "Available companions: {count}": ["Verfügbare Gefährten: {count}","Compañeros disponibles: {count}","Beschikbare metgezellen: {count}","Compagni disponibili: {count}","Compagnons disponibles : {count}"],
  "Damage assist": ["Schadenshilfe","Apoyo de daño","Hulp bij schade","Assistenza ai danni","Assistance offensive"],
  "Shield assist": ["Schildhilfe","Apoyo con escudos","Schildondersteuning","Assistenza con scudi","Assistance défensive"],
  "Healing assist": ["Heilhilfe","Apoyo de curación","Hulp bij genezing","Assistenza curativa","Assistance de soin"],
  "This also changes your companion in normal combat.": ["Dies ändert auch deinen Gefährten im normalen Kampf.","Esto también cambia tu compañero en el combate normal.","Dit verandert ook je metgezel in gewone gevechten.","Questo cambia anche il compagno nei combattimenti normali.","Cela change aussi votre compagnon en combat normal."],
  "Change companion": ["Gefährten wechseln","Cambiar compañero","Metgezel wisselen","Cambia compagno","Changer de compagnon"],
  "Could not refresh the dungeon loadout. Refresh before starting.": ["Dungeon-Ausrüstung konnte nicht aktualisiert werden. Vor dem Start aktualisieren.","No se pudo actualizar el equipo del dungeon. Actualízalo antes de empezar.","Dungeonuitrusting kon niet worden vernieuwd. Vernieuw vóór het starten.","Impossibile aggiornare l'equipaggiamento del dungeon. Aggiorna prima di iniziare.","Impossible d'actualiser l'équipement du donjon. Actualisez avant de commencer."],
  "Strong against guardians and barriers": ["Stark gegen Wächter und Barrieren","Fuerte contra guardianes y barreras","Sterk tegen bewakers en barrières","Forte contro guardiani e barriere","Efficace contre les gardiens et les barrières"],
  "Faster against swarms": ["Schneller gegen Schwärme","Más rápido contra enjambres","Sneller tegen zwermen","Più rapido contro gli sciami","Plus rapide contre les essaims"],
  "Shields against heavy attacks": ["Schilde gegen schwere Angriffe","Escudos contra ataques fuertes","Schilden tegen zware aanvallen","Scudi contro attacchi pesanti","Boucliers contre les attaques puissantes"],
  "Recovery against lingering damage": ["Erholung gegen anhaltenden Schaden","Recuperación frente al daño persistente","Herstel tegen aanhoudende schade","Recupero contro danni persistenti","Récupération contre les dégâts persistants"],
  "Interrupts dangerous casts": ["Unterbricht gefährliche Zauber","Interrumpe hechizos peligrosos","Onderbreekt gevaarlijke spreuken","Interrompe incantesimi pericolosi","Interrompt les sorts dangereux"],
  "Pressure against healing enemies": ["Druck gegen heilende Gegner","Presión contra enemigos que se curan","Druk op vijanden die genezen","Pressione contro i nemici che si curano","Pression contre les ennemis qui se soignent"],
  "Could not equip companion. Try again.": ["Gefährten konnte nicht ausgerüstet werden. Erneut versuchen.","No se pudo equipar al compañero. Inténtalo de nuevo.","Metgezel kon niet worden uitgerust. Probeer opnieuw.","Impossibile equipaggiare il compagno. Riprova.","Impossible d'équiper le compagnon. Réessayez."],
  "Choose dungeon companion": ["Dungeon-Gefährten wählen","Elige compañero de mazmorra","Kies dungeonmetgezel","Scegli il compagno per il dungeon","Choisir un compagnon de donjon"],
  "Your choice applies before joining. Echoes already shared will not change.": ["Deine Wahl gilt vor dem Beitritt. Bereits geteilte Echos bleiben unverändert.","Tu elección se aplica antes de entrar. Los Ecos compartidos no cambiarán.","Je keuze geldt vóór deelname. Eerder gedeelde Echo's blijven ongewijzigd.","La scelta viene applicata prima di entrare. Gli Echi già condivisi non cambiano.","Votre choix s'applique avant de rejoindre. Les Échos déjà partagés restent inchangés."],
  "Possible advantages depend on the randomized rooms. The server checks the actual fight.": ["Mögliche Vorteile hängen von zufälligen Räumen ab. Der Server prüft den tatsächlichen Kampf.","Las ventajas posibles dependen de las salas aleatorias. El servidor comprueba el combate real.","Mogelijke voordelen hangen af van willekeurige kamers. De server controleert het echte gevecht.","I possibili vantaggi dipendono dalle stanze casuali. Il server verifica lo scontro reale.","Les avantages possibles dépendent des salles aléatoires. Le serveur vérifie le vrai combat."],
  "In Trial or Expedition": ["In Prüfung oder Expedition","En prueba o expedición","In Trial of expeditie","In Prova o Spedizione","En Épreuve ou Expédition"],
  "Same role as your class": ["Gleiche Rolle wie deine Klasse","Mismo rol que tu clase","Dezelfde rol als je klasse","Stesso ruolo della tua classe","Même rôle que votre classe"],
  "Possible counter": ["Möglicher Konter","Posible ventaja","Mogelijke tegenzet","Possibile contromisura","Contre possible"],
  "Level": ["Stufe","Nivel","Niveau","Livello","Niveau"],
  "No companions unlocked yet.": ["Noch keine Gefährten freigeschaltet.","Aún no has desbloqueado compañeros.","Nog geen metgezellen ontgrendeld.","Nessun compagno ancora sbloccato.","Aucun compagnon encore débloqué."],
  "No companion": ["Kein Gefährte","Sin compañero","Geen metgezel","Nessun compagno","Aucun compagnon"],
  "Continue without a companion assist": ["Ohne Gefährtenhilfe fortfahren","Continuar sin ayuda de compañero","Doorgaan zonder hulp van een metgezel","Continua senza assistenza del compagno","Continuer sans assistance de compagnon"],
  "Saving companion…": ["Gefährten wird gespeichert…","Guardando compañero…","Metgezel opslaan…","Salvataggio compagno…","Enregistrement du compagnon…"],
  "Only companions outside your class role can assist.": ["Nur Gefährten mit einer anderen Rolle als deine Klasse können helfen.","Solo ayudan compañeros con un rol distinto al de tu clase.","Alleen metgezellen met een andere rol dan je klasse kunnen helpen.","Possono aiutare solo compagni con un ruolo diverso dalla tua classe.","Seuls les compagnons ayant un rôle différent de votre classe peuvent aider."],
  "Companion matchup": ["Gefährten-Matchup","Ventaja del compañero","Metgezelmatchup","Abbinamento compagno","Avantage du compagnon"],
  "No special encounter counter selected. Every legal companion still assists.": ["Kein spezieller Konter ausgewählt. Jeder zulässige Gefährte hilft trotzdem.","No hay ventaja especial seleccionada. Todos los compañeros válidos ayudan.","Geen speciale tegenzet geselecteerd. Elke toegestane metgezel helpt nog steeds.","Nessuna contromisura speciale scelta. Ogni compagno valido aiuta comunque.","Aucun contre spécial sélectionné. Tout compagnon autorisé peut aider."],
  "Matchups are possible, not guaranteed. Rooms are randomized.": ["Matchups sind möglich, aber nicht garantiert. Die Räume sind zufällig.","Las ventajas son posibles, no garantizadas. Las salas son aleatorias.","Matchups zijn mogelijk, niet gegarandeerd. Kamers zijn willekeurig.","Gli abbinamenti sono possibili, non garantiti. Le stanze sono casuali.","Les avantages sont possibles, sans garantie. Les salles sont aléatoires."],
  "Your companion choice can still provide damage, shielding or recovery.": ["Dein Gefährte kann dennoch Schaden, Schilde oder Heilung beitragen.","Tu compañero aún puede aportar daño, escudos o recuperación.","Je metgezel kan nog steeds schade, schilden of herstel bieden.","Il tuo compagno può comunque infliggere danni, proteggere o curare.","Votre compagnon peut toujours infliger des dégâts, protéger ou soigner."],
  "Dungeon companion updated. Verify the refreshed loadout before starting.": ["Dungeon-Gefährte aktualisiert. Prüfe die neue Ausrüstung vor dem Start.","Compañero actualizado. Comprueba el equipo actualizado antes de empezar.","Dungeonmetgezel bijgewerkt. Controleer je vernieuwde uitrusting voordat je start.","Compagno aggiornato. Verifica l'equipaggiamento aggiornato prima di iniziare.","Compagnon mis à jour. Vérifiez l'équipement actualisé avant de commencer."],
  "{points} shared points left": ["Noch {points} gemeinsame Punkte","Faltan {points} puntos compartidos","Nog {points} gezamenlijke punten","Mancano {points} punti condivisi","Encore {points} points communs"],
 "Recorded activity gives 5 check-in points. Verified Guild boss and project contributions add more. Reach 25 points in one UTC day to earn 1 Rally Mark.": ["Erfasste Aktivität gibt 5 Check-in-Punkte. Bestätigte Boss- und Projektbeiträge geben mehr. Erreiche 25 Punkte pro UTC-Tag für eine Rally-Marke.","La actividad registrada otorga 5 puntos de asistencia. Las contribuciones verificadas a jefes y proyectos del gremio otorgan más puntos. Consigue 25 puntos en un mismo día (UTC) para ganar 1 marca de movilización.","Geregistreerde activiteit geeft 5 incheckpunten. Bevestigde baas- en projectbijdragen tellen extra. Haal 25 punten per UTC-dag voor een Rallymark.","L'attività registrata dà 5 punti check-in. I contributi verificati a boss e progetti ne danno altri. Raggiungi 25 punti al giorno per un marchio.","Une activité enregistrée donne 5 points. Les contributions vérifiées aux boss et projets en donnent plus. Atteignez 25 points par jour UTC pour un marqueur."],
 "Rally Mark earned today. Your extra points still add to weekly contribution.": ["Rally-Marke heute verdient. Zusätzliche Punkte zählen weiterhin für die Woche.","Marca de reunión obtenida hoy. Tus puntos adicionales siguen sumando esta semana.","Rallymark vandaag verdiend. Extra punten tellen nog mee voor de week.","Marchio ottenuto oggi. I punti extra contano ancora per la settimana.","Marque obtenue aujourd'hui. Les points supplémentaires comptent pour la semaine."],
 "{points} more points needed for today’s Rally Mark. A check-in alone is not enough.": ["Noch {points} Punkte bis zur heutigen Rally-Marke. Ein Check-in allein reicht nicht.","Faltan {points} puntos para la marca de hoy. Registrarte no basta.","Nog {points} punten voor de Rallymark van vandaag. Alleen inchecken is niet genoeg.","Mancano {points} punti al marchio di oggi. Il check-in da solo non basta.","Encore {points} points pour la marque du jour. Une simple connexion ne suffit pas."],
 "You have completed your {days} Rally days this week.": ["Du hast deine {days} Rally-Tage diese Woche abgeschlossen.","Has completado tus {days} días de reunión esta semana.","Je hebt je {days} Rallydagen deze week voltooid.","Hai completato i tuoi {days} giorni di raduno questa settimana.","Vous avez terminé vos {days} jours de rassemblement cette semaine."],
 "Earn a Rally Mark on {days} more days this week. No daily streak required.": ["Verdiene diese Woche an {days} weiteren Tagen eine Rally-Marke. Keine Serie nötig.","Consigue una marca durante {days} días más esta semana. No hace falta racha.","Verdien deze week op nog {days} dagen een Rallymark. Geen reeks nodig.","Ottieni un marchio in altri {days} giorni questa settimana. Non serve una serie.","Gagnez une marque pendant encore {days} jours cette semaine. Pas de série nécessaire."],
 "Each member can add 1 Rally Mark per qualifying day. Target: roughly {participants} of {members} members qualifying on {days} days; everyone can help.": ["Jedes Mitglied bringt bis zu 1 Marke pro gültigem Tag. Ziel: etwa {participants} von {members} Mitgliedern an {days} Tagen.","Cada miembro puede aportar 1 marca de movilización por día en que cumpla los requisitos. Objetivo aproximado: que {participants} de {members} miembros los cumplan durante {days} días. Todos pueden ayudar.","Elk lid verdient maximaal 1 mark per geldige dag. Doel: ongeveer {participants} van {members} leden gedurende {days} dagen.","Ogni membro aggiunge 1 marchio per giorno valido. Obiettivo: circa {participants} di {members} membri per {days} giorni.","Chaque membre apporte 1 marque par jour valide. Objectif : environ {participants} membres sur {members}, pendant {days} jours."],
 "Rally tiers: 35% / 70% / 100%. Completed Guild Projects earn +5% / +10% / +15% Hall Progress. Resets Monday 00:00 UTC.": ["Rally-Stufen: 35 % / 70 % / 100 %. Abgeschlossene Projekte geben +5 % / +10 % / +15 % Hallenfortschritt. Reset Montag 00:00 UTC.","Niveles de movilización: 35 % / 70 % / 100 %. Los proyectos de gremio completados otorgan +5 % / +10 % / +15 % de progreso de la sala. Se reinicia el lunes a las 00:00 UTC.","Rallyniveaus: 35% / 70% / 100%. Voltooide projecten geven +5% / +10% / +15% halvoortgang. Reset maandag 00:00 UTC.","Livelli: 35% / 70% / 100%. Progetti completati: +5% / +10% / +15% alla Sala. Reset lunedì 00:00 UTC.","Paliers : 35 % / 70 % / 100 %. Projets terminés : +5 % / +10 % / +15 % de progression. Réinitialisation lundi 00 h UTC."],
 "Member contributions": ["Mitgliederbeiträge","Contribuciones de miembros","Ledenbijdragen","Contributi dei membri","Contributions des membres"],
 "See who earned a Rally Mark today, who is still building points, and how many qualifying days each member has this week.": ["Sieh, wer heute eine Rally-Marke verdient hat, noch Punkte sammelt und wie viele gültige Tage jedes Mitglied hat.","Consulta quién ha ganado una marca de movilización hoy, quién sigue acumulando puntos y cuántos días ha cumplido los requisitos cada miembro esta semana.","Bekijk wie vandaag een Rallymark heeft, wie nog punten verdient en hoeveel geldige dagen elk lid heeft.","Controlla chi ha ottenuto un marchio oggi, chi accumula punti e i giorni validi di ogni membro.","Voyez qui a gagné une marque aujourd'hui, qui progresse encore et les jours valides de chacun."],
 "MARK EARNED": ["MARKE VERDIENT","MARCA OBTENIDA","MARK VERDIEND","MARCHIO OTTENUTO","MARQUE OBTENUE"],
 "NO POINTS": ["KEINE PUNKTE","SIN PUNTOS","GEEN PUNTEN","NESSUN PUNTO","AUCUN POINT"],
 "This week": ["Diese Woche","Esta semana","Deze week","Questa settimana","Cette semaine"],
 "{points} TO MARK": ["{points} BIS MARKE","{points} PARA MARCA","{points} TOT MARK","{points} AL MARCHIO","{points} AVANT MARQUE"],
 "GOAL MET": ["ZIEL ERREICHT","META ALCANZADA","DOEL BEREIKT","OBIETTIVO RAGGIUNTO","OBJECTIF ATTEINT"],
 "{days} DAYS TO GO": ["NOCH {days} TAGE","FALTAN {days} DÍAS","NOG {days} DAGEN","MANCANO {days} GIORNI","ENCORE {days} JOURS"],
 "NO RALLY DAYS": ["KEINE RALLY-TAGE","SIN DÍAS VÁLIDOS","GEEN RALLYDAGEN","NESSUN GIORNO VALIDO","AUCUN JOUR VALIDE"],
 "{points}/{goal} today · {days}/{weekGoal} Rally days": ["{points}/{goal} heute · {days}/{weekGoal} Rally-Tage","{points}/{goal} hoy · {days}/{weekGoal} días de reunión","{points}/{goal} vandaag · {days}/{weekGoal} Rallydagen","{points}/{goal} oggi · {days}/{weekGoal} giorni raduno","{points}/{goal} aujourd'hui · {days}/{weekGoal} jours"],
 "{days}/{goal} Rally days · {points} weekly points": ["{days}/{goal} Rally-Tage · {points} Wochenpunkte","{days}/{goal} días · {points} puntos semanales","{days}/{goal} Rallydagen · {points} weekpunten","{days}/{goal} giorni · {points} punti settimanali","{days}/{goal} jours · {points} points hebdomadaires"],
 "Show all {count} members": ["Alle {count} Mitglieder anzeigen","Mostrar los {count} miembros","Toon alle {count} leden","Mostra tutti i {count} membri","Afficher les {count} membres"],
 "Show fewer members": ["Weniger Mitglieder zeigen","Mostrar menos miembros","Toon minder leden","Mostra meno membri","Afficher moins de membres"],
 "No points means no verified Muster contribution has been recorded today. Playing does not always mean a qualifying receipt was recorded. Refresh to check recent activity.": ["Keine Punkte bedeuten, dass heute kein bestätigter Muster-Beitrag erfasst wurde. Spielen zählt nicht immer. Aktualisiere für neue Aktivität.","Sin puntos no hay aportación verificada hoy. Jugar no siempre genera una contribución válida. Actualiza para consultar la actividad.","Geen punten betekent vandaag geen bevestigde Musterbijdrage. Spelen telt niet altijd mee. Vernieuw voor recente activiteit.","Nessun punto indica che oggi non è stato registrato un contributo valido. Giocare non conta sempre. Aggiorna l'attività.","Aucun point signifie qu'aucune contribution validée n'a été enregistrée aujourd'hui. Jouer ne suffit pas toujours. Actualisez."],
 "Guild progress: {percent}%": ["Gildenfortschritt: {percent}%","Progreso del gremio: {percent}%","Gildevoortgang: {percent}%","Progresso gilda: {percent}%","Progression de guilde : {percent} %"],
 "{role} focus": ["Schwerpunkt: {role}","Enfoque: {role}","Focus: {role}","Focus: {role}","Spécialité : {role}"],
 "65% general / 35% focus": ["65 % allgemein / 35 % Schwerpunkt","65 % general / 35 % enfoque","65% algemeen / 35% focus","65% generale / 35% focus","65 % général / 35 % spécialité"],
 "Your combat and role-focused contribution both advance the guild boss.": ["Dein Kampfbeitrag und dein Rollenschwerpunkt treiben den Gildenboss voran.","Tanto tus aportaciones de combate como las específicas de tu rol contribuyen al progreso contra el jefe del gremio.","Je gevechtsbijdrage en rolfocus helpen allebei om de gildebaas te verslaan.","Il contributo in combattimento e quello del tuo ruolo fanno avanzare la lotta contro il boss della gilda.","Vos contributions au combat et liées à votre rôle font progresser le boss de guilde."],
 "Previous weekly rewards": ["Belohnungen der Vorwoche","Recompensas semanales anteriores","Beloningen van vorige week","Ricompense settimanali precedenti","Récompenses hebdomadaires précédentes"],
 "This boss has rotated out. You can still claim earned milestones until the claim deadline.": ["Dieser Boss wurde abgelöst. Verdiente Meilensteine kannst du noch bis zum Ablauf der Abholfrist einlösen.","Este jefe ya no está disponible. Aún puedes reclamar las recompensas de los hitos alcanzados hasta que venza el plazo.","Deze baas is afgewisseld. Je kunt verdiende mijlpaalbeloningen nog claimen tot de deadline.","Questo boss è uscito dalla rotazione. Puoi ancora riscattare le ricompense sbloccate entro la scadenza.","Ce boss a quitté la rotation. Vous pouvez encore récupérer les paliers acquis avant la date limite."],
 "Tank builds earn extra contribution from their protective stat profile. No blocked hits are fabricated.": ["Tank-Builds erhalten durch defensive Werte mehr Beitrag. Es werden keine geblockten Treffer erfunden.","Los tanques aportan más gracias a sus atributos defensivos. No se inventan bloqueos.","Tank-builds dragen extra bij via verdedigende statistieken. Er worden geen geblokkeerde treffers verzonnen.","Le build da tank contribuiscono di più grazie alle statistiche difensive. Nessun blocco viene simulato come evento reale.","Les tanks contribuent davantage grâce à leurs statistiques défensives. Aucun blocage fictif n’est compté."],
 "Attack power is weighted more heavily this week. Other roles and companions still help.": ["Angriffskraft zählt diese Woche stärker. Andere Rollen und Begleiter helfen weiterhin.","El ataque cuenta más esta semana. Los demás roles y compañeros también ayudan.","Aanvalskracht telt deze week zwaarder mee. Andere rollen en metgezellen helpen ook.","La potenza d’attacco pesa di più questa settimana. Anche gli altri ruoli e i compagni contribuiscono.","La puissance d’attaque compte davantage cette semaine. Les autres rôles et compagnons participent aussi."],
 "Support contribution is based on server-side character stats and class, not fabricated healing events.": ["Support-Beitrag basiert auf Klasse und serverseitigen Werten, nicht auf erfundenen Heilungen.","La contribución de apoyo se calcula a partir de la clase y las estadísticas del personaje en el servidor, no de curaciones simuladas.","Supportbijdrage is gebaseerd op klasse en serverstatistieken, niet op verzonnen genezingen.","Il contributo di supporto si basa su classe e statistiche del server, non su cure inventate.","La contribution de soutien dépend de la classe et des statistiques serveur, pas de soins fictifs."],
 "Weekly enhanced reward limit reached. Runs still grant reduced Marks.":["Wöchentliches Limit für verstärkte Belohnungen erreicht. Runs geben weiterhin weniger Marken.","Límite semanal de recompensas mejoradas alcanzado. Las incursiones siguen dando menos marcas.","Wekelijkse limiet voor versterkte beloningen bereikt. Runs geven nog steeds minder Marken.","Limite settimanale delle ricompense potenziate raggiunto. Le spedizioni danno ancora meno marchi.","Limite hebdomadaire de récompenses améliorées atteinte. Les expéditions donnent encore moins de marques."],
 "No enhanced reward charges available. One charge recovers every 8 hours.":["Keine verstärkten Belohnungsladungen verfügbar. Alle 8 Stunden wird eine Ladung wiederhergestellt.","No quedan cargas de recompensa mejorada. Se recupera una carga cada 8 horas.","Geen versterkte beloningsladingen beschikbaar. Elke 8 uur herstelt één lading.","Nessuna carica di ricompensa potenziata disponibile. Una carica si rigenera ogni 8 ore.","Aucune charge de récompense améliorée disponible. Une charge revient toutes les 8 heures."],
 "No failed-run reward receipt yet. Weekly consolation rewards may be exhausted; refresh to check.":["Noch kein Beleg für eine Belohnung bei Niederlage. Die wöchentlichen Trostbelohnungen könnten aufgebraucht sein. Aktualisiere zur Prüfung.","Aún no hay recibo de recompensa por la derrota. Quizá se agotaron las recompensas de consuelo semanales; actualiza para comprobarlo.","Nog geen beloningsbewijs voor de mislukte run. De wekelijkse troostbeloningen kunnen op zijn; vernieuw om dit te controleren.","Nessuna ricompensa registrata per la sconfitta. Le ricompense di consolazione settimanali potrebbero essere esaurite; aggiorna per verificare.","Aucun reçu de récompense pour cet échec. Les récompenses de consolation hebdomadaires peuvent être épuisées ; actualisez pour vérifier."],

 "Choose a boon": ["Wähle einen Segen","Elige una bendición","Kies een zegen","Scegli un bonus","Choisissez un bonus"],
 "Select one reward before entering the next room.": ["Wähle eine Belohnung vor dem nächsten Raum.","Elige una recompensa antes de entrar en la siguiente sala.","Kies één beloning voordat je de volgende kamer betreedt.","Scegli una ricompensa prima della prossima stanza.","Choisissez une récompense avant la salle suivante."],
 "Choose your boon above to continue.": ["Wähle oben einen Segen, um fortzufahren.","Elige una bendición arriba para continuar.","Kies hierboven je zegen om verder te gaan.","Scegli il bonus qui sopra per continuare.","Choisissez votre bonus ci-dessus pour continuer."],
 // Compact dungeon loadout, Live queue and Echo companion details (de/es/nl/it/fr).
"Your combat setup": ["Deine Kampfausrüstung","Tu preparación de combate","Jouw gevechtsuitrusting","La tua preparazione","Votre équipement de combat"],
 "Current selection": ["Aktuelle Auswahl","Selección actual","Huidige selectie","Selezione attuale","Sélection actuelle"],
 "Companion": ["Begleiter","Compañero","Metgezel","Compagno","Compagnon"],
 "Healing potion": ["Heiltrank","Poción curativa","Heeldrankje","Pozione curativa","Potion de soin"],
 "Enhancement tonics": ["Verstärkungstonika","Tónicos de mejora","Versterkende tonics","Tonici potenzianti","Toniques d'amélioration"],
 "None equipped": ["Nicht ausgerüstet","Sin equipar","Niet uitgerust","Non equipaggiato","Aucun équipé"],
 "Not equipped": ["Nicht ausgerüstet","Sin equipar","Niet uitgerust","Non equipaggiato","Non équipé"],
 "Equipped": ["Ausgerüstet","Equipado","Uitgerust","Equipaggiato","Équipé"],
 "None selected": ["Nicht ausgewählt","Sin seleccionar","Niet geselecteerd","Non selezionata","Aucune sélection"],
 "Select in HP menu": ["Im LP-Menü auswählen","Elegir en el menú de salud","Kies via het HP-menu","Scegli nel menu PV","Choisir dans le menu PV"],
 "{percent}% HP · {count} carried": ["{percent} % LP · {count} dabei","{percent}% PV · {count} disponibles","{percent}% HP · {count} bij je","{percent}% PV · {count} con te","{percent} % PV · {count} en stock"],
 "{count} carried": ["{count} dabei","{count} disponibles","{count} bij je","{count} con te","{count} en stock"],
 "No potion is spent while queueing": ["Keine Tränke beim Warten verbraucht","No se gastan pociones en la cola","Geen drankjes verbruikt in de wachtrij","Nessuna pozione consumata in coda","Aucune potion utilisée en file d'attente"],
 "Companion assists are part of your dungeon loadout.": ["Begleiterhilfen gehören zu deiner Dungeon-Ausrüstung.","Las ayudas del compañero forman parte de tu equipo de mazmorra.","Metgezelhulp hoort bij je dungeonuitrusting.","Gli aiuti del compagno fanno parte del tuo equipaggiamento.","Les assistances du compagnon font partie de votre équipement."],
 "Equip a companion before joining a queue.": ["Rüste vor der Warteschlange einen Begleiter aus.","Equipa un compañero antes de entrar en la cola.","Rust een metgezel uit voordat je de wachtrij betreedt.","Equipaggia un compagno prima di entrare in coda.","Équipez un compagnon avant de rejoindre la file."],
 "Healing uses carried potions; food is disabled in dungeons.": ["Heilung verbraucht mitgeführte Tränke; Essen ist in Dungeons deaktiviert.","La curación gasta pociones del inventario; no se puede comer en mazmorras.","Genezen gebruikt meegenomen drankjes; eten is uitgeschakeld in dungeons.","La cura consuma pozioni trasportate; il cibo è disabilitato nei dungeon.","Les soins utilisent des potions transportées ; la nourriture est désactivée."],
 "Choose your healing potion in the HP menu before queuing.": ["Wähle vor der Warteschlange einen Heiltrank im LP-Menü.","Elige una poción curativa en el menú de salud antes de entrar en cola.","Kies vóór de wachtrij een heeldrankje via het HP-menu.","Scegli una pozione curativa nel menu PV prima di accodarti.","Choisissez une potion dans le menu PV avant de rejoindre la file."],
 "Tonics in your inventory are not automatically used when you join a queue.": ["Tonika im Inventar werden beim Einreihen nicht automatisch verwendet.","Los tónicos no se usan automáticamente al entrar en cola.","Tonics in je inventaris worden niet automatisch gebruikt in de wachtrij.","I tonici nell'inventario non vengono usati automaticamente entrando in coda.","Les toniques de l'inventaire ne sont pas utilisés automatiquement en file."],
 "Companion assist": ["Begleiterhilfe","Ayuda del compañero","Metgezelhulp","Aiuto del compagno","Assistance du compagnon"],
 "Frozen Echo companion": ["Eingefrorener Echo-Begleiter","Compañero del Eco guardado","Opgeslagen Echo-metgezel","Compagno dell'Eco salvato","Compagnon de l'Écho figé"],
 "Tap to view companion": ["Begleiter ansehen","Ver compañero","Bekijk metgezel","Mostra compagno","Voir le compagnon"],
 "Echo companion details": ["Echo-Begleiterdetails","Detalles del compañero del Eco","Echo-metgezeldetails","Dettagli compagno Eco","Détails du compagnon Écho"],
 "Echo companions use the published snapshot.": ["Echo-Begleiter nutzen den veröffentlichten Schnappschuss.","Los compañeros de Eco usan la instantánea publicada.","Echo-metgezellen gebruiken de gepubliceerde momentopname.","I compagni Eco usano l'istantanea pubblicata.","Les compagnons Écho utilisent l'instantané publié."],
 "Party companion": ["Gruppenbegleiter","Compañero del equipo","Groepsmetgezel","Compagno del gruppo","Compagnon du groupe"],
 "Close companion details": ["Begleiterdetails schließen","Cerrar detalles del compañero","Sluit metgezeldetails","Chiudi dettagli compagno","Fermer les détails du compagnon"],
 "Your week": ["Deine Woche","Tu semana","Jouw week","La tua settimana","Votre semaine"],
 "Play together. Earn rewards.": ["Spielt zusammen. Verdient Belohnungen.","Juega en equipo. Gana recompensas.","Speel samen. Verdien beloningen.","Giocate insieme. Ottenete ricompense.","Jouez ensemble. Gagnez des récompenses."],
 "Progress and rewards": ["Fortschritt und Belohnungen","Progreso y recompensas","Voortgang en beloningen","Progressi e ricompense","Progression et récompenses"],
 "Choose activity, language and minimum level.": ["Wähle Aktivität, Sprache und Mindestlevel.","Elige actividad, idioma y nivel mínimo.","Kies activiteit, taal en minimumniveau.","Scegli attività, lingua e livello minimo.","Choisissez une activité, une langue et un niveau minimum."],
 "Merchant offers": ["Händlerangebote","Ofertas del mercader","Aanbiedingen van handelaar","Offerte del mercante","Offres du marchand"],
  "Random passive effect for your party. Identity revealed on pickup.": ["Zufälliger passiver Effekt für deine Gruppe. Wird beim Aufheben enthüllt.","Efecto pasivo aleatorio para tu grupo. Se revela al recogerlo.","Willekeurig passief effect voor je groep. Onthuld bij het oppakken.","Effetto passivo casuale per il gruppo. Si rivela alla raccolta.","Effet passif aléatoire pour votre groupe. Révélé à la récupération."],
  "Persistent run item. Effect triggers in combat.": ["Bleibt für diesen Durchlauf erhalten. Der Effekt löst im Kampf aus.","Objeto permanente durante esta expedición. Su efecto se activa en combate.","Blijft tijdens deze tocht behouden. Het effect treedt op in gevechten.","Oggetto valido per tutta la spedizione. L'effetto si attiva in combattimento.","Objet conservé pendant cette expédition. Son effet s'active au combat."],
  "Instantly heals the chosen ally. No mystery here.": ["Heilt den gewählten Verbündeten sofort. Keine Überraschung.","Cura al instante al aliado elegido. Sin sorpresas.","Geneest de gekozen bondgenoot direct. Geen verrassingen.","Cura subito l'alleato scelto. Nessuna sorpresa.","Soigne aussitôt l'allié choisi. Sans surprise."],
  "Spend at Expedition Shop": ["Im Expeditionsladen ausgeben","Gastar en la tienda de expedición","Uitgeven in de expeditieshop","Spendi nel negozio spedizione","Dépenser à la boutique d'expédition"],
 "Dungeon resources": ["Dungeon-Ressourcen","Recursos de mazmorra","Dungeongrondstoffen","Risorse del dungeon","Ressources du donjon"],
 "Sealed boon": ["Versiegelter Segen","Bendición sellada","Verzegende zegen","Bonus sigillato","Bénédiction scellée"],
 "Run artifact": ["Dungeon-Artefakt","Artefacto de incursión","Dungeonartefact","Artefatto del dungeon","Artefact du donjon"],
 "Restorative salve": ["Heilsalbe","Bálsamo curativo","Herstellende zalf","Unguento curativo","Baume réparateur"],
 "Buy": ["Kaufen","Comprar","Kopen","Acquista","Acheter"],
 "Purchased": ["Gekauft","Comprado","Gekocht","Acquistato","Acheté"],
 "Need {amount} resources": ["Benötigt {amount} Ressourcen","Necesitas {amount} recursos","Vereist {amount} grondstoffen","Richiede {amount} risorse","Nécessite {amount} ressources"],
 "Restores 35% HP": ["Stellt 35 % LP wieder her","Restaura un 35 % de salud","Herstelt 35% HP","Ripristina il 35% dei PV","Restaure 35 % des PV"],
 "Grants a dungeon boon": ["Gewährt einen Dungeon-Segen","Otorga una bendición de mazmorra","Geeft een dungeonzegen","Conferisce un bonus del dungeon","Accorde une bénédiction du donjon"],
 "Grants a dungeon artifact": ["Gewährt ein Dungeon-Artefakt","Otorga un artefacto de mazmorra","Geeft een dungeonartefact","Conferisce un artefatto del dungeon","Accorde un artefact du donjon"],
 "Room cleared": ["Raum abgeschlossen","Sala completada","Kamer voltooid","Stanza completata","Salle terminée"],
 "Restored {amount} HP": ["{amount} LP wiederhergestellt","{amount} de salud restaurados","{amount} HP hersteld","{amount} PV ripristinati","{amount} PV restaurés"],
 "Revived {count}": ["{count} wiederbelebt","{count} reanimados","{count} tot leven gewekt","{count} rianimati","{count} réanimés"],
 "{count} boon gained": ["{count} Segen erhalten","{count} bendiciones obtenidas","{count} zegen verkregen","{count} bonus ottenuti","{count} bénédictions gagnées"],
 "{count} artifact gained": ["{count} Artefakte erhalten","{count} artefactos obtenidos","{count} artefacten verkregen","{count} artefatti ottenuti","{count} artefacts gagnés"],
 "{count} curse gained": ["{count} Flüche erhalten","{count} maldiciones recibidas","{count} vloeken opgelopen","{count} maledizioni subite","{count} malédictions subies"],
 "{amount} resources": ["{amount} Ressourcen","{amount} recursos","{amount} grondstoffen","{amount} risorse","{amount} ressources"],
 "Bought {item}": ["{item} gekauft","Comprado: {item}","{item} gekocht","Acquistato: {item}","{item} acheté"],
 "Shop available in Solo only": ["Shop nur im Solo-Modus verfügbar","Tienda disponible solo en modo individual","Winkel alleen beschikbaar in solo","Negozio disponibile solo in modalità singolo","Boutique disponible en solo uniquement"],
 "Battle room": ["Kampf","Combate","Gevecht","Combattimento","Combat"],
 "Elite room": ["Elitekampf","Combate de élite","Elitegevecht","Combattimento élite","Combat d'élite"],
 "Boss room": ["Bosskampf","Jefe final","Eindbaas","Boss finale","Boss final"],
 "Camp room": ["Lager","Campamento","Kamp","Accampamento","Campement"],
 "Shrine room": ["Schrein","Santuario","Heiligdom","Santuario","Sanctuaire"],
 "Forge room": ["Schmiede","Forja","Smederij","Forgia","Forge"],
 "Treasure room": ["Schatz","Tesoro","Schatkamer","Tesoro","Trésor"],
 "Merchant room": ["Händler","Mercader","Handelaar","Mercante","Marchand"],
 "Echo room": ["Echo","Eco","Echo","Eco","Écho"],
 "Risk room": ["Risiko","Riesgo","Risico","Rischio","Risque"],
 "Event room": ["Ereignis","Evento","Gebeurtenis","Evento","Événement"],
 "Secret room": ["Geheimnis","Secreto","Geheim","Segreto","Secret"],
 "Fight the enemies ahead.": ["Besiege die Gegner vor dir.","Combate a los enemigos.","Versla de vijanden.","Affronta i nemici.","Affronte les ennemis."],
 "Expect a tougher fight.": ["Ein schwierigerer Kampf erwartet dich.","Prepárate para un combate más difícil.","Verwacht een zwaarder gevecht.","Preparati a uno scontro più duro.","Prépare-toi à un combat plus difficile."],
 "Face the final encounter.": ["Stelle dich dem letzten Kampf.","Enfrenta el combate final.","Vecht tegen de eindbaas.","Affronta lo scontro finale.","Affronte le combat final."],
 "Restore your party's health.": ["Stelle die Gesundheit deiner Gruppe wieder her.","Recupera la salud de tu grupo.","Herstel de gezondheid van je groep.","Ripristina la salute del gruppo.","Restaure la santé de ton groupe."],
 "Receive a dungeon boon.": ["Erhalte einen Dungeon-Segen.","Obtén una bendición de mazmorra.","Ontvang een dungeonzegen.","Ottieni un bonus del dungeon.","Reçois un bonus du donjon."],
 "Discover a dungeon artifact.": ["Finde ein Dungeon-Artefakt.","Encuentra un artefacto de mazmorra.","Ontdek een dungeonartefact.","Scopri un artefatto del dungeon.","Découvre un artefact du donjon."],
 "Earn resources for your run.": ["Sammle Ressourcen für diesen Durchlauf.","Gana recursos para esta incursión.","Verdien grondstoffen voor deze run.","Ottieni risorse per questa spedizione.","Gagne des ressources pour cette expédition."],
 "Gain resources, but take a curse.": ["Erhalte Ressourcen, aber auch einen Fluch.","Consigue recursos, pero recibe una maldición.","Krijg grondstoffen, maar ook een vloek.","Ottieni risorse, ma subisci una maledizione.","Gagne des ressources, mais subis une malédiction."],
 "Visit a dungeon merchant.": ["Besuche einen Dungeon-Händler.","Visita a un mercader de mazmorra.","Bezoek een dungeonhandelaar.","Visita un mercante del dungeon.","Rencontre un marchand du donjon."],
 "Saving room progress": ["Raumfortschritt wird gespeichert","Guardando el progreso de la sala","Kamervoortgang opslaan","Salvataggio dei progressi","Enregistrement de la salle"],
 "Syncing": ["Synchronisierung läuft","Sincronizando","Synchroniseren","Sincronizzazione","Synchronisation"],
 "Choose a room": ["Raum wählen","Elegir sala","Kies een kamer","Scegli una stanza","Choisir une salle"],
 "Vote on a route": ["Über Route abstimmen","Votar por una ruta","Stem op een route","Vota un percorso","Voter pour un itinéraire"],
 "BOSS OUTLOOK": ["BOSSAUSBLICK","PRÓXIMO JEFE","BOSSVOORUITZICHT","ANTEPRIMA BOSS","APERÇU DU BOSS"],
 "phase": ["Phase","fase","fase","fase","phase"],
 "phases": ["Phasen","fases","fasen","fasi","phases"],
 "Boss details": ["Bossdetails","Detalles del jefe","Bossdetails","Dettagli del boss","Détails du boss"],
 "Hide boss details": ["Bossdetails verbergen","Ocultar detalles del jefe","Bossdetails verbergen","Nascondi dettagli del boss","Masquer les détails du boss"],
 "PHASES": ["PHASEN","FASES","FASEN","FASI","PHASES"],
 "Objective-sensitive": ["Vom Ziel abhängig","Sensible al objetivo","Afhankelijk van doel","Sensibile all'obiettivo","Dépend de l'objectif"],
 "ABILITIES": ["FÄHIGKEITEN","HABILIDADES","VAARDIGHEDEN","ABILITÀ","CAPACITÉS"],
 "cast": ["Zauberzeit","lanzamiento","spreektijd","lancio","incantation"],
 "cooldown": ["Abklingzeit","reutilización","afkoeltijd","ricarica","recharge"],
 "SUPPRESSED": ["UNTERDRÜCKT","SUPRIMIDO","ONDERDRUKT","SOPPRESSO","SUPPRIMÉ"],
 "Hide boss recap": ["Bossrückblick verbergen","Ocultar resumen del jefe","Bossverslag verbergen","Nascondi riepilogo del boss","Masquer le bilan du boss"],
 "Boss recap": ["Bossrückblick","Resumen del jefe","Bossverslag","Riepilogo del boss","Bilan du boss"],
 "down": ["K. o.","caída","neer","a terra","à terre"],
 "downs": ["K. o.","caídas","neer","a terra","à terre"],
 // Guild festival encounter expiry: rewards are accessible after the boss closes.
 "Unclaimed event rewards":["Nicht abgeholte Eventbelohnungen","Recompensas del evento sin reclamar","Niet-geclaimde evenementbeloningen","Ricompense evento non riscosse","Récompenses d'événement non réclamées"],
 "The event boss has ended. Earned rewards remain claimable until the deadline.":["Der Eventboss ist beendet. Verdiente Belohnungen können bis zum Ablauf der Frist abgeholt werden.","El jefe del evento ha terminado. Puedes reclamar las recompensas ganadas hasta la fecha límite.","De evenementbaas is voorbij. Verdiende beloningen kun je tot de deadline claimen.","Il boss dell'evento è terminato. Puoi riscattare le ricompense ottenute entro la scadenza.","Le boss de l'événement est terminé. Vous pouvez récupérer les récompenses gagnées jusqu'à la date limite."],
 "{percent}% milestone unlocked":["{percent} % Meilenstein freigeschaltet","Hito del {percent}% desbloqueado","Mijlpaal van {percent}% ontgrendeld","Traguardo del {percent}% sbloccato","Palier de {percent} % débloqué"],
 "Progress":["Fortschritt","Progreso","Voortgang","Progressi","Progression"],
 "Guild Progress":["Gildenfortschritt","Progreso del gremio","Gildevoortgang","Progressi della gilda","Progression de guilde"],
 "Skills":["Fähigkeiten","Habilidades","Vaardigheden","Abilità","Compétences"],
 "Projects":["Projekte","Proyectos","Projecten","Progetti","Projets"],
 "Develop lasting Guild Skills and complete shared Projects.":["Entwickle dauerhafte Gildenfähigkeiten und schließe gemeinsame Projekte ab.","Desarrolla habilidades permanentes del gremio y completa proyectos compartidos.","Ontwikkel blijvende gildevaardigheden en voltooi gezamenlijke projecten.","Sviluppa abilità di gilda permanenti e completa progetti condivisi.","Développez des compétences de guilde permanentes et terminez des projets communs."],
 "Shared objectives and daily participation.":["Gemeinsame Ziele und tägliche Teilnahme.","Objetivos compartidos y participación diaria.","Gezamenlijke doelen en dagelijkse deelname.","Obiettivi condivisi e partecipazione giornaliera.","Objectifs communs et participation quotidienne."],
 "LIVE DUNGEON · REMATCH":["LIVE-DUNGEON · REVANCHE","MAZMORRA EN VIVO · REVANCHA","LIVE-DUNGEON · HERKANSING","DUNGEON LIVE · RIVINCITA","DONJON LIVE · REVANCHE"],
 "Keep the party together":["Gruppe zusammenhalten","Mantener al grupo unido","Houd de groep bij elkaar","Mantieni unito il gruppo","Garder le groupe ensemble"],
 "Close rematch":["Rückkampf schließen","Cerrar revancha","Herkansing sluiten","Chiudi rivincita","Fermer la revanche"],
 "Run this dungeon again with a fresh route, current equipment, and the same four adventurers.":["Starte diesen Dungeon erneut mit neuer Route, aktueller Ausrüstung und denselben vier Abenteurern.","Repite esta mazmorra con una ruta nueva, tu equipo actual y los mismos cuatro aventureros.","Speel deze dungeon opnieuw met een nieuwe route, huidige uitrusting en dezelfde vier avonturiers.","Rigioca il dungeon con un nuovo percorso, equipaggiamento attuale e gli stessi quattro avventurieri.","Rejouez ce donjon avec un nouveau parcours, votre équipement actuel et les quatre mêmes aventuriers."],
 "Party ready check":["Bereitschaftsabfrage","Confirmación del grupo","Gereedmelding groep","Conferma del gruppo","Confirmation du groupe"],
 "Party member":["Gruppenmitglied","Miembro del grupo","Groepslid","Membro del gruppo","Membre du groupe"],
 "Waiting":["Warten","Esperando","Wachten","In attesa","En attente"],
 "Checking the original party roster…":["Ursprüngliche Gruppe wird geprüft…","Comprobando el grupo original…","Oorspronkelijke groep controleren…","Verifica del gruppo originale…","Vérification du groupe d'origine…"],
 "All four members approved a new dungeon run.":["Alle vier Mitglieder haben einen neuen Lauf bestätigt.","Los cuatro miembros han aprobado iniciar una nueva expedición de mazmorra.","Alle vier leden hebben een nieuwe dungeonrun goedgekeurd.","Tutti e quattro hanno approvato una nuova spedizione.","Les quatre membres ont accepté une nouvelle expédition."],
 "This rematch is no longer available. You can find a new Live party instead.":["Dieser Rückkampf ist nicht mehr verfügbar. Suche stattdessen eine neue Live-Gruppe.","Esta revancha ya no está disponible. Puedes buscar otro grupo para jugar en directo.","Deze herkansing is niet meer beschikbaar. Zoek eventueel een nieuwe Live-groep.","Questa rivincita non è più disponibile. Cerca un nuovo gruppo Live.","Cette revanche n'est plus disponible. Cherchez un nouveau groupe Live."],
 "Everyone must agree. Leaving or declining never starts a run. This ready check expires automatically.":["Alle müssen zustimmen. Bei Ablehnung oder Verlassen startet kein Lauf. Die Abfrage läuft automatisch ab.","Todos deben aceptar. Rechazar o salir no inicia la partida. La confirmación caduca automáticamente.","Iedereen moet akkoord gaan. Afwijzen of vertrekken start nooit een run. De gereedmelding verloopt automatisch.","Tutti devono accettare. Uscire o rifiutare non avvia la partita. La conferma scade automaticamente.","Les quatre doivent accepter. Quitter ou refuser ne lance rien. La confirmation expire automatiquement."],
 "Enter new dungeon":["Neuen Dungeon betreten","Entrar en la nueva mazmorra","Nieuwe dungeon betreden","Entra nel nuovo dungeon","Entrer dans le nouveau donjon"],
 "I'm ready":["Ich bin bereit","Estoy listo","Ik ben klaar","Sono pronto","Je suis prêt"],
 "Your vote is saved. Waiting for your party…":["Deine Stimme wurde gespeichert. Warten auf die Gruppe…","Tu voto se ha guardado. Esperando al grupo…","Je stem is opgeslagen. Wachten op de groep…","Voto salvato. In attesa del gruppo…","Votre vote est enregistré. En attente du groupe…"],
 "Decline rematch":["Rückkampf ablehnen","Rechazar revancha","Herkansing weigeren","Rifiuta rivincita","Refuser la revanche"],
 // Dungeon formation, rewards, Live rematches and server-side clarity.
 "EXPEDITION CLEARED":["EXPEDITION ABGESCHLOSSEN","EXPEDICIÓN COMPLETADA","EXPEDITIE VOLTOOID","SPEDIZIONE COMPLETATA","EXPÉDITION TERMINÉE"],
 "Victory secured!":["Sieg gesichert!","¡Victoria conseguida!","Overwinning behaald!","Vittoria conquistata!","Victoire remportée !"],
 "Battle complete":["Kampf abgeschlossen","Combate terminado","Gevecht voltooid","Combattimento concluso","Combat terminé"],
 "View battle":["Kampf ansehen","Ver combate","Gevecht bekijken","Visualizza il combattimento","Voir le combat"],
 "Room in progress":["Raum wird verarbeitet","Sala en curso","Kamer wordt verwerkt","Stanza in corso","Salle en cours"],
 "Resolving":["Verarbeitung","Resolviendo","Verwerken","Risoluzione","Traitement"],
 "Resolving the selected room":["Der gewählte Raum wird verarbeitet","Resolviendo la sala seleccionada","De gekozen kamer wordt verwerkt","Elaborazione della stanza selezionata","Traitement de la salle sélectionnée"],
 "Resolving room · Progress is saved online.":["Raum wird verarbeitet · Fortschritt wird online gespeichert.","Procesando la sala · El progreso se guarda en línea.","Kamer wordt verwerkt · Voortgang wordt online opgeslagen.","Stanza in elaborazione · Progressi salvati online.","Traitement de la salle · Progression enregistrée en ligne."],
 "Your encounter is running. Combat results will appear when the server settles this room.":["Der Kampf läuft. Die Ergebnisse erscheinen, sobald der Server den Raum abgeschlossen hat.","El combate está en curso. Los resultados aparecerán cuando el servidor resuelva la sala.","Het gevecht is bezig. De resultaten verschijnen zodra de server de kamer heeft verwerkt.","Il combattimento è in corso. I risultati appariranno quando il server avrà risolto la stanza.","Le combat est en cours. Les résultats apparaîtront lorsque le serveur aura terminé cette salle."],
 "Battle in progress · Results are saved online.":["Kampf läuft · Ergebnisse werden online gespeichert.","Combate en curso · Los resultados se guardan en línea.","Gevecht bezig · Resultaten worden online opgeslagen.","Combattimento in corso · I risultati vengono salvati online.","Combat en cours · Résultats enregistrés en ligne."],
 "View rewards":["Belohnungen ansehen","Ver recompensas","Beloningen bekijken","Visualizza ricompense","Voir les récompenses"],
 "Continue dungeon":["Dungeon fortsetzen","Continuar mazmorra","Dungeon vervolgen","Continua il dungeon","Continuer le donjon"],
 "Opening exchange":["Kampfauftakt","Primer intercambio","Openingsgevecht","Scambio iniziale","Premier échange"],
 "Preparing expedition rewards. You can retry if they have not appeared yet.":["Expeditionsbelohnungen werden vorbereitet. Erneut versuchen, falls sie noch nicht angezeigt werden.","Preparando recompensas. Vuelve a intentarlo si aún no aparecen.","Expeditiebeloningen voorbereiden. Probeer opnieuw als ze nog niet verschijnen.","Preparazione delle ricompense. Riprova se non sono ancora visibili.","Préparation des récompenses. Réessayez si elles n'apparaissent pas encore."],
 "Expedition Marks":["Expeditionsmarken","Marcas de expedición","Expeditiemarken","Marchi di spedizione","Marques d'expédition"],
 "Open Expedition shop":["Expeditionsladen öffnen","Abrir la tienda de expedición","Expeditiewinkel openen","Apri il negozio spedizione","Ouvrir la boutique d'expédition"],
 "Expedition Shop":["Expeditionsladen","Tienda de expedición","Expeditiewinkel","Negozio spedizione","Boutique d'expédition"],
 "Dungeon Marks Shop (Preview)":["Dungeonmarken-Laden (Vorschau)","Tienda de marcas de mazmorra (vista previa)","Kerkermarkenwinkel (preview)","Negozio Marchi del dungeon (anteprima)","Boutique de marques de donjon (aperçu)"],
 "Spend your Expedition Marks on cosmetics, boons and supplies.":["Gib deine Expeditionsmarken für Kosmetik, Segen und Vorräte aus.","Gasta tus marcas de expedición en cosméticos, ventajas y suministros.","Besteed je expeditiemarken aan cosmetica, zegeningen en voorraden.","Spendi i Marchi di spedizione in cosmetici, benefici e provviste.","Dépensez vos marques d'expédition en cosmétiques, bonus et provisions."],
 "Requires level {level}":["Erfordert Stufe {level}","Requiere nivel {level}","Vereist niveau {level}","Richiede livello {level}","Niveau {level} requis"],
 "Route progress: room {current} of {total}":["Routenfortschritt: Raum {current} von {total}","Progreso de ruta: sala {current} de {total}","Routevoortgang: kamer {current} van {total}","Avanzamento percorso: stanza {current} di {total}","Progression : salle {current} sur {total}"],
 "ROUTE":["ROUTE","RUTA","ROUTE","PERCORSO","PARCOURS"],
 "Join a guild to participate in the active festival boss.":["Tritt einer Gilde bei, um am aktiven Festivalboss teilzunehmen.","Únete a un gremio para participar en el combate contra el jefe activo del festival.","Word lid van een gilde om mee te doen aan de actieve festivalbaas.","Unisciti a una gilda per partecipare al boss del festival attivo.","Rejoignez une guilde pour participer au boss de festival actif."],
 "Regions":["Regionen","Regiones","Regio's","Regioni","Régions"],
 "Soon":["Bald","Pronto","Binnenkort","Presto","Bientôt"],
 "guild_recruiting":["Gildenrekrutierung","Reclutamiento de gremio","Gildewerving","Reclutamento gilda","Recrutement de guilde"],
 "looking_for_guild":["Sucht eine Gilde","Buscando gremio","Zoekt een gilde","In cerca di una gilda","Recherche une guilde"],
 "party_recruiting":["Gruppenrekrutierung","Reclutamiento de grupo","Groepswerving","Reclutamento gruppo","Recrutement de groupe"],
 "CLAIMED":["ABGEHOLT","RECLAMADO","GECLAIMD","RISCATTATO","RÉCUPÉRÉ"],
 "Seasonal reward collected.":["Saisonbelohnung abgeholt.","Recompensa de temporada reclamada.","Seizoensbeloning geclaimd.","Ricompensa stagionale riscattata.","Récompense saisonnière récupérée."],
 "Rematch with this party":["Mit dieser Gruppe erneut starten","Revancha con este grupo","Opnieuw met deze groep","Rivincita con questo gruppo","Rejouer avec ce groupe"],
 "Refresh rewards":["Belohnungen aktualisieren","Actualizar recompensas","Beloningen vernieuwen","Aggiorna ricompense","Actualiser les récompenses"],
 "Entering battle":["Kampf beginnt","Entrando en combate","Gevecht starten","Inizio del combattimento","Début du combat"],
 "Preparing the encounter…":["Begegnung wird vorbereitet…","Preparando el encuentro…","Gevecht voorbereiden…","Preparazione dello scontro…","Préparation de la rencontre…"],
 "Battle arena: enemies at the top, party at the bottom":["Kampfarena: Gegner oben, Gruppe unten","Arena de combate: enemigos arriba, grupo abajo","Gevechtsarena: vijanden boven, groep onder","Arena: nemici in alto, gruppo in basso","Arène : ennemis en haut, groupe en bas"],
 "ENEMIES":["GEGNER","ENEMIGOS","VIJANDEN","NEMICI","ENNEMIS"],
 "YOUR PARTY":["DEINE GRUPPE","TU GRUPO","JOUW GROEP","IL TUO GRUPPO","VOTRE GROUPE"],
 "Elapsed":["Vergangen","Transcurrido","Verstreken","Trascorso","Écoulé"],
 "Invalid Live rematch response.":["Ungültige Antwort für den Live-Rückkampf.","Respuesta de revancha en vivo no válida.","Ongeldig antwoord voor Live-herkansing.","Risposta non valida per la rivincita Live.","Réponse de revanche Live invalide."],
 "Run again":["Erneut starten","Jugar de nuevo","Opnieuw spelen","Gioca ancora","Rejouer"],
 "Find new Live party":["Neue Live-Gruppe finden","Buscar otro grupo en vivo","Nieuwe Live-groep zoeken","Trova un nuovo gruppo Live","Trouver un nouveau groupe Live"],
 "A verified Live-ready loadout is required.":["Eine geprüfte Live-Ausrüstung ist erforderlich.","Se requiere un equipamiento verificado para Live.","Een geverifieerde Live-uitrusting is vereist.","Serve un equipaggiamento Live verificato.","Un équipement Live vérifié est nécessaire."],
 "TOP THREE":["TOP DREI","TRES PRIMEROS","TOP DRIE","PRIMI TRE","TROIS PREMIERS"],

 "Failed runs do not spend charges. {remaining} of 12 weekly consolation rewards left.":["Niederlagen kosten keine Ladungen. Noch {remaining} von 12 Trostbelohnungen pro Woche.","Los fracasos no gastan cargas. Quedan {remaining} de 12 recompensas de consuelo semanales.","Mislukte runs kosten geen ladingen. Nog {remaining} van 12 troostbeloningen deze week.","Le sconfitte non consumano cariche. Restano {remaining} di 12 ricompense di consolazione settimanali.","Les échecs ne coûtent pas de charges. Il reste {remaining} récompenses de consolation sur 12."],
 "Live Fellowship bonus: +{marks} Marks":["Live-Gruppenbonus: +{marks} Marken","Bono de equipo en vivo: +{marks} marcas","Live-groepsbonus: +{marks} Marken","Bonus gruppo Live: +{marks} marchi","Bonus d'équipe en direct : +{marks} marques"],
 "Consolation reward · No enhanced charge spent.":["Trostbelohnung · Keine Ladung verbraucht.","Premio de consuelo · No se gastó ninguna carga.","Troostbeloning · Geen lading verbruikt.","Premio di consolazione · Nessuna carica consumata.","Consolation · Aucune charge consommée."],
 "Enhanced: {charges} charges · {weekly} weekly rewards left":["Verstärkt: {charges} Ladungen · {weekly} Wochenbelohnungen übrig","Mejorado: {charges} cargas · {weekly} recompensas semanales restantes","Versterkt: {charges} ladingen · {weekly} weekbeloningen over","Potenziato: {charges} cariche · {weekly} ricompense settimanali rimaste","Amélioré : {charges} charges · {weekly} récompenses hebdomadaires restantes"],
 "Estimated clear reward · Tier {tier}":["Geschätzte Beute · Stufe {tier}","Recompensa estimada · Nivel {tier}","Geschatte beloning · Niveau {tier}","Ricompensa stimata · Livello {tier}","Récompense estimée · Palier {tier}"],
 "charges":["Ladungen","cargas","ladingen","cariche","charges"],
 "weekly rewards":["Wochenbelohnungen","recompensas semanales","wekelijkse beloningen","ricompense settimanali","récompenses hebdomadaires"],
 "After enhanced rewards: 20% Marks. Unlimited entries.":["Danach: 20 % Marken. Unbegrenzte Eintritte.","Después: 20 % de marcas. Entradas ilimitadas.","Daarna: 20% Marken. Onbeperkt spelen.","Dopo: 20% Marchi. Ingressi illimitati.","Ensuite : 20 % de marques. Entrées illimitées."],
 "One reward charge replenishes every 8 hours.":["Eine Ladung regeneriert alle 8 Stunden.","Una carga se recupera cada 8 horas.","Elke 8 uur wordt één lading hersteld.","Una carica si ripristina ogni 8 ore.","Une charge revient toutes les 8 heures."],
 "Vote ends in {seconds}s":["Abstimmung endet in {seconds} s","La votación termina en {seconds} s","Stemmen sluit over {seconds} s","La votazione termina tra {seconds} s","Fin du vote dans {seconds} s"],
 "Battle resolves in {seconds}s":["Kampf endet in {seconds} s","El combate termina en {seconds} s","Gevecht eindigt over {seconds} s","Il combattimento termina tra {seconds} s","Fin du combat dans {seconds} s"],
 // Dungeon route voting and simplified run details.
 "Vote for the next path":["Für den nächsten Weg abstimmen","Votar por la siguiente ruta","Stem op de volgende route","Vota per il prossimo percorso","Voter pour le prochain chemin"],
 "Choose the next room":["Nächsten Raum wählen","Elegir la siguiente sala","Kies de volgende kamer","Scegli la prossima stanza","Choisir la prochaine salle"],
 "The route with the most votes will be selected.":["Der Weg mit den meisten Stimmen wird gewählt.","Se elegirá la ruta con más votos.","De route met de meeste stemmen wordt gekozen.","Verrà scelto il percorso con più voti.","Le chemin ayant le plus de votes sera choisi."],
 "Party & formation":["Gruppe & Formation","Grupo y formación","Groep en opstelling","Gruppo e formazione","Groupe et formation"],
 "Objectives & mechanics":["Ziele & Mechaniken","Objetivos y mecánicas","Doelen en spelmechanieken","Obiettivi e meccaniche","Objectifs et mécaniques"],
 "Your vote":["Deine Stimme","Tu voto","Jouw stem","Il tuo voto","Votre vote"],
 // UI labels introduced by the dungeon, chat and social redesigns.
 "Change chat channel":["Chatkanal wechseln","Cambiar canal de chat","Chatkanaal wijzigen","Cambia canale chat","Changer de canal de discussion"],
 "Chat channels":["Chatkanäle","Canales de chat","Chatkanalen","Canali chat","Canaux de discussion"],
 "Global chat":["Globaler Chat","Chat global","Wereldchat","Chat globale","Discussion globale"],
 "Guild members":["Gildenmitglieder","Miembros del gremio","Gildeleden","Membri della gilda","Membres de la guilde"],
 "Join a Guild to chat":["Tritt einer Gilde bei, um zu chatten","Únete a un gremio para chatear","Word lid van een gilde om te chatten","Unisciti a una gilda per chattare","Rejoignez une guilde pour discuter"],
 "Your party":["Deine Gruppe","Tu grupo","Je groep","Il tuo gruppo","Votre groupe"],
 "Game notifications":["Spielbenachrichtigungen","Notificaciones del juego","Spelmeldingen","Notifiche di gioco","Notifications du jeu"],
 "Guild Level {level}":["Gildenstufe {level}","Nivel de gremio {level}","Gildeniveau {level}","Livello gilda {level}","Niveau de guilde {level}"],
 "Raid":["Schlachtzug","Incursión","Raid","Incursione","Raid"],
 "Identity & appearance":["Identität & Aussehen","Identidad y apariencia","Identiteit en uiterlijk","Identità e aspetto","Identité et apparence"],
 "Recruitment & members":["Rekrutierung & Mitglieder","Reclutamiento y miembros","Werving en leden","Reclutamento e membri","Recrutement et membres"],
 "Guild recruitment":["Gildenrekrutierung","Reclutamiento de gremio","Gildewerving","Reclutamento della gilda","Recrutement de guilde"],
 "LIVE COMBAT":["LIVE-KAMPF","COMBATE EN DIRECTO","LIVE GEVECHT","COMBATTIMENTO IN DIRETTA","COMBAT EN DIRECT"],
 "You are already in a Guild.":["Du bist bereits in einer Gilde.","Ya perteneces a un gremio.","Je bent al lid van een gilde.","Fai già parte di una gilda.","Vous faites déjà partie d’une guilde."],
 "Guild recruiting requires Leader or Officer access.":["Für die Gildenrekrutierung sind Anführer- oder Offiziersrechte nötig.","Solo el líder o los oficiales pueden reclutar miembros para el gremio.","Voor gildewerving heb je leiders- of officiersrechten nodig.","Per reclutare servono i permessi di capo o ufficiale.","Le recrutement exige les droits de chef ou d’officier."],
 "Opening Party Chat…":["Gruppenchat wird geöffnet…","Abriendo chat del grupo…","Groepschat openen…","Apertura chat del gruppo…","Ouverture de la discussion du groupe…"],
 "Could not update Social.":["Soziales konnte nicht aktualisiert werden.","No se pudo actualizar la sección social.","Sociaal kon niet worden bijgewerkt.","Impossibile aggiornare la sezione social.","Impossible d’actualiser la section sociale."],
 "Updating…":["Wird aktualisiert…","Actualizando…","Bijwerken…","Aggiornamento…","Mise à jour…"],
 "Connecting…":["Verbindung wird hergestellt…","Conectando…","Verbinden…","Connessione…","Connexion…"],
 "Checking your Party…":["Deine Gruppe wird geprüft…","Comprobando tu grupo…","Je groep controleren…","Verifica del gruppo…","Vérification de votre groupe…"],
 "Open Guilds":["Gilden öffnen","Abrir gremios","Gilden openen","Apri le gilde","Ouvrir les guildes"],
 "Checking Guild membership…":["Gildenmitgliedschaft wird geprüft…","Comprobando pertenencia al gremio…","Gildelidmaatschap controleren…","Verifica dell’appartenenza alla gilda…","Vérification de l’appartenance à la guilde…"],
 "Open my Guild":["Meine Gilde öffnen","Abrir mi gremio","Mijn gilde openen","Apri la mia gilda","Ouvrir ma guilde"],

"Watch":["Ansehen","Ver","Bekijken","Guarda","Voir"],
"Visual effects only · server-calculated damage":["Nur visuelle Effekte · Schaden wird vom Server berechnet","Solo efectos visuales · daño calculado por el servidor","Alleen visuele effecten · schade berekend door server","Solo effetti visivi · danni calcolati dal server","Effets visuels uniquement · dégâts calculés par le serveur"],
 "Battle in progress": ["Kampf läuft","Combate en curso","Gevecht bezig","Combattimento in corso","Combat en cours"],
 "Encounter replay": ["Kampfwiedergabe","Repetición del combate","Gevecht opnieuw bekijken","Replay dello scontro","Relecture du combat"],
 "Watch battle": ["Kampf ansehen","Ver combate","Gevecht bekijken","Guarda la battaglia","Voir le combat"],
 "Choose room": ["Raum wählen","Elegir sala","Kies kamer","Scegli stanza","Choisir une salle"],
 "Unavailable": ["Nicht verfügbar","No disponible","Niet beschikbaar","Non disponibile","Indisponible"],
 "votes": ["Stimmen","votos","stemmen","voti","votes"],
 "Awaiting choice": ["Warte auf Auswahl","Esperando elección","Wachten op keuze","In attesa della scelta","En attente du choix"],
"My Echo · Current equipment":["Mein Echo · Aktuelle Ausrüstung","Mi Eco · Equipo actual","Mijn Echo · Huidige uitrusting","Il mio Eco · Equipaggiamento attuale","Mon Écho · Équipement actuel"],
"Your character Echo is shared with other adventurers.":["Dein Charakter-Echo wird mit anderen Abenteurern geteilt.","Tu Eco de personaje está compartido con otros aventureros.","Je personage-Echo wordt gedeeld met andere avonturiers.","Il tuo Eco è condiviso con altri avventurieri.","Votre Écho est partagé avec d’autres aventuriers."],
"Prepare a snapshot of your current dungeon loadout for other players.":["Teile eine Momentaufnahme deiner aktuellen Dungeon-Ausrüstung.","Prepara una copia de tu equipo de mazmorra para otros jugadores.","Maak een momentopname van je huidige dungeonuitrusting voor andere spelers.","Prepara una copia del tuo equipaggiamento da dungeon per altri giocatori.","Préparez une copie de votre équipement de donjon pour les autres joueurs."],
"Current character":["Aktueller Charakter","Personaje actual","Huidig personage","Personaggio attuale","Personnage actuel"],
"Role: {role} · {count} equipped items":["Rolle: {role} · {count} ausgerüstete Gegenstände","Rol: {role} · {count} objetos equipados","Rol: {role} · {count} uitrustingsstukken","Ruolo: {role} · {count} oggetti equipaggiati","Rôle : {role} · {count} objets équipés"],
"No loadout verified yet.":["Noch keine Ausrüstung bestätigt.","Todavía no se ha verificado ningún equipo.","Nog geen uitrusting geverifieerd.","Nessun equipaggiamento ancora verificato.","Aucun équipement encore vérifié."],
"SHARED":["GETEILT","COMPARTIDO","GEDEELD","CONDIVISO","PARTAGÉ"],
"READY TO SHARE":["BEREIT ZUM TEILEN","LISTO PARA COMPARTIR","KLAAR OM TE DELEN","PRONTO DA CONDIVIDERE","PRÊT À PARTAGER"],
"NOT READY":["NICHT BEREIT","NO LISTO","NIET KLAAR","NON PRONTO","NON PRÊT"],
"Echo sharing unlocks at character level 15.":["Echo-Teilen wird auf Charakterstufe 15 freigeschaltet.","Compartir tu Eco se desbloquea en el nivel 15.","Echo delen wordt ontgrendeld op personagelevel 15.","La condivisione dell’Eco si sblocca al livello 15.","Le partage d’Écho se débloque au niveau 15."],
"Echo sharing unlocks at character level 10.":["Echo-Teilen wird auf Charakterstufe 10 freigeschaltet.","Compartir tu Eco se desbloquea en el nivel 10.","Echo delen wordt ontgrendeld op personagelevel 10.","La condivisione dell’Eco si sblocca al livello 10.","Le partage d’Écho se débloque au niveau 10."],
"Echo sharing requires 2,500 Combat Power.":["Echo-Teilen erfordert 2.500 Kampfkraft.","Compartir tu Eco requiere 2500 de poder de combate.","Echo delen vereist 2.500 gevechtskracht.","La condivisione dell’Eco richiede 2500 punti potenza di combattimento.","Le partage d’Écho nécessite 2 500 points de puissance de combat."],
"Your current co-op equipment must pass the readiness check.":["Deine aktuelle Koop-Ausrüstung muss die Bereitschaftsprüfung bestehen.","Tu equipo cooperativo actual debe superar la comprobación de preparación.","Je huidige coöpuitrusting moet de gereedheidscontrole doorstaan.","Il tuo equipaggiamento cooperativo deve superare il controllo di preparazione.","Votre équipement coopératif doit réussir la vérification de préparation."],
"Your Echo is a frozen copy of your current class, equipment and combat abilities. It remains available for up to 7 days. Changing your gear does not automatically update an existing Echo.":["Dein Echo ist eine Kopie deiner aktuellen Klasse, Ausrüstung und Kampffähigkeiten. Es bleibt bis zu 7 Tage verfügbar. Ausrüstungswechsel aktualisieren dein Echo nicht automatisch.","Tu Eco conserva una copia de tu clase, equipo y habilidades actuales durante un máximo de 7 días. Cambiar de equipo no actualiza automáticamente tu Eco.","Je Echo is een kopie van je huidige klasse, uitrusting en gevechtsvaardigheden. Hij blijft tot 7 dagen beschikbaar. Andere uitrusting werkt je Echo niet automatisch bij.","Il tuo Eco è una copia della classe, dell’equipaggiamento e delle abilità attuali, disponibile fino a 7 giorni. Cambiare equipaggiamento non aggiorna automaticamente l’Eco.","Votre Écho est une copie de votre classe, équipement et compétences de combat actuels, disponible jusqu’à 7 jours. Changer d’équipement ne met pas automatiquement l’Écho à jour."],
"Update Echo from current gear":["Echo mit aktueller Ausrüstung aktualisieren","Actualizar Eco con el equipo actual","Echo bijwerken met huidige uitrusting","Aggiorna Eco con equipaggiamento attuale","Actualiser l’Écho avec l’équipement actuel"],
"Share my current Echo":["Aktuelles Echo teilen","Compartir mi Eco actual","Mijn huidige Echo delen","Condividi il mio Eco attuale","Partager mon Écho actuel"],
"Your Echo has been published from your current equipment.":["Dein Echo wurde mit deiner aktuellen Ausrüstung veröffentlicht.","Tu Eco se ha publicado con tu equipo actual.","Je Echo is gepubliceerd met je huidige uitrusting.","Il tuo Eco è stato pubblicato con l’equipaggiamento attuale.","Votre Écho a été publié avec votre équipement actuel."],
"Your Echo is no longer shared.":["Dein Echo wird nicht mehr geteilt.","Tu Eco ya no se comparte.","Je Echo wordt niet meer gedeeld.","Il tuo Eco non è più condiviso.","Votre Écho n’est plus partagé."],
"NPC":["NPC","PNJ","NPC","PNG","PNJ"],
"Guild damage: {percent}%":["Gildenschaden: {percent}%","Daño del gremio: {percent}%","Gildeschade: {percent}%","Danni della gilda: {percent}%","Dégâts de guilde : {percent}%"],
"The Raid Gate":["Das Raidtor","La puerta de incursión","De raidpoort","Il portale del raid","La porte du raid"],
"Choose your guild encounter.":["Wähle deinen Gildenkampf.","Elige el encuentro de tu gremio.","Kies je gildegevecht.","Scegli lo scontro della gilda.","Choisissez votre combat de guilde."],
"Event boss":["Eventboss","Jefe de evento","Evenementbaas","Boss evento","Boss événementiel"],
"Weekly boss":["Wochenboss","Jefe semanal","Weekbaas","Boss settimanale","Boss hebdomadaire"],
"3-minute attempt":["3-Minuten-Versuch","Intento de 3 minutos","Poging van 3 minuten","Tentativo di 3 minuti","Tentative de 3 minutes"],
"Begin 3-minute attempt":["3-Minuten-Versuch starten","Iniciar intento de 3 minutos","Start poging van 3 minuten","Inizia tentativo di 3 minuti","Commencer une tentative de 3 minutes"],
"Please wait…":["Bitte warten…","Espera…","Even geduld…","Attendi…","Veuillez patienter…"],
"Raid in progress · {time}":["Raid läuft · {time}","Incursión en curso · {time}","Raid bezig · {time}","Raid in corso · {time}","Raid en cours · {time}"],
"Resolving attempt…":["Versuch wird ausgewertet…","Resolviendo intento…","Poging wordt verwerkt…","Risoluzione del tentativo…","Résolution de la tentative…"],
"Next encounter":["Nächster Kampf","Próximo encuentro","Volgend gevecht","Prossimo scontro","Prochain combat"],
"Contribution limit reached":["Beitragslimit erreicht","Límite de contribución alcanzado","Bijdragelimiet bereikt","Limite di contributo raggiunto","Limite de contribution atteinte"],
"No attempts remaining":["Keine Versuche übrig","No quedan intentos","Geen pogingen meer","Nessun tentativo rimasto","Aucune tentative restante"],
"Boss health":["Bossgesundheit","Salud del jefe","Gezondheid van de baas","Salute del boss","Santé du boss"],
"{count} contributors":["{count} Mitwirkende","{count} participantes","{count} deelnemers","{count} partecipanti","{count} participants"],
"Attempts remaining":["Verbleibende Versuche","Intentos restantes","Resterende pogingen","Tentativi rimasti","Tentatives restantes"],
"Your battle party":["Deine Kampfgruppe","Tu grupo de combate","Je gevechtsgroep","Il tuo gruppo di battaglia","Votre groupe de combat"],
"Your character":["Dein Charakter","Tu personaje","Je personage","Il tuo personaggio","Votre personnage"],
"Your damage and companion damage count toward guild progress.":["Dein Schaden und der deines Begleiters zählen zum Gildenfortschritt.","Tu daño y el de tu compañero cuentan para el progreso del gremio.","Jouw schade en die van je metgezel tellen mee voor de gildevoortgang.","I danni tuoi e del compagno contano per i progressi della gilda.","Vos dégâts et ceux de votre compagnon contribuent à la progression de la guilde."],
"Last attempt":["Letzter Versuch","Último intento","Laatste poging","Ultimo tentativo","Dernière tentative"],
"Summary":["Zusammenfassung","Resumen","Overzicht","Riepilogo","Résumé"],
"Encounter details":["Kampfdetails","Detalles del encuentro","Gevechtsdetails","Dettagli dello scontro","Détails du combat"],
"Guild event cosmetics":["Gilden-Eventkosmetik","Cosméticos de evento del gremio","Gilde-evenementcosmetica","Aspetti evento della gilda","Cosmétiques d’événement de guilde"],
"PARTY FORMATION":["GRUPPENFORMATION","FORMACIÓN DEL GRUPO","GROEPSFORMATIE","FORMAZIONE DEL GRUPPO","FORMATION DU GROUPE"],
"{count} companion assists":["{count} Begleiterhilfen","{count} ayudas de compañeros","{count} metgezelondersteuningen","{count} aiuti dei compagni","{count} aides de compagnons"],
"Combat replay speed {speed} times":["Kampfwiederholung mit {speed}-facher Geschwindigkeit","Velocidad de repetición del combate: {speed} veces","Snelheid gevechtsherhaling: {speed} keer","Velocità della riproduzione del combattimento: {speed} volte","Vitesse de lecture du combat : {speed} fois"],
"Encounter totals":["Gesamtwerte des Kampfes","Totales del combate","Gevechtstotalen","Totali dello scontro","Totaux du combat"],
"No event details were saved for this encounter.":["Für diesen Kampf wurden keine Ereignisdetails gespeichert.","No se guardaron detalles de eventos para este combate.","Voor dit gevecht zijn geen gebeurtenisdetails opgeslagen.","Non sono stati salvati dettagli degli eventi per questo scontro.","Aucun détail des événements n’a été enregistré pour ce combat."],
"Tank":["Tank","Tanque","Tank","Tank","Tank"],
"Damage":["Schaden","Daño","Schade","Danni","Dégâts"],
"Support":["Unterstützung","Apoyo","Ondersteuning","Supporto","Soutien"],
"Expeditions":["Expeditionen","Expediciones","Expedities","Spedizioni","Expéditions"],
"Live expedition":["Live-Expedition","Expedición en vivo","Live-expeditie","Spedizione live","Expédition en direct"],
"Auto Tier up to":["Automatische Stufe bis","Nivel automático hasta","Automatische rang tot","Livello automatico fino a","Palier automatique jusqu’à"],
"Tier":["Stufe","Nivel","Rang","Livello","Palier"],
"Live party":["Live-Gruppe","Grupo en vivo","Live-groep","Gruppo live","Groupe en direct"],
"Your party awaits":["Deine Gruppe wartet","Tu grupo te espera","Je groep wacht","Il tuo gruppo ti aspetta","Votre groupe vous attend"],
"Gathering your party":["Gruppe wird gesucht","Reuniendo tu grupo","Je groep samenstellen","Formazione del gruppo","Formation de votre groupe"],
"Finding a replacement":["Ersatz wird gesucht","Buscando un reemplazo","Een vervanger zoeken","Ricerca di un sostituto","Recherche d’un remplaçant"],
"Your party is ready":["Deine Gruppe ist bereit","Tu grupo está listo","Je groep is klaar","Il tuo gruppo è pronto","Votre groupe est prêt"],
"Restoring your party":["Gruppe wird wiederhergestellt","Restaurando tu grupo","Je groep herstellen","Ripristino del gruppo","Restauration de votre groupe"],
"to confirm":["zum Bestätigen","para confirmar","om te bevestigen","per confermare","pour confirmer"],
"remaining":["übrig","restantes","resterend","rimanenti","restantes"],
"Confirm your place before time runs out.":["Bestätige deinen Platz vor Ablauf der Zeit.","Confirma tu plaza antes de que termine el tiempo.","Bevestig je plek voordat de tijd om is.","Conferma il tuo posto prima che scada il tempo.","Confirmez votre place avant la fin du temps imparti."],
"Accepted players keep their place.":["Bestätigte Spieler behalten ihren Platz.","Los jugadores que aceptaron conservan su plaza.","Spelers die accepteerden behouden hun plek.","Chi ha accettato mantiene il proprio posto.","Les joueurs ayant accepté gardent leur place."],
"Everyone accepted. Preparing your dungeon…":["Alle haben bestätigt. Dungeon wird vorbereitet…","Todos aceptaron. Preparando la mazmorra…","Iedereen heeft geaccepteerd. Je kerker voorbereiden…","Tutti hanno accettato. Preparazione della spedizione…","Tout le monde a accepté. Préparation du donjon…"],
"Return to expeditions to start a new search.":["Kehre zu den Expeditionen zurück, um erneut zu suchen.","Vuelve a expediciones para iniciar otra búsqueda.","Ga terug naar expedities om opnieuw te zoeken.","Torna alle spedizioni per iniziare una nuova ricerca.","Retournez aux expéditions pour lancer une nouvelle recherche."],
"1 Tank · 2 Damage · 1 Support":["1 Tank · 2 Schaden · 1 Unterstützung","1 tanque · 2 de daño · 1 de apoyo","1 Tank · 2 Schade · 1 Ondersteuning","1 Tank · 2 Danni · 1 Supporto","1 Tank · 2 Dégâts · 1 Soutien"],
"Your last action is saved. Retry to continue.":["Deine letzte Aktion ist gespeichert. Versuche es erneut.","Tu última acción está guardada. Reintenta para continuar.","Je laatste actie is opgeslagen. Probeer opnieuw.","La tua ultima azione è salvata. Riprova per continuare.","Votre dernière action est enregistrée. Réessayez pour continuer."],
"Queued":["In Warteschlange","En cola","In wachtrij","In coda","En file"],
"Your response needed":["Deine Bestätigung fehlt","Falta tu respuesta","Jouw reactie nodig","Serve la tua risposta","Votre réponse est requise"],
"Searching…":["Suche läuft…","Buscando…","Zoeken…","Ricerca…","Recherche…"],
"Match found. Preparing your party…":["Gruppe gefunden. Wird vorbereitet…","Grupo encontrado. Preparando…","Groep gevonden. Voorbereiden…","Gruppo trovato. Preparazione…","Groupe trouvé. Préparation…"],
"No active search. Choose a dungeon to find a party.":["Keine aktive Suche. Wähle einen Dungeon.","No hay ninguna búsqueda activa. Elige una mazmorra para buscar un grupo.","Geen actieve zoekopdracht. Kies een kerker.","Nessuna ricerca attiva. Scegli una spedizione.","Aucune recherche active. Choisissez un donjon."],
"Waiting for party update…":["Warte auf Gruppenstatus…","Esperando actualización del grupo…","Wachten op groepsupdate…","In attesa di aggiornamenti…","En attente du groupe…"],
"Keep this screen open while searching.":["Lass diesen Bildschirm während der Suche geöffnet.","Mantén esta pantalla abierta durante la búsqueda.","Houd dit scherm open tijdens het zoeken.","Tieni aperta questa schermata durante la ricerca.","Gardez cet écran ouvert pendant la recherche."],
"Preparing your dungeon…":["Dungeon wird vorbereitet…","Preparando la mazmorra…","Je kerker voorbereiden…","Preparazione della spedizione…","Préparation du donjon…"],
"Keep this screen open while we refill your party.":["Lass diesen Bildschirm offen, während wir Ersatz suchen.","Mantén esta pantalla abierta mientras buscamos los miembros que faltan en tu grupo.","Houd dit scherm open terwijl we je groep aanvullen.","Tieni aperta questa schermata mentre completiamo il gruppo.","Gardez cet écran ouvert pendant que nous complétons le groupe."],
"Connecting your party…":["Gruppe wird verbunden…","Conectando tu grupo…","Je groep verbinden…","Connessione del gruppo…","Connexion de votre groupe…"],
"Dismiss matches":["Treffer ausblenden","Descartar coincidencias","Matches verbergen","Ignora corrispondenze","Masquer les correspondances"],
"MATCHES FOUND":["PASSENDE GRUPPEN","COINCIDENCIAS ENCONTRADAS","MATCHES GEVONDEN","CORRISPONDENZE TROVATE","CORRESPONDANCES TROUVÉES"],
"Alert me about matches":["Über passende Gruppen informieren","Avisarme de coincidencias","Meld passende groepen","Avvisami delle corrispondenze","M’avertir des correspondances"],
"Stop match alerts":["Match-Hinweise stoppen","Desactivar avisos de coincidencias","Matchmeldingen stoppen","Disattiva avvisi di corrispondenza","Désactiver les alertes de correspondance"],
"Event currency":["Eventwährung","Moneda del evento","Evenementvaluta","Valuta evento","Monnaie d’événement"],
"Candy":["Süßigkeit","Caramelo","Snoep","Caramella","Bonbon"],
"Skill":["Fertigkeit","Habilidad","Vaardigheid","Abilità","Compétence"],
"Battle":["Kampf","Batalla","Strijd","Battaglia","Combat"],
"Bond":["Bindung","Vínculo","Band","Legame","Lien"],
"Today's allowance":["Heutiges Limit","Límite de hoy","Limiet van vandaag","Limite di oggi","Limite du jour"],
"WEEKLY PARTY":["WÖCHENTLICHE GRUPPE","GRUPO SEMANAL","WEKELIJKSE GROEP","GRUPPO SETTIMANALE","GROUPE HEBDOMADAIRE"],
"Week ended":["Woche beendet","Semana terminada","Week afgelopen","Settimana terminata","Semaine terminée"],
"{tier} reached":["{tier} erreicht","{tier} alcanzado","{tier} bereikt","{tier} raggiunto","{tier} atteint"],
"Adventure together":["Gemeinsam Abenteuer erleben","Aventurad juntos","Samen op avontuur","Avventura insieme","Partez à l’aventure ensemble"],
"{hours} shared hours":["{hours} gemeinsame Stunden","{hours} horas compartidas","{hours} gedeelde uren","{hours} ore condivise","{hours} heures partagées"],
"Next: {tier}":["Nächstes: {tier}","Siguiente: {tier}","Volgende: {tier}","Prossimo: {tier}","Suivant : {tier}"],
"All tiers reached":["Alle Stufen erreicht","Todos los niveles alcanzados","Alle tiers bereikt","Tutti i livelli raggiunti","Tous les paliers atteints"],
"Party progress · {tier}":["Gruppenfortschritt · {tier}","Progreso del grupo · {tier}","Groepsvoortgang · {tier}","Progresso del gruppo · {tier}","Progression du groupe · {tier}"],
"{gold} gold ready to claim":["{gold} Gold abholbereit","{gold} de oro listo para reclamar","{gold} goud klaar om op te halen","{gold} oro pronto da riscattare","{gold} or prêt à récupérer"],
"Combat and gathering count equally. 1 hour = 1,000 points. Resets Monday, 00:00 UTC.":["Kampf und Sammeln zählen gleich. 1 Stunde = 1.000 Punkte. Reset montags, 00:00 UTC.","El combate y la recolección cuentan igual. 1 hora = 1000 puntos. Reinicia el lunes, 00:00 UTC.","Gevechten en verzamelen tellen gelijk. 1 uur = 1.000 punten. Reset maandag 00:00 UTC.","Combattimento e raccolta contano uguale. 1 ora = 1.000 punti. Si reimposta lunedì alle 00:00 UTC.","Combat et récolte comptent autant. 1 heure = 1 000 points. Réinitialisation lundi à 00:00 UTC."],
"Your contribution · {tier}":["Dein Beitrag · {tier}","Tu contribución · {tier}","Jouw bijdrage · {tier}","Il tuo contributo · {tier}","Votre contribution · {tier}"],
"Contribute 8% of each tier’s target to qualify. Rewards are per player.":["Trage 8 % des Ziels jeder Stufe bei, um dich zu qualifizieren. Belohnungen gelten pro Spieler.","Contribuye el 8 % del objetivo de cada nivel para calificar. Las recompensas son por jugador.","Draag 8% van het doel van elke tier bij om te kwalificeren. Beloningen zijn per speler.","Contribuisci all’8% dell’obiettivo di ogni livello per qualificarti. Le ricompense sono per giocatore.","Contribuez à 8 % de l’objectif de chaque palier pour vous qualifier. Les récompenses sont individuelles."],
"Ready to claim":["Bereit zum Abholen","Listo para reclamar","Klaar om op te halen","Pronto da riscattare","Prêt à récupérer"],
"Reward pending":["Belohnung ausstehend","Recompensa pendiente","Beloning in afwachting","Ricompensa in attesa","Récompense en attente"],
"More contribution needed":["Mehr Beitrag nötig","Se necesita más contribución","Meer bijdrage nodig","Serve più contributo","Plus de contribution nécessaire"],
"Not reached":["Nicht erreicht","No alcanzado","Niet bereikt","Non raggiunto","Non atteint"],
"{gold} total":["{gold} insgesamt","{gold} en total","{gold} totaal","{gold} totale","{gold} au total"],
"Claim {gold} gold":["{gold} Gold abholen","Reclamar {gold} de oro","Haal {gold} goud op","Riscatta {gold} oro","Récupérer {gold} or"],
"{points} personal points left":["{points} persönliche Punkte übrig","Faltan {points} puntos personales","Nog {points} persoonlijke punten","Mancano {points} punti personali","Il reste {points} points personnels"],
"Claim each tier as you earn it. Keep contributing for bigger rewards.":["Hole jede Stufe ab, sobald du sie verdienst. Trage weiter bei für größere Belohnungen.","Reclama la recompensa de cada nivel al alcanzarlo. Sigue contribuyendo para obtener recompensas mayores.","Haal elke tier op zodra je hem verdient. Blijf bijdragen voor grotere beloningen.","Riscatta ogni livello quando lo ottieni. Continua a contribuire per ricompense maggiori.","Récupérez chaque palier dès que vous l’obtenez. Continuez à contribuer pour de plus grandes récompenses."],
"Boss attempts":["Bossversuche","Intentos contra el jefe","Baas-pogingen","Tentativi contro il boss","Tentatives de boss"],
"Attempts remaining: {count}":["Verbleibende Versuche: {count}","Intentos restantes: {count}","Resterende pogingen: {count}","Tentativi rimanenti: {count}","Tentatives restantes : {count}"],
"Last attempt: {damage} damage":["Letzter Versuch: {damage} Schaden","Último intento: {damage} de daño","Laatste poging: {damage} schade","Ultimo tentativo: {damage} danni","Dernière tentative : {damage} dégâts"],
"View attempt summary":["Versuchszusammenfassung anzeigen","Ver resumen del intento","Pogingsoverzicht bekijken","Vedi riepilogo tentativo","Voir le résumé de la tentative"],
"Attempt summary":["Versuchszusammenfassung","Resumen del intento","Pogingsoverzicht","Riepilogo tentativo","Résumé de la tentative"],
"Resolved boss fight":["Abgeschlossener Bosskampf","Combate de jefe resuelto","Afgerond baasgevecht","Scontro con il boss risolto","Combat de boss résolu"],
"Character damage":["Charakterschaden","Daño del personaje","Personageschade","Danni del personaggio","Dégâts du personnage"],
"Companion damage":["Begleiterschaden","Daño del compañero","Metgezelschade","Danni del compagno","Dégâts du compagnon"],
"No companion equipped":["Kein Begleiter ausgerüstet","Sin compañero equipado","Geen metgezel uitgerust","Nessun compagno equipaggiato","Aucun compagnon équipé"],
"Fight boss":["Boss bekämpfen","Luchar contra el jefe","Vecht tegen baas","Combatti il boss","Combattre le boss"],
"Raid in progress · resolves at {time}":["Raid läuft · Abschluss um {time}","Incursión en curso · termina a las {time}","Raid bezig · klaar om {time}","Raid in corso · si risolve alle {time}","Raid en cours · résolution à {time}"],
"Requires Guild Level {level}":["Erfordert Gildenstufe {level}","Requiere nivel de gremio {level}","Vereist gildeniveau {level}","Richiede livello gilda {level}","Nécessite le niveau de guilde {level}"],
"Combat earns 200 contribution per minute, up to {daily} per UTC day. Contribute 1,000 to qualify for rewards.":["Kämpfe gewähren 200 Beitrag pro Minute, bis zu {daily} pro UTC-Tag. Erreiche 1.000 für Belohnungen.","El combate otorga 200 de contribución por minuto, hasta {daily} por día UTC. Aporta 1.000 para obtener recompensas.","Gevechten leveren 200 bijdrage per minuut op, tot {daily} per UTC-dag. Draag 1.000 bij voor beloningen.","Il combattimento dà 200 contributi al minuto, fino a {daily} al giorno UTC. Raggiungi 1.000 per le ricompense.","Le combat rapporte 200 contributions par minute, jusqu’à {daily} par jour UTC. Atteignez 1 000 pour les récompenses."],
"Combat starts at 200 contribution per minute. Gathering scales by its verified resource and region; verified crafts earn 50 each. Contribute 1,000 to qualify for rewards.":["Kampf beginnt bei 200 Beitrag pro Minute. Sammeln skaliert mit verifizierter Ressource und Region; verifizierte Handwerke geben je 50. Erreiche 1.000 für Belohnungen.","El combate comienza con 200 de contribución por minuto. La recolección escala según el recurso y región verificados; las creaciones verificadas dan 50 cada una. Aporta 1.000 para obtener recompensas.","Gevechten starten op 200 bijdrage per minuut. Verzamelen schaalt met de geverifieerde grondstof en regio; geverifieerd maken geeft elk 50. Draag 1.000 bij voor beloningen.","Il combattimento parte da 200 contributi al minuto. La raccolta scala in base a risorsa e regione verificate; le creazioni verificate danno 50 ciascuna. Raggiungi 1.000 per le ricompense.","Le combat commence à 200 contributions par minute. La récolte évolue selon la ressource et la région vérifiées ; chaque fabrication vérifiée rapporte 50. Atteignez 1 000 pour les récompenses."],
"Encounter allowance remaining: {amount}":["Verbleibendes Begegnungslimit: {amount}","Límite restante del encuentro: {amount}","Resterende ontmoetingslimiet: {amount}","Limite restante dello scontro: {amount}","Limite restante du combat : {amount}"],
"Difficulty: {count}-member bracket":["Schwierigkeit: Gruppe für {count} Mitglieder","Dificultad: grupo de {count} miembros","Moeilijkheid: groep van {count} leden","Difficoltà: fascia di {count} membri","Difficulté : tranche de {count} membres"],
"Offline combat counts on the day it happened. Collect before the claim deadline.":["Offline-Kämpfe zählen für den Tag, an dem sie stattfanden. Hole sie vor der Abholfrist ab.","El combate sin conexión se contabiliza el día en que tuvo lugar. Reclama las recompensas antes de que venza el plazo.","Offline gevechten tellen voor de dag waarop ze plaatsvonden. Haal ze vóór de claimdeadline op.","Il combattimento offline conta per il giorno in cui è avvenuto. Riscuoti entro la scadenza.","Le combat hors ligne compte pour le jour où il a eu lieu. Récupérez-le avant la date limite."],
"Offline combat and gathering count on the day they happened. Collect before the claim deadline.":["Offline-Kämpfe und Sammeln zählen für den Tag, an dem sie stattfanden. Hole sie vor der Abholfrist ab.","El combate y la recolección sin conexión se contabilizan el día en que tuvieron lugar. Reclama las recompensas antes de que venza el plazo.","Offline gevechten en verzamelen tellen voor de dag waarop ze plaatsvonden. Haal ze vóór de claimdeadline op.","Il combattimento e la raccolta offline contano per il giorno in cui sono avvenuti. Riscuoti entro la scadenza.","Le combat et la récolte hors ligne comptent pour le jour où ils ont eu lieu. Récupérez-les avant la date limite."],
"This encounter has a fixed roster. New members join the next encounter.":["Diese Begegnung hat eine feste Mitgliederliste. Neue Mitglieder nehmen an der nächsten teil.","Este encuentro tiene una lista fija de participantes. Los nuevos miembros podrán participar en el siguiente encuentro.","Deze ontmoeting heeft een vaste deelnemerslijst. Nieuwe leden doen mee aan de volgende.","Questo scontro ha una rosa fissa. I nuovi membri partecipano al prossimo.","Ce combat a un effectif fixe. Les nouveaux membres participent au prochain."],
"Boss defeated! You can still contribute before the battle deadline to qualify for rewards.":["Boss besiegt! Du kannst bis zur Kampffrist weiter beitragen, um Belohnungen zu erhalten.","¡Jefe derrotado! Aún puedes contribuir antes del fin del combate para obtener recompensas.","Baas verslagen! Je kunt vóór de gevechtsdeadline nog bijdragen om beloningen te verdienen.","Boss sconfitto! Puoi ancora contribuire prima della fine dello scontro per ottenere ricompense.","Boss vaincu ! Vous pouvez encore contribuer avant la fin du combat pour obtenir des récompenses."],
  "Contributors": ["Mitwirkende","Colaboradores","Bijdragers","Partecipanti","Participants"],
  "WEEKLY & EVENT BOSSES": ["WOCHEN- UND EVENTBOSSE","JEFES SEMANALES Y DE EVENTO","WEKELIJKSE EN EVENEMENTBAZEN","BOSS SETTIMANALI ED EVENTO","BOSS HEBDOMADAIRES ET ÉVÉNEMENTIELS"],
  "Fight together through everyday combat.": ["Kämpft durch tägliche Kämpfe gemeinsam.","Luchad juntos con los combates diarios.","Vecht samen via dagelijkse gevechten.","Combattete insieme attraverso gli scontri quotidiani.","Combattez ensemble grâce aux combats quotidiens."],
  "Guild PvE is unavailable. Please try again.": ["Gilden-PvE ist nicht verfügbar. Bitte erneut versuchen.","El JcE del gremio no está disponible. Inténtalo de nuevo.","Gilde-PvE is niet beschikbaar. Probeer opnieuw.","Il PvE di gilda non è disponibile. Riprova.","Le JcE de guilde est indisponible. Réessayez."],
  "Unable to claim. Refresh and try again.": ["Abholen fehlgeschlagen. Aktualisieren und erneut versuchen.","No se pudo reclamar. Actualiza e inténtalo de nuevo.","Ophalen mislukt. Vernieuw en probeer opnieuw.","Riscossione fallita. Aggiorna e riprova.","Impossible de récupérer. Actualisez et réessayez."],
  "Connect to your online guild to fight shared bosses and claim rewards.": ["Verbinde dich mit deiner Online-Gilde, um gemeinsame Bosse zu bekämpfen und Belohnungen abzuholen.","Conéctate a tu gremio en línea para combatir jefes compartidos y reclamar recompensas.","Verbind met je online gilde om samen bazen te bevechten en beloningen op te halen.","Collegati alla tua gilda online per affrontare boss condivisi e ottenere ricompense.","Connectez-vous à votre guilde en ligne pour combattre des boss communs et récupérer des récompenses."],
  "Gear damage": ["Ausrüstungsschaden","Daño por equipo","Uitrustingsschade","Danno da equipaggiamento","Dégâts d'équipement"],
  "Gear damage {percent}%": ["Ausrüstungsschaden {percent} %","Daño por equipo {percent} %","Uitrustingsschade {percent}%","Danno da equipaggiamento {percent}%","Dégâts d'équipement {percent} %"],
  "Worn gear": ["Getragene Ausrüstung","Equipo puesto","Gedragen uitrusting","Equipaggiamento indossato","Équipement porté"],
  "Loadout: {name}": ["Ausrüstung: {name}","Equipamiento: {name}","Uitrusting: {name}","Equipaggiamento: {name}","Équipement : {name}"],
  "Better stats and rolls on your gear raise raid damage, from 80% to 125%.": ["Bessere Werte und Würfe auf deiner Ausrüstung erhöhen den Raid-Schaden, von 80 % bis 125 %.","Mejores atributos y tiradas en tu equipo aumentan el daño de incursión, del 80 % al 125 %.","Betere waarden en rolls op je uitrusting verhogen de raidschade, van 80% tot 125%.","Statistiche e tiri migliori sul tuo equipaggiamento aumentano il danno in incursione, dall'80% al 125%.","De meilleures statistiques et de meilleurs jets sur votre équipement augmentent les dégâts de raid, de 80 % à 125 %."],
  "Join a guild to unlock shared encounters.": ["Tritt einer Gilde für gemeinsame Kämpfe bei.","Únete a un gremio para desbloquear encuentros compartidos.","Sluit je aan bij een gilde voor gezamenlijke gevechten.","Unisciti a una gilda per sbloccare scontri condivisi.","Rejoignez une guilde pour débloquer les combats communs."],
  "Event bosses appear here during active festivals.": ["Eventbosse erscheinen hier während aktiver Feste.","Los jefes de evento aparecen aquí durante los festivales activos.","Evenementbazen verschijnen hier tijdens actieve festivals.","I boss evento appaiono qui durante le feste attive.","Les boss événementiels apparaissent ici pendant les festivals actifs."],
  "WEEKLY BOSS": ["WOCHENBOSS","JEFE SEMANAL","WEKELIJKSE BAAS","BOSS SETTIMANALE","BOSS HEBDOMADAIRE"],
  "EVENT BOSS": ["EVENTBOSS","JEFE DE EVENTO","EVENEMENTBAAS","BOSS EVENTO","BOSS ÉVÉNEMENTIEL"],
  "Rootbound Colossus": ["Wurzelkoloss","Coloso arraigado","Wortelkolos","Colosso radicato","Colosse enraciné"],
  "Defeated": ["Besiegt","Derrotado","Verslagen","Sconfitto","Vaincu"],
  "Claim rewards": ["Belohnungen abholen","Reclamar recompensas","Beloningen ophalen","Riscuoti ricompense","Récupérer les récompenses"],
  "Upcoming": ["Demnächst","Próximamente","Binnenkort","In arrivo","À venir"],
  "In progress": ["Läuft","En curso","Bezig","In corso","En cours"],
  "Guild progress": ["Gildenfortschritt","Progreso del gremio","Gildevoortgang","Progresso gilda","Progression de guilde"],
  "Your contribution": ["Dein Beitrag","Tu contribución","Jouw bijdrage","Il tuo contributo","Votre contribution"],
  "Contribution scores": ["Beitragswertung","Puntuación de contribución","Bijdragescores","Punteggi contributo","Scores de contribution"],
  "Show top 3 only": ["Nur Top 3 anzeigen","Mostrar solo el top 3","Alleen top 3 tonen","Mostra solo i primi 3","Afficher le top 3 uniquement"],
  "Show all {count} contributors": ["Alle {count} Mitwirkenden anzeigen","Mostrar los {count} participantes","Alle {count} bijdragers tonen","Mostra tutti i {count} contributori","Afficher les {count} contributeurs"],
  "Combat log": ["Kampfprotokoll","Registro de combate","Gevechtslog","Registro di combattimento","Journal de combat"],
  "Battle recap": ["Kampfübersicht","Resumen del combate","Gevechtsoverzicht","Riepilogo battaglia","Récapitulatif du combat"],
  "This attempt": ["Dieser Versuch","Este intento","Deze poging","Questo tentativo","Cette tentative"],
  "Totals appear when the attempt resolves.": ["Die Summen erscheinen, wenn der Versuch abgeschlossen ist.","Los totales aparecen al resolverse el intento.","Totalen verschijnen zodra de poging is afgerond.","I totali appaiono quando il tentativo si conclude.","Les totaux s’affichent à la fin de la tentative."],
  "No attempt yet": ["Noch kein Versuch","Aún no hay intentos","Nog geen poging","Nessun tentativo","Aucune tentative"],
  "Crushing blow": ["Zermalmender Schlag","Golpe aplastante","Verpletterende slag","Colpo devastante","Coup écrasant"],
  "Attempt resolved": ["Versuch abgeschlossen","Intento resuelto","Poging afgerond","Tentativo concluso","Tentative terminée"],
  "{boss} uses {ability}": ["{boss} setzt {ability} ein","{boss} usa {ability}","{boss} gebruikt {ability}","{boss} usa {ability}","{boss} utilise {ability}"],
  "{name} attacks": ["{name} greift an","{name} ataca","{name} valt aan","{name} attacca","{name} attaque"],
  "{name} dealt {amount}": ["{name} verursachte {amount}","{name} infligió {amount}","{name} deed {amount}","{name} ha inflitto {amount}","{name} a infligé {amount}"],
  "Only leaders and officers can change the guild focus.": ["Nur Anführer und Offiziere können den Gildenfokus ändern.","Solo líderes y oficiales pueden cambiar el objetivo del gremio.","Alleen leiders en officieren kunnen de gildefocus wijzigen.","Solo capi e ufficiali possono cambiare l’obiettivo di gilda.","Seuls les chefs et officiers peuvent changer l’objectif de guilde."],
  "That upgrade is no longer available. Refresh and try again.": ["Diese Aufwertung ist nicht mehr verfügbar. Aktualisiere und versuche es erneut.","Esa mejora ya no está disponible. Actualiza e inténtalo de nuevo.","Die upgrade is niet meer beschikbaar. Vernieuw en probeer opnieuw.","Quel potenziamento non è più disponibile. Aggiorna e riprova.","Cette amélioration n’est plus disponible. Actualisez et réessayez."],
  "Saved donation confirmed. Nothing extra was taken.": ["Gespeicherte Spende bestätigt. Es wurde nichts zusätzlich abgezogen.","Donación guardada confirmada. No se descontó nada más.","Opgeslagen donatie bevestigd. Er is niets extra afgeschreven.","Donazione salvata confermata. Non è stato sottratto altro.","Don enregistré confirmé. Rien de plus n’a été prélevé."],
  "CONSTRUCTION": ["BAU","CONSTRUCCIÓN","BOUW","COSTRUZIONE","CONSTRUCTION"],
  "GUILD SKILL": ["GILDENFERTIGKEIT","HABILIDAD DEL GREMIO","GILDEVAARDIGHEID","ABILITÀ DI GILDA","COMPÉTENCE DE GUILDE"],
  "Rank {rank}": ["Rang {rank}","Rango {rank}","Rang {rank}","Grado {rank}","Rang {rank}"],
  "Unpin": ["Lösen","Desfijar","Losmaken","Sblocca","Désépingler"],
  "OFFICER": ["OFFIZIER","OFICIAL","OFFICIER","UFFICIALE","OFFICIER"],
  "Guild focus": ["Gildenfokus","Objetivo del gremio","Gildefocus","Obiettivo di gilda","Objectif de guilde"],
  "PINNED GUILD FOCUS": ["ANGEHEFTETER GILDENFOKUS","OBJETIVO FIJADO DEL GREMIO","VASTGEZETTE GILDEFOCUS","OBIETTIVO DI GILDA FISSATO","OBJECTIF DE GUILDE ÉPINGLÉ"],
  "Pinned by {name}": ["Angeheftet von {name}","Fijado por {name}","Vastgezet door {name}","Fissato da {name}","Épinglé par {name}"],
  "Donate materials": ["Materialien spenden","Donar materiales","Materialen doneren","Dona materiali","Donner des matériaux"],
  "Completed. An officer can pin the next focus.": ["Abgeschlossen. Ein Offizier kann den nächsten Fokus anheften.","Completado. Un oficial puede fijar el siguiente objetivo.","Voltooid. Een officier kan de volgende focus vastzetten.","Completato. Un ufficiale può fissare il prossimo obiettivo.","Terminé. Un officier peut épingler l’objectif suivant."],
  "Fully funded. An officer can now upgrade it.": ["Vollständig finanziert. Ein Offizier kann jetzt aufwerten.","Totalmente financiado. Un oficial ya puede mejorarlo.","Volledig gefinancierd. Een officier kan nu upgraden.","Finanziato del tutto. Un ufficiale può ora potenziarlo.","Entièrement financé. Un officier peut maintenant l’améliorer."],
  "Change guild focus": ["Gildenfokus ändern","Cambiar objetivo del gremio","Gildefocus wijzigen","Cambia obiettivo di gilda","Changer l’objectif de guilde"],
  "Post a guild focus": ["Gildenfokus festlegen","Publicar objetivo del gremio","Gildefocus plaatsen","Pubblica obiettivo di gilda","Publier un objectif de guilde"],
  "GUILD BANK · DONATE": ["GILDENBANK · SPENDEN","BANCO DEL GREMIO · DONAR","GILDEBANK · DONEREN","BANCA DI GILDA · DONA","BANQUE DE GUILDE · DONNER"],
  "Only what is still needed is shown.": ["Es wird nur angezeigt, was noch fehlt.","Solo se muestra lo que aún falta.","Alleen wat nog nodig is wordt getoond.","Viene mostrato solo ciò che manca.","Seul ce qui manque encore est affiché."],
  "You own {owned} · {needed} still needed": ["Du besitzt {owned} · noch {needed} benötigt","Tienes {owned} · faltan {needed}","Je hebt {owned} · nog {needed} nodig","Possiedi {owned} · ne servono ancora {needed}","Vous possédez {owned} · encore {needed} requis"],
  "Max {amount}": ["Max. {amount}","Máx. {amount}","Max {amount}","Max {amount}","Max {amount}"],
  "Donate {amount} {resource}": ["{amount} {resource} spenden","Donar {amount} {resource}","{amount} {resource} doneren","Dona {amount} {resource}","Donner {amount} {resource}"],
  "Nothing to donate": ["Nichts zu spenden","Nada que donar","Niets te doneren","Niente da donare","Rien à donner"],
  "You donated {amount} {resource}": ["Du hast {amount} {resource} gespendet","Donaste {amount} {resource}","Je hebt {amount} {resource} gedoneerd","Hai donato {amount} {resource}","Vous avez donné {amount} {resource}"],
  "Donation failed. Try again.": ["Spende fehlgeschlagen. Versuche es erneut.","La donación falló. Inténtalo de nuevo.","Donatie mislukt. Probeer opnieuw.","Donazione non riuscita. Riprova.","Le don a échoué. Réessayez."],
  "Could not set the guild focus.": ["Gildenfokus konnte nicht gesetzt werden.","No se pudo fijar el objetivo del gremio.","Gildefocus kon niet worden ingesteld.","Impossibile impostare l’obiettivo di gilda.","Impossible de définir l’objectif de guilde."],
  "Pins to the top of Guild Chat. Counters update as members donate to the Guild Bank.": ["Wird oben im Gildenchat angeheftet. Zähler aktualisieren sich, wenn Mitglieder an die Gildenbank spenden.","Se fija arriba del chat del gremio. Los contadores se actualizan con las donaciones al banco.","Wordt bovenaan de gildechat vastgezet. Tellers werken bij zodra leden aan de gildebank doneren.","Fissato in cima alla chat di gilda. I contatori si aggiornano con le donazioni alla banca.","Épinglé en haut du chat de guilde. Les compteurs suivent les dons à la banque de guilde."],
  "{funded} of {total} funded": ["{funded} von {total} finanziert","{funded} de {total} financiados","{funded} van {total} gefinancierd","{funded} di {total} finanziati","{funded} sur {total} financés"],
  "Guild Guide": ["Gildenbegleiter","Guía del gremio","Gildegids","Guida della gilda","Guide de guilde"],
  "Guide": ["Begleiter","Guía","Gids","Guida","Guide"],
  "Launch expedition": ["Expedition starten","Iniciar expedición","Expeditie starten","Avvia spedizione","Lancer l’expédition"],
  "42 rooms · 6 boss exits": ["42 Räume · 6 Boss-Ausgänge","42 salas · 6 salidas de jefe","42 kamers · 6 baasuitgangen","42 stanze · 6 uscite boss","42 salles · 6 sorties de boss"],
  "Resets 00:00 UTC · failed attempts are free": ["Zurücksetzung um 00:00 UTC · Fehlversuche sind kostenlos","Se reinicia a las 00:00 UTC · los intentos fallidos son gratis","Reset om 00:00 UTC · mislukte pogingen zijn gratis","Si azzera alle 00:00 UTC · i tentativi falliti sono gratuiti","Réinitialisation à 00:00 UTC · les tentatives échouées sont gratuites"],
  "Nothing to fund right now.": ["Derzeit gibt es nichts zu finanzieren.","Ahora no hay nada que financiar.","Er is nu niets te financieren.","Al momento non c’è nulla da finanziare.","Rien à financer pour le moment."],
  "Allowance remaining": ["Verbleibender Beitrag","Contribución restante","Resterende bijdrage","Contributo rimanente","Contribution restante"],
  "Collect combat rewards to damage both shared bosses. Contribute 1,000 damage to qualify for milestones.": ["Hole Kampfbelohnungen ab, um beiden gemeinsamen Bossen Schaden zuzufügen. Verursache 1.000 Schaden für Meilensteinbelohnungen.","Reclama recompensas de combate para infligir daño a ambos jefes compartidos. Inflige 1.000 puntos de daño para optar a las recompensas de los hitos.","Haal gevechtsbeloningen op om beide gezamenlijke bazen te beschadigen. Draag 1.000 schade bij voor mijlpaalbeloningen.","Raccogli ricompense di combattimento per danneggiare entrambi i boss condivisi. Infliggi 1.000 danni per accedere alle ricompense.","Récupérez les récompenses de combat pour blesser les deux boss communs. Infligez 1 000 dégâts pour obtenir les récompenses de palier."],
  "Go hunting": ["Auf die Jagd","Ir de caza","Ga jagen","Vai a caccia","Partir chasser"],
  "MILESTONE REWARDS": ["MEILENSTEINBELOHNUNGEN","RECOMPENSAS DE HITOS","MIJLPAALBELONINGEN","RICOMPENSE TRAGUARDI","RÉCOMPENSES DE PALIER"],
  "Gold": ["Gold","Oro","Goud","Oro","Or"],
  "Guild progress needed": ["Gildenfortschritt erforderlich","Se necesita progreso del gremio","Gildevoortgang nodig","Serve progresso della gilda","Progression de guilde requise"],
  "Contribution needed": ["Beitrag erforderlich","Se necesita contribución","Bijdrage nodig","Serve un contributo","Contribution requise"],
  "Reward unlocked": ["Belohnung freigeschaltet","Recompensa desbloqueada","Beloning ontgrendeld","Ricompensa sbloccata","Récompense débloquée"],
  "Ends {date}": ["Endet am {date}","Termina el {date}","Eindigt op {date}","Termina il {date}","Se termine le {date}"],
  "Claim by {date}": ["Abholen bis {date}","Reclamar antes del {date}","Ophalen vóór {date}","Riscuoti entro il {date}","Récupérer avant le {date}"],
  "Backgrounds will be available after the server update.": ["Hintergründe sind nach dem Server-Update verfügbar.","Los fondos estarán disponibles tras actualizar el servidor.","Achtergronden zijn beschikbaar na de serverupdate.","Gli sfondi saranno disponibili dopo l'aggiornamento del server.","Les arrière-plans seront disponibles après la mise à jour du serveur."],
  "Card background": ["Kartenhintergrund","Fondo de tarjeta","Kaartachtergrond","Sfondo della scheda","Arrière-plan de carte"],
  "Guild Plaza": ["Gildenplatz","Plaza del gremio","Gildeplein","Piazza della gilda","Place de guilde"],
  "Forest Sanctum": ["Waldheiligtum","Santuario del bosque","Bosheiligdom","Santuario della foresta","Sanctuaire forestier"],
  "Plain": ["Schlicht","Liso","Effen","Semplice","Uni"],
  "Friends": [
    "Freunde",
    "Amigos",
    "Vrienden",
    "Amici",
    "Amis"
  ],
  "Requests": [
    "Anfragen",
    "Solicitudes",
    "Verzoeken",
    "Richieste",
    "Demandes"
  ],
  "Find players": [
    "Spieler suchen",
    "Buscar jugadores",
    "Spelers zoeken",
    "Trova giocatori",
    "Trouver des joueurs"
  ],
  "Refresh": [
    "Aktualisieren",
    "Actualizar",
    "Vernieuwen",
    "Aggiorna",
    "Actualiser"
  ],
  "Search": [
    "Suchen",
    "Buscar",
    "Zoeken",
    "Cerca",
    "Rechercher"
  ],
  "Player name": [
    "Spielername",
    "Nombre del jugador",
    "Spelersnaam",
    "Nome giocatore",
    "Nom du joueur"
  ],
  "Add": [
    "Hinzufügen",
    "Añadir",
    "Toevoegen",
    "Aggiungi",
    "Ajouter"
  ],
  "Accept": [
    "Annehmen",
    "Aceptar",
    "Accepteren",
    "Accetta",
    "Accepter"
  ],
  "Decline": [
    "Ablehnen",
    "Rechazar",
    "Afwijzen",
    "Rifiuta",
    "Refuser"
  ],
  "Cancel": [
    "Abbrechen",
    "Cancelar",
    "Annuleren",
    "Annulla",
    "Annuler"
  ],
  "Close": [
    "Schließen",
    "Cerrar",
    "Sluiten",
    "Chiudi",
    "Fermer"
  ],
  "Back": [
    "Zurück",
    "Atrás",
    "Terug",
    "Indietro",
    "Retour"
  ],
  "Retry": [
    "Erneut versuchen",
    "Reintentar",
    "Opnieuw proberen",
    "Riprova",
    "Réessayer"
  ],
  "Save": [
    "Speichern",
    "Guardar",
    "Opslaan",
    "Salva",
    "Enregistrer"
  ],
  "Send": [
    "Senden",
    "Enviar",
    "Versturen",
    "Invia",
    "Envoyer"
  ],
  "Leave": [
    "Verlassen",
    "Salir",
    "Verlaten",
    "Esci",
    "Quitter"
  ],
  "Remove": [
    "Entfernen",
    "Eliminar",
    "Verwijderen",
    "Rimuovi",
    "Retirer"
  ],
  "Block": [
    "Blockieren",
    "Bloquear",
    "Blokkeren",
    "Blocca",
    "Bloquer"
  ],
  "Unblock": [
    "Entsperren",
    "Desbloquear",
    "Deblokkeren",
    "Sblocca",
    "Débloquer"
  ],
  "Remove friend": [
    "Freund entfernen",
    "Eliminar amigo",
    "Vriend verwijderen",
    "Rimuovi amico",
    "Retirer cet ami"
  ],
  "Friend request": [
    "Freundschaftsanfrage",
    "Solicitud de amistad",
    "Vriendschapsverzoek",
    "Richiesta di amicizia",
    "Demande d’amitié"
  ],
  "Request sent": [
    "Anfrage gesendet",
    "Solicitud enviada",
    "Verzoek verstuurd",
    "Richiesta inviata",
    "Demande envoyée"
  ],
  "Respond in requests": [
    "Unter Anfragen antworten",
    "Responde en solicitudes",
    "Reageer bij verzoeken",
    "Rispondi nelle richieste",
    "Répondre dans les demandes"
  ],
  "VIEW PROFILE ›": [
    "PROFIL ANSEHEN ›",
    "VER PERFIL ›",
    "PROFIEL BEKIJKEN ›",
    "VEDI PROFILO ›",
    "VOIR LE PROFIL ›"
  ],
  "WANTS TO BE FRIENDS": [
    "MÖCHTE BEFREUNDET SEIN",
    "QUIERE SER TU AMIGO",
    "WIL VRIENDEN WORDEN",
    "VUOLE ESSERE TUO AMICO",
    "SOUHAITE ÊTRE VOTRE AMI"
  ],
  "REQUEST PENDING": [
    "ANFRAGE AUSSTEHEND",
    "SOLICITUD PENDIENTE",
    "VERZOEK IN AFWACHTING",
    "RICHIESTA IN ATTESA",
    "DEMANDE EN ATTENTE"
  ],
  "FRIEND": [
    "FREUND",
    "AMIGO",
    "VRIEND",
    "AMICO",
    "AMI"
  ],
  "BLOCKED": [
    "BLOCKIERT",
    "BLOQUEADO",
    "GEBLOKKEERD",
    "BLOCCATO",
    "BLOQUÉ"
  ],
  "Hidden from search and requests": [
    "In Suche und Anfragen verborgen",
    "Oculto en búsquedas y solicitudes",
    "Verborgen in zoeken en verzoeken",
    "Nascosto da ricerche e richieste",
    "Masqué des recherches et demandes"
  ],
  "Manage this friendship.": [
    "Diese Freundschaft verwalten.",
    "Gestiona esta amistad.",
    "Beheer deze vriendschap.",
    "Gestisci questa amicizia.",
    "Gérer cette amitié."
  ],
  "Open {name}'s profile": [
    "Profil von {name} öffnen",
    "Abrir el perfil de {name}",
    "Profiel van {name} openen",
    "Apri il profilo di {name}",
    "Ouvrir le profil de {name}"
  ],
  "Manage friendship with {name}": [
    "Freundschaft mit {name} verwalten",
    "Gestionar amistad con {name}",
    "Vriendschap met {name} beheren",
    "Gestisci amicizia con {name}",
    "Gérer l’amitié avec {name}"
  ],
  "Request sent to {name}.": [
    "Anfrage an {name} gesendet.",
    "Solicitud enviada a {name}.",
    "Verzoek verstuurd naar {name}.",
    "Richiesta inviata a {name}.",
    "Demande envoyée à {name}."
  ],
  "No new request was needed.": [
    "Keine neue Anfrage nötig.",
    "No era necesaria otra solicitud.",
    "Geen nieuw verzoek nodig.",
    "Non serviva una nuova richiesta.",
    "Aucune nouvelle demande nécessaire."
  ],
  "Online services are off": [
    "Onlinedienste sind deaktiviert",
    "Servicios en línea desactivados",
    "Online diensten staan uit",
    "Servizi online disattivati",
    "Services en ligne désactivés"
  ],
  "Online friends are unavailable in this build.": [
    "Onlinefreunde sind in dieser Version nicht verfügbar.",
    "Los amigos en línea no están disponibles en esta versión.",
    "Online vrienden zijn niet beschikbaar in deze versie.",
    "Gli amici online non sono disponibili in questa versione.",
    "Les amis en ligne ne sont pas disponibles dans cette version."
  ],
  "Loading friends": [
    "Freunde werden geladen",
    "Cargando amigos",
    "Vrienden laden",
    "Caricamento amici",
    "Chargement des amis"
  ],
  "Syncing friends, requests and blocked players.": [
    "Freunde, Anfragen und blockierte Spieler werden synchronisiert.",
    "Sincronizando amigos, solicitudes y jugadores bloqueados.",
    "Vrienden, verzoeken en geblokkeerde spelers synchroniseren.",
    "Sincronizzazione di amici, richieste e giocatori bloccati.",
    "Synchronisation des amis, demandes et joueurs bloqués."
  ],
  "Sign in first": [
    "Zuerst anmelden",
    "Inicia sesión primero",
    "Meld je eerst aan",
    "Accedi prima",
    "Connectez-vous d’abord"
  ],
  "Open Settings → Account and use a guest or official account. Friends stay attached when a guest account is upgraded.": [
    "Öffne Einstellungen → Konto und nutze ein Gastkonto oder offizielles Konto. Freunde bleiben beim Aufwerten eines Gastkontos erhalten.",
    "Abre Ajustes → Cuenta y usa una cuenta de invitado u oficial. Tus amigos se conservan al actualizar una cuenta de invitado.",
    "Open Instellingen → Account en gebruik een gastaccount of officieel account. Vrienden blijven behouden bij het upgraden van een gastaccount.",
    "Apri Impostazioni → Account e usa un account ospite o ufficiale. Gli amici restano quando aggiorni un account ospite.",
    "Ouvrez Paramètres → Compte et utilisez un compte invité ou officiel. Vos amis sont conservés lors de la conversion du compte invité."
  ],
  "Updating friends": [
    "Freunde werden aktualisiert",
    "Actualizando amigos",
    "Vrienden bijwerken",
    "Aggiornamento amici",
    "Actualisation des amis"
  ],
  "Syncing the latest social state.": [
    "Aktueller sozialer Status wird synchronisiert.",
    "Sincronizando el estado social más reciente.",
    "Nieuwste sociale status synchroniseren.",
    "Sincronizzazione dello stato sociale più recente.",
    "Synchronisation du dernier état social."
  ],
  "Search by the beginning of a player’s display name.": [
    "Suche nach dem Anfang eines Spielernamens.",
    "Busca por el inicio del nombre visible de un jugador.",
    "Zoek op het begin van de weergavenaam van een speler.",
    "Cerca l’inizio del nome visualizzato di un giocatore.",
    "Recherchez le début du nom affiché d’un joueur."
  ],
  "No players found": [
    "Keine Spieler gefunden",
    "No se encontraron jugadores",
    "Geen spelers gevonden",
    "Nessun giocatore trovato",
    "Aucun joueur trouvé"
  ],
  "Try another display name or a shorter starting phrase.": [
    "Versuche einen anderen Namen oder einen kürzeren Namensanfang.",
    "Prueba otro nombre o un inicio más corto.",
    "Probeer een andere naam of een korter begin.",
    "Prova un altro nome o un inizio più breve.",
    "Essayez un autre nom ou un début plus court."
  ],
  "No pending requests": [
    "Keine ausstehenden Anfragen",
    "No hay solicitudes pendientes",
    "Geen openstaande verzoeken",
    "Nessuna richiesta in attesa",
    "Aucune demande en attente"
  ],
  "Incoming and outgoing friend requests will appear here.": [
    "Eingehende und gesendete Freundschaftsanfragen erscheinen hier.",
    "Las solicitudes de amistad recibidas y enviadas aparecerán aquí.",
    "Ontvangen en verstuurde vriendschapsverzoeken verschijnen hier.",
    "Le richieste di amicizia ricevute e inviate appariranno qui.",
    "Les demandes d’amitié reçues et envoyées apparaîtront ici."
  ],
  "No friends yet": [
    "Noch keine Freunde",
    "Aún no tienes amigos",
    "Nog geen vrienden",
    "Ancora nessun amico",
    "Pas encore d’amis"
  ],
  "Use Find players to send your first friend request.": [
    "Nutze die Spielersuche für deine erste Freundschaftsanfrage.",
    "Usa Buscar jugadores para enviar tu primera solicitud.",
    "Gebruik Spelers zoeken om je eerste verzoek te versturen.",
    "Usa Trova giocatori per inviare la prima richiesta.",
    "Utilisez Trouver des joueurs pour envoyer votre première demande."
  ],
  "Friends could not be loaded.": [
    "Freunde konnten nicht geladen werden.",
    "No se pudieron cargar los amigos.",
    "Vrienden konden niet worden geladen.",
    "Impossibile caricare gli amici.",
    "Impossible de charger les amis."
  ],
  "Please try again.": [
    "Bitte versuche es erneut.",
    "Inténtalo de nuevo.",
    "Probeer het opnieuw.",
    "Riprova.",
    "Veuillez réessayer."
  ],
  "{friends} friends · {incoming} incoming": [
    "{friends} Freunde · {incoming} eingehend",
    "{friends} amigos · {incoming} recibidas",
    "{friends} vrienden · {incoming} ontvangen",
    "{friends} amici · {incoming} ricevute",
    "{friends} amis · {incoming} reçues"
  ],
  "Friends · {count}": [
    "Freunde · {count}",
    "Amigos · {count}",
    "Vrienden · {count}",
    "Amici · {count}",
    "Amis · {count}"
  ],
  "Requests · {count}": [
    "Anfragen · {count}",
    "Solicitudes · {count}",
    "Verzoeken · {count}",
    "Richieste · {count}",
    "Demandes · {count}"
  ],
  "Requests · {count} incoming": [
    "Anfragen · {count} eingehend",
    "Solicitudes · {count} recibidas",
    "Verzoeken · {count} ontvangen",
    "Richieste · {count} ricevute",
    "Demandes · {count} reçues"
  ],
  "Blocked players · {count}": [
    "Blockierte Spieler · {count}",
    "Jugadores bloqueados · {count}",
    "Geblokkeerde spelers · {count}",
    "Giocatori bloccati · {count}",
    "Joueurs bloqués · {count}"
  ],
  "Guild": [
    "Gilde",
    "Gremio",
    "Gilde",
    "Gilda",
    "Guilde"
  ],
  "Home": [
    "Start",
    "Inicio",
    "Start",
    "Inizio",
    "Accueil"
  ],
  "Members": [
    "Mitglieder",
    "Miembros",
    "Leden",
    "Membri",
    "Membres"
  ],
  "Activities": [
    "Aktivitäten",
    "Actividades",
    "Activiteiten",
    "Attività",
    "Activités"
  ],
  "Hall": [
    "Halle",
    "Sala",
    "Hal",
    "Sala",
    "Hall"
  ],
  "Chat": [
    "Chat",
    "Chat",
    "Chat",
    "Chat",
    "Discussion"
  ],
  "Manage": [
    "Verwalten",
    "Gestionar",
    "Beheren",
    "Gestisci",
    "Gérer"
  ],
  "Future": [
    "Zukunft",
    "Futuro",
    "Toekomst",
    "Futuro",
    "À venir"
  ],
  "Overview": [
    "Übersicht",
    "Resumen",
    "Overzicht",
    "Panoramica",
    "Vue d’ensemble"
  ],
  "PvE": [
    "PvE",
    "JcE",
    "PvE",
    "PvE",
    "JcE"
  ],
  "Roster": [
    "Mitgliederliste",
    "Miembros",
    "Ledenlijst",
    "Membri",
    "Effectif"
  ],
  "Roster · {count}": [
    "Mitglieder · {count}",
    "Miembros · {count}",
    "Leden · {count}",
    "Membri · {count}",
    "Membres · {count}"
  ],
  "Leader": [
    "Anführer",
    "Líder",
    "Leider",
    "Capo",
    "Chef"
  ],
  "Officer": [
    "Offizier",
    "Oficial",
    "Officier",
    "Ufficiale",
    "Officier"
  ],
  "Member": [
    "Mitglied",
    "Miembro",
    "Lid",
    "Membro",
    "Membre"
  ],
  "{name} · Level {level}": [
    "{name} · Stufe {level}",
    "{name} · Nivel {level}",
    "{name} · Niveau {level}",
    "{name} · Livello {level}",
    "{name} · Niveau {level}"
  ],
  "{name} · Lv {level}": [
    "{name} · St. {level}",
    "{name} · Nv. {level}",
    "{name} · Nv. {level}",
    "{name} · Liv. {level}",
    "{name} · Niv. {level}"
  ],
  "Level {level}": [
    "Stufe {level}",
    "Nivel {level}",
    "Niveau {level}",
    "Livello {level}",
    "Niveau {level}"
  ],
  "GUILD NETWORK": [
    "GILDENNETZWERK",
    "RED DE GREMIOS",
    "GILDENETWERK",
    "RETE GILDE",
    "RÉSEAU DES GUILDES"
  ],
  "One home for membership, shared activities, Hall progression, chat and Guild identity.": [
    "Ein Ort für Mitgliedschaft, gemeinsame Aktivitäten, Hallenfortschritt, Chat und Gildenidentität.",
    "Gestiona desde un mismo lugar los miembros, las actividades compartidas, el progreso de la sala, el chat y la identidad del gremio.",
    "Eén plek voor leden, gezamenlijke activiteiten, halvoortgang, chat en gilde-identiteit.",
    "Un luogo per membri, attività condivise, progressione della sala, chat e identità della gilda.",
    "Un espace pour les membres, les activités communes, la progression du hall, la discussion et l’identité de la guilde."
  ],
  "DAILY & WEEKLY": [
    "TÄGLICH & WÖCHENTLICH",
    "DIARIO Y SEMANAL",
    "DAGELIJKS & WEKELIJKS",
    "GIORNALIERO E SETTIMANALE",
    "QUOTIDIEN ET HEBDOMADAIRE"
  ],
  "Muster & Rally": [
    "Antreten & Versammlung",
    "Reunión y movilización",
    "Appèl & samenkomst",
    "Adunata e raduno",
    "Appel et rassemblement"
  ],
  "Daily participation rolls into the shared weekly Rally without adding another currency.": [
    "Tägliche Teilnahme zählt zur gemeinsamen wöchentlichen Versammlung, ohne eine weitere Währung.",
    "La participación diaria cuenta para la movilización semanal compartida sin añadir otra moneda.",
    "Dagelijkse deelname telt mee voor de gezamenlijke wekelijkse samenkomst zonder extra valuta.",
    "La partecipazione giornaliera contribuisce al raduno settimanale senza aggiungere altre valute.",
    "La participation quotidienne contribue au rassemblement hebdomadaire commun sans ajouter de monnaie."
  ],
  "INTENTIONAL PROGRESSION": [
    "GEZIELTER FORTSCHRITT",
    "PROGRESO PLANIFICADO",
    "GERICHTE VOORTGANG",
    "PROGRESSIONE MIRATA",
    "PROGRESSION CIBLÉE"
  ],
  "Guild Quests": [
    "Gildenaufträge",
    "Misiones de gremio",
    "Gildemissies",
    "Missioni di gilda",
    "Quêtes de guilde"
  ],
  "Weekly cooperative objectives are the primary way to push and maintain Guild Activity through normal verified play.": [
    "Wöchentliche kooperative Ziele steigern und erhalten die Gildenaktivität durch reguläres, geprüftes Spielen.",
    "Los objetivos cooperativos semanales son la principal forma de aumentar y mantener la actividad del gremio mediante actividades de juego verificadas.",
    "Wekelijkse gezamenlijke doelen verhogen en behouden gildeactiviteit door normaal geverifieerd spel.",
    "Gli obiettivi cooperativi settimanali aumentano e mantengono l’attività della gilda tramite il normale gioco verificato.",
    "Les objectifs coopératifs hebdomadaires augmentent et maintiennent l’activité de guilde grâce au jeu normal vérifié."
  ],
  "SHARED PROGRESSION": [
    "GEMEINSAMER FORTSCHRITT",
    "PROGRESO COMPARTIDO",
    "GEZAMENLIJKE VOORTGANG",
    "PROGRESSIONE CONDIVISA",
    "PROGRESSION COMMUNE"
  ],
  "Guild Projects": [
    "Gildenprojekte",
    "Proyectos de gremio",
    "Gildeprojecten",
    "Progetti di gilda",
    "Projets de guilde"
  ],
  "Hunt or gather to progress your automatic weekly Project, and review recent Guild activity.": [
    "Jage oder sammle, um dein automatisches Wochenprojekt voranzubringen, und sieh dir die letzten Gildenaktivitäten an.",
    "Caza o recolecta para avanzar en el proyecto semanal automático y consulta la actividad reciente del gremio.",
    "Jaag of verzamel om je automatische weekproject te voltooien en bekijk recente gildeactiviteit.",
    "Caccia o raccogli per avanzare nel progetto settimanale automatico e consulta le attività recenti della gilda.",
    "Chassez ou récoltez pour faire progresser votre projet hebdomadaire automatique et consultez les activités récentes de la guilde."
  ],
  "WEEKLY PVE": [
    "WÖCHENTLICHES PVE",
    "JCE SEMANAL",
    "WEKELIJKSE PVE",
    "PVE SETTIMANALE",
    "JCE HEBDOMADAIRE"
  ],
  "Guild Boss": [
    "Gildenboss",
    "Jefe de gremio",
    "Gildebaas",
    "Boss di gilda",
    "Boss de guilde"
  ],
  "Shared PvE progress and personal contribution remain server-validated.": [
    "Gemeinsamer PvE-Fortschritt und persönlicher Beitrag werden vom Server geprüft.",
    "El progreso JcE compartido y la contribución personal se validan en el servidor.",
    "Gezamenlijke PvE-voortgang en persoonlijke bijdragen worden door de server gecontroleerd.",
    "I progressi PvE condivisi e i contributi personali sono convalidati dal server.",
    "La progression JcE commune et la contribution personnelle sont validées par le serveur."
  ],
  "RECRUITMENT": [
    "REKRUTIERUNG",
    "RECLUTAMIENTO",
    "WERVING",
    "RECLUTAMENTO",
    "RECRUTEMENT"
  ],
  "Directory & Creation": [
    "Verzeichnis & Gründung",
    "Directorio y creación",
    "Overzicht & oprichting",
    "Elenco e creazione",
    "Annuaire et création"
  ],
  "Find another Guild when eligible, or create and configure a new Guild identity.": [
    "Finde eine andere Gilde, wenn berechtigt, oder gründe und gestalte eine neue Gilde.",
    "Busca otro gremio cuando cumplas los requisitos, o crea uno nuevo y configura su identidad.",
    "Zoek een ander gilde wanneer mogelijk, of richt een nieuw gilde op en stel het in.",
    "Trova un’altra gilda quando possibile, oppure crea e configura una nuova gilda.",
    "Trouvez une autre guilde si vous êtes éligible, ou créez et configurez une nouvelle guilde."
  ],
  "IDENTITY": [
    "IDENTITÄT",
    "IDENTIDAD",
    "IDENTITEIT",
    "IDENTITÀ",
    "IDENTITÉ"
  ],
  "Guild Appearance": [
    "Gildenaussehen",
    "Aspecto del gremio",
    "Gilde-uiterlijk",
    "Aspetto della gilda",
    "Apparence de guilde"
  ],
  "Manage the Guild tag, banner, border, colors, nameplate and motto with role-based permissions.": [
    "Verwalte Gildenkürzel, Banner, Rahmen, Farben, Namensschild und Motto gemäß deinen Rollenrechten.",
    "Gestiona la etiqueta, el estandarte, el marco, los colores, la placa de nombre y el lema del gremio según los permisos de tu rol.",
    "Beheer gildetag, banier, rand, kleuren, naamplaat en motto volgens je rolrechten.",
    "Gestisci tag, stendardo, bordo, colori, targhetta e motto della gilda in base ai permessi del ruolo.",
    "Gérez le tag, la bannière, la bordure, les couleurs, la plaque et la devise selon les droits de votre rôle."
  ],
  "Find your guild": [
    "Finde deine Gilde",
    "Encuentra tu gremio",
    "Vind je gilde",
    "Trova la tua gilda",
    "Trouvez votre guilde"
  ],
  "A friendly expedition guild focused on steady PvE progress.": [
    "Eine freundliche Expeditionsgilde mit stetigem PvE-Fortschritt.",
    "Un gremio de expediciones amistoso centrado en el progreso JcE constante.",
    "Een vriendelijk expeditiegilde gericht op gestage PvE-voortgang.",
    "Una gilda di spedizioni amichevole dedicata al progresso PvE costante.",
    "Une guilde d’expédition conviviale axée sur une progression JcE régulière."
  ],
  "Join a guild to unlock shared projects, guild PvE, and the AFK reserve bonus.": [
    "Tritt einer Gilde bei, um gemeinsame Projekte, Gilden-PvE und den AFK-Reservebonus freizuschalten.",
    "Únete a un gremio para desbloquear proyectos compartidos, JcE de gremio y la bonificación de reserva AFK.",
    "Word lid van een gilde voor gezamenlijke projecten, gilde-PvE en de AFK-reservebonus.",
    "Unisciti a una gilda per sbloccare progetti condivisi, PvE di gilda e il bonus riserva AFK.",
    "Rejoignez une guilde pour débloquer les projets communs, le JcE de guilde et le bonus de réserve AFK."
  ],
  "Leave guild": [
    "Gilde verlassen",
    "Salir del gremio",
    "Gilde verlaten",
    "Lascia la gilda",
    "Quitter la guilde"
  ],
  "Join The Bloomwardens": [
    "The Bloomwardens beitreten",
    "Unirse a The Bloomwardens",
    "Lid worden van The Bloomwardens",
    "Unisciti a The Bloomwardens",
    "Rejoindre The Bloomwardens"
  ],
  "Weekly PvE project": [
    "Wöchentliches PvE-Projekt",
    "Proyecto JcE semanal",
    "Wekelijks PvE-project",
    "Progetto PvE settimanale",
    "Projet JcE hebdomadaire"
  ],
  "{progress}/1,000 restored · You contributed {contribution}": [
    "{progress}/1.000 wiederhergestellt · Dein Beitrag: {contribution}",
    "{progress}/1.000 restaurado · Tu contribución: {contribution}",
    "{progress}/1.000 hersteld · Jouw bijdrage: {contribution}",
    "{progress}/1.000 ripristinato · Il tuo contributo: {contribution}",
    "{progress}/1 000 restaurés · Votre contribution : {contribution}"
  ],
  "Contribute 100": [
    "100 beitragen",
    "Aportar 100",
    "100 bijdragen",
    "Contribuisci 100",
    "Contribuer 100"
  ],
  "{hp} HP remaining": [
    "{hp} LP verbleibend",
    "Quedan {hp} PV",
    "{hp} HP over",
    "{hp} PV rimanenti",
    "{hp} PV restants"
  ],
  "Attack · 5,000 damage": [
    "Angreifen · 5.000 Schaden",
    "Atacar · 5.000 de daño",
    "Aanvallen · 5.000 schade",
    "Attacca · 5.000 danni",
    "Attaquer · 5 000 dégâts"
  ],
  "Guild membership required": [
    "Gildenmitgliedschaft erforderlich",
    "Se requiere pertenecer a un gremio",
    "Gildelidmaatschap vereist",
    "È richiesta l’appartenenza a una gilda",
    "Appartenance à une guilde requise"
  ],
  "Join a guild from Overview to participate in weekly projects and bosses.": [
    "Tritt über die Übersicht einer Gilde bei, um an Wochenprojekten und Bossen teilzunehmen.",
    "Únete a un gremio desde Resumen para participar en proyectos y jefes semanales.",
    "Word via Overzicht lid van een gilde om mee te doen aan weekprojecten en bazen.",
    "Unisciti a una gilda dalla panoramica per partecipare a progetti e boss settimanali.",
    "Rejoignez une guilde depuis la vue d’ensemble pour participer aux projets et boss hebdomadaires."
  ],
  "Join a guild to view its members.": [
    "Tritt einer Gilde bei, um ihre Mitglieder zu sehen.",
    "Únete a un gremio para ver sus miembros.",
    "Word lid van een gilde om de leden te bekijken.",
    "Unisciti a una gilda per vederne i membri.",
    "Rejoignez une guilde pour voir ses membres."
  ],
  "GUILD HOME": [
    "GILDENSTART",
    "INICIO DEL GREMIO",
    "GILDESTART",
    "HOME GILDA",
    "ACCUEIL DE GUILDE"
  ],
  "Guild Overview": [
    "Gildenübersicht",
    "Resumen del gremio",
    "Gildeoverzicht",
    "Panoramica della gilda",
    "Vue d’ensemble de la guilde"
  ],
  "Keep Guild Activity high through Guild Quests, Muster and shared Projects to maintain cumulative non-combat bonuses.": [
    "Halte die Gildenaktivität durch Aufträge, Antreten und gemeinsame Projekte hoch, um kumulative Boni außerhalb des Kampfes zu erhalten.",
    "Mantén alta la actividad del gremio con misiones de gremio, reuniones y proyectos compartidos para conservar las bonificaciones acumulativas fuera del combate.",
    "Houd gildeactiviteit hoog met missies, appèl en gezamenlijke projecten om cumulatieve bonussen buiten gevechten te behouden.",
    "Mantieni alta l’attività con missioni, adunate e progetti per conservare i bonus cumulativi non di combattimento.",
    "Maintenez l’activité grâce aux quêtes, à l’appel et aux projets pour conserver les bonus cumulés hors combat."
  ],
  "OPEN ›": [
    "ÖFFNEN ›",
    "ABRIR ›",
    "OPENEN ›",
    "APRI ›",
    "OUVRIR ›"
  ],
  "Manage Guild": [
    "Gilde verwalten",
    "Gestionar gremio",
    "Gilde beheren",
    "Gestisci gilda",
    "Gérer la guilde"
  ],
  "Future Content": [
    "Künftige Inhalte",
    "Contenido futuro",
    "Toekomstige inhoud",
    "Contenuti futuri",
    "Contenu à venir"
  ],
  "FUTURE GUILD CONTENT": [
    "KÜNFTIGE GILDENINHALTE",
    "CONTENIDO FUTURO DE GREMIOS",
    "TOEKOMSTIGE GILDE-INHOUD",
    "FUTURI CONTENUTI DI GILDA",
    "CONTENU DE GUILDE À VENIR"
  ],
  "In Development": [
    "In Entwicklung",
    "En desarrollo",
    "In ontwikkeling",
    "In sviluppo",
    "En développement"
  ],
  "These destinations are visible for roadmap clarity only. They do not accept contributions, consume resources or affect rankings yet. Guild Legacy will eventually extend the Guild Hall Trophy Room into a permanent seasonal history.": [
    "Diese Bereiche zeigen nur die Entwicklungsplanung. Sie nehmen noch keine Beiträge an, verbrauchen keine Ressourcen und beeinflussen keine Ranglisten. Das Gildenvermächtnis erweitert später den Trophäenraum um eine dauerhafte Saisonhistorie.",
    "Estas secciones muestran los planes futuros. Aún no aceptan contribuciones, consumen recursos ni afectan las clasificaciones. El legado del gremio ampliará la sala de trofeos con un historial permanente de temporadas.",
    "Deze onderdelen tonen de ontwikkelplannen. Ze accepteren nog geen bijdragen, kosten geen middelen en beïnvloeden geen ranglijsten. Gilde-erfgoed zal de trofeeënkamer uitbreiden met een blijvende seizoensgeschiedenis.",
    "Queste sezioni mostrano i piani futuri. Non accettano ancora contributi, consumano risorse o influenzano classifiche. L’eredità di gilda estenderà la sala dei trofei con una cronologia stagionale permanente.",
    "Ces sections présentent les projets à venir. Elles n’acceptent pas encore de contributions, ne consomment pas de ressources et n’affectent pas les classements. L’héritage de guilde ajoutera un historique permanent des saisons à la salle des trophées."
  ],
  "Open Guild {section}": [
    "Gildenbereich {section} öffnen",
    "Abrir {section} del gremio",
    "Gildeonderdeel {section} openen",
    "Apri {section} della gilda",
    "Ouvrir {section} de la guilde"
  ],
  "{title}, In Development": [
    "{title}, in Entwicklung",
    "{title}, en desarrollo",
    "{title}, in ontwikkeling",
    "{title}, in sviluppo",
    "{title}, en développement"
  ],
  "{count} mentions": [
    "{count} Erwähnungen",
    "{count} menciones",
    "{count} vermeldingen",
    "{count} menzioni",
    "{count} mentions"
  ],
  "{count} updates": [
    "{count} Aktualisierungen",
    "{count} actualizaciones",
    "{count} updates",
    "{count} aggiornamenti",
    "{count} mises à jour"
  ],
  "MUSTER · PROJECTS · PVE": [
    "ANTRETEN · PROJEKTE · PVE",
    "REUNIÓN · PROYECTOS · JCE",
    "APPÈL · PROJECTEN · PVE",
    "ADUNATA · PROGETTI · PVE",
    "APPEL · PROJETS · JCE"
  ],
  "Daily Muster, weekly Projects and Guild boss progress.": [
    "Tägliches Antreten, Wochenprojekte und Gildenboss-Fortschritt.",
    "Reunión diaria, proyectos semanales y progreso del jefe del gremio.",
    "Dagelijks appèl, weekprojecten en gildebaasvoortgang.",
    "Adunata giornaliera, progetti settimanali e progressi del boss di gilda.",
    "Appel quotidien, projets hebdomadaires et progression du boss de guilde."
  ],
  "ROSTER · APPLICATIONS": [
    "MITGLIEDER · BEWERBUNGEN",
    "MIEMBROS · SOLICITUDES",
    "LEDEN · AANVRAGEN",
    "MEMBRI · CANDIDATURE",
    "EFFECTIF · CANDIDATURES"
  ],
  "Members, roles, applications, invitations and leadership safety.": [
    "Mitglieder, Rollen, Bewerbungen, Einladungen und Führungssicherung.",
    "Miembros, roles, solicitudes, invitaciones y protección de la sucesión del liderazgo.",
    "Leden, rollen, aanvragen, uitnodigingen en leiderschapsbescherming.",
    "Membri, ruoli, candidature, inviti e tutela della guida.",
    "Membres, rôles, candidatures, invitations et protection de la direction."
  ],
  "HALL · TROPHIES": [
    "HALLE · TROPHÄEN",
    "SALA · TROFEOS",
    "HAL · TROFEEËN",
    "SALA · TROFEI",
    "HALL · TROPHÉES"
  ],
  "Guild Hall facilities, long-term progression and Trophy Room.": [
    "Gildenhalleneinrichtungen, langfristiger Fortschritt und Trophäenraum.",
    "Instalaciones de la sala del gremio, progreso a largo plazo y sala de trofeos.",
    "Gildehalvoorzieningen, langdurige voortgang en trofeeënkamer.",
    "Strutture della sala di gilda, progressi a lungo termine e sala dei trofei.",
    "Installations du hall de guilde, progression à long terme et salle des trophées."
  ],
  "GUILD CHAT": [
    "GILDENCHAT",
    "CHAT DEL GREMIO",
    "GILDECHAT",
    "CHAT DI GILDA",
    "DISCUSSION DE GUILDE"
  ],
  "Member chat with Guild tags, roles and player profiles.": [
    "Mitgliederchat mit Gildenkürzeln, Rollen und Spielerprofilen.",
    "Chat para miembros con etiquetas de gremio, roles y perfiles de jugadores.",
    "Ledenchat met gildetags, rollen en spelersprofielen.",
    "Chat dei membri con tag di gilda, ruoli e profili.",
    "Discussion des membres avec tags de guilde, rôles et profils."
  ],
  "Guild vs Guild": [
    "Gilde gegen Gilde",
    "Gremio contra gremio",
    "Gilde tegen gilde",
    "Gilda contro gilda",
    "Guilde contre guilde"
  ],
  "Guild Raids": [
    "Gildenraids",
    "Incursiones de gremio",
    "Gilderaids",
    "Incursioni di gilda",
    "Raids de guilde"
  ],
  "Guild Trials": [
    "Gildenprüfungen",
    "Pruebas de gremio",
    "Gildeproeven",
    "Prove di gilda",
    "Épreuves de guilde"
  ],
  "Guild Expeditions": [
    "Gildenexpeditionen",
    "Expediciones de gremio",
    "Gilde-expedities",
    "Spedizioni di gilda",
    "Expéditions de guilde"
  ],
  "Guild Legacy": [
    "Gildenvermächtnis",
    "Legado del gremio",
    "Gilde-erfgoed",
    "Eredità di gilda",
    "Héritage de guilde"
  ],
  "SEASONAL GUILD COMPETITION": [
    "SAISONALER GILDENWETTBEWERB",
    "COMPETICIÓN ESTACIONAL DE GREMIOS",
    "SEIZOENSGILDECOMPETITIE",
    "COMPETIZIONE STAGIONALE DI GILDA",
    "COMPÉTITION SAISONNIÈRE DE GUILDE"
  ],
  "LARGE-SCALE PVE": [
    "GROSS ANGELEGTES PVE",
    "JCE A GRAN ESCALA",
    "GROOTSCHALIGE PVE",
    "PVE SU LARGA SCALA",
    "JCE À GRANDE ÉCHELLE"
  ],
  "ROTATING CHALLENGES": [
    "WECHSELNDE HERAUSFORDERUNGEN",
    "DESAFÍOS ROTATIVOS",
    "WISSELENDE UITDAGINGEN",
    "SFIDE A ROTAZIONE",
    "DÉFIS TOURNANTS"
  ],
  "ASYNC GUILD MISSIONS": [
    "ASYNCHRONE GILDENMISSIONEN",
    "MISIONES ASÍNCRONAS DE GREMIO",
    "ASYNCHRONE GILDEMISSIES",
    "MISSIONI DI GILDA ASINCRONE",
    "MISSIONS ASYNCHRONES DE GUILDE"
  ],
  "SEASONS & HISTORY": [
    "SAISONS & GESCHICHTE",
    "TEMPORADAS E HISTORIA",
    "SEIZOENEN & GESCHIEDENIS",
    "STAGIONI E STORIA",
    "SAISONS ET HISTOIRE"
  ],
  "Asynchronous guild-versus-guild matchups with contribution objectives, fair brackets and no requirement for every member to be online together.": [
    "Asynchrone Gildenduelle mit Beitragszielen und fairen Gruppen. Nicht alle Mitglieder müssen gleichzeitig online sein.",
    "Enfrentamientos asíncronos entre gremios con objetivos de contribución y grupos equilibrados, sin necesidad de que todos los miembros estén conectados a la vez.",
    "Asynchrone gildeduels met bijdragedoelen en eerlijke groepen, zonder dat iedereen tegelijk online hoeft te zijn.",
    "Scontri asincroni tra gilde con obiettivi di contributo e gruppi equi, senza richiedere tutti i membri online insieme.",
    "Affrontements asynchrones entre guildes avec objectifs de contribution et groupes équitables, sans connexion simultanée obligatoire."
  ],
  "Longer guild encounters built around role contribution, shared boss progress and guild-wide completion rewards.": [
    "Längere Gildenbegegnungen mit Rollenbeiträgen, gemeinsamem Bossfortschritt und Abschlussbelohnungen für die ganze Gilde.",
    "Encuentros de gremio más largos basados en las contribuciones de cada rol, el progreso compartido contra el jefe y las recompensas de finalización para todo el gremio.",
    "Langere gildegevechten met rolbijdragen, gezamenlijke baasvoortgang en beloningen voor het hele gilde.",
    "Scontri più lunghi basati sui ruoli, sui progressi condivisi contro i boss e su ricompense per tutta la gilda.",
    "Rencontres prolongées fondées sur les rôles, la progression commune contre les boss et les récompenses pour toute la guilde."
  ],
  "Short rotating guild challenges with authored restrictions, score targets and cooperative mastery goals.": [
    "Kurze wechselnde Gildenherausforderungen mit festen Einschränkungen, Punktezielen und kooperativen Meisterschaftszielen.",
    "Desafíos breves y rotativos de gremio con restricciones predefinidas, objetivos de puntuación y metas de maestría cooperativa.",
    "Korte wisselende gilde-uitdagingen met vaste beperkingen, scoredoelen en gezamenlijke beheersingsdoelen.",
    "Brevi sfide a rotazione con restrizioni, obiettivi di punteggio e maestria cooperativa.",
    "Défis courts tournants avec restrictions définies, scores cibles et objectifs de maîtrise coopérative."
  ],
  "Long-form cooperative missions where members contribute different combat and skilling requirements over time.": [
    "Langfristige kooperative Missionen, bei denen Mitglieder über Zeit verschiedene Kampf- und Fertigkeitsziele erfüllen.",
    "Misiones cooperativas de larga duración en las que los miembros contribuyen a distintos objetivos de combate y habilidades a lo largo del tiempo.",
    "Langdurige gezamenlijke missies waarin leden door de tijd verschillende gevechts- en vaardigheidsdoelen vervullen.",
    "Missioni cooperative lunghe in cui i membri soddisfano nel tempo diversi requisiti di combattimento e abilità.",
    "Missions coopératives longues où les membres remplissent divers objectifs de combat et de compétences au fil du temps."
  ],
  "A permanent guild record of past seasons, raid clears, Guild vs Guild results, major Projects, trophies and notable guild milestones.": [
    "Ein dauerhaftes Gildenarchiv vergangener Saisons, Raidabschlüsse, Gildenduelle, großer Projekte, Trophäen und wichtiger Meilensteine.",
    "Registro permanente del gremio con temporadas anteriores, incursiones completadas, resultados de enfrentamientos entre gremios, grandes proyectos, trofeos e hitos destacados.",
    "Een blijvend gildearchief van seizoenen, raids, gildeduels, grote projecten, trofeeën en belangrijke mijlpalen.",
    "Un registro permanente di stagioni, incursioni, scontri tra gilde, grandi progetti, trofei e traguardi.",
    "Un registre permanent des saisons, raids terminés, résultats entre guildes, grands projets, trophées et étapes marquantes."
  ],
  "Social help": [
    "Soziale Hilfe",
    "Ayuda social",
    "Sociale hulp",
    "Aiuto sociale",
    "Aide sociale"
  ],
  "SOCIAL UNAVAILABLE": [
    "SOZIALES NICHT VERFÜGBAR",
    "SOCIAL NO DISPONIBLE",
    "SOCIAAL NIET BESCHIKBAAR",
    "SOCIAL NON DISPONIBILE",
    "SOCIAL INDISPONIBLE"
  ],
  "Account settings": [
    "Kontoeinstellungen",
    "Ajustes de cuenta",
    "Accountinstellingen",
    "Impostazioni account",
    "Paramètres du compte"
  ],
  "ROLE": [
    "ROLLE",
    "ROL",
    "ROL",
    "RUOLO",
    "RÔLE"
  ],
  "FOCUS": [
    "SCHWERPUNKT",
    "ENFOQUE",
    "FOCUS",
    "OBIETTIVO",
    "ORIENTATION"
  ],
  "Current · {objective}": [
    "Aktuell · {objective}",
    "Actual · {objective}",
    "Huidig · {objective}",
    "Attuale · {objective}",
    "Actuel · {objective}"
  ],
  "Join Party": [
    "Gruppe beitreten",
    "Unirse al grupo",
    "Groep betreden",
    "Unisciti al gruppo",
    "Rejoindre le groupe"
  ],
  "Join / apply to Guild": [
    "Gilde beitreten / bewerben",
    "Unirse / solicitar al gremio",
    "Gilde betreden / aanmelden",
    "Unisciti / candidati alla gilda",
    "Rejoindre / postuler à la guilde"
  ],
  "Player Profile": [
    "Spielerprofil",
    "Perfil del jugador",
    "Spelersprofiel",
    "Profilo giocatore",
    "Profil du joueur"
  ],
  "Close details": [
    "Details schließen",
    "Cerrar detalles",
    "Details sluiten",
    "Chiudi dettagli",
    "Fermer les détails"
  ],
  "Party invites": [
    "Gruppeneinladungen",
    "Invitaciones de grupo",
    "Groepsuitnodigingen",
    "Inviti al gruppo",
    "Invitations de groupe"
  ],
  "{count} pending": [
    "{count} ausstehend",
    "{count} pendientes",
    "{count} in afwachting",
    "{count} in attesa",
    "{count} en attente"
  ],
  "PARTY INVITE": [
    "GRUPPENEINLADUNG",
    "INVITACIÓN DE GRUPO",
    "GROEPSUITNODIGING",
    "INVITO AL GRUPPO",
    "INVITATION DE GROUPE"
  ],
  "Outgoing Party invites": [
    "Gesendete Gruppeneinladungen",
    "Invitaciones de grupo enviadas",
    "Verstuurde groepsuitnodigingen",
    "Inviti al gruppo inviati",
    "Invitations de groupe envoyées"
  ],
  "INVITE SENT": [
    "EINLADUNG GESENDET",
    "INVITACIÓN ENVIADA",
    "UITNODIGING VERSTUURD",
    "INVITO INVIATO",
    "INVITATION ENVOYÉE"
  ],
  "Waiting for this player to respond.": [
    "Warte auf die Antwort dieses Spielers.",
    "Esperando la respuesta de este jugador.",
    "Wachten op antwoord van deze speler.",
    "In attesa della risposta del giocatore.",
    "En attente de la réponse du joueur."
  ],
  "Cancel invite": [
    "Einladung zurückziehen",
    "Cancelar invitación",
    "Uitnodiging annuleren",
    "Annulla invito",
    "Annuler l’invitation"
  ],
  "Open Guild directory and management": [
    "Gildenverzeichnis und Verwaltung öffnen",
    "Abrir directorio y gestión de gremios",
    "Gildeoverzicht en beheer openen",
    "Apri elenco e gestione delle gilde",
    "Ouvrir l’annuaire et la gestion des guildes"
  ],
  "Post Guild recruiting advert": [
    "Gildenanzeige veröffentlichen",
    "Publicar anuncio de gremio",
    "Gildewervingsbericht plaatsen",
    "Pubblica annuncio di gilda",
    "Publier une annonce de guilde"
  ],
  "Join a Party to use Party Chat. World and Guild chat remain available in the chat overlay.": [
    "Tritt einer Gruppe für den Gruppenchat bei. Welt- und Gildenchat bleiben im Chatfenster verfügbar.",
    "Únete a un grupo para usar su chat. Los chats del mundo y del gremio siguen disponibles en el panel de chat.",
    "Word lid van een groep voor groepschat. Wereld- en gildechat blijven beschikbaar in het chatvenster.",
    "Unisciti a un gruppo per usarne la chat. Le chat mondiale e di gilda restano disponibili nel pannello chat.",
    "Rejoignez un groupe pour discuter. Les discussions du monde et de guilde restent disponibles dans le panneau."
  ],
  "Ranked Party events": [
    "Gewertete Gruppenevents",
    "Eventos de grupo clasificatorios",
    "Groepsevenementen met ranglijst",
    "Eventi di gruppo classificati",
    "Événements de groupe classés"
  ],
  "Normalized points, then completion time. Ties use a stable Party ID order.": [
    "Normalisierte Punkte, dann Abschlusszeit. Bei Gleichstand zählt eine feste Reihenfolge der Gruppen-IDs.",
    "Se ordena por puntos normalizados y después por tiempo de finalización. Los empates se resuelven mediante un orden fijo de identificadores de grupo.",
    "Genormaliseerde punten, daarna voltooiingstijd. Gelijke standen gebruiken een vaste volgorde van groeps-ID’s.",
    "Punti normalizzati, poi tempo di completamento. I pareggi seguono un ordine stabile degli ID di gruppo.",
    "Points normalisés, puis temps d’achèvement. Les égalités suivent un ordre stable des identifiants de groupe."
  ],
  "{count} pts": [
    "{count} Pkt.",
    "{count} pts",
    "{count} ptn",
    "{count} pt",
    "{count} pts"
  ],
  "No ranked contributions yet.": [
    "Noch keine gewerteten Beiträge.",
    "Aún no hay contribuciones clasificadas.",
    "Nog geen bijdragen met ranglijst.",
    "Ancora nessun contributo classificato.",
    "Aucune contribution classée pour le moment."
  ],
  "Your adverts": [
    "Deine Anzeigen",
    "Tus anuncios",
    "Je advertenties",
    "I tuoi annunci",
    "Vos annonces"
  ],
  "{count} active / saved": [
    "{count} aktiv / gespeichert",
    "{count} activos / guardados",
    "{count} actief / opgeslagen",
    "{count} attivi / salvati",
    "{count} actives / enregistrées"
  ],
  "Close advert": [
    "Anzeige schließen",
    "Cerrar anuncio",
    "Advertentie sluiten",
    "Chiudi annuncio",
    "Fermer l’annonce"
  ],
  "CLOSED": [
    "GESCHLOSSEN",
    "CERRADO",
    "GESLOTEN",
    "CHIUSO",
    "FERMÉ"
  ],
  "No adverts published yet.": [
    "Noch keine Anzeigen veröffentlicht.",
    "Aún no se han publicado anuncios.",
    "Nog geen advertenties geplaatst.",
    "Nessun annuncio pubblicato.",
    "Aucune annonce publiée."
  ],
  "Working…": [
    "Wird bearbeitet…",
    "Procesando…",
    "Bezig…",
    "Elaborazione…",
    "Traitement…"
  ],
  "Loading account…": [
    "Konto wird geladen…",
    "Cargando cuenta…",
    "Account laden…",
    "Caricamento account…",
    "Chargement du compte…"
  ],
  "Sign in and sync a character to use Parties and Recruitment.": [
    "Melde dich an und synchronisiere einen Charakter, um Gruppen und Rekrutierung zu nutzen.",
    "Inicia sesión y sincroniza un personaje para acceder a los grupos y al reclutamiento.",
    "Meld je aan en synchroniseer een personage voor groepen en werving.",
    "Accedi e sincronizza un personaggio per usare gruppi e reclutamento.",
    "Connectez-vous et synchronisez un personnage pour utiliser les groupes et le recrutement."
  ],
  "Social service unavailable.": [
    "Sozialer Dienst nicht verfügbar.",
    "Servicio social no disponible.",
    "Sociale dienst niet beschikbaar.",
    "Servizio sociale non disponibile.",
    "Service social indisponible."
  ],
  "Live event unavailable.": [
    "Live-Event nicht verfügbar.",
    "Evento en vivo no disponible.",
    "Live-evenement niet beschikbaar.",
    "Evento live non disponibile.",
    "Événement en direct indisponible."
  ],
  "Sync your character in Account settings first.": [
    "Synchronisiere zuerst deinen Charakter in den Kontoeinstellungen.",
    "Sincroniza primero tu personaje en los ajustes de cuenta.",
    "Synchroniseer eerst je personage in Accountinstellingen.",
    "Sincronizza prima il personaggio nelle impostazioni account.",
    "Synchronisez d’abord votre personnage dans les paramètres du compte."
  ],
  "Leave your current Party before accepting another invitation.": [
    "Verlasse deine aktuelle Gruppe, bevor du eine andere Einladung annimmst.",
    "Sal de tu grupo actual antes de aceptar otra invitación.",
    "Verlaat je huidige groep voordat je een andere uitnodiging accepteert.",
    "Lascia il gruppo attuale prima di accettare un altro invito.",
    "Quittez votre groupe actuel avant d’accepter une autre invitation."
  ],
  "This Party is currently full.": [
    "Diese Gruppe ist derzeit voll.",
    "Este grupo está lleno.",
    "Deze groep is momenteel vol.",
    "Questo gruppo è al completo.",
    "Ce groupe est actuellement complet."
  ],
  "{focus} Party · {members}/4 members · {open} open": [
    "Gruppe {focus} · {members}/4 Mitglieder · {open} frei",
    "Grupo de {focus} · {members}/4 miembros · {open} plazas libres",
    "Groep {focus} · {members}/4 leden · {open} vrij",
    "Gruppo {focus} · {members}/4 membri · {open} liberi",
    "Groupe {focus} · {members}/4 membres · {open} libres"
  ],
  "Leave Party and hand over leadership?": [
    "Gruppe verlassen und Führung übergeben?",
    "¿Salir del grupo y ceder el liderazgo?",
    "Groep verlaten en leiderschap overdragen?",
    "Lasciare il gruppo e trasferire la guida?",
    "Quitter le groupe et transmettre la direction ?"
  ],
  "Leave and disband Party?": [
    "Gruppe verlassen und auflösen?",
    "¿Salir y disolver el grupo?",
    "Groep verlaten en opheffen?",
    "Lasciare e sciogliere il gruppo?",
    "Quitter et dissoudre le groupe ?"
  ],
  "Leave Party?": [
    "Gruppe verlassen?",
    "¿Salir del grupo?",
    "Groep verlaten?",
    "Lasciare il gruppo?",
    "Quitter le groupe ?"
  ],
  "Leadership will pass to {name}, the oldest remaining Party member.": [
    "Die Führung geht an {name}, das am längsten verbleibende Gruppenmitglied.",
    "El liderazgo pasará a {name}, el miembro que lleva más tiempo en el grupo entre quienes permanecen.",
    "Het leiderschap gaat naar {name}, het langst aanwezige resterende groepslid.",
    "La guida passerà a {name}, il membro rimasto da più tempo.",
    "La direction sera transmise à {name}, le membre restant le plus ancien."
  ],
  "You are the only Party member, so leaving will disband it.": [
    "Du bist das einzige Mitglied. Beim Verlassen wird die Gruppe aufgelöst.",
    "Eres el único miembro. Si sales, el grupo se disolverá.",
    "Je bent het enige groepslid, dus bij vertrek wordt de groep opgeheven.",
    "Sei l’unico membro: uscendo scioglierai il gruppo.",
    "Vous êtes le seul membre : quitter dissoudra le groupe."
  ],
  "You will leave this persistent Party.": [
    "Du verlässt diese dauerhafte Gruppe.",
    "Abandonarás este grupo permanente.",
    "Je verlaat deze blijvende groep.",
    "Lascerai questo gruppo persistente.",
    "Vous quitterez ce groupe persistant."
  ],
  "Disband Party?": [
    "Gruppe auflösen?",
    "¿Disolver el grupo?",
    "Groep opheffen?",
    "Sciogliere il gruppo?",
    "Dissoudre le groupe ?"
  ],
  "This removes every member and cancels all pending Party invitations.": [
    "Alle Mitglieder werden entfernt und ausstehende Gruppeneinladungen zurückgezogen.",
    "Se expulsará a todos los miembros y se cancelarán todas las invitaciones pendientes al grupo.",
    "Alle leden worden verwijderd en alle openstaande uitnodigingen geannuleerd.",
    "Tutti i membri saranno rimossi e gli inviti in attesa annullati.",
    "Tous les membres seront retirés et les invitations en attente annulées."
  ],
  "Disband": [
    "Auflösen",
    "Disolver",
    "Opheffen",
    "Sciogli",
    "Dissoudre"
  ],
  "Transfer Party leadership?": [
    "Gruppenführung übertragen?",
    "¿Transferir liderazgo del grupo?",
    "Groepsleiderschap overdragen?",
    "Trasferire la guida del gruppo?",
    "Transférer la direction du groupe ?"
  ],
  "{name} will become Party leader.": [
    "{name} wird Gruppenanführer.",
    "{name} será líder del grupo.",
    "{name} wordt groepsleider.",
    "{name} diventerà capogruppo.",
    "{name} deviendra chef de groupe."
  ],
  "Transfer": [
    "Übertragen",
    "Transferir",
    "Overdragen",
    "Trasferisci",
    "Transférer"
  ],
  "Remove {name}?": [
    "{name} entfernen?",
    "¿Eliminar a {name}?",
    "{name} verwijderen?",
    "Rimuovere {name}?",
    "Retirer {name} ?"
  ],
  "They will leave the Party immediately.": [
    "Die Person verlässt die Gruppe sofort.",
    "Saldrá del grupo inmediatamente.",
    "Deze speler verlaat de groep meteen.",
    "Lascerà il gruppo immediatamente.",
    "Ce joueur quittera immédiatement le groupe."
  ],
  "damage": [
    "Schaden",
    "daño",
    "schade",
    "danni",
    "dégâts"
  ],
  "tank": [
    "Tank",
    "tanque",
    "tank",
    "tank",
    "tank"
  ],
  "support": [
    "Unterstützung",
    "apoyo",
    "ondersteuning",
    "supporto",
    "soutien"
  ],
  "combat": [
    "Kampf",
    "combate",
    "gevecht",
    "combattimento",
    "combat"
  ],
  "skilling": [
    "Fertigkeiten",
    "habilidades",
    "vaardigheden",
    "abilità",
    "compétences"
  ],
  "mixed": [
    "Gemischt",
    "mixto",
    "gemengd",
    "misto",
    "mixte"
  ],
  "LFG": [
    "GRUPPENSUCHE",
    "BUSCA GRUPO",
    "ZOEKT GROEP",
    "CERCA GRUPPO",
    "CHERCHE GROUPE"
  ],
  "LFM": [
    "MITGLIEDERSUCHE",
    "BUSCA MIEMBROS",
    "ZOEKT LEDEN",
    "CERCA MEMBRI",
    "CHERCHE MEMBRES"
  ],
  "GUILD SEEKER": [
    "GILDENSUCHENDER",
    "BUSCA GREMIO",
    "ZOEKT GILDE",
    "CERCA GILDA",
    "CHERCHE GUILDE"
  ],
  "GUILD RECRUITING": [
    "GILDE REKRUTIERT",
    "GREMIO RECLUTANDO",
    "GILDE WERFT",
    "GILDA RECLUTA",
    "GUILDE RECRUTE"
  ],
  "Expired": [
    "Abgelaufen",
    "Caducado",
    "Verlopen",
    "Scaduto",
    "Expiré"
  ],
  "{count}h left": [
    "Noch {count} Std.",
    "Quedan {count} h",
    "Nog {count} u",
    "{count} h rimaste",
    "{count} h restantes"
  ],
  "{count}d left": [
    "Noch {count} Tage",
    "Quedan {count} d",
    "Nog {count} d",
    "{count} g rimasti",
    "{count} j restants"
  ],
  "Combat {level}+": [
    "Kampf {level}+",
    "Combate {level}+",
    "Gevecht {level}+",
    "Combattimento {level}+",
    "Combat {level}+"
  ],
  "Total {level}+": [
    "Gesamt {level}+",
    "Total {level}+",
    "Totaal {level}+",
    "Totale {level}+",
    "Total {level}+"
  ],
  "Casual": [
    "Entspannt",
    "Casual",
    "Ontspannen",
    "Informale",
    "Détente"
  ],
  "Active": [
    "Aktiv",
    "Activo",
    "Actief",
    "Attivo",
    "Actif"
  ],
  "Hardcore": [
    "Intensiv",
    "Intensivo",
    "Intensief",
    "Intensivo",
    "Intensif"
  ],
  "Leaderboards": ["Bestenlisten","Clasificaciones","Ranglijsten","Classifiche","Classements"],
  "LEADERBOARDS": [
    "BESTENLISTEN",
    "CLASIFICACIONES",
    "RANGLIJSTEN",
    "CLASSIFICHE",
    "CLASSEMENTS"
  ],
  "VELDRYN Leaderboards": [
    "VELDRYN-Bestenlisten",
    "Clasificaciones de VELDRYN",
    "VELDRYN-ranglijsten",
    "Classifiche VELDRYN",
    "Classements VELDRYN"
  ],
  "Prestige, not power": [
    "Prestige, keine Macht",
    "Prestigio, no poder",
    "Prestige, geen macht",
    "Prestigio, non potere",
    "Du prestige, pas de puissance"
  ],
  "Leaderboards are read-only, server-calculated, and provide no exclusive combat power. Account boards respect Public Profile visibility and block relationships.": [
    "Bestenlisten sind schreibgeschützt, vom Server berechnet und verleihen keine exklusive Kampfkraft. Kontobestenlisten beachten die Sichtbarkeit öffentlicher Profile und Blockierungen.",
    "Las clasificaciones son de solo lectura, calculadas por el servidor y no otorgan poder de combate exclusivo. Respetan la visibilidad del perfil público y los bloqueos.",
    "Ranglijsten zijn alleen-lezen, door de server berekend en geven geen exclusieve gevechtskracht. Accountranglijsten respecteren openbare profielzichtbaarheid en blokkeringen.",
    "Le classifiche sono in sola lettura, calcolate dal server e non danno potere di combattimento esclusivo. Rispettano la visibilità del profilo pubblico e i blocchi.",
    "Les classements sont en lecture seule, calculés par le serveur et ne confèrent aucune puissance exclusive. Ils respectent la visibilité du profil public et les blocages."
  ],
  "Public Profile": [
    "Öffentliches Profil",
    "Perfil público",
    "Openbaar profiel",
    "Profilo pubblico",
    "Profil public"
  ],
  "SCOPE": [
    "BEREICH",
    "ÁMBITO",
    "BEREIK",
    "AMBITO",
    "PORTÉE"
  ],
  "BOARD": [
    "RANGLISTE",
    "TABLA",
    "BORD",
    "CLASSIFICA",
    "TABLEAU"
  ],
  "Loading leaderboards": [
    "Bestenlisten werden geladen",
    "Cargando clasificaciones",
    "Ranglijsten laden",
    "Caricamento classifiche",
    "Chargement des classements"
  ],
  "Fetching the latest server-calculated board.": [
    "Neueste serverberechnete Rangliste wird geladen.",
    "Obteniendo la clasificación más reciente del servidor.",
    "Nieuwste door de server berekende ranglijst ophalen.",
    "Recupero dell’ultima classifica calcolata dal server.",
    "Récupération du dernier classement calculé par le serveur."
  ],
  "YOUR STANDING": [
    "DEIN RANG",
    "TU POSICIÓN",
    "JOUW POSITIE",
    "LA TUA POSIZIONE",
    "VOTRE POSITION"
  ],
  "No ranked entries yet": [
    "Noch keine Ranglisteneinträge",
    "Aún no hay entradas clasificadas",
    "Nog geen ranglijstvermeldingen",
    "Ancora nessuna voce classificata",
    "Aucune entrée classée"
  ],
  "This board will populate when eligible public results are available.": [
    "Diese Rangliste füllt sich, sobald berechtigte öffentliche Ergebnisse vorliegen.",
    "Esta tabla se llenará cuando haya resultados públicos válidos.",
    "Dit bord vult zich zodra geldige openbare resultaten beschikbaar zijn.",
    "Questa classifica si popolerà quando saranno disponibili risultati pubblici idonei.",
    "Ce tableau se remplira lorsque des résultats publics éligibles seront disponibles."
  ],
  "Leaderboards require the authenticated online server.": [
    "Bestenlisten benötigen den authentifizierten Onlineserver.",
    "Las clasificaciones requieren el servidor en línea autenticado.",
    "Ranglijsten vereisen de geauthenticeerde online server.",
    "Le classifiche richiedono il server online autenticato.",
    "Les classements nécessitent le serveur en ligne authentifié."
  ],
  "Could not load Leaderboards.": [
    "Bestenlisten konnten nicht geladen werden.",
    "No se pudieron cargar las clasificaciones.",
    "Ranglijsten konden niet worden geladen.",
    "Impossibile caricare le classifiche.",
    "Impossible de charger les classements."
  ],
  "YOU": [
    "DU",
    "TÚ",
    "JIJ",
    "TU",
    "VOUS"
  ],
  "GUILD": [
    "GILDE",
    "GREMIO",
    "GILDE",
    "GILDA",
    "GUILDE"
  ],
  "PLAYER": [
    "SPIELER",
    "JUGADOR",
    "SPELER",
    "GIOCATORE",
    "JOUEUR"
  ],
  "Account": [
    "Konto",
    "Cuenta",
    "Account",
    "Account",
    "Compte"
  ],
  "Professions": [
    "Berufe",
    "Profesiones",
    "Beroepen",
    "Professioni",
    "Métiers"
  ],
  "Competitive": [
    "Wettkampf",
    "Competitivo",
    "Competitief",
    "Competitivo",
    "Compétitif"
  ],
  "Dungeons": [
    "Dungeons",
    "Mazmorras",
    "Kerkers",
    "Dungeon",
    "Donjons"
  ],
  "Guilds": [
    "Gilden",
    "Gremios",
    "Gilden",
    "Gilde",
    "Guildes"
  ],
  "Profession Total": [
    "Berufssumme",
    "Total de profesiones",
    "Beroepentotaal",
    "Totale professioni",
    "Total des métiers"
  ],
  "Achievement Score": [
    "Erfolgspunkte",
    "Puntuación de logros",
    "Prestatiescore",
    "Punteggio imprese",
    "Score de succès"
  ],
  "Mining": [
    "Bergbau",
    "Minería",
    "Mijnbouw",
    "Estrazione",
    "Minage"
  ],
  "Woodcutting": [
    "Holzfällen",
    "Tala",
    "Houthakken",
    "Taglio legna",
    "Bûcheronnage"
  ],
  "Fishing": [
    "Angeln",
    "Pesca",
    "Vissen",
    "Pesca",
    "Pêche"
  ],
  "Smithing": [
    "Schmieden",
    "Herrería",
    "Smeden",
    "Forgiatura",
    "Forge"
  ],
  "Cooking": [
    "Kochen",
    "Cocina",
    "Koken",
    "Cucina",
    "Cuisine"
  ],
  "Herbalism": [
    "Kräuterkunde",
    "Herboristería",
    "Kruidenkunde",
    "Erboristeria",
    "Herboristerie"
  ],
  "Alchemy": [
    "Alchemie",
    "Alquimia",
    "Alchemie",
    "Alchimia",
    "Alchimie"
  ],
  "Hunting": [
    "Jagd",
    "Caza",
    "Jagen",
    "Caccia",
    "Chasse"
  ],
  "Exploration": [
    "Erkundung",
    "Exploración",
    "Verkenning",
    "Esplorazione",
    "Exploration"
  ],
  "Tailoring": [
    "Schneiderei",
    "Sastrería",
    "Kleermaken",
    "Sartoria",
    "Couture"
  ],
  "Enchanting": [
    "Verzaubern",
    "Encantamiento",
    "Betovering",
    "Incantamento",
    "Enchantement"
  ],
  "Faith": [
    "Glaube",
    "Fe",
    "Geloof",
    "Fede",
    "Foi"
  ],
  "Arena Rating": [
    "Arenawertung",
    "Puntuación de arena",
    "Arenascore",
    "Valutazione arena",
    "Cote d’arène"
  ],
  "Arena Wins": [
    "Arenasiege",
    "Victorias de arena",
    "Arenaoverwinningen",
    "Vittorie in arena",
    "Victoires en arène"
  ],
  "Fastest Clear": ["Schnellster Abschluss","Finalización más rápida","Snelste voltooiing","Completamento più veloce","Achèvement le plus rapide"],
  "Most Clears": ["Meiste Abschlüsse","Más completadas","Meeste voltooiingen","Più completamenti","Plus de donjons terminés"],
  "Furthest Clear": ["Höchste Stufe","Nivel más alto superado","Hoogste voltooide niveau","Grado più alto completato","Palier le plus avancé"],
  "Quickest completed run of one dungeon at one tier. Choose the dungeon and tier above.": ["Schnellster abgeschlossener Lauf eines Dungeons auf einer Stufe. Dungeon und Stufe oben wählen.","La partida completada más rápida de una mazmorra en una dificultad. Elige la mazmorra y la dificultad arriba.","De snelst voltooide tocht van één kerker op één niveau. Kies hierboven kerker en niveau.","Il completamento più veloce di un dungeon a un grado. Scegli dungeon e grado qui sopra.","Le parcours terminé le plus rapide d'un donjon à un palier. Choisissez le donjon et le palier ci-dessus."],
  "TIER": ["STUFE","DIFICULTAD","NIVEAU","GRADO","PALIER"],
  "Open Dungeons once to choose a dungeon and tier here.": ["Öffne einmal die Dungeons, um hier Dungeon und Stufe zu wählen.","Abre Mazmorras una vez para elegir aquí la mazmorra y la dificultad.","Open Kerkers één keer om hier kerker en niveau te kiezen.","Apri i Dungeon una volta per scegliere qui dungeon e grado.","Ouvrez les Donjons une fois pour choisir ici le donjon et le palier."],
  "{amount} faster passes {count} players": ["{amount} schneller überholt {count} Spieler","{amount} más rápido adelanta a {count} jugadores","{amount} sneller passeert {count} spelers","{amount} più veloce supera {count} giocatori","{amount} de moins dépasse {count} joueurs"],
  "Reach Level 15 to appear on the Leaderboards.": ["Erreiche Stufe 15, um in den Bestenlisten zu erscheinen.","Alcanza el nivel 15 para aparecer en las clasificaciones.","Bereik niveau 15 om in de ranglijsten te verschijnen.","Raggiungi il livello 15 per comparire nelle classifiche.","Atteignez le niveau 15 pour figurer dans les classements."],
  "This account is not visible on the public ranking.": ["Dieses Konto ist in der öffentlichen Rangliste nicht sichtbar.","Esta cuenta no es visible en la clasificación pública.","Dit account is niet zichtbaar in de openbare ranglijst.","Questo account non è visibile nella classifica pubblica.","Ce compte n'apparaît pas dans le classement public."],
  "Dungeon Tier": [
    "Dungeonstufe",
    "Dificultad de mazmorra",
    "Kerkerniveau",
    "Grado dungeon",
    "Palier de donjon"
  ],
  "Dungeon Clears": [
    "Dungeonabschlüsse",
    "Mazmorras completadas",
    "Voltooide kerkers",
    "Dungeon completati",
    "Donjons terminés"
  ],
  "Guild Prestige": [
    "Gildenprestige",
    "Prestigio del gremio",
    "Gildeprestige",
    "Prestigio di gilda",
    "Prestige de guilde"
  ],
  "Combined server-tracked profession levels across all account characters.": [
    "Kombinierte, servererfasste Berufsstufen aller Charaktere des Kontos.",
    "Niveles de profesión sumados de todos los personajes de la cuenta, registrados por el servidor.",
    "Gecombineerde beroepsniveaus van alle accountpersonages, bijgehouden door de server.",
    "Livelli di professione combinati di tutti i personaggi dell’account, registrati dal server.",
    "Niveaux de métiers cumulés de tous les personnages du compte, suivis par le serveur."
  ],
  "Prestige points from claimed account achievements.": [
    "Prestigepunkte aus abgeholten Kontoerfolgen.",
    "Puntos de prestigio de los logros de cuenta que has reclamado.",
    "Prestigepunten van opgehaalde accountprestaties.",
    "Punti prestigio dalle imprese dell’account riscosse.",
    "Points de prestige des succès de compte réclamés."
  ],
  "Highest {profession} level on one account character.": [
    "Höchste Stufe in {profession} eines Kontocharakters.",
    "Mayor nivel de {profession} en un personaje de la cuenta.",
    "Hoogste niveau in {profession} op één accountpersonage.",
    "Livello massimo in {profession} su un personaggio dell’account.",
    "Niveau maximal en {profession} sur un personnage du compte."
  ],
  "Current Arena-season rating.": [
    "Wertung der aktuellen Arenasaison.",
    "Puntuación de la temporada de arena actual.",
    "Score van het huidige arenaseizoen.",
    "Valutazione della stagione arena attuale.",
    "Cote de la saison d’arène actuelle."
  ],
  "Current Arena-season wins.": [
    "Siege der aktuellen Arenasaison.",
    "Victorias de la temporada de arena actual.",
    "Overwinningen in het huidige arenaseizoen.",
    "Vittorie della stagione arena attuale.",
    "Victoires de la saison d’arène actuelle."
  ],
  "Highest cleared co-op tier, then clears at that tier.": [
    "Höchste abgeschlossene Koop-Stufe, dann Abschlüsse dieser Stufe.",
    "Mayor nivel cooperativo completado, luego victorias en ese nivel.",
    "Hoogste voltooide coöpniveau, daarna voltooiingen op dat niveau.",
    "Grado cooperativo massimo completato, poi completamenti a quel grado.",
    "Palier coopératif maximal terminé, puis réussites à ce palier."
  ],
  "Lifetime participant clear entitlements from co-op Dungeons.": [
    "Bisherige Abschlussberechtigungen als Teilnehmer an Koop-Dungeons.",
    "Derechos de finalización acumulados como participante en mazmorras cooperativas.",
    "Alle voltooide coöpkerkers waarvoor deelname is erkend.",
    "Diritti di completamento totali come partecipante ai dungeon cooperativi.",
    "Total des droits de réussite comme participant aux donjons coopératifs."
  ],
  "Total Character Level": [
    "Gesamte Charakterstufe",
    "Nivel de personaje total",
    "Totaal personageniveau",
    "Livello personaggi totale",
    "Niveau de personnage total"
  ],
  "Highest Character Level": [
    "Höchste Charakterstufe",
    "Nivel de personaje más alto",
    "Hoogste personageniveau",
    "Livello personaggio più alto",
    "Niveau de personnage le plus élevé"
  ],
  "Monsters Defeated": [
    "Besiegte Monster",
    "Monstruos derrotados",
    "Verslagen monsters",
    "Mostri sconfitti",
    "Monstres vaincus"
  ],
  "Bosses Defeated": [
    "Besiegte Bosse",
    "Jefes derrotados",
    "Verslagen bazen",
    "Boss sconfitti",
    "Boss vaincus"
  ],
  "Combined levels of every character on the account, then combined XP.": [
    "Kombinierte Stufen aller Charaktere des Kontos, dann die gesamte EP.",
    "Niveles sumados de todos los personajes de la cuenta y después la EXP total.",
    "Gecombineerde niveaus van alle accountpersonages, daarna de totale XP.",
    "Livelli combinati di tutti i personaggi dell’account, poi i PE totali.",
    "Niveaux cumulés de tous les personnages du compte, puis l’EXP totale."
  ],
  "Highest level reached by one account character, then that character’s XP.": [
    "Höchste Stufe eines einzelnen Kontocharakters, dann dessen EP.",
    "Mayor nivel alcanzado por un personaje de la cuenta y después su EXP.",
    "Hoogste niveau van één accountpersonage, daarna de XP van dat personage.",
    "Livello più alto raggiunto da un personaggio dell’account, poi i suoi PE.",
    "Niveau le plus élevé atteint par un personnage du compte, puis son EXP."
  ],
  "Gold carried by every account character plus the shared Bank.": [
    "Gold aller Kontocharaktere samt gemeinsamer Bank.",
    "Oro de todos los personajes de la cuenta más el banco compartido.",
    "Goud van alle accountpersonages plus de gedeelde bank.",
    "Oro di tutti i personaggi dell’account più la banca condivisa.",
    "Or de tous les personnages du compte, plus la banque commune."
  ],
  "Lifetime enemies defeated across the account.": [
    "Insgesamt besiegte Gegner des gesamten Kontos.",
    "Enemigos derrotados en total por la cuenta.",
    "Totaal aantal verslagen vijanden van het account.",
    "Nemici sconfitti in totale dall’account.",
    "Ennemis vaincus au total sur le compte."
  ],
  "Distinct bosses defeated by account characters.": [
    "Verschiedene Bosse, die Kontocharaktere besiegt haben.",
    "Jefes distintos derrotados por los personajes de la cuenta.",
    "Verschillende bazen verslagen door accountpersonages.",
    "Boss diversi sconfitti dai personaggi dell’account.",
    "Boss distincts vaincus par les personnages du compte."
  ],
  "{value} gold": [
    "{value} Gold",
    "{value} de oro",
    "{value} goud",
    "{value} oro",
    "{value} or"
  ],
  "{value} kills": [
    "{value} besiegt",
    "{value} derrotados",
    "{value} verslagen",
    "{value} sconfitti",
    "{value} vaincus"
  ],
  "{value} bosses": [
    "{value} Bosse",
    "{value} jefes",
    "{value} bazen",
    "{value} boss",
    "{value} boss"
  ],
  "Event Points": [
    "Eventpunkte",
    "Puntos de evento",
    "Eventpunten",
    "Punti evento",
    "Points d’événement"
  ],
  "Events Joined": [
    "Teilgenommene Events",
    "Eventos participados",
    "Deelgenomen events",
    "Eventi partecipati",
    "Événements rejoints"
  ],
  "World Boss Impact": [
    "Weltboss-Wirkung",
    "Impacto en jefes mundiales",
    "Wereldbaas-impact",
    "Impatto sui boss mondiali",
    "Impact sur les boss mondiaux"
  ],
  "World Boss Takedowns": [
    "Weltboss-Siege",
    "Jefes mundiales abatidos",
    "Verslagen wereldbazen",
    "Boss mondiali abbattuti",
    "Boss mondiaux abattus"
  ],
  "Personal points earned across finished Party Events.": [
    "Persönliche Punkte aus abgeschlossenen Gruppenevents.",
    "Puntos personales obtenidos en eventos de grupo finalizados.",
    "Persoonlijke punten uit afgeronde groepsevents.",
    "Punti personali ottenuti negli eventi di gruppo conclusi.",
    "Points personnels obtenus lors d’événements de groupe terminés."
  ],
  "Finished Party Events with a personal contribution.": [
    "Abgeschlossene Gruppenevents mit eigenem Beitrag.",
    "Eventos de grupo finalizados con una contribución personal.",
    "Afgeronde groepsevents met een eigen bijdrage.",
    "Eventi di gruppo conclusi con un contributo personale.",
    "Événements de groupe terminés avec une contribution personnelle."
  ],
  "Raid Impact credited across finished World Bosses.": [
    "Raid-Wirkung aus abgeschlossenen Weltbossen.",
    "Impacto de incursión acreditado en jefes mundiales finalizados.",
    "Raid-impact uit afgeronde wereldbazen.",
    "Impatto raid accreditato nei boss mondiali conclusi.",
    "Impact de raid crédité sur les boss mondiaux terminés."
  ],
  "Finished World Bosses defeated with your help.": [
    "Abgeschlossene Weltbosse, die mit deiner Hilfe besiegt wurden.",
    "Jefes mundiales finalizados derrotados con tu ayuda.",
    "Afgeronde wereldbazen die mede door jou zijn verslagen.",
    "Boss mondiali conclusi sconfitti con il tuo aiuto.",
    "Boss mondiaux terminés vaincus grâce à votre aide."
  ],
  "{value} events": [
    "{value} Events",
    "{value} eventos",
    "{value} events",
    "{value} eventi",
    "{value} événements"
  ],
  "{value} impact": [
    "{value} Wirkung",
    "{value} de impacto",
    "{value} impact",
    "{value} impatto",
    "{value} d’impact"
  ],
  "{value} takedowns": [
    "{value} Siege",
    "{value} abatidos",
    "{value} verslagen",
    "{value} abbattuti",
    "{value} abattus"
  ],
  "Guild Contribution": [
    "Gildenbeitrag",
    "Contribución al gremio",
    "Gildebijdrage",
    "Contributo alla gilda",
    "Contribution de guilde"
  ],
  "Guild Character Levels": [
    "Charakterstufen der Gilde",
    "Niveles de personaje del gremio",
    "Personageniveaus van de gilde",
    "Livelli personaggio della gilda",
    "Niveaux de personnage de la guilde"
  ],
  "Guild Profession Levels": [
    "Berufsstufen der Gilde",
    "Niveles de profesión del gremio",
    "Beroepsniveaus van de gilde",
    "Livelli di professione della gilda",
    "Niveaux de métiers de la guilde"
  ],
  "Guild XP contributed to your guild, then that guild's level.": [
    "Deiner Gilde beigesteuerte Gilden-EP, dann die Stufe dieser Gilde.",
    "EXP de gremio que has aportado a tu gremio y después el nivel de ese gremio.",
    "Gilde-XP die je aan je gilde hebt bijgedragen, daarna het niveau van die gilde.",
    "PE di gilda che hai dato alla tua gilda, poi il livello di quella gilda.",
    "EXP de guilde apportée à votre guilde, puis le niveau de cette guilde."
  ],
  "Combined character levels of every member, then members counted.": [
    "Kombinierte Charakterstufen aller Mitglieder, dann die Zahl der gewerteten Mitglieder.",
    "Niveles de personaje sumados de todos los miembros y después los miembros contados.",
    "Gecombineerde personageniveaus van alle leden, daarna het aantal getelde leden.",
    "Livelli personaggio combinati di tutti i membri, poi i membri conteggiati.",
    "Niveaux de personnage cumulés de tous les membres, puis les membres comptés."
  ],
  "Combined profession levels of every member, then members counted.": [
    "Kombinierte Berufsstufen aller Mitglieder, dann die Zahl der gewerteten Mitglieder.",
    "Niveles de profesión sumados de todos los miembros y después los miembros contados.",
    "Gecombineerde beroepsniveaus van alle leden, daarna het aantal getelde leden.",
    "Livelli di professione combinati di tutti i membri, poi i membri conteggiati.",
    "Niveaux de métiers cumulés de tous les membres, puis les membres comptés."
  ],
  "{value} contribution": [
    "{value} Beitrag",
    "{value} de contribución",
    "{value} bijdrage",
    "{value} contributo",
    "{value} de contribution"
  ],
  "Guild Standing": [
    "Gildenwertung",
    "Clasificación de gremios",
    "Gildeklassement",
    "Classifica delle gilde",
    "Classement des guildes"
  ],
  "Six pillars, each scored out of 1,000 against the best guild: Prestige, Characters, Professions, Power, Events, Bosses.": [
    "Sechs Säulen, jede mit bis zu 1.000 Punkten im Vergleich zur besten Gilde: Prestige, Charaktere, Berufe, Kampfkraft, Events, Bosse.",
    "Seis pilares, cada uno puntuado sobre 1.000 frente al mejor gremio: prestigio, personajes, profesiones, poder, eventos y jefes.",
    "Zes pijlers, elk gescoord op 1.000 ten opzichte van de beste gilde: prestige, personages, beroepen, kracht, events, bazen.",
    "Sei pilastri, ciascuno su 1.000 rispetto alla gilda migliore: prestigio, personaggi, professioni, potenza, eventi, boss.",
    "Six piliers, chacun noté sur 1 000 face à la meilleure guilde : prestige, personnages, métiers, puissance, événements, boss."
  ],
  "Guild Event Points": [
    "Eventpunkte der Gilde",
    "Puntos de evento del gremio",
    "Eventpunten van de gilde",
    "Punti evento della gilda",
    "Points d’événement de la guilde"
  ],
  "Guild World Boss Impact": [
    "Weltboss-Wirkung der Gilde",
    "Impacto del gremio en jefes mundiales",
    "Wereldbaas-impact van de gilde",
    "Impatto della gilda sui boss mondiali",
    "Impact de la guilde sur les boss mondiaux"
  ],
  "Members' points from finished Party Events, then members counted.": [
    "Punkte der Mitglieder aus abgeschlossenen Gruppenevents, dann die Zahl der gewerteten Mitglieder.",
    "Puntos de los miembros en eventos de grupo finalizados y después los miembros contados.",
    "Punten van leden uit afgeronde groepsevents, daarna het aantal getelde leden.",
    "Punti dei membri dagli eventi di gruppo conclusi, poi i membri conteggiati.",
    "Points des membres lors d’événements de groupe terminés, puis les membres comptés."
  ],
  "Members' Impact from finished World Bosses, then members counted.": [
    "Wirkung der Mitglieder aus abgeschlossenen Weltbossen, dann die Zahl der gewerteten Mitglieder.",
    "Impacto de los miembros en jefes mundiales finalizados y después los miembros contados.",
    "Impact van leden uit afgeronde wereldbazen, daarna het aantal getelde leden.",
    "Impatto dei membri dai boss mondiali conclusi, poi i membri conteggiati.",
    "Impact des membres sur les boss mondiaux terminés, puis les membres comptés."
  ],
  "Combat Power": [
    "Kampfkraft",
    "Poder de combate",
    "Gevechtskracht",
    "Potenza di combattimento",
    "Puissance de combat"
  ],
  "Guild Combat Power": [
    "Kampfkraft der Gilde",
    "Poder de combate del gremio",
    "Gevechtskracht van de gilde",
    "Potenza di combattimento della gilda",
    "Puissance de combat de la guilde"
  ],
  "Combat Power of every character with a published co-op profile.": [
    "Kampfkraft aller Charaktere mit veröffentlichtem Koop-Profil.",
    "Poder de combate de cada personaje con un perfil cooperativo publicado.",
    "Gevechtskracht van elk personage met een gepubliceerd coöpprofiel.",
    "Potenza di combattimento di ogni personaggio con un profilo cooperativo pubblicato.",
    "Puissance de combat de chaque personnage ayant un profil coopératif publié."
  ],
  "Members' published Combat Power, then members counted.": [
    "Veröffentlichte Kampfkraft der Mitglieder, dann die Zahl der gewerteten Mitglieder.",
    "Poder de combate publicado de los miembros y después los miembros contados.",
    "Gepubliceerde gevechtskracht van leden, daarna het aantal getelde leden.",
    "Potenza di combattimento pubblicata dei membri, poi i membri conteggiati.",
    "Puissance de combat publiée des membres, puis les membres comptés."
  ],
  "{value} power": [
    "{value} Kampfkraft",
    "{value} de poder",
    "{value} kracht",
    "{value} potenza",
    "{value} de puissance"
  ],
  "Guild level, then Guild XP. Prestige-only.": [
    "Gildenstufe, dann Gilden-EP. Nur Prestige.",
    "Primero se ordena por nivel de gremio y después por EXP de gremio. Solo cuenta para el prestigio.",
    "Gildeniveau, daarna gilde-XP. Alleen prestige.",
    "Livello di gilda, poi PE di gilda. Solo prestigio.",
    "Niveau de guilde, puis EXP de guilde. Prestige uniquement."
  ],
  "{value} levels": [
    "{value} Stufen",
    "{value} niveles",
    "{value} niveaus",
    "{value} livelli",
    "{value} niveaux"
  ],
  "{value} points": [
    "{value} Punkte",
    "{value} puntos",
    "{value} punten",
    "{value} punti",
    "{value} points"
  ],
  "{value} level": [
    "{value} Stufe",
    "{value} nivel",
    "{value} niveau",
    "{value} livello",
    "{value} niveau"
  ],
  "{value} rating": [
    "{value} Wertung",
    "{value} puntuación",
    "{value} score",
    "{value} valutazione",
    "{value} cote"
  ],
  "{value} wins": [
    "{value} Siege",
    "{value} victorias",
    "{value} overwinningen",
    "{value} vittorie",
    "{value} victoires"
  ],
  "{value} clears": [
    "{value} Abschlüsse",
    "{value} completadas",
    "{value} voltooiingen",
    "{value} completamenti",
    "{value} réussites"
  ],
  "Level {value}": ["Stufe {value}","Nivel {value}","Niveau {value}","Livello {value}","Niveau {value}"],
  "Tier {value}": [
    "Stufe {value}",
    "Nivel {value}",
    "Niveau {value}",
    "Grado {value}",
    "Palier {value}"
  ],
  "FUTURE FEATURE": [
    "KÜNFTIGE FUNKTION",
    "FUNCIÓN FUTURA",
    "TOEKOMSTIGE FUNCTIE",
    "FUNZIONE FUTURA",
    "FONCTION À VENIR"
  ],
  "Arena": [
    "Arena",
    "Arena",
    "Arena",
    "Arena",
    "Arène"
  ],
  "Arena is coming later": [
    "Arena erscheint später",
    "La arena llegará más adelante",
    "Arena komt later",
    "L’arena arriverà in seguito",
    "L’arène arrivera plus tard"
  ],
  "The three-character Arena, server-frozen companion snapshots, and 3v3 combat replay are authored and tested, but Arena will not be available at release. It will open in a later authenticated service update, like World Bosses.": [
    "Die Arena mit drei Charakteren, serverfixierten Begleiterabbildern und 3-gegen-3-Wiederholung ist entwickelt und getestet, aber nicht zum Start verfügbar. Sie folgt wie Weltbosse in einem späteren Update des authentifizierten Dienstes.",
    "La arena de tres personajes, las instantáneas de compañeros y la repetición 3c3 están desarrolladas y probadas, pero llegarán tras el lanzamiento mediante una actualización del servicio autenticado, como los jefes del mundo.",
    "De arena met drie personages, vastgelegde metgezellen en 3-tegen-3-herhaling is ontwikkeld en getest, maar komt na de lancering via een update van de geauthenticeerde dienst, net als wereldbazen.",
    "L’arena a tre personaggi, le istantanee dei compagni e i replay 3 contro 3 sono sviluppati e testati, ma arriveranno dopo il lancio con un aggiornamento del servizio autenticato, come i boss mondiali.",
    "L’arène à trois personnages, les instantanés de compagnons et les replays 3 contre 3 sont développés et testés, mais arriveront après le lancement avec une mise à jour du service authentifié, comme les boss mondiaux."
  ],
  "UNAVAILABLE AT RELEASE": [
    "ZUM START NICHT VERFÜGBAR",
    "NO DISPONIBLE AL LANZAMIENTO",
    "NIET BESCHIKBAAR BIJ LANCERING",
    "NON DISPONIBILE AL LANCIO",
    "INDISPONIBLE AU LANCEMENT"
  ],
  "What is planned": [
    "Was geplant ist",
    "Qué está previsto",
    "Wat gepland staat",
    "Cosa è previsto",
    "Ce qui est prévu"
  ],
  "Three character profiles versus three opponent profiles, with Front / Middle / Back lanes, companion snapshot badges, deterministic rounds, attack effects, hit feedback, and a final result screen.": [
    "Drei Charakterprofile gegen drei Gegnerprofile mit vorderer, mittlerer und hinterer Reihe, Begleiterabzeichen, deterministischen Runden, Angriffseffekten, Trefferanzeige und Ergebnisbildschirm.",
    "Tres perfiles contra tres rivales, con filas delantera, central y trasera, insignias de compañeros, rondas deterministas, efectos de ataque, impactos y pantalla de resultados.",
    "Drie personages tegen drie tegenstanders, met voor-, midden- en achterposities, metgezelbadges, deterministische rondes, aanvalseffecten, trefferfeedback en een resultatenscherm.",
    "Tre profili contro tre avversari, con file anteriore, centrale e posteriore, stemmi dei compagni, turni deterministici, effetti di attacco, riscontri dei colpi e risultati finali.",
    "Trois profils contre trois adversaires, avec lignes avant, milieu et arrière, badges de compagnons, manches déterministes, effets d’attaque, impacts et écran de résultats."
  ],
  "THREE-CHARACTER MODE": [
    "DREI-CHARAKTER-MODUS",
    "MODO DE TRES PERSONAJES",
    "MODUS MET DRIE PERSONAGES",
    "MODALITÀ A TRE PERSONAGGI",
    "MODE À TROIS PERSONNAGES"
  ],
  "Build your squad": [
    "Stelle dein Team zusammen",
    "Forma tu escuadrón",
    "Stel je team samen",
    "Crea la tua squadra",
    "Composez votre équipe"
  ],
  "Choose three characters from this account for Front, Middle, and Back. Any role mix is valid. Ranked matches remain disabled until the authenticated Arena service is enabled.": [
    "Wähle drei Charaktere dieses Kontos für vorne, Mitte und hinten. Jede Rollenmischung ist erlaubt. Ranglistenkämpfe bleiben bis zur Aktivierung des authentifizierten Arenadienstes gesperrt.",
    "Elige tres personajes de esta cuenta para delante, centro y atrás. Cualquier mezcla de roles es válida. Las partidas clasificatorias se activarán con el servicio de arena autenticado.",
    "Kies drie accountpersonages voor vooraan, midden en achteraan. Elke rolmix is geldig. Rangwedstrijden blijven uitgeschakeld totdat de geauthenticeerde arenadienst actief is.",
    "Scegli tre personaggi dell’account per davanti, centro e dietro. Ogni combinazione di ruoli è valida. Le partite classificate resteranno disattivate fino all’attivazione del servizio arena autenticato.",
    "Choisissez trois personnages du compte pour l’avant, le milieu et l’arrière. Tout mélange de rôles est valide. Les matchs classés restent désactivés jusqu’à l’activation du service d’arène authentifié."
  ],
  "{count}/3 selected · minimum level {level}": [
    "{count}/3 gewählt · Mindeststufe {level}",
    "{count}/3 elegidos · nivel mínimo {level}",
    "{count}/3 gekozen · minimumniveau {level}",
    "{count}/3 scelti · livello minimo {level}",
    "{count}/3 sélectionnés · niveau minimum {level}"
  ],
  "Formation ready": [
    "Formation bereit",
    "Formación lista",
    "Formatie klaar",
    "Formazione pronta",
    "Formation prête"
  ],
  "Select three different account characters.": [
    "Wähle drei verschiedene Kontocharaktere.",
    "Elige tres personajes distintos de la cuenta.",
    "Kies drie verschillende accountpersonages.",
    "Scegli tre personaggi diversi dell’account.",
    "Sélectionnez trois personnages différents du compte."
  ],
  "Every Arena character must be level {level} or higher.": [
    "Jeder Arenacharakter muss mindestens Stufe {level} haben.",
    "Todos los personajes de arena deben tener nivel {level} o superior.",
    "Elk arenapersonage moet minimaal niveau {level} zijn.",
    "Ogni personaggio dell’arena deve essere almeno di livello {level}.",
    "Chaque personnage d’arène doit être de niveau {level} ou supérieur."
  ],
  "The saved Arena squad is invalid.": [
    "Das gespeicherte Arenateam ist ungültig.",
    "El escuadrón de arena guardado no es válido.",
    "Het opgeslagen arenateam is ongeldig.",
    "La squadra arena salvata non è valida.",
    "L’équipe d’arène enregistrée est invalide."
  ],
  "Front": [
    "Vorne",
    "Delante",
    "Vooraan",
    "Davanti",
    "Avant"
  ],
  "Middle": [
    "Mitte",
    "Centro",
    "Midden",
    "Centro",
    "Milieu"
  ],
  "Back lane": [
    "Hinten",
    "Atrás",
    "Achteraan",
    "Dietro",
    "Arrière"
  ],
  "Clear slot": [
    "Platz leeren",
    "Vaciar ranura",
    "Plek leegmaken",
    "Svuota posto",
    "Vider l’emplacement"
  ],
  "No character selected.": [
    "Kein Charakter gewählt.",
    "Ningún personaje seleccionado.",
    "Geen personage geselecteerd.",
    "Nessun personaggio selezionato.",
    "Aucun personnage sélectionné."
  ],
  "Arena integrity": [
    "Arenaintegrität",
    "Integridad de arena",
    "Arena-integriteit",
    "Integrità dell’arena",
    "Intégrité de l’arène"
  ],
  "The server will freeze and verify each character’s loadout before a ranked duel. Client saves only the account-owned slot selection.": [
    "Der Server fixiert und prüft vor einem gewerteten Duell die Ausrüstung jedes Charakters. Der Client speichert nur die Platzauswahl des Kontos.",
    "El servidor fijará y verificará el equipo de cada personaje antes del duelo. El cliente solo guarda la selección de espacios de la cuenta.",
    "De server legt de uitrusting van elk personage vast en controleert die voor een rangduel. De client bewaart alleen de gekozen accountposities.",
    "Il server fisserà e verificherà l’equipaggiamento prima di un duello classificato. Il client salva solo i posti scelti dell’account.",
    "Le serveur figera et vérifiera l’équipement de chaque personnage avant un duel classé. Le client n’enregistre que les emplacements choisis du compte."
  ],
  "Retry pending co-op action": [
    "Ausstehende Koop-Aktion wiederholen",
    "Reintentar acción cooperativa pendiente",
    "Openstaande coöpactie opnieuw proberen",
    "Riprova azione cooperativa in sospeso",
    "Réessayer l’action coopérative en attente"
  ],
  "Echo sharing": [
    "Echo teilen",
    "Compartir Echo",
    "Echo delen",
    "Condivisione Echo",
    "Partage d’Echo"
  ],
  "Sharing an Echo lets other players recruit a snapshot of your character for 7 days.": [
    "Wenn du ein Echo teilst, können andere Spieler 7 Tage lang ein Abbild deines Charakters rekrutieren.",
    "Al compartir un Eco, permites que otros jugadores recluten una copia de tu personaje durante 7 días.",
    "Door een Echo te delen kunnen andere spelers 7 dagen lang een momentopname van je personage rekruteren.",
    "Condividere un Echo permette ad altri giocatori di reclutare un’istantanea del personaggio per 7 giorni.",
    "Partager un Echo permet aux autres joueurs de recruter un instantané de votre personnage pendant 7 jours."
  ],
  "Stop sharing my Echo": [
    "Mein Echo nicht mehr teilen",
    "Dejar de compartir mi Echo",
    "Mijn Echo niet meer delen",
    "Smetti di condividere il mio Echo",
    "Ne plus partager mon Echo"
  ],
  "Share my Echo": [
    "Mein Echo teilen",
    "Compartir mi Echo",
    "Mijn Echo delen",
    "Condividi il mio Echo",
    "Partager mon Echo"
  ],
  "Invalid run response.": [
    "Ungültige Laufantwort.",
    "Respuesta de partida no válida.",
    "Ongeldig runantwoord.",
    "Risposta della partita non valida.",
    "Réponse de partie invalide."
  ],
  "Invalid active Live run response.": [
    "Ungültige Antwort des aktiven Live-Laufs.",
    "Respuesta de partida activa en vivo no válida.",
    "Ongeldig antwoord van actieve live-run.",
    "Risposta della partita Live attiva non valida.",
    "Réponse de partie active en direct invalide."
  ],
  "Invalid Live run response.": [
    "Ungültige Live-Laufantwort.",
    "Respuesta de partida en vivo no válida.",
    "Ongeldig antwoord van live-run.",
    "Risposta della partita Live non valida.",
    "Réponse de partie en direct invalide."
  ],
  "This active event does not currently offer a launchable seasonal expedition.": [
    "Dieses aktive Event bietet derzeit keine startbare saisonale Expedition.",
    "Este evento activo no ofrece ahora una expedición de temporada disponible.",
    "Dit actieve evenement biedt momenteel geen startbare seizoensexpeditie.",
    "Questo evento attivo non offre al momento una spedizione stagionale avviabile.",
    "Cet événement actif ne propose actuellement aucune expédition saisonnière lançable."
  ],
  "That dungeon source is not currently available in the dungeon catalog.": [
    "Diese Dungeonquelle ist derzeit nicht im Katalog verfügbar.",
    "Esta fuente de mazmorra no está disponible en el catálogo.",
    "Die kerkerbron is momenteel niet beschikbaar in de catalogus.",
    "Questa fonte di dungeon non è disponibile nel catalogo.",
    "Cette source de donjon n’est pas disponible dans le catalogue."
  ],
  "That dungeon is no longer available for this character.": [
    "Dieser Dungeon ist für diesen Charakter nicht mehr verfügbar.",
    "Esta mazmorra ya no está disponible para este personaje.",
    "Die kerker is niet meer beschikbaar voor dit personage.",
    "Questo dungeon non è più disponibile per il personaggio.",
    "Ce donjon n’est plus disponible pour ce personnage."
  ],
  "No verified Live-ready loadout is available. Refresh your co-op loadout first.": [
    "Keine geprüfte Live-bereite Ausrüstung verfügbar. Aktualisiere zuerst deine Koop-Ausrüstung.",
    "No hay equipo verificado listo para jugar en vivo. Actualiza primero tu equipo cooperativo.",
    "Geen geverifieerde uitrusting klaar voor live beschikbaar. Vernieuw eerst je coöpuitrusting.",
    "Nessun equipaggiamento verificato pronto per Live. Aggiorna prima l’equipaggiamento cooperativo.",
    "Aucun équipement vérifié prêt pour le direct. Actualisez d’abord votre équipement coopératif."
  ],
  "No verified expedition-ready loadout is available. Refresh your co-op loadout first.": [
    "Keine geprüfte expeditionsbereite Ausrüstung verfügbar. Aktualisiere zuerst deine Koop-Ausrüstung.",
    "No hay equipo verificado listo para expediciones. Actualiza primero tu equipo cooperativo.",
    "Geen geverifieerde expeditieklare uitrusting beschikbaar. Vernieuw eerst je coöpuitrusting.",
    "Nessun equipaggiamento verificato pronto per spedizioni. Aggiorna prima l’equipaggiamento cooperativo.",
    "Aucun équipement vérifié prêt pour une expédition. Actualisez d’abord votre équipement coopératif."
  ],
  "Live LFG posted for 30 minutes.": [
    "Live-Gruppensuche für 30 Minuten veröffentlicht.",
    "Anuncio de grupo en vivo publicado por 30 minutos.",
    "Live-groepszoekbericht geplaatst voor 30 minuten.",
    "Annuncio gruppo Live pubblicato per 30 minuti.",
    "Annonce de groupe en direct publiée pour 30 minutes."
  ],
  "Live LFG removed.": [
    "Live-Gruppensuche entfernt.",
    "Anuncio de grupo en vivo eliminado.",
    "Live-groepszoekbericht verwijderd.",
    "Annuncio gruppo Live rimosso.",
    "Annonce de groupe en direct retirée."
  ],
  "Refresh this run before choosing.": [
    "Aktualisiere diesen Lauf vor der Auswahl.",
    "Actualiza esta partida antes de elegir.",
    "Vernieuw deze run voordat je kiest.",
    "Aggiorna la partita prima di scegliere.",
    "Actualisez cette partie avant de choisir."
  ],
  "Collect {marks} event currency": [
    "{marks} Eventwährung abholen",
    "Recoger {marks} de moneda del evento",
    "{marks} evenementvaluta ophalen",
    "Raccogli {marks} valuta evento",
    "Récupérer {marks} de monnaie d’événement"
  ],
  "{marks} event currency collected.": [
    "{marks} Eventwährung abgeholt.",
    "{marks} de moneda del evento recogida.",
    "{marks} evenementvaluta opgehaald.",
    "{marks} valuta evento raccolta.",
    "{marks} de monnaie d’événement récupérée."
  ],
  "{marks} event currency and reputation collected.": [
    "{marks} Eventwährung und Ruf abgeholt.",
    "{marks} de moneda del evento y reputación recogidas.",
    "{marks} evenementvaluta en reputatie opgehaald.",
    "{marks} valuta evento e reputazione raccolte.",
    "{marks} de monnaie d’événement et réputation récupérées."
  ],
  "{marks} Expedition Marks collected.": [
    "{marks} Expeditionsmarken abgeholt.",
    "{marks} marcas de expedición recogidas.",
    "{marks} expeditiemerken opgehaald.",
    "{marks} marche spedizione raccolte.",
    "{marks} marques d’expédition récupérées."
  ],
  "{marks} Expedition Marks collected. Includes +{bonus} Live Fellowship bonus.": [
    "{marks} Expeditionsmarken abgeholt. Enthält +{bonus} Live-Gemeinschaftsbonus.",
    "{marks} marcas de expedición recogidas. Incluye +{bonus} de compañerismo en vivo.",
    "{marks} expeditiemerken opgehaald. Inclusief +{bonus} live-samenwerkingsbonus.",
    "{marks} marche spedizione raccolte. Include +{bonus} bonus compagnia Live.",
    "{marks} marques d’expédition récupérées. Inclut +{bonus} de bonus de camaraderie en direct."
  ],
  "Live matchmaking is not enabled yet.": [
    "Live-Spielersuche ist noch nicht aktiviert.",
    "El emparejamiento en vivo aún no está activado.",
    "Live-matchmaking is nog niet ingeschakeld.",
    "Il matchmaking Live non è ancora attivo.",
    "La recherche de groupe en direct n’est pas encore activée."
  ],
  "World": [
    "Welt",
    "Mundo",
    "Wereld",
    "Mondo",
    "Monde"
  ],
  "Party": [
    "Gruppe",
    "Grupo",
    "Groep",
    "Gruppo",
    "Groupe"
  ],
  "Events": [
    "Events",
    "Eventos",
    "Evenementen",
    "Eventi",
    "Événements"
  ],
  "Rankings": [
    "Ranglisten",
    "Clasificaciones",
    "Ranglijsten",
    "Classifiche",
    "Classements"
  ],
  "System": [
    "System",
    "Sistema",
    "Systeem",
    "Sistema",
    "Système"
  ],
  "WORLD": [
    "WELT",
    "MUNDO",
    "WERELD",
    "MONDO",
    "MONDE"
  ],
  "CHAT": [
    "CHAT",
    "CHAT",
    "CHAT",
    "CHAT",
    "DISCUSSION"
  ],
  "Open chat": [
    "Chat öffnen",
    "Abrir chat",
    "Chat openen",
    "Apri chat",
    "Ouvrir la discussion"
  ],
  "Close chat": [
    "Chat schließen",
    "Cerrar chat",
    "Chat sluiten",
    "Chiudi chat",
    "Fermer la discussion"
  ],
  "Opens full chat": [
    "Öffnet den vollständigen Chat",
    "Abre el chat completo",
    "Opent de volledige chat",
    "Apre la chat completa",
    "Ouvre la discussion complète"
  ],
  "World chat is quiet.": [
    "Im Weltchat ist es ruhig.",
    "El chat mundial está tranquilo.",
    "De wereldchat is rustig.",
    "La chat mondiale è silenziosa.",
    "La discussion mondiale est calme."
  ],
  "Tap to open chat.": [
    "Tippen, um den Chat zu öffnen.",
    "Toca para abrir el chat.",
    "Tik om de chat te openen.",
    "Tocca per aprire la chat.",
    "Touchez pour ouvrir la discussion."
  ],
  "Open chat. Latest World message from {name}: {message}": [
    "Chat öffnen. Neueste Weltnachricht von {name}: {message}",
    "Abrir chat. Último mensaje del chat mundial de {name}: {message}",
    "Chat openen. Laatste wereldbericht van {name}: {message}",
    "Apri chat. Ultimo messaggio mondiale di {name}: {message}",
    "Ouvrir la discussion. Dernier message mondial de {name} : {message}"
  ],
  "{count} unread": [
    "{count} ungelesen",
    "{count} sin leer",
    "{count} ongelezen",
    "{count} non letti",
    "{count} non lus"
  ],
  "NEW MESSAGES": [
    "NEUE NACHRICHTEN",
    "MENSAJES NUEVOS",
    "NIEUWE BERICHTEN",
    "NUOVI MESSAGGI",
    "NOUVEAUX MESSAGES"
  ],
  "Jump to {count} new messages": [
    "Zu {count} neuen Nachrichten springen",
    "Ir a {count} mensajes nuevos",
    "Naar {count} nieuwe berichten",
    "Vai a {count} nuovi messaggi",
    "Aller aux {count} nouveaux messages"
  ],
  "↓ {count} NEW": [
    "↓ {count} NEU",
    "↓ {count} NUEVOS",
    "↓ {count} NIEUW",
    "↓ {count} NUOVI",
    "↓ {count} NOUVEAUX"
  ],
  "Mention {name}": [
    "{name} erwähnen",
    "Mencionar a {name}",
    "{name} vermelden",
    "Menziona {name}",
    "Mentionner {name}"
  ],
  "World language: {language}": [
    "Weltsprache: {language}",
    "Idioma mundial: {language}",
    "Wereldtaal: {language}",
    "Lingua mondiale: {language}",
    "Langue mondiale : {language}"
  ],
  "Open emote tray": [
    "Emote-Leiste öffnen",
    "Abrir bandeja de emoticonos",
    "Emotevak openen",
    "Apri barra emote",
    "Ouvrir la barre d’émotes"
  ],
  "Reset": [
    "Zurücksetzen",
    "Restablecer",
    "Herstellen",
    "Ripristina",
    "Réinitialiser"
  ],
  "Save 5": [
    "5 speichern",
    "Guardar 5",
    "5 opslaan",
    "Salva 5",
    "Enregistrer 5"
  ],
  "Tap selected emotes to remove them, then choose replacements below. Save becomes available when all 5 slots are filled.": [
    "Tippe auf gewählte Emotes, um sie zu entfernen, und wähle unten Ersatz. Speichern ist verfügbar, sobald alle 5 Plätze belegt sind.",
    "Toca los emoticonos seleccionados para quitarlos y elige otros abajo. Podrás guardar cuando llenes los 5 espacios.",
    "Tik op gekozen emotes om ze te verwijderen en kies hieronder vervangers. Opslaan kan zodra alle 5 plekken gevuld zijn.",
    "Tocca le emote selezionate per rimuoverle e scegli altre qui sotto. Puoi salvare quando tutti gli 5 posti sono pieni.",
    "Touchez les émotes choisies pour les retirer, puis choisissez des remplacements. L’enregistrement est possible lorsque les 5 emplacements sont remplis."
  ],
  "THIS IS YOUR PROFILE": [
    "DAS IST DEIN PROFIL",
    "ESTE ES TU PERFIL",
    "DIT IS JE PROFIEL",
    "QUESTO È IL TUO PROFILO",
    "CECI EST VOTRE PROFIL"
  ],
  "Edit your biography, favorites, privacy and showcases from Account → Profile.": [
    "Bearbeite Biografie, Favoriten, Privatsphäre und Ausstellungen unter Konto → Profil.",
    "Edita biografía, favoritos, privacidad y vitrinas desde Cuenta → Perfil.",
    "Bewerk biografie, favorieten, privacy en vitrines via Account → Profiel.",
    "Modifica biografia, preferiti, privacy e vetrine da Account → Profilo.",
    "Modifiez biographie, favoris, confidentialité et vitrines depuis Compte → Profil."
  ],
  "PLAYER ACTIONS": [
    "SPIELERAKTIONEN",
    "ACCIONES DEL JUGADOR",
    "SPELERSACTIES",
    "AZIONI GIOCATORE",
    "ACTIONS DU JOUEUR"
  ],
  "Friend status could not refresh; showing the last known state.": [
    "Freundesstatus konnte nicht aktualisiert werden; letzter bekannter Stand wird angezeigt.",
    "No se pudo actualizar la amistad; se muestra el último estado conocido.",
    "Vriendstatus kon niet worden vernieuwd; de laatst bekende status wordt getoond.",
    "Impossibile aggiornare l’amicizia; viene mostrato l’ultimo stato noto.",
    "Impossible d’actualiser l’amitié ; affichage du dernier état connu."
  ],
  "Add friend": [
    "Freund hinzufügen",
    "Añadir amigo",
    "Vriend toevoegen",
    "Aggiungi amico",
    "Ajouter un ami"
  ],
  "Report": [
    "Melden",
    "Denunciar",
    "Melden",
    "Segnala",
    "Signaler"
  ],
  "DIRECT INVITATIONS": [
    "DIREKTE EINLADUNGEN",
    "INVITACIONES DIRECTAS",
    "DIRECTE UITNODIGINGEN",
    "INVITI DIRETTI",
    "INVITATIONS DIRECTES"
  ],
  "Invite to Party": [
    "Zur Gruppe einladen",
    "Invitar al grupo",
    "Uitnodigen voor groep",
    "Invita al gruppo",
    "Inviter au groupe"
  ],
  "Party invite sent": [
    "Gruppeneinladung gesendet",
    "Invitación de grupo enviada",
    "Groepsuitnodiging verstuurd",
    "Invito al gruppo inviato",
    "Invitation de groupe envoyée"
  ],
  "Invite to Guild": [
    "Zur Gilde einladen",
    "Invitar al gremio",
    "Uitnodigen voor gilde",
    "Invita alla gilda",
    "Inviter à la guilde"
  ],
  "Guild invite sent": [
    "Gildeneinladung gesendet",
    "Invitación al gremio enviada",
    "Gilde-uitnodiging verstuurd",
    "Invito alla gilda inviato",
    "Invitation de guilde envoyée"
  ],
  "Direct invitations are temporarily unavailable.": [
    "Direkte Einladungen sind vorübergehend nicht verfügbar.",
    "Las invitaciones directas no están disponibles temporalmente.",
    "Directe uitnodigingen zijn tijdelijk niet beschikbaar.",
    "Gli inviti diretti non sono temporaneamente disponibili.",
    "Les invitations directes sont temporairement indisponibles."
  ],
  "PLAYER PROFILE": [
    "SPIELERPROFIL",
    "PERFIL DEL JUGADOR",
    "SPELERSPROFIEL",
    "PROFILO GIOCATORE",
    "PROFIL DU JOUEUR"
  ],
  "LOADING PROFILE": [
    "PROFIL WIRD GELADEN",
    "CARGANDO PERFIL",
    "PROFIEL LADEN",
    "CARICAMENTO PROFILO",
    "CHARGEMENT DU PROFIL"
  ],
  "PROFILE BIO": [
    "PROFILBIOGRAFIE",
    "BIOGRAFÍA",
    "PROFIELBIOGRAFIE",
    "BIOGRAFIA",
    "BIOGRAPHIE"
  ],
  "ACHIEVEMENT SHOWCASE": [
    "ERFOLGSAUSSTELLUNG",
    "VITRINA DE LOGROS",
    "PRESTATIEVITRINE",
    "VETRINA IMPRESE",
    "VITRINE DES SUCCÈS"
  ],
  "PERSONAL RECORDS": [
    "PERSÖNLICHE REKORDE",
    "RÉCORDS PERSONALES",
    "PERSOONLIJKE RECORDS",
    "RECORD PERSONALI",
    "RECORDS PERSONNELS"
  ],
  "COLLECTION SHOWCASE": [
    "SAMMLUNGSAUSSTELLUNG",
    "VITRINA DE COLECCIÓN",
    "COLLECTIEVITRINE",
    "VETRINA COLLEZIONE",
    "VITRINE DE COLLECTION"
  ],
  "Retry profile": [
    "Profil erneut laden",
    "Reintentar perfil",
    "Profiel opnieuw laden",
    "Riprova profilo",
    "Recharger le profil"
  ],
  "Guild Chat requires online services. No simulated chat is shown.": [
    "Gildenchat benötigt Onlinedienste. Es wird kein simulierter Chat angezeigt.",
    "El chat del gremio requiere servicios en línea. No se muestra chat simulado.",
    "Gildechat vereist online diensten. Er wordt geen gesimuleerde chat getoond.",
    "La chat di gilda richiede servizi online. Non viene mostrata una chat simulata.",
    "La discussion de guilde nécessite les services en ligne. Aucune discussion simulée n’est affichée."
  ],
  "Join an online Guild to use Guild Chat.": [
    "Tritt einer Onlinegilde bei, um den Gildenchat zu nutzen.",
    "Únete a un gremio en línea para usar su chat.",
    "Word lid van een online gilde om gildechat te gebruiken.",
    "Unisciti a una gilda online per usare la chat.",
    "Rejoignez une guilde en ligne pour utiliser sa discussion."
  ],
  "GUILD CHANNEL": [
    "GILDENKANAL",
    "CANAL DEL GREMIO",
    "GILDEKANAAL",
    "CANALE GILDA",
    "CANAL DE GUILDE"
  ],
  "MEMBERS ONLY": [
    "NUR MITGLIEDER",
    "SOLO MIEMBROS",
    "ALLEEN LEDEN",
    "SOLO MEMBRI",
    "MEMBRES UNIQUEMENT"
  ],
  "No Guild messages yet. Start the conversation.": [
    "Noch keine Gildennachrichten. Beginne das Gespräch.",
    "Aún no hay mensajes. Inicia la conversación.",
    "Nog geen gildeberichten. Begin het gesprek.",
    "Ancora nessun messaggio. Inizia la conversazione.",
    "Aucun message de guilde. Lancez la conversation."
  ],
  "GUILD CHAT UNAVAILABLE": [
    "GILDENCHAT NICHT VERFÜGBAR",
    "CHAT DEL GREMIO NO DISPONIBLE",
    "GILDECHAT NIET BESCHIKBAAR",
    "CHAT DI GILDA NON DISPONIBILE",
    "DISCUSSION DE GUILDE INDISPONIBLE"
  ],
  "Guild message": [
    "Gildennachricht",
    "Mensaje del gremio",
    "Gildebericht",
    "Messaggio di gilda",
    "Message de guilde"
  ],
  "Party Chat is quiet.": [
    "Im Gruppenchat ist es ruhig.",
    "El chat del grupo está tranquilo.",
    "De groepschat is rustig.",
    "La chat del gruppo è silenziosa.",
    "La discussion de groupe est calme."
  ],
  "CHAT UNAVAILABLE": [
    "CHAT NICHT VERFÜGBAR",
    "CHAT NO DISPONIBLE",
    "CHAT NIET BESCHIKBAAR",
    "CHAT NON DISPONIBILE",
    "DISCUSSION INDISPONIBLE"
  ],
  "Party message": [
    "Gruppennachricht",
    "Mensaje del grupo",
    "Groepsbericht",
    "Messaggio di gruppo",
    "Message de groupe"
  ],
  "Message your Party": [
    "Schreibe deiner Gruppe",
    "Escribe a tu grupo",
    "Bericht aan je groep",
    "Scrivi al gruppo",
    "Écrivez à votre groupe"
  ],
  "World chat message": [
    "Weltchatnachricht",
    "Mensaje del chat mundial",
    "Wereldchatbericht",
    "Messaggio chat mondiale",
    "Message de discussion mondiale"
  ],
  "Send message": [
    "Nachricht senden",
    "Enviar mensaje",
    "Bericht versturen",
    "Invia messaggio",
    "Envoyer le message"
  ],
  "Party chat": [
    "Gruppenchat",
    "Chat de grupo",
    "Groepschat",
    "Chat di gruppo",
    "Discussion de groupe"
  ],
  "Only current Live party members can read this room.": [
    "Nur aktuelle Live-Gruppenmitglieder können diesen Raum lesen.",
    "Solo los miembros actuales del grupo en directo pueden leer este chat.",
    "Alleen huidige live-groepsleden kunnen deze ruimte lezen.",
    "Solo i membri attuali del gruppo Live possono leggere questa stanza.",
    "Seuls les membres actuels du groupe en direct peuvent lire ce salon."
  ],
  "No messages yet.": [
    "Noch keine Nachrichten.",
    "Aún no hay mensajes.",
    "Nog geen berichten.",
    "Ancora nessun messaggio.",
    "Aucun message pour le moment."
  ],
  "Party chat message": [
    "Gruppenchatnachricht",
    "Mensaje del chat de grupo",
    "Groepschatbericht",
    "Messaggio chat di gruppo",
    "Message de discussion de groupe"
  ],
  "Message your party…": [
    "Schreibe deiner Gruppe…",
    "Escribe a tu grupo…",
    "Bericht aan je groep…",
    "Scrivi al gruppo…",
    "Écrivez à votre groupe…"
  ],
  "No recent Guild activity": [
    "Keine neue Gildenaktivität",
    "Sin actividad reciente del gremio",
    "Geen recente gildeactiviteit",
    "Nessuna attività recente della gilda",
    "Aucune activité récente de guilde"
  ],
  "Project completions, member milestones and Guild events will appear here.": [
    "Projektabschlüsse, Mitgliedsmeilensteine und Gildenevents erscheinen hier.",
    "Aquí aparecerán los proyectos completados, los hitos de los miembros y los eventos del gremio.",
    "Projectvoltooiingen, ledenmijlpalen en gilde-evenementen verschijnen hier.",
    "Qui appariranno progetti completati, traguardi dei membri ed eventi di gilda.",
    "Les projets terminés, étapes des membres et événements de guilde apparaîtront ici."
  ],
  "ACTIVE GUILD": [
    "AKTIVE GILDE",
    "GREMIO ACTIVO",
    "ACTIEF GILDE",
    "GILDA ATTIVA",
    "GUILDE ACTIVE"
  ],
  "Activity Reserve": [
    "Aktivitätsreserve",
    "Reserva de actividad",
    "Activiteitsreserve",
    "Riserva attività",
    "Réserve d’activité"
  ],
  "All Guild Activity milestones active.": [
    "Alle Gildenaktivitätsmeilensteine aktiv.",
    "Todos los hitos de actividad del gremio están activos.",
    "Alle gildeactiviteitsmijlpalen actief.",
    "Tutti i traguardi attività attivi.",
    "Tous les paliers d’activité sont actifs."
  ],
  "Guild visuals": [
    "Gildengestaltung",
    "Diseño del gremio",
    "Gilde-uiterlijk",
    "Aspetto della gilda",
    "Visuels de guilde"
  ],
  "Only the guild leader or an officer can edit these visuals.": [
    "Nur Gildenanführer oder Offiziere können diese Gestaltung ändern.",
    "Solo el líder o un oficial puede editar este diseño.",
    "Alleen de gildeleider of een officier kan dit uiterlijk wijzigen.",
    "Solo il capo o un ufficiale può modificare questi elementi.",
    "Seuls le chef ou un officier peuvent modifier ces visuels."
  ],
  "Guild identity preview": [
    "Vorschau der Gildenidentität",
    "Vista previa de identidad del gremio",
    "Voorbeeld gilde-identiteit",
    "Anteprima identità gilda",
    "Aperçu de l’identité de guilde"
  ],
  "Banner / Emblem": [
    "Banner / Emblem",
    "Estandarte / emblema",
    "Banier / embleem",
    "Stendardo / emblema",
    "Bannière / emblème"
  ],
  "Selected": [
    "Ausgewählt",
    "Seleccionado",
    "Geselecteerd",
    "Selezionato",
    "Sélectionné"
  ],
  "Guild profile border": [
    "Gildenprofilrahmen",
    "Borde del perfil del gremio",
    "Gildeprofielrand",
    "Bordo profilo gilda",
    "Bordure du profil de guilde"
  ],
  "Guild nameplate": [
    "Gildennamensschild",
    "Placa del gremio",
    "Gildenaamplaat",
    "Targhetta gilda",
    "Plaque de guilde"
  ],
  "Guild motto": [
    "Gildenmotto",
    "Lema del gremio",
    "Gildemotto",
    "Motto della gilda",
    "Devise de guilde"
  ],
  "Shown beneath the guild name. Maximum 80 characters.": [
    "Wird unter dem Gildennamen angezeigt. Höchstens 80 Zeichen.",
    "Se muestra bajo el nombre del gremio. Máximo 80 caracteres.",
    "Onder de gildenaam getoond. Maximaal 80 tekens.",
    "Mostrato sotto il nome della gilda. Massimo 80 caratteri.",
    "Affiché sous le nom de guilde. Maximum 80 caractères."
  ],
  "Stronger together.": [
    "Gemeinsam stärker.",
    "Más fuertes juntos.",
    "Samen sterker.",
    "Più forti insieme.",
    "Plus forts ensemble."
  ],
  "ACTIVE": [
    "AKTIV",
    "ACTIVO",
    "ACTIEF",
    "ATTIVO",
    "ACTIF"
  ],
  "No decree choice active": [
    "Keine aktive Dekretauswahl",
    "Sin elección de decreto activa",
    "Geen actieve decreetkeuze",
    "Nessuna scelta decreto attiva",
    "Aucun choix de décret actif"
  ],
  "GUILD BULLETIN": [
    "GILDENMITTEILUNGEN",
    "BOLETÍN DEL GREMIO",
    "GILDEBULLETIN",
    "BOLLETTINO GILDA",
    "BULLETIN DE GUILDE"
  ],
  "CURRENT PRIORITIES": [
    "AKTUELLE PRIORITÄTEN",
    "PRIORIDADES ACTUALES",
    "HUIDIGE PRIORITEITEN",
    "PRIORITÀ ATTUALI",
    "PRIORITÉS ACTUELLES"
  ],
  "YOUR ROLE": [
    "DEINE ROLLE",
    "TU ROL",
    "JOUW ROL",
    "IL TUO RUOLO",
    "VOTRE RÔLE"
  ],
  "MEMBERS": [
    "MITGLIEDER",
    "MIEMBROS",
    "LEDEN",
    "MEMBRI",
    "MEMBRES"
  ],
  "Combat": [
    "Kampf",
    "Combate",
    "Gevecht",
    "Combattimento",
    "Combat"
  ],
  "Skilling": [
    "Fertigkeiten",
    "Habilidades",
    "Vaardigheden",
    "Abilità",
    "Compétences"
  ],
  "YOUR CONTRIBUTION": [
    "DEIN BEITRAG",
    "TU CONTRIBUCIÓN",
    "JOUW BIJDRAGE",
    "IL TUO CONTRIBUTO",
    "VOTRE CONTRIBUTION"
  ],
  "RESOURCE GOALS": [
    "RESSOURCENZIELE",
    "OBJETIVOS DE RECURSOS",
    "MIDDELENDOELEN",
    "OBIETTIVI RISORSE",
    "OBJECTIFS DE RESSOURCES"
  ],
  "Donate": [
    "Spenden",
    "Donar",
    "Doneren",
    "Dona",
    "Faire un don"
  ],
  "CONTRIBUTORS": [
    "BEITRAGENDE",
    "COLABORADORES",
    "BIJDRAGERS",
    "CONTRIBUTORI",
    "CONTRIBUTEURS"
  ],
  "No contributor rows yet.": [
    "Noch keine Beiträge erfasst.",
    "Aún no hay contribuciones registradas.",
    "Nog geen bijdragen geregistreerd.",
    "Ancora nessun contributo registrato.",
    "Aucune contribution enregistrée."
  ],
  "Claim completion reward": [
    "Abschlussbelohnung abholen",
    "Reclamar recompensa de finalización",
    "Voltooiingsbeloning ophalen",
    "Riscatta ricompensa finale",
    "Réclamer la récompense d’achèvement"
  ],
  "ACTIVE PROJECTS": [
    "AKTIVE PROJEKTE",
    "PROYECTOS ACTIVOS",
    "ACTIEVE PROJECTEN",
    "PROGETTI ATTIVI",
    "PROJETS ACTIFS"
  ],
  "No active Guild Project": [
    "Kein aktives Gildenprojekt",
    "Sin proyecto de gremio activo",
    "Geen actief gildeproject",
    "Nessun progetto di gilda attivo",
    "Aucun projet de guilde actif"
  ],
  "Open the weekly board to choose the next shared goal.": [
    "Öffne die Wochentafel, um das nächste gemeinsame Ziel zu wählen.",
    "Abre el tablón semanal para elegir el próximo objetivo compartido.",
    "Open het weekbord om het volgende gezamenlijke doel te kiezen.",
    "Apri la bacheca settimanale per scegliere il prossimo obiettivo comune.",
    "Ouvrez le tableau hebdomadaire pour choisir le prochain objectif commun."
  ],
  "WEEKLY PROJECT BOARD": [
    "WÖCHENTLICHE PROJEKTTAFEL",
    "TABLÓN SEMANAL DE PROYECTOS",
    "WEKELIJKS PROJECTBORD",
    "BACHECA PROGETTI SETTIMANALE",
    "TABLEAU HEBDOMADAIRE DES PROJETS"
  ],
  "Start": [
    "Starten",
    "Iniciar",
    "Starten",
    "Avvia",
    "Démarrer"
  ],
  "GUILD QUESTS": [
    "GILDENAUFTRÄGE",
    "MISIONES DE GREMIO",
    "GILDEMISSIES",
    "MISSIONI DI GILDA",
    "QUÊTES DE GUILDE"
  ],
  "Loading this week’s objectives…": [
    "Wochenziele werden geladen…",
    "Cargando objetivos semanales…",
    "Weekdoelen laden…",
    "Caricamento obiettivi settimanali…",
    "Chargement des objectifs de la semaine…"
  ],
  "TRY AGAIN": [
    "ERNEUT VERSUCHEN",
    "REINTENTAR",
    "OPNIEUW PROBEREN",
    "RIPROVA",
    "RÉESSAYER"
  ],
  "WEEKLY GUILD QUESTS": [
    "WÖCHENTLICHE GILDENAUFTRÄGE",
    "MISIONES SEMANALES DE GREMIO",
    "WEKELIJKSE GILDEMISSIES",
    "MISSIONI SETTIMANALI DI GILDA",
    "QUÊTES HEBDOMADAIRES DE GUILDE"
  ],
  "QUESTS COMPLETE": [
    "AUFTRÄGE ABGESCHLOSSEN",
    "MISIONES COMPLETADAS",
    "MISSIES VOLTOOID",
    "MISSIONI COMPLETATE",
    "QUÊTES TERMINÉES"
  ],
  "ACTIVITY EARNED": [
    "AKTIVITÄT VERDIENT",
    "ACTIVIDAD OBTENIDA",
    "ACTIVITEIT VERDIEND",
    "ATTIVITÀ OTTENUTA",
    "ACTIVITÉ GAGNÉE"
  ],
  "CLOSEST TO COMPLETION": [
    "FAST ABGESCHLOSSEN",
    "MÁS CERCA DE COMPLETARSE",
    "BIJNA VOLTOOID",
    "QUASI COMPLETATO",
    "AU PLUS PRÈS DE L’ACHÈVEMENT"
  ],
  "Guild Activity increased": [
    "Gildenaktivität gestiegen",
    "Actividad del gremio aumentada",
    "Gildeactiviteit verhoogd",
    "Attività della gilda aumentata",
    "Activité de guilde augmentée"
  ],
  "✓ Guild Quest complete": [
    "✓ Gildenauftrag abgeschlossen",
    "✓ Misión de gremio completada",
    "✓ Gildemissie voltooid",
    "✓ Missione di gilda completata",
    "✓ Quête de guilde terminée"
  ],
  "Guild seekers": [
    "Gildensuchende",
    "Buscadores de gremio",
    "Gildezoekers",
    "Cercatori di gilda",
    "Recherche de guilde"
  ],
  "Post mine": [
    "Eigene Anzeige",
    "Publicar el mío",
    "Mijn bericht plaatsen",
    "Pubblica il mio",
    "Publier mon annonce"
  ],
  "No fresh Guild seekers": [
    "Keine neuen Gildensuchenden",
    "Sin buscadores de gremio recientes",
    "Geen nieuwe gildezoekers",
    "Nessun nuovo cercatore di gilda",
    "Aucune recherche de guilde récente"
  ],
  "LIVE DUNGEON": [
    "LIVE-DUNGEON",
    "MAZMORRA EN VIVO",
    "LIVE-KERKER",
    "DUNGEON LIVE",
    "DONJON EN DIRECT"
  ],
  "WAITING": [
    "WARTEN",
    "ESPERANDO",
    "WACHTEN",
    "IN ATTESA",
    "EN ATTENTE"
  ],
  "FOUND": [
    "GEFUNDEN",
    "ENCONTRADO",
    "GEVONDEN",
    "TROVATO",
    "TROUVÉ"
  ],
  "Leave Queue": [
    "Warteschlange verlassen",
    "Salir de la cola",
    "Wachtrij verlaten",
    "Lascia la coda",
    "Quitter la file"
  ],
  "Ready": [
    "Bereit",
    "Listo",
    "Klaar",
    "Pronto",
    "Prêt"
  ],
  "FINAL BOSS": [
    "ENDBOSS",
    "JEFE FINAL",
    "EINDBAAS",
    "BOSS FINALE",
    "BOSS FINAL"
  ],
  "GUILD DIRECTORY": [
    "GILDENVERZEICHNIS",
    "DIRECTORIO DE GREMIOS",
    "GILDEOVERZICHT",
    "ELENCO GILDE",
    "ANNUAIRE DES GUILDES"
  ],
  "Find a Guild": [
    "Gilde suchen",
    "Buscar gremio",
    "Gilde zoeken",
    "Trova una gilda",
    "Trouver une guilde"
  ],
  "Browse live Guild identities and join policies. Three-letter tags are globally unique.": [
    "Durchsuche Gilden und Beitrittsregeln. Kürzel aus drei Buchstaben sind weltweit einzigartig.",
    "Consulta los gremios existentes y sus condiciones de ingreso. Las etiquetas de tres letras son únicas en todo el juego.",
    "Bekijk gildes en toetredingsregels. Tags van drie letters zijn wereldwijd uniek.",
    "Esplora gilde e regole di accesso. I tag di tre lettere sono unici globalmente.",
    "Parcourez les guildes et leurs règles d’adhésion. Les tags de trois lettres sont uniques mondialement."
  ],
  "CREATE GUILD": [
    "GILDE GRÜNDEN",
    "CREAR GREMIO",
    "GILDE OPRICHTEN",
    "CREA GILDA",
    "CRÉER UNE GUILDE"
  ],
  "Tag reserved permanently": [
    "Kürzel dauerhaft reserviert",
    "Etiqueta reservada permanentemente",
    "Tag permanent gereserveerd",
    "Tag riservato permanentemente",
    "Tag réservé définitivement"
  ],
  "New guild name": [
    "Neuer Gildenname",
    "Nombre del nuevo gremio",
    "Nieuwe gildenaam",
    "Nome nuova gilda",
    "Nom de la nouvelle guilde"
  ],
  "Guild name": [
    "Gildenname",
    "Nombre del gremio",
    "Gildenaam",
    "Nome della gilda",
    "Nom de guilde"
  ],
  "Guild tag": [
    "Gildenkürzel",
    "Etiqueta del gremio",
    "Gildetag",
    "Tag della gilda",
    "Tag de guilde"
  ],
  "TAG": [
    "KÜRZEL",
    "ETIQUETA",
    "TAG",
    "TAG",
    "TAG"
  ],
  "Check tag": [
    "Kürzel prüfen",
    "Comprobar etiqueta",
    "Tag controleren",
    "Controlla tag",
    "Vérifier le tag"
  ],
  "JOIN POLICY": [
    "BEITRITTSREGEL",
    "POLÍTICA DE ACCESO",
    "TOETREDINGSREGEL",
    "REGOLA DI ACCESSO",
    "RÈGLE D’ADHÉSION"
  ],
  "Open": [
    "Offen",
    "Abierto",
    "Open",
    "Aperto",
    "Ouvert"
  ],
  "Applications": [
    "Bewerbungen",
    "Solicitudes",
    "Aanvragen",
    "Candidature",
    "Candidatures"
  ],
  "Create Guild": [
    "Gilde gründen",
    "Crear gremio",
    "Gilde oprichten",
    "Crea gilda",
    "Créer une guilde"
  ],
  "AVAILABLE GUILDS": [
    "VERFÜGBARE GILDEN",
    "GREMIOS DISPONIBLES",
    "BESCHIKBARE GILDES",
    "GILDE DISPONIBILI",
    "GUILDES DISPONIBLES"
  ],
  "No online Guilds yet": [
    "Noch keine Onlinegilden",
    "Aún no hay gremios en línea",
    "Nog geen online gildes",
    "Ancora nessuna gilda online",
    "Aucune guilde en ligne"
  ],
  "Create the first Guild, or refresh after other players have founded one.": [
    "Gründe die erste Gilde oder aktualisiere, nachdem andere eine gegründet haben.",
    "Crea el primer gremio o actualiza cuando otros hayan fundado uno.",
    "Richt het eerste gilde op of vernieuw nadat anderen er een hebben opgericht.",
    "Crea la prima gilda o aggiorna dopo che altri ne hanno fondata una.",
    "Créez la première guilde ou actualisez après la création d’une guilde par d’autres joueurs."
  ],
  "Guild customization": [
    "Gildenanpassung",
    "Personalización del gremio",
    "Gilde aanpassen",
    "Personalizzazione gilda",
    "Personnalisation de guilde"
  ],
  "Join or create a guild before choosing guild visuals.": [
    "Tritt einer Gilde bei oder gründe eine, bevor du die Gestaltung wählst.",
    "Únete o crea un gremio antes de elegir su diseño.",
    "Word lid of richt een gilde op voordat je het uiterlijk kiest.",
    "Unisciti o crea una gilda prima di sceglierne l’aspetto.",
    "Rejoignez ou créez une guilde avant de choisir ses visuels."
  ],
  "GUILD APPEARANCE": [
    "GILDENAUSSEHEN",
    "ASPECTO DEL GREMIO",
    "GILDE-UITERLIJK",
    "ASPETTO DELLA GILDA",
    "APPARENCE DE GUILDE"
  ],
  "GUILD TAG": [
    "GILDENKÜRZEL",
    "ETIQUETA DEL GREMIO",
    "GILDETAG",
    "TAG DELLA GILDA",
    "TAG DE GUILDE"
  ],
  "Changing a tag permanently retires the old one. It will never return to the available pool.": [
    "Ein Kürzelwechsel sperrt das alte Kürzel dauerhaft. Es wird nie wieder verfügbar.",
    "Cambiar la etiqueta retira la anterior permanentemente. Nunca volverá a estar disponible.",
    "Een tag wijzigen maakt de oude tag permanent onbruikbaar. Deze wordt nooit meer beschikbaar.",
    "Cambiare tag ritira quello vecchio per sempre. Non sarà più disponibile.",
    "Changer de tag retire définitivement l’ancien. Il ne sera plus jamais disponible."
  ],
  "Change tag": [
    "Kürzel ändern",
    "Cambiar etiqueta",
    "Tag wijzigen",
    "Cambia tag",
    "Changer le tag"
  ],
  "Tag color": [
    "Kürzelfarbe",
    "Color de etiqueta",
    "Tagkleur",
    "Colore tag",
    "Couleur du tag"
  ],
  "Banner / emblem": [
    "Banner / Emblem",
    "Estandarte / emblema",
    "Banier / embleem",
    "Stendardo / emblema",
    "Bannière / emblème"
  ],
  "Profile border": [
    "Profilrahmen",
    "Borde del perfil",
    "Profielrand",
    "Bordo profilo",
    "Bordure de profil"
  ],
  "Guild name color": [
    "Gildennamenfarbe",
    "Color del nombre del gremio",
    "Gildenaamkleur",
    "Colore nome gilda",
    "Couleur du nom de guilde"
  ],
  "Nameplate": [
    "Namensschild",
    "Placa",
    "Naamplaat",
    "Targhetta",
    "Plaque"
  ],
  "Guild Hall": [
    "Gildenhalle",
    "Sala del gremio",
    "Gildehal",
    "Sala di gilda",
    "Hall de guilde"
  ],
  "Join a Guild to unlock long-term Guild Hall progression.": [
    "Tritt einer Gilde bei, um langfristigen Hallenfortschritt freizuschalten.",
    "Únete a un gremio para desbloquear la progresión a largo plazo de la sala del gremio.",
    "Word lid van een gilde voor langdurige gildehalvoortgang.",
    "Unisciti a una gilda per sbloccare la progressione a lungo termine della sala.",
    "Rejoignez une guilde pour débloquer la progression à long terme de son hall."
  ],
  "GUILD HALL": [
    "GILDENHALLE",
    "SALA DEL GREMIO",
    "GILDEHAL",
    "SALA DI GILDA",
    "HALL DE GUILDE"
  ],
  "Facilities": [
    "Einrichtungen",
    "Instalaciones",
    "Voorzieningen",
    "Strutture",
    "Installations"
  ],
  "Automatic progression": [
    "Automatischer Fortschritt",
    "Progreso automático",
    "Automatische voortgang",
    "Progressione automatica",
    "Progression automatique"
  ],
  "Guild Skill Trees": [
    "Gildenfertigkeitsbäume",
    "Árboles de habilidades del gremio",
    "Gildevaardigheidsbomen",
    "Alberi abilità gilda",
    "Arbres de compétences de guilde"
  ],
  "PROFESSIONS": [
    "BERUFE",
    "PROFESIONES",
    "BEROEPEN",
    "PROFESSIONI",
    "MÉTIERS"
  ],
  "FELLOWSHIP": [
    "GEMEINSCHAFT",
    "COMPAÑERISMO",
    "SAMENWERKING",
    "COMPAGNIA",
    "CAMARADERIE"
  ],
  "VANGUARD": [
    "VORHUT",
    "VANGUARDIA",
    "VOORHOEDE",
    "AVANGUARDIA",
    "AVANT-GARDE"
  ],
  "Trophy Room": [
    "Trophäenraum",
    "Sala de trofeos",
    "Trofeeënkamer",
    "Sala dei trofei",
    "Salle des trophées"
  ],
  "No trophies yet": [
    "Noch keine Trophäen",
    "Aún no hay trofeos",
    "Nog geen trofeeën",
    "Ancora nessun trofeo",
    "Aucun trophée"
  ],
  "GUILD INVITATIONS": [
    "GILDENEINLADUNGEN",
    "INVITACIONES DE GREMIO",
    "GILDE-UITNODIGINGEN",
    "INVITI DI GILDA",
    "INVITATIONS DE GUILDE"
  ],
  "GUILD INVITE": [
    "GILDENEINLADUNG",
    "INVITACIÓN DE GREMIO",
    "GILDE-UITNODIGING",
    "INVITO DI GILDA",
    "INVITATION DE GUILDE"
  ],
  "My guild · online": [
    "Meine Gilde · online",
    "Mi gremio · en línea",
    "Mijn gilde · online",
    "La mia gilda · online",
    "Ma guilde · en ligne"
  ],
  "You have not joined an online guild yet.": [
    "Du bist noch keiner Onlinegilde beigetreten.",
    "Aún no te has unido a un gremio en línea.",
    "Je bent nog geen lid van een online gilde.",
    "Non ti sei ancora unito a una gilda online.",
    "Vous n’avez pas encore rejoint de guilde en ligne."
  ],
  "Refresh my guild": [
    "Meine Gilde aktualisieren",
    "Actualizar mi gremio",
    "Mijn gilde vernieuwen",
    "Aggiorna la mia gilda",
    "Actualiser ma guilde"
  ],
  "GUILD MANAGEMENT": [
    "GILDENVERWALTUNG",
    "GESTIÓN DEL GREMIO",
    "GILDEBEHEER",
    "GESTIONE GILDA",
    "GESTION DE GUILDE"
  ],
  "Member controls and succession safety": [
    "Mitgliederverwaltung und Nachfolgesicherung",
    "Gestión de miembros y sucesión del liderazgo",
    "Ledenbeheer en opvolgingsbescherming",
    "Gestione membri e tutela successione",
    "Gestion des membres et protection de succession"
  ],
  "PENDING APPLICATIONS": [
    "AUSSTEHENDE BEWERBUNGEN",
    "SOLICITUDES PENDIENTES",
    "OPENSTAANDE AANVRAGEN",
    "CANDIDATURE IN ATTESA",
    "CANDIDATURES EN ATTENTE"
  ],
  "GUILD APPLICATION": [
    "GILDENBEWERBUNG",
    "SOLICITUD DE GREMIO",
    "GILDEAANVRAAG",
    "CANDIDATURA DI GILDA",
    "CANDIDATURE DE GUILDE"
  ],
  "No pending applications.": [
    "Keine ausstehenden Bewerbungen.",
    "No hay solicitudes pendientes.",
    "Geen openstaande aanvragen.",
    "Nessuna candidatura in attesa.",
    "Aucune candidature en attente."
  ],
  "OUTGOING INVITES": [
    "GESENDETE EINLADUNGEN",
    "INVITACIONES ENVIADAS",
    "VERSTUURDE UITNODIGINGEN",
    "INVITI INVIATI",
    "INVITATIONS ENVOYÉES"
  ],
  "GUILD INVITE SENT": [
    "GILDENEINLADUNG GESENDET",
    "INVITACIÓN DE GREMIO ENVIADA",
    "GILDE-UITNODIGING VERSTUURD",
    "INVITO DI GILDA INVIATO",
    "INVITATION DE GUILDE ENVOYÉE"
  ],
  "DANGER ZONE": [
    "GEFAHRENBEREICH",
    "ZONA DE PELIGRO",
    "GEVARENZONE",
    "ZONA PERICOLOSA",
    "ZONE DE DANGER"
  ],
  "Disband Guild": [
    "Gilde auflösen",
    "Disolver gremio",
    "Gilde opheffen",
    "Sciogli la gilda",
    "Dissoudre la guilde"
  ],
  "Leave Guild": [
    "Gilde verlassen",
    "Salir del gremio",
    "Gilde verlaten",
    "Lascia la gilda",
    "Quitter la guilde"
  ],
  "Loading Guild Muster…": [
    "Gildenappell wird geladen…",
    "Cargando reunión del gremio…",
    "Gildeappèl laden…",
    "Caricamento adunata di gilda…",
    "Chargement de l’appel de guilde…"
  ],
  "Checking today’s attendance and verified Guild contribution.": [
    "Heutige Anwesenheit und geprüfter Gildenbeitrag werden geladen.",
    "Comprobando la asistencia de hoy y las contribuciones verificadas al gremio.",
    "Aanwezigheid van vandaag en geverifieerde gildebijdrage controleren.",
    "Controllo presenza odierna e contributo verificato.",
    "Vérification de la présence du jour et de la contribution validée."
  ],
  "Guild Muster": [
    "Gildenappell",
    "Reunión del gremio",
    "Gildeappèl",
    "Adunata di gilda",
    "Appel de guilde"
  ],
  "GUILD MUSTER": [
    "GILDENAPPELL",
    "REUNIÓN DEL GREMIO",
    "GILDEAPPÈL",
    "ADUNATA DI GILDA",
    "APPEL DE GUILDE"
  ],
  "Show up. Play normally. Help together.": [
    "Komm vorbei. Spiele normal. Hilf gemeinsam.",
    "Participa. Juega con normalidad. Ayuda en equipo.",
    "Kom langs. Speel normaal. Help samen.",
    "Partecipa. Gioca normalmente. Aiuta insieme.",
    "Participez. Jouez normalement. Aidez ensemble."
  ],
  "Today": [
    "Heute",
    "Hoy",
    "Vandaag",
    "Oggi",
    "Aujourd’hui"
  ],
  "CHECK-IN": [
    "ANWESENHEIT",
    "REGISTRO",
    "AANMELDING",
    "PRESENZA",
    "PRÉSENCE"
  ],
  "COMBAT": [
    "KAMPF",
    "COMBATE",
    "GEVECHT",
    "COMBATTIMENTO",
    "COMBAT"
  ],
  "SKILLING": [
    "FERTIGKEITEN",
    "HABILIDADES",
    "VAARDIGHEDEN",
    "ABILITÀ",
    "COMPÉTENCES"
  ],
  "Your weekly cadence": [
    "Dein Wochenrhythmus",
    "Tu ritmo semanal",
    "Je weekritme",
    "Il tuo ritmo settimanale",
    "Votre rythme hebdomadaire"
  ],
  "WEEKLY GUILD RALLY": [
    "WÖCHENTLICHE GILDENVERSAMMLUNG",
    "MOVILIZACIÓN SEMANAL DEL GREMIO",
    "WEKELIJKSE GILDESAMENKOMST",
    "RADUNO SETTIMANALE DI GILDA",
    "RASSEMBLEMENT HEBDOMADAIRE DE GUILDE"
  ],
  "Rally Marks": [
    "Versammlungsmarken",
    "Marcas de movilización",
    "Samenkomstmerken",
    "Marche raduno",
    "Marques de rassemblement"
  ],
  "CHECKED IN": [
    "ANWESEND",
    "REGISTRADO",
    "AANGEMELD",
    "PRESENTE",
    "PRÉSENT"
  ],
  "MARK TODAY": [
    "MARKE HEUTE",
    "MARCA DE HOY",
    "MERK VANDAAG",
    "MARCA OGGI",
    "MARQUE DU JOUR"
  ],
  "HALL BONUS": [
    "HALLENBONUS",
    "BONIFICACIÓN DE SALA",
    "HALBONUS",
    "BONUS SALA",
    "BONUS DU HALL"
  ],
  "This week’s contributors": [
    "Beitragende dieser Woche",
    "Colaboradores de esta semana",
    "Bijdragers van deze week",
    "Contributori della settimana",
    "Contributeurs de la semaine"
  ],
  "Loading Guild Notice Board…": [
    "Gildentafel wird geladen…",
    "Cargando tablón del gremio…",
    "Gildemededelingen laden…",
    "Caricamento bacheca di gilda…",
    "Chargement du tableau de guilde…"
  ],
  "Syncing the private member bulletin.": [
    "Private Mitgliedermitteilungen werden synchronisiert.",
    "Sincronizando el tablón privado de miembros.",
    "Privéledenbulletin synchroniseren.",
    "Sincronizzazione bollettino privato dei membri.",
    "Synchronisation du bulletin privé des membres."
  ],
  "Guild Notice Board": [
    "Gildenanschlagtafel",
    "Tablón del gremio",
    "Gildemededelingenbord",
    "Bacheca di gilda",
    "Tableau d’affichage de guilde"
  ],
  "MEMBER NOTICE BOARD": [
    "MITGLIEDERANSCHLAGTAFEL",
    "TABLÓN DE MIEMBROS",
    "LEDENMEDEDELINGENBORD",
    "BACHECA MEMBRI",
    "TABLEAU DES MEMBRES"
  ],
  "No notice posted": [
    "Keine Mitteilung veröffentlicht",
    "Sin avisos publicados",
    "Geen bericht geplaatst",
    "Nessun avviso pubblicato",
    "Aucune annonce publiée"
  ],
  "Guild leadership can post a short member-only notice here.": [
    "Die Gildenführung kann hier eine kurze Mitteilung nur für Mitglieder veröffentlichen.",
    "El equipo de liderazgo del gremio puede publicar aquí un aviso breve solo para miembros.",
    "De gildeleiding kan hier een kort bericht voor leden plaatsen.",
    "La guida può pubblicare qui un breve avviso riservato ai membri.",
    "La direction peut publier ici une courte annonce réservée aux membres."
  ],
  "Guild Notice Board text": [
    "Text der Gildentafel",
    "Texto del tablón del gremio",
    "Tekst gildemededelingenbord",
    "Testo bacheca gilda",
    "Texte du tableau de guilde"
  ],
  "Raid notes, weekly priorities, Guild reminders…": [
    "Raidnotizen, Wochenprioritäten, Gildenerinnerungen…",
    "Notas de incursión, prioridades semanales, recordatorios…",
    "Raidnotities, weekprioriteiten, gildeherinneringen…",
    "Note incursione, priorità settimanali, promemoria…",
    "Notes de raid, priorités hebdomadaires, rappels de guilde…"
  ],
  "Visible to Guild members only · blank text clears the notice.": [
    "Nur für Gildenmitglieder sichtbar · leerer Text löscht die Mitteilung.",
    "Visible solo para miembros del gremio · deja el texto en blanco para borrar el aviso.",
    "Alleen zichtbaar voor gildeleden · lege tekst wist het bericht.",
    "Visibile solo ai membri · il testo vuoto cancella l’avviso.",
    "Visible uniquement par les membres · un texte vide efface l’annonce."
  ],
  "Read-only · Your Guild role cannot edit the Notice Board.": [
    "Schreibgeschützt · Deine Gildenrolle darf die Tafel nicht bearbeiten.",
    "Solo lectura · Tu rol en el gremio no permite editar el tablón de avisos.",
    "Alleen-lezen · Je gilderol mag het bord niet bewerken.",
    "Sola lettura · Il tuo ruolo non può modificare la bacheca.",
    "Lecture seule · Votre rôle ne peut pas modifier le tableau."
  ],
  "Loading Guild Projects…": [
    "Gildenprojekte werden geladen…",
    "Cargando proyectos de gremio…",
    "Gildeprojecten laden…",
    "Caricamento progetti di gilda…",
    "Chargement des projets de guilde…"
  ],
  "Syncing shared Project progress and recent Guild activity.": [
    "Gemeinsamer Projektfortschritt und Gildenaktivität werden synchronisiert.",
    "Sincronizando progreso de proyectos y actividad reciente.",
    "Gezamenlijke projectvoortgang en recente activiteit synchroniseren.",
    "Sincronizzazione progressi dei progetti e attività recente.",
    "Synchronisation des projets communs et de l’activité récente."
  ],
  "Join a Guild to view shared Projects and recent Guild activity.": [
    "Tritt einer Gilde bei, um gemeinsame Projekte und aktuelle Aktivität zu sehen.",
    "Únete a un gremio para ver proyectos compartidos y actividad reciente.",
    "Word lid van een gilde voor gezamenlijke projecten en recente activiteit.",
    "Unisciti a una gilda per vedere progetti comuni e attività recente.",
    "Rejoignez une guilde pour voir les projets communs et l’activité récente."
  ],
  "GUILD PROJECTS": [
    "GILDENPROJEKTE",
    "PROYECTOS DE GREMIO",
    "GILDEPROJECTEN",
    "PROGETTI DI GILDA",
    "PROJETS DE GUILDE"
  ],
  "Shared Progress": [
    "Gemeinsamer Fortschritt",
    "Progreso compartido",
    "Gezamenlijke voortgang",
    "Progressi condivisi",
    "Progression commune"
  ],
  "LIVE": [
    "LIVE",
    "EN VIVO",
    "LIVE",
    "LIVE",
    "EN DIRECT"
  ],
  "NEXT WEEKLY PROJECT": [
    "NÄCHSTES WOCHENPROJEKT",
    "PRÓXIMO PROYECTO SEMANAL",
    "VOLGEND WEEKPROJECT",
    "PROSSIMO PROGETTO SETTIMANALE",
    "PROCHAIN PROJET HEBDOMADAIRE"
  ],
  "1 vote per member": [
    "1 Stimme pro Mitglied",
    "1 voto por miembro",
    "1 stem per lid",
    "1 voto per membro",
    "1 vote par membre"
  ],
  "Recent completions": [
    "Letzte Abschlüsse",
    "Finalizaciones recientes",
    "Recente voltooiingen",
    "Completamenti recenti",
    "Achèvements récents"
  ],
  "Guild Activity": [
    "Gildenaktivität",
    "Actividad del gremio",
    "Gildeactiviteit",
    "Attività della gilda",
    "Activité de guilde"
  ],
  "YOUR VOTE": [
    "DEINE STIMME",
    "TU VOTO",
    "JOUW STEM",
    "IL TUO VOTO",
    "VOTRE VOTE"
  ],
  "View details ›": [
    "Details ansehen ›",
    "Ver detalles ›",
    "Details bekijken ›",
    "Vedi dettagli ›",
    "Voir les détails ›"
  ],
  "Weekly Guild PvE": [
    "Wöchentliches Gilden-PvE",
    "JcE semanal de gremio",
    "Wekelijkse gilde-PvE",
    "PvE settimanale di gilda",
    "JcE hebdomadaire de guilde"
  ],
  "WEEKLY PROJECT": [
    "WOCHENPROJEKT",
    "PROYECTO SEMANAL",
    "WEEKPROJECT",
    "PROGETTO SETTIMANALE",
    "PROJET HEBDOMADAIRE"
  ],
  "Guild Project": [
    "Gildenprojekt",
    "Proyecto de gremio",
    "Gildeproject",
    "Progetto di gilda",
    "Projet de guilde"
  ],
  "Contribute 100 points": [
    "100 Punkte beitragen",
    "Aportar 100 puntos",
    "100 punten bijdragen",
    "Contribuisci 100 punti",
    "Contribuer 100 points"
  ],
  "GUILD BOSS": [
    "GILDENBOSS",
    "JEFE DE GREMIO",
    "GILDEBAAS",
    "BOSS DI GILDA",
    "BOSS DE GUILDE"
  ],
  "Weekly Boss": [
    "Wochenboss",
    "Jefe semanal",
    "Weekbaas",
    "Boss settimanale",
    "Boss hebdomadaire"
  ],
  "Deal 1,000 boss damage": [
    "1.000 Bossschaden verursachen",
    "Infligir 1.000 de daño al jefe",
    "1.000 baasschade toebrengen",
    "Infliggi 1.000 danni al boss",
    "Infliger 1 000 dégâts au boss"
  ],
  "PARTY EVENT": [
    "GRUPPENEVENT",
    "EVENTO DE GRUPO",
    "GROEPSEVENEMENT",
    "EVENTO DI GRUPPO",
    "ÉVÉNEMENT DE GROUPE"
  ],
  "No active Party Event": [
    "Kein aktives Gruppenevent",
    "Sin evento de grupo activo",
    "Geen actief groepsevenement",
    "Nessun evento di gruppo attivo",
    "Aucun événement de groupe actif"
  ],
  "RANK": [
    "RANG",
    "RANGO",
    "RANG",
    "POSIZIONE",
    "RANG"
  ],
  "YOUR POINTS": [
    "DEINE PUNKTE",
    "TUS PUNTOS",
    "JOUW PUNTEN",
    "I TUOI PUNTI",
    "VOS POINTS"
  ],
  "PARTY SCORE": [
    "GRUPPENPUNKTE",
    "PUNTUACIÓN DEL GRUPO",
    "GROEPSSCORE",
    "PUNTEGGIO GRUPPO",
    "SCORE DU GROUPE"
  ],
  "Find / Create a Party": [
    "Gruppe suchen / gründen",
    "Buscar / crear grupo",
    "Groep zoeken / maken",
    "Trova / crea gruppo",
    "Trouver / créer un groupe"
  ],
  "Contribution": [
    "Beitrag",
    "Contribución",
    "Bijdrage",
    "Contributo",
    "Contribution"
  ],
  "Leaderboard": [
    "Rangliste",
    "Clasificación",
    "Ranglijst",
    "Classifica",
    "Classement"
  ],
  "RANKING QUALIFICATION": [
    "RANGLISTENQUALIFIKATION",
    "REQUISITOS DE CLASIFICACIÓN",
    "RANGLIJSTKWALIFICATIE",
    "QUALIFICAZIONE CLASSIFICA",
    "QUALIFICATION AU CLASSEMENT"
  ],
  "Personal": [
    "Persönlich",
    "Personal",
    "Persoonlijk",
    "Personale",
    "Personnel"
  ],
  "Claim": [
    "Abholen",
    "Reclamar",
    "Ophalen",
    "Riscatta",
    "Réclamer"
  ],
  "Party points": [
    "Gruppenpunkte",
    "Puntos de grupo",
    "Groepspunten",
    "Punti gruppo",
    "Points de groupe"
  ],
  "Claim Final Ranking Reward": [
    "Endrangbelohnung abholen",
    "Reclamar recompensa final de clasificación",
    "Eindrangbeloning ophalen",
    "Riscatta ricompensa classifica finale",
    "Réclamer la récompense du classement final"
  ],
  "PARTY LEADERBOARD": [
    "GRUPPENRANGLISTE",
    "CLASIFICACIÓN DE GRUPOS",
    "GROEPSRANGLIJST",
    "CLASSIFICA GRUPPI",
    "CLASSEMENT DES GROUPES"
  ],
  "PARTY": [
    "GRUPPE",
    "GRUPO",
    "GROEP",
    "GRUPPO",
    "GROUPE"
  ],
  "Create Party": [
    "Gruppe gründen",
    "Crear grupo",
    "Groep maken",
    "Crea gruppo",
    "Créer un groupe"
  ],
  "Party Chat": [
    "Gruppenchat",
    "Chat de grupo",
    "Groepschat",
    "Chat di gruppo",
    "Discussion de groupe"
  ],
  "PARTY MEMBERS": [
    "GRUPPENMITGLIEDER",
    "MIEMBROS DEL GRUPO",
    "GROEPSLEDEN",
    "MEMBRI GRUPPO",
    "MEMBRES DU GROUPE"
  ],
  "Lead": [
    "Führung",
    "Liderar",
    "Leiden",
    "Guida",
    "Diriger"
  ],
  "Kick": [
    "Entfernen",
    "Expulsar",
    "Verwijderen",
    "Espelli",
    "Exclure"
  ],
  "PARTY CONTRACTS": [
    "GRUPPENVERTRÄGE",
    "CONTRATOS DE GRUPO",
    "GROEPSCONTRACTEN",
    "CONTRATTI DI GRUPPO",
    "CONTRATS DE GROUPE"
  ],
  "Shared weekly progress. Personal minimums prevent zero-contribution rewards.": [
    "Gemeinsamer Wochenfortschritt. Persönliche Mindestbeiträge verhindern Belohnungen ohne Beitrag.",
    "Progreso semanal compartido. Los mínimos personales impiden recompensas sin contribuir.",
    "Gezamenlijke weekvoortgang. Persoonlijke minima voorkomen beloningen zonder bijdrage.",
    "Progressi settimanali condivisi. I minimi personali impediscono premi senza contributo.",
    "Progression hebdomadaire commune. Les minimums personnels empêchent les récompenses sans contribution."
  ],
  "No active Contract right now.": [
    "Derzeit kein aktiver Vertrag.",
    "No hay contrato activo ahora.",
    "Momenteel geen actief contract.",
    "Nessun contratto attivo al momento.",
    "Aucun contrat actif actuellement."
  ],
  "Post my LFG": [
    "Gruppensuche veröffentlichen",
    "Publicar búsqueda de grupo",
    "Mijn groepszoekbericht plaatsen",
    "Pubblica ricerca gruppo",
    "Publier ma recherche de groupe"
  ],
  "Post Party LFM": [
    "Mitgliedersuche veröffentlichen",
    "Publicar búsqueda de miembros",
    "Ledenzoekbericht plaatsen",
    "Pubblica ricerca membri",
    "Publier une recherche de membres"
  ],
  "No fresh posts match these filters.": [
    "Keine neuen Anzeigen passen zu diesen Filtern.",
    "Ningún anuncio reciente coincide con estos filtros.",
    "Geen nieuwe berichten voldoen aan deze filters.",
    "Nessun annuncio recente corrisponde ai filtri.",
    "Aucune annonce récente ne correspond aux filtres."
  ],
  "LOOKING FOR GROUP": [
    "GRUPPENSUCHE",
    "BUSCANDO GRUPO",
    "GROEP ZOEKEN",
    "RICERCA GRUPPO",
    "RECHERCHE DE GROUPE"
  ],
  "Party Board": [
    "Gruppentafel",
    "Tablón de grupos",
    "Groepsbord",
    "Bacheca gruppi",
    "Tableau des groupes"
  ],
  "Parties LF Members": [
    "Gruppen suchen Mitglieder",
    "Grupos buscan miembros",
    "Groepen zoeken leden",
    "Gruppi cercano membri",
    "Groupes cherchant des membres"
  ],
  "Players LFG": [
    "Spieler suchen Gruppen",
    "Jugadores buscan grupo",
    "Spelers zoeken groep",
    "Giocatori cercano gruppo",
    "Joueurs cherchant un groupe"
  ],
  "Request Join": [
    "Beitritt anfragen",
    "Solicitar acceso",
    "Toetreding aanvragen",
    "Richiedi accesso",
    "Demander à rejoindre"
  ],
  "NEW RECRUITMENT POST": [
    "NEUE REKRUTIERUNGSANZEIGE",
    "NUEVO ANUNCIO DE RECLUTAMIENTO",
    "NIEUW WERVINGSBERICHT",
    "NUOVO ANNUNCIO RECLUTAMENTO",
    "NOUVELLE ANNONCE DE RECRUTEMENT"
  ],
  "Keep it concise. One active advert per type; refresh or replacement is available every 6 hours.": [
    "Halte dich kurz. Eine aktive Anzeige je Typ; alle 6 Stunden aktualisierbar oder ersetzbar.",
    "Sé breve. Un anuncio activo por tipo; se puede actualizar o reemplazar cada 6 horas.",
    "Houd het kort. Eén actieve advertentie per type; elke 6 uur vernieuwen of vervangen.",
    "Sii conciso. Un annuncio attivo per tipo; aggiornabile o sostituibile ogni 6 ore.",
    "Soyez concis. Une annonce active par type ; actualisation ou remplacement toutes les 6 heures."
  ],
  "MESSAGE": [
    "NACHRICHT",
    "MENSAJE",
    "BERICHT",
    "MESSAGGIO",
    "MESSAGE"
  ],
  "Advert title": [
    "Anzeigentitel",
    "Título del anuncio",
    "Advertentietitel",
    "Titolo annuncio",
    "Titre de l’annonce"
  ],
  "Short title": [
    "Kurzer Titel",
    "Título breve",
    "Korte titel",
    "Titolo breve",
    "Titre court"
  ],
  "Advert description": [
    "Anzeigenbeschreibung",
    "Descripción del anuncio",
    "Advertentiebeschrijving",
    "Descrizione annuncio",
    "Description de l’annonce"
  ],
  "Activities, availability and what you enjoy": [
    "Aktivitäten, Verfügbarkeit und Vorlieben",
    "Actividades, disponibilidad y gustos",
    "Activiteiten, beschikbaarheid en wat je leuk vindt",
    "Attività, disponibilità e preferenze",
    "Activités, disponibilité et préférences"
  ],
  "DISCOVERY TAGS": [
    "SUCHMERKMALE",
    "ETIQUETAS DE BÚSQUEDA",
    "ZOEKLABELS",
    "TAG DI RICERCA",
    "TAGS DE RECHERCHE"
  ],
  "PACE": [
    "TEMPO",
    "RITMO",
    "TEMPO",
    "RITMO",
    "RYTHME"
  ],
  "Current objective · optional": [
    "Aktuelles Ziel · optional",
    "Objetivo actual · opcional",
    "Huidig doel · optioneel",
    "Obiettivo attuale · facoltativo",
    "Objectif actuel · facultatif"
  ],
  "AUTO-EXPIRES": [
    "LÄUFT AUTOMATISCH AB",
    "CADUCA AUTOMÁTICAMENTE",
    "VERLOOPT AUTOMATISCH",
    "SCADENZA AUTOMATICA",
    "EXPIRATION AUTOMATIQUE"
  ],
  "Search recruitment": [
    "Rekrutierung durchsuchen",
    "Buscar reclutamiento",
    "Werving doorzoeken",
    "Cerca reclutamento",
    "Rechercher un recrutement"
  ],
  "Search adverts": [
    "Anzeigen suchen",
    "Buscar anuncios",
    "Advertenties zoeken",
    "Cerca annunci",
    "Rechercher des annonces"
  ],
  "RECRUITMENT FILTERS": [
    "REKRUTIERUNGSFILTER",
    "FILTROS DE RECLUTAMIENTO",
    "WERVINGSFILTERS",
    "FILTRI RECLUTAMENTO",
    "FILTRES DE RECRUTEMENT"
  ],
  "Clear": [
    "Leeren",
    "Limpiar",
    "Wissen",
    "Svuota",
    "Effacer"
  ],
  "POST TYPE": [
    "ANZEIGENTYP",
    "TIPO DE ANUNCIO",
    "BERICHTTYPE",
    "TIPO DI ANNUNCIO",
    "TYPE D’ANNONCE"
  ],
  "Open Party spots only": [
    "Nur freie Gruppenplätze",
    "Solo grupos con plazas libres",
    "Alleen vrije groepsplekken",
    "Solo posti liberi nel gruppo",
    "Places de groupe libres uniquement"
  ],
  "Hide full LFM posts.": [
    "Volle Mitgliedersuchen ausblenden.",
    "Ocultar anuncios de grupos llenos.",
    "Volle groepsadvertenties verbergen.",
    "Nascondi annunci di gruppi pieni.",
    "Masquer les annonces de groupes complets."
  ],
  "Only Parties with open spots": [
    "Nur Gruppen mit freien Plätzen",
    "Solo grupos con espacios libres",
    "Alleen groepen met vrije plekken",
    "Solo gruppi con posti liberi",
    "Uniquement les groupes avec places libres"
  ],
  "OPEN DETAILS ›": [
    "DETAILS ÖFFNEN ›",
    "ABRIR DETALLES ›",
    "DETAILS OPENEN ›",
    "APRI DETTAGLI ›",
    "OUVRIR LES DÉTAILS ›"
  ],
  "OPEN": [
    "OFFEN",
    "ABIERTO",
    "OPEN",
    "APERTO",
    "OUVERT"
  ],
  "SHARED WORLD": [
    "GEMEINSAME WELT",
    "MUNDO COMPARTIDO",
    "GEDEELDE WERELD",
    "MONDO CONDIVISO",
    "MONDE PARTAGÉ"
  ],
  "ARENA FORMATION": [
    "ARENAFORMATION",
    "FORMACIÓN DE ARENA",
    "ARENAFORMATIE",
    "FORMAZIONE ARENA",
    "FORMATION D’ARÈNE"
  ],
  "3v3 combat preview": [
    "3-gegen-3-Kampfvorschau",
    "Vista previa de combate 3c3",
    "3-tegen-3-gevechtsvoorbeeld",
    "Anteprima combattimento 3 contro 3",
    "Aperçu du combat 3 contre 3"
  ],
  "ROUND 1 · FRONT LANE": [
    "RUNDE 1 · VORDERE REIHE",
    "RONDA 1 · FILA DELANTERA",
    "RONDE 1 · VOORSTE RIJ",
    "TURNO 1 · FILA ANTERIORE",
    "MANCHE 1 · LIGNE AVANT"
  ],
  "✦ Companion snapshot": [
    "✦ Begleiterabbild",
    "✦ Instantánea de compañero",
    "✦ Metgezelmomentopname",
    "✦ Istantanea compagno",
    "✦ Instantané de compagnon"
  ],
  "COMBAT INSPECT": [
    "KAMPFDETAILS",
    "DETALLES DE COMBATE",
    "GEVECHTSDETAILS",
    "DETTAGLI COMBATTIMENTO",
    "DÉTAILS DU COMBAT"
  ],
  "Close combat details": [
    "Kampfdetails schließen",
    "Cerrar detalles de combate",
    "Gevechtsdetails sluiten",
    "Chiudi dettagli combattimento",
    "Fermer les détails du combat"
  ],
  "HP": [
    "LP",
    "PV",
    "HP",
    "PV",
    "PV"
  ],
  "BARRIER": [
    "BARRIERE",
    "BARRERA",
    "BARRIÈRE",
    "BARRIERA",
    "BARRIÈRE"
  ],
  "PHASE": [
    "PHASE",
    "FASE",
    "FASE",
    "FASE",
    "PHASE"
  ],
  "COMPANION": [
    "BEGLEITER",
    "COMPAÑERO",
    "METGEZEL",
    "COMPAGNO",
    "COMPAGNON"
  ],
  "ACTIVE EFFECTS": [
    "AKTIVE EFFEKTE",
    "EFECTOS ACTIVOS",
    "ACTIEVE EFFECTEN",
    "EFFETTI ATTIVI",
    "EFFETS ACTIFS"
  ],
  "No active timed effects at this replay moment.": [
    "Keine aktiven zeitlich begrenzten Effekte an dieser Stelle der Wiederholung.",
    "No hay efectos temporales activos en este momento de la repetición.",
    "Geen actieve tijdelijke effecten op dit herhalingsmoment.",
    "Nessun effetto temporaneo attivo in questo momento del replay.",
    "Aucun effet temporaire actif à cet instant du replay."
  ],
  "GEM": [
    "EDELSTEIN",
    "GEMA",
    "EDELSTEEN",
    "GEMMA",
    "GEMME"
  ],
  "DOWN": [
    "BESIEGT",
    "CAÍDO",
    "NEER",
    "CADUTO",
    "À TERRE"
  ],
  "LOW": [
    "NIEDRIG",
    "BAJO",
    "LAAG",
    "BASSO",
    "FAIBLE"
  ],
  "Entry": [
    "Zutritt",
    "Entrada",
    "Toegang",
    "Ingresso",
    "Entrée"
  ],
  "Mechanic": [
    "Mechanik",
    "Mecánica",
    "Mechaniek",
    "Meccanica",
    "Mécanique"
  ],
  "Objective": [
    "Ziel",
    "Objetivo",
    "Doel",
    "Obiettivo",
    "Objectif"
  ],
  "SEASONAL EVENT EXPEDITION": [
    "SAISONALE EVENTEXPEDITION",
    "EXPEDICIÓN DE EVENTO ESTACIONAL",
    "SEIZOENSEVENEMENTEXPEDITIE",
    "SPEDIZIONE EVENTO STAGIONALE",
    "EXPÉDITION D’ÉVÉNEMENT SAISONNIER"
  ],
  "Route": [
    "Route",
    "Ruta",
    "Route",
    "Percorso",
    "Parcours"
  ],
  "LIVE MATCHMAKING": [
    "LIVE-SPIELERSUCHE",
    "EMPAREJAMIENTO EN VIVO",
    "LIVE-MATCHMAKING",
    "MATCHMAKING LIVE",
    "RECHERCHE DE GROUPE EN DIRECT"
  ],
  "Find a dungeon party": [
    "Dungeongruppe suchen",
    "Buscar grupo de mazmorra",
    "Kerkergroep zoeken",
    "Trova gruppo dungeon",
    "Trouver un groupe de donjon"
  ],
  "Back to expeditions": [
    "Zurück zu Expeditionen",
    "Volver a expediciones",
    "Terug naar expedities",
    "Torna alle spedizioni",
    "Retour aux expéditions"
  ],
  "A live party of one Tank, two Damage, and one Support.": [
    "Eine Live-Gruppe aus einem Tank, zwei Schadensrollen und einer Unterstützung.",
    "Un grupo en vivo de un tanque, dos de daño y un apoyo.",
    "Een live-groep van één tank, twee schade en één ondersteuning.",
    "Un gruppo Live con un tank, due danni e un supporto.",
    "Un groupe en direct avec un tank, deux dégâts et un soutien."
  ],
  "Keep this screen open while searching. Server time controls every deadline.": [
    "Lass diesen Bildschirm während der Suche geöffnet. Alle Fristen richten sich nach der Serverzeit.",
    "Mantén esta pantalla abierta al buscar. El servidor controla todos los plazos.",
    "Houd dit scherm open tijdens het zoeken. Servertijd bepaalt alle termijnen.",
    "Tieni aperta questa schermata durante la ricerca. Il tempo server controlla le scadenze.",
    "Gardez cet écran ouvert pendant la recherche. L’heure du serveur détermine les délais."
  ],
  "Retry connection": [
    "Verbindung erneut versuchen",
    "Reintentar conexión",
    "Verbinding opnieuw proberen",
    "Riprova connessione",
    "Réessayer la connexion"
  ],
  "Pending action saved": [
    "Ausstehende Aktion gespeichert",
    "Acción pendiente guardada",
    "Openstaande actie opgeslagen",
    "Azione in sospeso salvata",
    "Action en attente enregistrée"
  ],
  "Your last matchmaking action will be retried safely against the server.": [
    "Deine letzte Suchaktion wird sicher beim Server wiederholt.",
    "Tu última acción de emparejamiento se reintentará de forma segura.",
    "Je laatste matchmakingactie wordt veilig opnieuw geprobeerd op de server.",
    "L’ultima azione di matchmaking sarà ritentata in sicurezza sul server.",
    "Votre dernière action de recherche sera réessayée en toute sécurité sur le serveur."
  ],
  "Retry pending action": [
    "Ausstehende Aktion wiederholen",
    "Reintentar acción pendiente",
    "Openstaande actie opnieuw proberen",
    "Riprova azione in sospeso",
    "Réessayer l’action en attente"
  ],
  "Restoring your matchmaking session…": [
    "Suchsitzung wird wiederhergestellt…",
    "Restaurando sesión de emparejamiento…",
    "Matchmakingsessie herstellen…",
    "Ripristino sessione matchmaking…",
    "Restauration de la session de recherche…"
  ],
  "SEARCHING": [
    "SUCHE",
    "BUSCANDO",
    "ZOEKEN",
    "RICERCA",
    "RECHERCHE"
  ],
  "Building your party": [
    "Gruppe wird zusammengestellt",
    "Formando tu grupo",
    "Je groep samenstellen",
    "Formazione del gruppo",
    "Formation de votre groupe"
  ],
  "IN QUEUE": [
    "IN WARTESCHLANGE",
    "EN COLA",
    "IN WACHTRIJ",
    "IN CODA",
    "EN FILE"
  ],
  "The matcher is looking for the remaining roles. You can cancel at any time.": [
    "Die Suche sucht die fehlenden Rollen. Du kannst jederzeit abbrechen.",
    "Se están buscando los roles restantes. Puedes cancelar cuando quieras.",
    "De zoeker zoekt de ontbrekende rollen. Je kunt altijd annuleren.",
    "La ricerca cerca i ruoli mancanti. Puoi annullare in qualsiasi momento.",
    "La recherche attend les rôles manquants. Vous pouvez annuler à tout moment."
  ],
  "Cancel search": [
    "Suche abbrechen",
    "Cancelar búsqueda",
    "Zoeken annuleren",
    "Annulla ricerca",
    "Annuler la recherche"
  ],
  "MATCH FOUND": [
    "GRUPPE GEFUNDEN",
    "GRUPO ENCONTRADO",
    "GROEP GEVONDEN",
    "GRUPPO TROVATO",
    "GROUPE TROUVÉ"
  ],
  "Your party is being assembled": [
    "Deine Gruppe wird zusammengestellt",
    "Tu grupo se está formando",
    "Je groep wordt samengesteld",
    "Il gruppo si sta formando",
    "Votre groupe est en cours de formation"
  ],
  "The server reserved a compatible roster. Loading the ready check now…": [
    "Der Server hat eine passende Gruppe reserviert. Bereitschaftsprüfung wird geladen…",
    "El servidor reservó un grupo compatible. Cargando confirmación…",
    "De server heeft een geschikte groep gereserveerd. Gereedheidscontrole laden…",
    "Il server ha riservato un gruppo compatibile. Caricamento conferma…",
    "Le serveur a réservé un groupe compatible. Chargement de la confirmation…"
  ],
  "No active search": [
    "Keine aktive Suche",
    "Sin búsqueda activa",
    "Geen actieve zoekopdracht",
    "Nessuna ricerca attiva",
    "Aucune recherche active"
  ],
  "Return to the expedition menu and start Quick Match or join a Live group post.": [
    "Kehre zum Expeditionsmenü zurück und starte die Schnellsuche oder tritt einer Live-Anzeige bei.",
    "Vuelve al menú de expediciones e inicia la búsqueda rápida o únete a un anuncio en vivo.",
    "Ga terug naar het expeditiemenu en start snelzoeken of sluit aan bij een live-groepsbericht.",
    "Torna al menu spedizioni e avvia la ricerca rapida o unisciti a un annuncio Live.",
    "Retournez au menu des expéditions pour lancer la recherche rapide ou rejoindre une annonce en direct."
  ],
  "Search ended": [
    "Suche beendet",
    "Búsqueda finalizada",
    "Zoekopdracht beëindigd",
    "Ricerca terminata",
    "Recherche terminée"
  ],
  "Your party search has ended. You can safely return to the expedition menu and start again.": [
    "Deine Gruppensuche ist beendet. Du kannst zum Expeditionsmenü zurückkehren und neu starten.",
    "La búsqueda de grupo terminó. Puedes volver al menú de expediciones y empezar de nuevo.",
    "Je groepszoekopdracht is beëindigd. Je kunt terug naar het expeditiemenu en opnieuw beginnen.",
    "La ricerca è terminata. Puoi tornare al menu spedizioni e ricominciare.",
    "La recherche de groupe est terminée. Vous pouvez revenir au menu des expéditions et recommencer."
  ],
  "LIVE QUICK MATCH": [
    "LIVE-SCHNELLSUCHE",
    "BÚSQUEDA RÁPIDA EN VIVO",
    "LIVE-SNELZOEKEN",
    "RICERCA RAPIDA LIVE",
    "RECHERCHE RAPIDE EN DIRECT"
  ],
  "Any eligible dungeon": [
    "Jeder berechtigte Dungeon",
    "Cualquier mazmorra válida",
    "Elke geschikte kerker",
    "Qualsiasi dungeon idoneo",
    "Tout donjon éligible"
  ],
  "FASTEST POOL": [
    "SCHNELLSTE SUCHE",
    "COLA MÁS RÁPIDA",
    "SNELSTE WACHTRIJ",
    "CODA PIÙ VELOCE",
    "FILE LA PLUS RAPIDE"
  ],
  "Quick Match": [
    "Schnellsuche",
    "Búsqueda rápida",
    "Snelzoeken",
    "Ricerca rapida",
    "Recherche rapide"
  ],
  "LIVE GROUP BOARD": [
    "LIVE-GRUPPENTAFEL",
    "TABLÓN DE GRUPOS EN VIVO",
    "LIVE-GROEPSBORD",
    "BACHECA GRUPPI LIVE",
    "TABLEAU DES GROUPES EN DIRECT"
  ],
  "30-minute LFG posts": [
    "Gruppensuche für 30 Minuten",
    "Anuncios de grupo de 30 minutos",
    "Groepsberichten van 30 minuten",
    "Annunci gruppo da 30 minuti",
    "Annonces de groupe de 30 minutes"
  ],
  "DUNGEON": [
    "DUNGEON",
    "MAZMORRA",
    "KERKER",
    "DUNGEON",
    "DONJON"
  ],
  "OPTIONAL NOTE": [
    "OPTIONALE NOTIZ",
    "NOTA OPCIONAL",
    "OPTIONELE NOTITIE",
    "NOTA FACOLTATIVA",
    "NOTE FACULTATIVE"
  ],
  "Co-op LFG note": [
    "Notiz zur Koop-Gruppensuche",
    "Nota de búsqueda cooperativa",
    "Coöpgroepsnotitie",
    "Nota ricerca gruppo cooperativo",
    "Note de recherche de groupe coopératif"
  ],
  "Starting now, chill run, learning boss…": [
    "Starten jetzt, entspannter Lauf, Boss lernen…",
    "Empezando ahora, partida tranquila, aprendiendo jefe…",
    "Nu starten, ontspannen run, baas leren…",
    "Si parte ora, partita tranquilla, impariamo il boss…",
    "Départ maintenant, partie détendue, découverte du boss…"
  ],
  "Join this search": [
    "Dieser Suche beitreten",
    "Unirse a esta búsqueda",
    "Aansluiten bij deze zoekopdracht",
    "Unisciti alla ricerca",
    "Rejoindre cette recherche"
  ],
  "No other Live LFG posts right now. Quick Match is still available.": [
    "Derzeit keine weiteren Live-Anzeigen. Die Schnellsuche ist verfügbar.",
    "No hay otros anuncios en vivo. La búsqueda rápida sigue disponible.",
    "Momenteel geen andere live-groepsberichten. Snelzoeken blijft beschikbaar.",
    "Nessun altro annuncio Live al momento. La ricerca rapida resta disponibile.",
    "Aucune autre annonce en direct. La recherche rapide reste disponible."
  ],
  "Your party is resolving this room. Progress is saved online.": [
    "Deine Gruppe schließt diesen Raum ab. Der Fortschritt wird online gespeichert.",
    "Tu grupo está resolviendo esta sala. El progreso se guarda en línea.",
    "Je groep werkt deze kamer af. Voortgang wordt online opgeslagen.",
    "Il gruppo sta risolvendo la stanza. I progressi sono salvati online.",
    "Votre groupe résout cette salle. La progression est sauvegardée en ligne."
  ],
  "PVE INTEL": [
    "PVE-INFORMATIONEN",
    "INFORMACIÓN JCE",
    "PVE-INFORMATIE",
    "INFORMAZIONI PVE",
    "RENSEIGNEMENTS JCE"
  ],
  "Refresh saved progress": [
    "Gespeicherten Fortschritt aktualisieren",
    "Actualizar progreso guardado",
    "Opgeslagen voortgang vernieuwen",
    "Aggiorna progressi salvati",
    "Actualiser la progression sauvegardée"
  ],
  "Expedition Marks collected.": [
    "Expeditionsmarken abgeholt.",
    "Marcas de expedición recogidas.",
    "Expeditiemerken opgehaald.",
    "Marche spedizione raccolte.",
    "Marques d’expédition récupérées."
  ],
  "Collect expedition reward": [
    "Expeditionsbelohnung abholen",
    "Reclamar recompensa de expedición",
    "Expeditiebeloning ophalen",
    "Raccogli ricompensa spedizione",
    "Récupérer la récompense d’expédition"
  ],
  "SECURED": [
    "GESICHERT",
    "ASEGURADO",
    "VEILIGGESTELD",
    "ASSICURATO",
    "SÉCURISÉ"
  ],
  "Previous combat event": [
    "Vorheriges Kampfereignis",
    "Evento de combate anterior",
    "Vorige gevechtsgebeurtenis",
    "Evento combattimento precedente",
    "Événement de combat précédent"
  ],
  "Next combat event": [
    "Nächstes Kampfereignis",
    "Siguiente evento de combate",
    "Volgende gevechtsgebeurtenis",
    "Evento combattimento successivo",
    "Événement de combat suivant"
  ],
  "Skip combat replay to result": [
    "Kampfwiederholung zum Ergebnis überspringen",
    "Saltar repetición al resultado",
    "Gevechtsherhaling overslaan naar resultaat",
    "Salta replay al risultato",
    "Passer le replay au résultat"
  ],
  "Skip →": [
    "Überspringen →",
    "Saltar →",
    "Overslaan →",
    "Salta →",
    "Passer →"
  ],
  "PARTY CONTRIBUTION": [
    "GRUPPENBEITRAG",
    "CONTRIBUCIÓN DEL GRUPO",
    "GROEPSBIJDRAGE",
    "CONTRIBUTO GRUPPO",
    "CONTRIBUTION DU GROUPE"
  ],
  "authoritative totals": [
    "Serverbestätigte Summen",
    "Totales del servidor",
    "Servertotalen",
    "Totali del server",
    "Totaux du serveur"
  ],
  "Replay combat recap": [
    "Kampfzusammenfassung abspielen",
    "Reproducir resumen de combate",
    "Gevechtssamenvatting herhalen",
    "Riproduci riepilogo combattimento",
    "Rejouer le résumé du combat"
  ],
  "↻ Replay encounter": [
    "↻ Begegnung wiederholen",
    "↻ Repetir encuentro",
    "↻ Gevecht herhalen",
    "↻ Ripeti scontro",
    "↻ Rejouer la rencontre"
  ],
  "FINAL BOSS PLAN": [
    "ENDBOSSPLAN",
    "PLAN DEL JEFE FINAL",
    "EINDBAASPLAN",
    "PIANO BOSS FINALE",
    "PLAN DU BOSS FINAL"
  ],
  "PHASE TRACKER": [
    "PHASENÜBERSICHT",
    "SEGUIMIENTO DE FASES",
    "FASEOVERZICHT",
    "TRACCIAMENTO FASI",
    "SUIVI DES PHASES"
  ],
  "OBJECTIVE": [
    "ZIEL",
    "OBJETIVO",
    "DOEL",
    "OBIETTIVO",
    "OBJECTIF"
  ],
  "CAST TELEGRAPHS": [
    "ZAUBERANKÜNDIGUNGEN",
    "AVISOS DE LANZAMIENTO",
    "SPREUKWAARSCHUWINGEN",
    "AVVISI LANCIO",
    "ANNONCES D’INCANTATION"
  ],
  "SUPPRESSED BY YOUR RUN": [
    "DURCH DEINEN LAUF UNTERDRÜCKT",
    "SUPRIMIDO POR TU PARTIDA",
    "ONDERDRUKT DOOR JE RUN",
    "SOPPRESSO DALLA TUA PARTITA",
    "NEUTRALISÉ PAR VOTRE PARCOURS"
  ],
  "BOSS RECAP": [
    "BOSSZUSAMMENFASSUNG",
    "RESUMEN DEL JEFE",
    "BAASSAMENVATTING",
    "RIEPILOGO BOSS",
    "RÉSUMÉ DU BOSS"
  ],
  "Phases triggered": [
    "Ausgelöste Phasen",
    "Fases activadas",
    "Geactiveerde fases",
    "Fasi attivate",
    "Phases déclenchées"
  ],
  "Boss casts seen": [
    "Gesehene Bosszauber",
    "Lanzamientos del jefe vistos",
    "Geziene baasspreuken",
    "Lanci del boss osservati",
    "Incantations du boss observées"
  ],
  "Unable to load this player profile.": [
    "Dieses Spielerprofil konnte nicht geladen werden.",
    "No se pudo cargar este perfil.",
    "Dit spelersprofiel kon niet worden geladen.",
    "Impossibile caricare questo profilo.",
    "Impossible de charger ce profil."
  ],
  "Friend status could not refresh.": [
    "Freundesstatus konnte nicht aktualisiert werden.",
    "No se pudo actualizar la amistad.",
    "Vriendstatus kon niet worden vernieuwd.",
    "Impossibile aggiornare l’amicizia.",
    "Impossible d’actualiser l’amitié."
  ],
  "Invitation actions are unavailable.": [
    "Einladungsaktionen sind nicht verfügbar.",
    "Las invitaciones no están disponibles.",
    "Uitnodigingsacties zijn niet beschikbaar.",
    "Le azioni di invito non sono disponibili.",
    "Les invitations sont indisponibles."
  ],
  "Unable to update this friendship.": [
    "Diese Freundschaft konnte nicht aktualisiert werden.",
    "No se pudo actualizar esta amistad.",
    "Deze vriendschap kon niet worden bijgewerkt.",
    "Impossibile aggiornare questa amicizia.",
    "Impossible de mettre à jour cette amitié."
  ],
  "They will be removed from your Friends list. You can send a new request later.": [
    "Die Person wird aus deiner Freundesliste entfernt. Du kannst später eine neue Anfrage senden.",
    "Se eliminará de tus amigos. Puedes enviar otra solicitud más tarde.",
    "Deze persoon wordt uit je vriendenlijst verwijderd. Je kunt later een nieuw verzoek sturen.",
    "Sarà rimosso dagli amici. Puoi inviare una nuova richiesta in seguito.",
    "Cette personne sera retirée de vos amis. Vous pourrez envoyer une nouvelle demande plus tard."
  ],
  "Their messages will be hidden and they will be removed from your social lists.": [
    "Nachrichten dieser Person werden verborgen und sie wird aus deinen sozialen Listen entfernt.",
    "Sus mensajes se ocultarán y se eliminará de tus listas sociales.",
    "Berichten van deze persoon worden verborgen en deze wordt uit je sociale lijsten verwijderd.",
    "I suoi messaggi saranno nascosti e verrà rimosso dalle liste sociali.",
    "Ses messages seront masqués et cette personne sera retirée de vos listes sociales."
  ],
  "Block player": [
    "Spieler blockieren",
    "Bloquear jugador",
    "Speler blokkeren",
    "Blocca giocatore",
    "Bloquer le joueur"
  ],
  "Unable to block player.": [
    "Spieler konnte nicht blockiert werden.",
    "No se pudo bloquear al jugador.",
    "Speler kon niet worden geblokkeerd.",
    "Impossibile bloccare il giocatore.",
    "Impossible de bloquer le joueur."
  ],
  "Report player": [
    "Spieler melden",
    "Denunciar jugador",
    "Speler melden",
    "Segnala giocatore",
    "Signaler le joueur"
  ],
  "Unable to submit this report.": [
    "Meldung konnte nicht gesendet werden.",
    "No se pudo enviar la denuncia.",
    "Melding kon niet worden verstuurd.",
    "Impossibile inviare la segnalazione.",
    "Impossible d’envoyer le signalement."
  ],
  "Choose what needs review.": [
    "Wähle, was geprüft werden soll.",
    "Elige qué debe revisarse.",
    "Kies wat beoordeeld moet worden.",
    "Scegli cosa deve essere esaminato.",
    "Choisissez ce qui doit être examiné."
  ],
  "Party invitation": [
    "Gruppeneinladung",
    "Invitación de grupo",
    "Groepsuitnodiging",
    "Invito al gruppo",
    "Invitation de groupe"
  ],
  "Unable to send Party invitation.": [
    "Gruppeneinladung konnte nicht gesendet werden.",
    "No se pudo enviar la invitación de grupo.",
    "Groepsuitnodiging kon niet worden verstuurd.",
    "Impossibile inviare l’invito al gruppo.",
    "Impossible d’envoyer l’invitation de groupe."
  ],
  "Guild invitation": [
    "Gildeneinladung",
    "Invitación de gremio",
    "Gilde-uitnodiging",
    "Invito alla gilda",
    "Invitation de guilde"
  ],
  "Unable to send Guild invitation.": [
    "Gildeneinladung konnte nicht gesendet werden.",
    "No se pudo enviar la invitación al gremio.",
    "Gilde-uitnodiging kon niet worden verstuurd.",
    "Impossibile inviare l’invito alla gilda.",
    "Impossible d’envoyer l’invitation de guilde."
  ],
  "Guild chat unavailable.": [
    "Gildenchat nicht verfügbar.",
    "Chat de gremio no disponible.",
    "Gildechat niet beschikbaar.",
    "Chat di gilda non disponibile.",
    "Discussion de guilde indisponible."
  ],
  "Guild chat": [
    "Gildenchat",
    "Chat del gremio",
    "Gildechat",
    "Chat di gilda",
    "Discussion de guilde"
  ],
  "Use at most 2 emotes in one message.": [
    "Verwende höchstens 2 Emotes pro Nachricht.",
    "Usa como máximo 2 emoticonos por mensaje.",
    "Gebruik maximaal 2 emotes per bericht.",
    "Usa al massimo 2 emote per messaggio.",
    "Utilisez au maximum 2 émotes par message."
  ],
  "One or more emotes in this message are still locked.": [
    "Mindestens ein Emote dieser Nachricht ist noch gesperrt.",
    "Uno o más emoticonos del mensaje siguen bloqueados.",
    "Een of meer emotes in dit bericht zijn nog vergrendeld.",
    "Una o più emote del messaggio sono ancora bloccate.",
    "Une ou plusieurs émotes du message sont encore verrouillées."
  ],
  "Message failed. Try again.": [
    "Nachricht fehlgeschlagen. Erneut versuchen.",
    "El mensaje falló. Inténtalo otra vez.",
    "Bericht mislukt. Probeer opnieuw.",
    "Messaggio non inviato. Riprova.",
    "Échec du message. Réessayez."
  ],
  "Could not load Guild Quests.": [
    "Gildenaufträge konnten nicht geladen werden.",
    "No se pudieron cargar las misiones del gremio.",
    "Gildemissies konden niet worden geladen.",
    "Impossibile caricare le missioni di gilda.",
    "Impossible de charger les quêtes de guilde."
  ],
  "Unable to load guilds.": [
    "Gilden konnten nicht geladen werden.",
    "No se pudieron cargar los gremios.",
    "Gildes konden niet worden geladen.",
    "Impossibile caricare le gilde.",
    "Impossible de charger les guildes."
  ],
  "Unable to check that tag.": [
    "Dieses Kürzel konnte nicht geprüft werden.",
    "No se pudo comprobar la etiqueta.",
    "Die tag kon niet worden gecontroleerd.",
    "Impossibile controllare il tag.",
    "Impossible de vérifier ce tag."
  ],
  "Unable to join guild.": [
    "Gildenbeitritt fehlgeschlagen.",
    "No se pudo unir al gremio.",
    "Toetreden tot gilde mislukt.",
    "Impossibile unirsi alla gilda.",
    "Impossible de rejoindre la guilde."
  ],
  "Guild created": [
    "Gilde gegründet",
    "Gremio creado",
    "Gilde opgericht",
    "Gilda creata",
    "Guilde créée"
  ],
  "Your guild tag is permanently reserved and visible with your guild identity.": [
    "Dein Gildenkürzel ist dauerhaft reserviert und bei deiner Gildenidentität sichtbar.",
    "Tu etiqueta está reservada permanentemente y visible con la identidad del gremio.",
    "Je gildetag is permanent gereserveerd en zichtbaar bij je gilde-identiteit.",
    "Il tag è riservato permanentemente e visibile nell’identità della gilda.",
    "Votre tag est réservé définitivement et visible avec l’identité de guilde."
  ],
  "Create guild": [
    "Gilde gründen",
    "Crear gremio",
    "Gilde oprichten",
    "Crea gilda",
    "Créer une guilde"
  ],
  "Unable to create guild.": [
    "Gilde konnte nicht gegründet werden.",
    "No se pudo crear el gremio.",
    "Gilde kon niet worden opgericht.",
    "Impossibile creare la gilda.",
    "Impossible de créer la guilde."
  ],
  "Unable to load guild customization.": [
    "Gildenanpassung konnte nicht geladen werden.",
    "No se pudo cargar la personalización del gremio.",
    "Gildeaanpassing kon niet worden geladen.",
    "Impossibile caricare la personalizzazione della gilda.",
    "Impossible de charger la personnalisation de guilde."
  ],
  "Guild updated": [
    "Gilde aktualisiert",
    "Gremio actualizado",
    "Gilde bijgewerkt",
    "Gilda aggiornata",
    "Guilde actualisée"
  ],
  "Your entitlement-validated guild visuals are now visible across social surfaces.": [
    "Deine berechtigungsgeprüfte Gildengestaltung ist jetzt in den sozialen Bereichen sichtbar.",
    "Los elementos visuales del gremio con permisos verificados ya son visibles en las secciones sociales.",
    "Je gevalideerde gilde-uiterlijk is nu zichtbaar in de sociale onderdelen.",
    "L’aspetto convalidato della gilda è ora visibile nelle sezioni sociali.",
    "Les visuels de guilde validés sont désormais visibles dans les espaces sociaux."
  ],
  "Unable to save guild customization.": [
    "Gildenanpassung konnte nicht gespeichert werden.",
    "No se pudo guardar la personalización.",
    "Gildeaanpassing kon niet worden opgeslagen.",
    "Impossibile salvare la personalizzazione.",
    "Impossible d’enregistrer la personnalisation."
  ],
  "Change guild tag?": [
    "Gildenkürzel ändern?",
    "¿Cambiar etiqueta del gremio?",
    "Gildetag wijzigen?",
    "Cambiare tag della gilda?",
    "Changer le tag de guilde ?"
  ],
  "The old tag is permanently retired and can never be claimed again.": [
    "Das alte Kürzel wird dauerhaft gesperrt und kann nie wieder beansprucht werden.",
    "La etiqueta anterior se retira permanentemente y no podrá reclamarse de nuevo.",
    "De oude tag wordt permanent ingetrokken en kan nooit meer worden geclaimd.",
    "Il vecchio tag è ritirato per sempre e non sarà più disponibile.",
    "L’ancien tag est retiré définitivement et ne pourra plus être réclamé."
  ],
  "Guild tag updated": [
    "Gildenkürzel aktualisiert",
    "Etiqueta actualizada",
    "Gildetag bijgewerkt",
    "Tag aggiornato",
    "Tag de guilde actualisé"
  ],
  "Unable to change the guild tag.": [
    "Gildenkürzel konnte nicht geändert werden.",
    "No se pudo cambiar la etiqueta.",
    "Gildetag kon niet worden gewijzigd.",
    "Impossibile cambiare il tag.",
    "Impossible de changer le tag."
  ],
  "Unable to load Guild Hall.": [
    "Gildenhalle konnte nicht geladen werden.",
    "No se pudo cargar la sala del gremio.",
    "Gildehal kon niet worden geladen.",
    "Impossibile caricare la sala di gilda.",
    "Impossible de charger le hall de guilde."
  ],
  "Unable to load your online guild.": [
    "Deine Onlinegilde konnte nicht geladen werden.",
    "No se pudo cargar tu gremio en línea.",
    "Je online gilde kon niet worden geladen.",
    "Impossibile caricare la gilda online.",
    "Impossible de charger votre guilde en ligne."
  ],
  "Unable to respond to this Guild invitation.": [
    "Diese Gildeneinladung konnte nicht beantwortet werden.",
    "No se pudo responder a esta invitación de gremio.",
    "Deze gilde-uitnodiging kon niet worden beantwoord.",
    "Impossibile rispondere all’invito.",
    "Impossible de répondre à cette invitation."
  ],
  "Guild application": [
    "Gildenbewerbung",
    "Solicitud de gremio",
    "Gildeaanvraag",
    "Candidatura di gilda",
    "Candidature de guilde"
  ],
  "Unable to review application.": [
    "Bewerbung konnte nicht geprüft werden.",
    "No se pudo revisar la solicitud.",
    "Aanvraag kon niet worden beoordeeld.",
    "Impossibile esaminare la candidatura.",
    "Impossible d’examiner la candidature."
  ],
  "Unable to cancel invitation.": [
    "Einladung konnte nicht zurückgezogen werden.",
    "No se pudo cancelar la invitación.",
    "Uitnodiging kon niet worden geannuleerd.",
    "Impossibile annullare l’invito.",
    "Impossible d’annuler l’invitation."
  ],
  "Guild member": [
    "Gildenmitglied",
    "Miembro del gremio",
    "Gildelid",
    "Membro della gilda",
    "Membre de guilde"
  ],
  "Transfer Guild leadership?": [
    "Gildenführung übertragen?",
    "¿Transferir liderazgo del gremio?",
    "Gildeleiderschap overdragen?",
    "Trasferire la guida della gilda?",
    "Transférer la direction de guilde ?"
  ],
  "Guild member controls": [
    "Gildenmitgliederverwaltung",
    "Controles de miembros",
    "Gildeledenbeheer",
    "Gestione membri della gilda",
    "Gestion des membres de guilde"
  ],
  "Leave Guild?": [
    "Gilde verlassen?",
    "¿Salir del gremio?",
    "Gilde verlaten?",
    "Lasciare la gilda?",
    "Quitter la guilde ?"
  ],
  "You will lose access to Guild projects, chat and member benefits until you join another Guild.": [
    "Du verlierst Zugang zu Gildenprojekten, Chat und Mitgliedsvorteilen, bis du einer anderen Gilde beitrittst.",
    "Perderás el acceso a los proyectos, al chat y a las ventajas de miembro hasta que te unas a otro gremio.",
    "Je verliest toegang tot projecten, chat en ledenvoordelen totdat je een ander gilde betreedt.",
    "Perderai accesso a progetti, chat e vantaggi finché non ti unirai a un’altra gilda.",
    "Vous perdrez l’accès aux projets, à la discussion et aux avantages jusqu’à rejoindre une autre guilde."
  ],
  "Unable to leave Guild.": [
    "Gilde konnte nicht verlassen werden.",
    "No se pudo salir del gremio.",
    "Gilde kon niet worden verlaten.",
    "Impossibile lasciare la gilda.",
    "Impossible de quitter la guilde."
  ],
  "Disband Guild?": [
    "Gilde auflösen?",
    "¿Disolver gremio?",
    "Gilde opheffen?",
    "Sciogliere la gilda?",
    "Dissoudre la guilde ?"
  ],
  "This permanently closes the Guild for every member and removes its shared Guild progress.": [
    "Dies schließt die Gilde dauerhaft für alle Mitglieder und entfernt den gemeinsamen Fortschritt.",
    "Se disolverá permanentemente el gremio para todos los miembros y se eliminará su progreso compartido.",
    "Dit sluit het gilde permanent voor alle leden en verwijdert gezamenlijke voortgang.",
    "Questo chiude la gilda per tutti definitivamente e rimuove i progressi condivisi.",
    "Cela ferme définitivement la guilde pour tous les membres et supprime sa progression commune."
  ],
  "Confirm disband": [
    "Auflösung bestätigen",
    "Confirmar disolución",
    "Opheffing bevestigen",
    "Conferma scioglimento",
    "Confirmer la dissolution"
  ],
  "Unable to disband Guild.": [
    "Gilde konnte nicht aufgelöst werden.",
    "No se pudo disolver el gremio.",
    "Gilde kon niet worden opgeheven.",
    "Impossibile sciogliere la gilda.",
    "Impossible de dissoudre la guilde."
  ],
  "Unable to load Guild Muster.": [
    "Gildenappell konnte nicht geladen werden.",
    "No se pudo cargar la reunión del gremio.",
    "Gildeappèl kon niet worden geladen.",
    "Impossibile caricare l’adunata.",
    "Impossible de charger l’appel de guilde."
  ],
  "Unable to load the Guild Notice Board.": [
    "Gildentafel konnte nicht geladen werden.",
    "No se pudo cargar el tablón del gremio.",
    "Gildemededelingenbord kon niet worden geladen.",
    "Impossibile caricare la bacheca.",
    "Impossible de charger le tableau de guilde."
  ],
  "Unable to update the Guild Notice Board.": [
    "Gildentafel konnte nicht aktualisiert werden.",
    "No se pudo actualizar el tablón.",
    "Gildemededelingenbord kon niet worden bijgewerkt.",
    "Impossibile aggiornare la bacheca.",
    "Impossible de mettre à jour le tableau."
  ],
  "Unable to load Guild Projects.": [
    "Gildenprojekte konnten nicht geladen werden.",
    "No se pudieron cargar los proyectos.",
    "Gildeprojecten konden niet worden geladen.",
    "Impossibile caricare i progetti.",
    "Impossible de charger les projets de guilde."
  ],
  "Guild Project action failed.": [
    "Gildenprojektaktion fehlgeschlagen.",
    "La acción del proyecto falló.",
    "Gildeprojectactie mislukt.",
    "Azione del progetto fallita.",
    "Échec de l’action du projet de guilde."
  ],
  "Guild PvE": [
    "Gilden-PvE",
    "JcE de gremio",
    "Gilde-PvE",
    "PvE di gilda",
    "JcE de guilde"
  ],
  "Unable to load weekly Guild state.": [
    "Wöchentlicher Gildenstand konnte nicht geladen werden.",
    "No se pudo cargar el estado semanal del gremio.",
    "Wekelijkse gildestatus kon niet worden geladen.",
    "Impossibile caricare lo stato settimanale.",
    "Impossible de charger l’état hebdomadaire de guilde."
  ],
  "Unable to record contribution.": [
    "Beitrag konnte nicht erfasst werden.",
    "No se pudo registrar la contribución.",
    "Bijdrage kon niet worden vastgelegd.",
    "Impossibile registrare il contributo.",
    "Impossible d’enregistrer la contribution."
  ],
  "Chat unavailable.": [
    "Chat nicht verfügbar.",
    "Chat no disponible.",
    "Chat niet beschikbaar.",
    "Chat non disponibile.",
    "Discussion indisponible."
  ],
  "Unable to load chat.": [
    "Chat konnte nicht geladen werden.",
    "No se pudo cargar el chat.",
    "Chat kon niet worden geladen.",
    "Impossibile caricare la chat.",
    "Impossible de charger la discussion."
  ],
  "World chat": [
    "Weltchat",
    "Chat mundial",
    "Wereldchat",
    "Chat mondiale",
    "Discussion mondiale"
  ],
  "Unable to send message.": [
    "Nachricht konnte nicht gesendet werden.",
    "No se pudo enviar el mensaje.",
    "Bericht kon niet worden verstuurd.",
    "Impossibile inviare il messaggio.",
    "Impossible d’envoyer le message."
  ],
  "Edit emote tray": [
    "Emote-Leiste bearbeiten",
    "Editar bandeja de emoticonos",
    "Emotevak bewerken",
    "Modifica barra emote",
    "Modifier la barre d’émotes"
  ],
  "☺ Emotes": [
    "☺ Emotes",
    "☺ Emoticonos",
    "☺ Emotes",
    "☺ Emote",
    "☺ Émotes"
  ],
  "Choose your 5 emotes": [
    "Wähle deine 5 Emotes",
    "Elige tus 5 emoticonos",
    "Kies je 5 emotes",
    "Scegli le tue 5 emote",
    "Choisissez vos 5 émotes"
  ],
  "Quick emotes": [
    "Schnelle Emotes",
    "Emoticonos rápidos",
    "Snelle emotes",
    "Emote rapide",
    "Émotes rapides"
  ],
  "Cancel emote tray editing": [
    "Bearbeiten der Emote-Leiste abbrechen",
    "Cancelar edición de emoticonos",
    "Emotevak bewerken annuleren",
    "Annulla modifica emote",
    "Annuler la modification des émotes"
  ],
  "Edit 5": [
    "5 bearbeiten",
    "Editar 5",
    "5 bewerken",
    "Modifica 5",
    "Modifier 5"
  ],
  "{count}/{total} selected": [
    "{count}/{total} gewählt",
    "{count}/{total} elegidos",
    "{count}/{total} gekozen",
    "{count}/{total} scelti",
    "{count}/{total} sélectionnés"
  ],
  "5 slots · {count}/{total} used": [
    "5 Plätze · {count}/{total} benutzt",
    "5 ranuras · {count}/{total} usadas",
    "5 plekken · {count}/{total} gebruikt",
    "5 posti · {count}/{total} usati",
    "5 emplacements · {count}/{total} utilisés"
  ],
  "Slot {slot}: ": [
    "Platz {slot}: ",
    "Ranura {slot}: ",
    "Plek {slot}: ",
    "Posto {slot}: ",
    "Emplacement {slot} : "
  ],
  "Block {name}?": [
    "{name} blockieren?",
    "¿Bloquear a {name}?",
    "{name} blokkeren?",
    "Bloccare {name}?",
    "Bloquer {name} ?"
  ],
  "Report {name}": [
    "{name} melden",
    "Denunciar a {name}",
    "{name} melden",
    "Segnala {name}",
    "Signaler {name}"
  ],
  "Name / profile": [
    "Name / Profil",
    "Nombre / perfil",
    "Naam / profiel",
    "Nome / profilo",
    "Nom / profil"
  ],
  "Harassment / spam": [
    "Belästigung / Spam",
    "Acoso / spam",
    "Intimidatie / spam",
    "Molestie / spam",
    "Harcèlement / spam"
  ],
  "You already submitted this report recently.": [
    "Du hast diese Meldung kürzlich bereits gesendet.",
    "Ya enviaste esta denuncia recientemente.",
    "Je hebt deze melding onlangs al verstuurd.",
    "Hai già inviato questa segnalazione di recente.",
    "Vous avez déjà envoyé ce signalement récemment."
  ],
  "Report submitted for review. Blocking is separate and remains your choice.": [
    "Meldung zur Prüfung gesendet. Blockieren ist unabhängig davon deine Entscheidung.",
    "Denuncia enviada para revisión. Bloquear es una acción aparte y queda a tu elección.",
    "Melding verstuurd ter beoordeling. Blokkeren staat daar los van en blijft jouw keuze.",
    "Segnalazione inviata. Il blocco è separato e resta una tua scelta.",
    "Signalement envoyé pour examen. Le blocage reste un choix distinct."
  ],
  "A Party invitation is already pending.": [
    "Eine Gruppeneinladung ist bereits ausstehend.",
    "Ya hay una invitación de grupo pendiente.",
    "Er staat al een groepsuitnodiging open.",
    "Un invito al gruppo è già in attesa.",
    "Une invitation de groupe est déjà en attente."
  ],
  "Party invitation sent for 24 hours.": [
    "Gruppeneinladung für 24 Stunden gesendet.",
    "Invitación de grupo enviada por 24 horas.",
    "Groepsuitnodiging verstuurd voor 24 uur.",
    "Invito al gruppo inviato per 24 ore.",
    "Invitation de groupe envoyée pour 24 heures."
  ],
  "A Guild invitation is already pending.": [
    "Eine Gildeneinladung ist bereits ausstehend.",
    "Ya hay una invitación de gremio pendiente.",
    "Er staat al een gilde-uitnodiging open.",
    "Un invito alla gilda è già in attesa.",
    "Une invitation de guilde est déjà en attente."
  ],
  "Guild invitation sent for 24 hours.": [
    "Gildeneinladung für 24 Stunden gesendet.",
    "Invitación de gremio enviada por 24 horas.",
    "Gilde-uitnodiging verstuurd voor 24 uur.",
    "Invito alla gilda inviato per 24 ore.",
    "Invitation de guilde envoyée pour 24 heures."
  ],
  "Parties are persistent groups of 1–4 players. You can stay together while doing different activities.": [
    "Gruppen sind dauerhafte Zusammenschlüsse von 1–4 Spielern. Ihr könnt bei verschiedenen Aktivitäten zusammenbleiben.",
    "Los grupos son persistentes y tienen 1–4 jugadores. Podéis seguir juntos haciendo actividades distintas.",
    "Groepen blijven bestaan en hebben 1–4 spelers. Je kunt samen blijven terwijl je verschillende activiteiten doet.",
    "I gruppi persistenti hanno 1–4 giocatori. Potete restare insieme svolgendo attività diverse.",
    "Les groupes persistants réunissent 1 à 4 joueurs. Vous pouvez rester ensemble en pratiquant différentes activités."
  ],
  "Weekly Party Contracts combine verified Combat, Skilling, or Mixed progress. Harder and slower activities are worth more normalized contribution.": [
    "Wöchentliche Gruppenverträge kombinieren geprüften Kampf-, Fertigkeits- oder gemischten Fortschritt. Schwerere und langsamere Aktivitäten geben mehr normalisierten Beitrag.",
    "Los contratos semanales de grupo contabilizan el progreso verificado de combate, habilidades o actividades mixtas. Las actividades más difíciles y lentas otorgan más puntos de contribución normalizados.",
    "Wekelijkse groepscontracten combineren geverifieerde gevechts-, vaardigheids- of gemengde voortgang. Moeilijkere en tragere activiteiten leveren meer genormaliseerde bijdrage op.",
    "I contratti settimanali combinano progressi verificati di combattimento, abilità o misti. Le attività più difficili e lente danno più contributo normalizzato.",
    "Les contrats hebdomadaires combinent les progrès vérifiés de combat, compétences ou mixtes. Les activités plus difficiles et lentes rapportent davantage de contribution normalisée."
  ],
  "Everyone shares Contract progress, but each member must contribute a minimum amount to earn the completion reward.": [
    "Alle teilen den Vertragsfortschritt, aber jedes Mitglied muss einen Mindestbeitrag für die Abschlussbelohnung leisten.",
    "Todos comparten el progreso del contrato, pero cada miembro debe alcanzar una contribución mínima para recibir la recompensa de finalización.",
    "Iedereen deelt contractvoortgang, maar elk lid moet een minimumbijdrage leveren voor de voltooiingsbeloning.",
    "Tutti condividono i progressi, ma ogni membro deve contribuire un minimo per ottenere la ricompensa finale.",
    "Tous partagent la progression du contrat, mais chaque membre doit contribuer un minimum pour obtenir la récompense finale."
  ],
  "Looking for Party and Looking for Members adverts last 1 day. Guild and Guild-Seeker adverts normally last 3 days, so old posts disappear automatically.": [
    "Gruppen- und Mitgliedersuchen bleiben 1 Tag aktiv. Gildenanzeigen bleiben normalerweise 3 Tage aktiv. Alte Anzeigen verschwinden automatisch.",
    "Los anuncios de búsqueda de grupo y de miembros duran 1 día. Los anuncios de gremios y de jugadores que buscan gremio suelen durar 3 días; los antiguos desaparecen automáticamente.",
    "Groeps- en ledenzoekadvertenties blijven 1 dag staan. Gildeadvertenties blijven normaal 3 dagen staan, zodat oude berichten automatisch verdwijnen.",
    "Gli annunci di ricerca gruppo e membri durano 1 giorno. Quelli di gilde durano normalmente 3 giorni: i vecchi annunci scompaiono automaticamente.",
    "Les annonces de recherche de groupe et de membres durent 1 jour. Celles de guilde durent normalement 3 jours ; les anciennes disparaissent automatiquement."
  ],
  "Use Search and Filters to find the activity focus, role, availability, playstyle, or guild style you want. Your current Contract is only context and never blocks discovery.": [
    "Nutze Suche und Filter für Aktivitätsschwerpunkt, Rolle, Verfügbarkeit, Spielstil oder Gildenstil. Dein aktueller Vertrag ist nur Kontext und blockiert nie die Suche.",
    "Usa la búsqueda y los filtros para encontrar el tipo de actividad, rol, disponibilidad, estilo de juego o tipo de gremio que prefieras. Tu contrato actual solo sirve de referencia y nunca limita la búsqueda.",
    "Gebruik zoeken en filters voor activiteit, rol, beschikbaarheid, speelstijl of gildestijl. Je huidige contract is alleen context en blokkeert nooit het zoeken.",
    "Usa ricerca e filtri per trovare attività, ruolo, disponibilità, stile di gioco o di gilda. Il contratto attuale è solo contesto e non blocca la ricerca.",
    "Utilisez recherche et filtres pour trouver activité, rôle, disponibilité, style de jeu ou de guilde. Votre contrat actuel n’est qu’un contexte et ne bloque jamais la recherche."
  ],
  "Party Chat appears only while you are currently in a Party.": [
    "Gruppenchat erscheint nur, wenn du in einer Gruppe bist.",
    "El chat de grupo solo aparece mientras estás en un grupo.",
    "Groepschat verschijnt alleen wanneer je in een groep zit.",
    "La chat di gruppo appare solo mentre fai parte di un gruppo.",
    "La discussion de groupe apparaît uniquement lorsque vous êtes dans un groupe."
  ],
  "Live Dungeons are separate: they still require exactly 1 Tank, 2 Damage, and 1 Support.": [
    "Live-Dungeons sind getrennt: Sie benötigen genau 1 Tank, 2 Schadensrollen und 1 Unterstützung.",
    "Las mazmorras en vivo son independientes: requieren exactamente 1 tanque, 2 de daño y 1 apoyo.",
    "Live-kerkers staan los hiervan: ze vereisen precies 1 tank, 2 schade en 1 ondersteuning.",
    "I dungeon Live sono separati: richiedono esattamente 1 tank, 2 danni e 1 supporto.",
    "Les donjons en direct sont distincts : ils nécessitent exactement 1 tank, 2 dégâts et 1 soutien."
  ],
  "Cancel request": [
    "Anfrage zurückziehen",
    "Cancelar solicitud",
    "Verzoek annuleren",
    "Annulla richiesta",
    "Annuler la demande"
  ],
  "Refresh request": [
    "Anfrage aktualisieren",
    "Actualizar solicitud",
    "Verzoek vernieuwen",
    "Aggiorna richiesta",
    "Actualiser la demande"
  ],
  "Accept request": [
    "Anfrage annehmen",
    "Aceptar solicitud",
    "Verzoek accepteren",
    "Accetta richiesta",
    "Accepter la demande"
  ],
  "Public profile could not load": [
    "Öffentliches Profil konnte nicht geladen werden",
    "No se pudo cargar el perfil público",
    "Openbaar profiel kon niet worden geladen",
    "Impossibile caricare il profilo pubblico",
    "Impossible de charger le profil public"
  ],
  "Full profile unavailable": [
    "Vollständiges Profil nicht verfügbar",
    "Perfil completo no disponible",
    "Volledig profiel niet beschikbaar",
    "Profilo completo non disponibile",
    "Profil complet indisponible"
  ],
  "No published profile": [
    "Kein veröffentlichtes Profil",
    "Sin perfil publicado",
    "Geen gepubliceerd profiel",
    "Nessun profilo pubblicato",
    "Aucun profil publié"
  ],
  "The profile service did not respond successfully. The player identity and social actions below are still available.": [
    "Der Profildienst hat nicht erfolgreich geantwortet. Spieleridentität und soziale Aktionen unten bleiben verfügbar.",
    "El servicio de perfiles no respondió correctamente. La identidad y las acciones sociales siguen disponibles abajo.",
    "De profieldienst antwoordde niet goed. Speleridentiteit en sociale acties hieronder blijven beschikbaar.",
    "Il servizio profili non ha risposto correttamente. L’identità e le azioni sociali sotto restano disponibili.",
    "Le service de profils n’a pas répondu correctement. L’identité et les actions sociales ci-dessous restent disponibles."
  ],
  "This player may use Private or Guild visibility, may not have published a social profile yet, or may be hidden by a relationship rule.": [
    "Dieser Spieler nutzt möglicherweise private oder Gildensichtbarkeit, hat noch kein soziales Profil veröffentlicht oder wird durch eine Beziehungsregel verborgen.",
    "Es posible que este jugador tenga el perfil privado o visible solo para su gremio, que aún no haya publicado su perfil social o que una regla de relación impida verlo.",
    "Deze speler heeft mogelijk privé- of gildezichtbaarheid, nog geen sociaal profiel gepubliceerd of is verborgen door een relatieregel.",
    "Il giocatore potrebbe usare visibilità privata o di gilda, non aver pubblicato un profilo o essere nascosto da una regola di relazione.",
    "Ce joueur peut utiliser une visibilité privée ou de guilde, ne pas avoir publié de profil ou être masqué par une règle de relation."
  ],
  "REDUCED MOTION": [
    "REDUZIERTE BEWEGUNG",
    "MOVIMIENTO REDUCIDO",
    "MINDER BEWEGING",
    "MOVIMENTO RIDOTTO",
    "MOUVEMENTS RÉDUITS"
  ],
  "LIVE FX": [
    "LIVE-EFFEKTE",
    "EFECTOS EN VIVO",
    "LIVE-EFFECTEN",
    "EFFETTI LIVE",
    "EFFETS EN DIRECT"
  ],
  "INTERRUPTIBLE CAST": [
    "UNTERBRECHBARER ZAUBER",
    "LANZAMIENTO INTERRUMPIBLE",
    "ONDERBREEKBARE SPREUK",
    "LANCIO INTERROMPIBILE",
    "INCANTATION INTERRUPTIBLE"
  ],
  "ACTIVE CAST": [
    "AKTIVER ZAUBER",
    "LANZAMIENTO ACTIVO",
    "ACTIEVE SPREUK",
    "LANCIO ATTIVO",
    "INCANTATION ACTIVE"
  ],
  "ASSIST PROC": [
    "UNTERSTÜTZUNG AUSGELÖST",
    "AYUDA ACTIVADA",
    "HULP GEACTIVEERD",
    "ASSISTENZA ATTIVATA",
    "ASSISTANCE DÉCLENCHÉE"
  ],
  "ENCOUNTER": [
    "BEGEGNUNG",
    "ENCUENTRO",
    "GEVECHT",
    "SCONTRO",
    "RENCONTRE"
  ],
  "BOSS HP": [
    "BOSS-LP",
    "PV DEL JEFE",
    "BAAS-HP",
    "PV BOSS",
    "PV DU BOSS"
  ],
  "INTERRUPT NOW": [
    "JETZT UNTERBRECHEN",
    "INTERRUMPIR AHORA",
    "NU ONDERBREKEN",
    "INTERROMPI ORA",
    "INTERROMPRE MAINTENANT"
  ],
  "BOSS CAST": [
    "BOSSZAUBER",
    "LANZAMIENTO DEL JEFE",
    "BAASSPREUK",
    "LANCIO BOSS",
    "INCANTATION DU BOSS"
  ],
  "ACTING": [
    "HANDELT",
    "ACTUANDO",
    "HANDELT",
    "IN AZIONE",
    "EN ACTION"
  ],
  "TARGETED": [
    "ANVISIERT",
    "OBJETIVO",
    "DOELWIT",
    "BERSAGLIATO",
    "CIBLÉ"
  ],
  "Boss profile": [
    "Bossprofil",
    "Perfil del jefe",
    "Baasprofiel",
    "Profilo boss",
    "Profil du boss"
  ],
  "Enemy profile": [
    "Gegnerprofil",
    "Perfil del enemigo",
    "Vijandprofiel",
    "Profilo nemico",
    "Profil de l’ennemi"
  ],
  "Launch seasonal expedition": [
    "Saisonale Expedition starten",
    "Iniciar expedición estacional",
    "Seizoensexpeditie starten",
    "Avvia spedizione stagionale",
    "Lancer l’expédition saisonnière"
  ],
  "Seasonal expedition unavailable": [
    "Saisonale Expedition nicht verfügbar",
    "Expedición estacional no disponible",
    "Seizoensexpeditie niet beschikbaar",
    "Spedizione stagionale non disponibile",
    "Expédition saisonnière indisponible"
  ],
  "This seasonal expedition is only launchable while its LiveOps event is active.": [
    "Diese saisonale Expedition kann nur während ihres aktiven LiveOps-Events gestartet werden.",
    "Esta expedición solo puede iniciarse mientras su evento LiveOps esté activo.",
    "Deze seizoensexpeditie kan alleen starten tijdens het actieve LiveOps-evenement.",
    "Questa spedizione può partire solo mentre il suo evento LiveOps è attivo.",
    "Cette expédition ne peut être lancée que pendant son événement LiveOps actif."
  ],
  "Route choices and combat outcomes are saved online after every decision. Closing the app does not discard an active seasonal run.": [
    "Routenwahl und Kampfergebnisse werden nach jeder Entscheidung online gespeichert. Das Schließen der App verwirft keinen aktiven saisonalen Lauf.",
    "Las rutas y resultados se guardan en línea tras cada decisión. Cerrar la aplicación no elimina una partida estacional activa.",
    "Routekeuzes en gevechtsresultaten worden na elke beslissing online opgeslagen. De app sluiten wist geen actieve seizoensrun.",
    "Scelte e risultati vengono salvati online dopo ogni decisione. Chiudere l’app non elimina una partita stagionale attiva.",
    "Les choix de parcours et résultats sont sauvegardés en ligne après chaque décision. Fermer l’application ne supprime pas une partie saisonnière active."
  ],
  "ACTION NEEDED": [
    "AKTION ERFORDERLICH",
    "ACCIÓN NECESARIA",
    "ACTIE NODIG",
    "AZIONE NECESSARIA",
    "ACTION REQUISE"
  ],
  "READY": [
    "BEREIT",
    "LISTO",
    "KLAAR",
    "PRONTO",
    "PRÊT"
  ],
  "READY CHECK": [
    "BEREITSCHAFTSPRÜFUNG",
    "CONFIRMACIÓN",
    "GEREEDHEIDSCONTROLE",
    "CONFERMA PRESENZA",
    "CONFIRMATION"
  ],
  "RE-FILLING PARTY": [
    "GRUPPE WIRD AUFGEFÜLLT",
    "RELLENANDO GRUPO",
    "GROEP AANVULLEN",
    "RIEMPIMENTO GRUPPO",
    "REMPLISSAGE DU GROUPE"
  ],
  "PARTY STATUS": [
    "GRUPPENSTATUS",
    "ESTADO DEL GRUPO",
    "GROEPSSTATUS",
    "STATO GRUPPO",
    "ÉTAT DU GROUPE"
  ],
  "Confirm your place before the timer expires.": [
    "Bestätige deinen Platz, bevor die Zeit abläuft.",
    "Confirma tu plaza antes de que termine el tiempo.",
    "Bevestig je plek voordat de tijd om is.",
    "Conferma il posto prima dello scadere del tempo.",
    "Confirmez votre place avant la fin du délai."
  ],
  "Accepted players are held while the server searches for a replacement.": [
    "Spieler, die angenommen haben, bleiben reserviert, während der Server Ersatz sucht.",
    "Los jugadores que aceptaron quedan reservados mientras el servidor busca sustitutos.",
    "Spelers die accepteerden blijven gereserveerd terwijl de server vervanging zoekt.",
    "I giocatori che hanno accettato restano in attesa mentre il server cerca sostituti.",
    "Les joueurs ayant accepté restent réservés pendant la recherche de remplaçants."
  ],
  "Everyone accepted. The dungeon handoff is the next step.": [
    "Alle haben angenommen. Als Nächstes startet der Dungeon.",
    "Todos aceptaron. El siguiente paso es entrar a la mazmorra.",
    "Iedereen heeft geaccepteerd. De volgende stap is de kerker betreden.",
    "Tutti hanno accettato. Il prossimo passo è entrare nel dungeon.",
    "Tout le monde a accepté. L’entrée dans le donjon est la prochaine étape."
  ],
  "This ready check has ended.": [
    "Diese Bereitschaftsprüfung ist beendet.",
    "Esta confirmación ha terminado.",
    "Deze gereedheidscontrole is beëindigd.",
    "Questa conferma è terminata.",
    "Cette confirmation est terminée."
  ],
  "You": [
    "Du",
    "Tú",
    "Jij",
    "Tu",
    "Vous"
  ],
  "Accepted": [
    "Angenommen",
    "Aceptado",
    "Geaccepteerd",
    "Accettato",
    "Accepté"
  ],
  "Waiting for response": [
    "Warte auf Antwort",
    "Esperando respuesta",
    "Wachten op antwoord",
    "In attesa di risposta",
    "En attente de réponse"
  ],
  "Accept party": [
    "Gruppe annehmen",
    "Aceptar grupo",
    "Groep accepteren",
    "Accetta gruppo",
    "Accepter le groupe"
  ],
  "Replace my post": [
    "Meine Anzeige ersetzen",
    "Reemplazar mi anuncio",
    "Mijn bericht vervangen",
    "Sostituisci annuncio",
    "Remplacer mon annonce"
  ],
  "Post LFG": [
    "Gruppensuche veröffentlichen",
    "Publicar búsqueda de grupo",
    "Groepszoekbericht plaatsen",
    "Pubblica ricerca gruppo",
    "Publier une recherche de groupe"
  ],
  "Replace 30m post": [
    "30-Min.-Anzeige ersetzen",
    "Reemplazar anuncio de 30 min",
    "30-minutenbericht vervangen",
    "Sostituisci annuncio 30 min",
    "Remplacer l’annonce de 30 min"
  ],
  "Publish 30m post": [
    "30-Min.-Anzeige veröffentlichen",
    "Publicar anuncio de 30 min",
    "30-minutenbericht plaatsen",
    "Pubblica annuncio 30 min",
    "Publier l’annonce de 30 min"
  ],
  "✦ EXPEDITION CLEARED": [
    "✦ EXPEDITION ABGESCHLOSSEN",
    "✦ EXPEDICIÓN COMPLETADA",
    "✦ EXPEDITIE VOLTOOID",
    "✦ SPEDIZIONE COMPLETATA",
    "✦ EXPÉDITION TERMINÉE"
  ],
  "EXPEDITION ENDED": [
    "EXPEDITION BEENDET",
    "EXPEDICIÓN FINALIZADA",
    "EXPEDITIE BEËINDIGD",
    "SPEDIZIONE TERMINATA",
    "EXPÉDITION FINIE"
  ],
  "Victory secured": [
    "Sieg gesichert",
    "Victoria asegurada",
    "Overwinning behaald",
    "Vittoria assicurata",
    "Victoire assurée"
  ],
  "Run complete": [
    "Lauf abgeschlossen",
    "Partida completada",
    "Run voltooid",
    "Partita completata",
    "Partie terminée"
  ],
  "ENDED": [
    "BEENDET",
    "FINALIZADO",
    "BEËINDIGD",
    "TERMINATO",
    "TERMINÉ"
  ],
  "LIVE LINK": [
    "LIVE-VERBINDUNG",
    "CONEXIÓN EN VIVO",
    "LIVE-VERBINDING",
    "COLLEGAMENTO LIVE",
    "LIEN EN DIRECT"
  ],
  "SAFETY AI": [
    "SICHERHEITS-KI",
    "IA DE SEGURIDAD",
    "VEILIGHEIDS-AI",
    "IA DI SICUREZZA",
    "IA DE SÉCURITÉ"
  ],
  "ALL CONNECTED": [
    "ALLE VERBUNDEN",
    "TODOS CONECTADOS",
    "IEDEREEN VERBONDEN",
    "TUTTI CONNESSI",
    "TOUS CONNECTÉS"
  ],
  "DANGER": [
    "GEFAHR",
    "PELIGRO",
    "GEVAAR",
    "PERICOLO",
    "DANGER"
  ],
  "ADVANTAGE": [
    "VORTEIL",
    "VENTAJA",
    "VOORDEEL",
    "VANTAGGIO",
    "AVANTAGE"
  ],
  "MIXED": [
    "GEMISCHT",
    "MIXTO",
    "GEMENGD",
    "MISTO",
    "MIXTE"
  ],
  "Choose this room": [
    "Diesen Raum wählen",
    "Elegir esta sala",
    "Deze kamer kiezen",
    "Scegli questa stanza",
    "Choisir cette salle"
  ],
  "Vote for this room": [
    "Für diesen Raum stimmen",
    "Votar por esta sala",
    "Op deze kamer stemmen",
    "Vota questa stanza",
    "Voter pour cette salle"
  ],
  "Seasonal expedition reward collected.": [
    "Saisonale Expeditionsbelohnung abgeholt.",
    "Recompensa de expedición estacional recogida.",
    "Seizoensexpeditiebeloning opgehaald.",
    "Ricompensa spedizione stagionale raccolta.",
    "Récompense d’expédition saisonnière récupérée."
  ],
  "Return to dungeon list": [
    "Zur Dungeonliste",
    "Volver a mazmorras",
    "Terug naar kerkerlijst",
    "Torna all’elenco dungeon",
    "Retour à la liste des donjons"
  ],
  "Leave expedition": [
    "Expedition verlassen",
    "Salir de expedición",
    "Expeditie verlaten",
    "Lascia spedizione",
    "Quitter l’expédition"
  ],
  "COMBAT PLAYBACK": [
    "KAMPFWIEDERGABE",
    "REPETICIÓN DE COMBATE",
    "GEVECHTSHERHALING",
    "REPLAY COMBATTIMENTO",
    "REPLAY DU COMBAT"
  ],
  "FINAL ENCOUNTER": [
    "LETZTE BEGEGNUNG",
    "ENCUENTRO FINAL",
    "LAATSTE GEVECHT",
    "SCONTRO FINALE",
    "RENCONTRE FINALE"
  ],
  "DUNGEON COMBAT": [
    "DUNGEONKAMPF",
    "COMBATE DE MAZMORRA",
    "KERKERGEVECHT",
    "COMBATTIMENTO DUNGEON",
    "COMBAT DE DONJON"
  ],
  "ENCOUNTER RECAP": [
    "BEGEGNUNGSZUSAMMENFASSUNG",
    "RESUMEN DEL ENCUENTRO",
    "GEVECHTSSAMENVATTING",
    "RIEPILOGO SCONTRO",
    "RÉSUMÉ DE LA RENCONTRE"
  ],
  "PAUSED": [
    "PAUSIERT",
    "PAUSADO",
    "GEPAUZEERD",
    "IN PAUSA",
    "EN PAUSE"
  ],
  "NOW PLAYING": [
    "WIRD ABGESPIELT",
    "REPRODUCIENDO",
    "WORDT AFGESPEELD",
    "IN RIPRODUZIONE",
    "EN COURS"
  ],
  "Encounter cleared": [
    "Begegnung abgeschlossen",
    "Encuentro completado",
    "Gevecht voltooid",
    "Scontro completato",
    "Rencontre terminée"
  ],
  "Party defeated": [
    "Gruppe besiegt",
    "Grupo derrotado",
    "Groep verslagen",
    "Gruppo sconfitto",
    "Groupe vaincu"
  ],
  "Encounter timed out": [
    "Begegnung abgelaufen",
    "Tiempo del encuentro agotado",
    "Gevechtstijd verstreken",
    "Tempo dello scontro scaduto",
    "Délai de rencontre écoulé"
  ],
  "Resume combat replay": [
    "Kampfwiedergabe fortsetzen",
    "Reanudar repetición",
    "Gevechtsherhaling hervatten",
    "Riprendi replay",
    "Reprendre le replay"
  ],
  "Pause combat replay": [
    "Kampfwiedergabe pausieren",
    "Pausar repetición",
    "Gevechtsherhaling pauzeren",
    "Metti in pausa replay",
    "Mettre le replay en pause"
  ],
  "▶ Resume": [
    "▶ Fortsetzen",
    "▶ Reanudar",
    "▶ Hervatten",
    "▶ Riprendi",
    "▶ Reprendre"
  ],
  "Ⅱ Pause": [
    "Ⅱ Pause",
    "Ⅱ Pausa",
    "Ⅱ Pauze",
    "Ⅱ Pausa",
    "Ⅱ Pause"
  ],
  "Hide combat battle log": [
    "Kampfprotokoll ausblenden",
    "Ocultar registro de combate",
    "Gevechtslog verbergen",
    "Nascondi registro combattimento",
    "Masquer le journal de combat"
  ],
  "Show combat battle log": [
    "Kampfprotokoll anzeigen",
    "Mostrar registro de combate",
    "Gevechtslog tonen",
    "Mostra registro combattimento",
    "Afficher le journal de combat"
  ],
  "Hide battle log": [
    "Kampfprotokoll ausblenden",
    "Ocultar registro",
    "Gevechtslog verbergen",
    "Nascondi registro",
    "Masquer le journal"
  ],
  "Battle log": [
    "Kampfprotokoll",
    "Registro de combate",
    "Gevechtslog",
    "Registro battaglia",
    "Journal de combat"
  ],
  "INTERRUPT": [
    "UNTERBRECHEN",
    "INTERRUMPIR",
    "ONDERBREKEN",
    "INTERROMPI",
    "INTERROMPRE"
  ],
  "WATCH": [
    "BEOBACHTEN",
    "VIGILAR",
    "OPLETTEN",
    "OSSERVA",
    "SURVEILLER"
  ],
  "No threshold phases triggered.": [
    "Keine Schwellenphasen ausgelöst.",
    "No se activaron fases de umbral.",
    "Geen drempelfases geactiveerd.",
    "Nessuna fase di soglia attivata.",
    "Aucune phase de seuil déclenchée."
  ],
  "No boss casts started before the fight ended.": [
    "Vor Kampfende wurden keine Bosszauber begonnen.",
    "El jefe no inició lanzamientos antes de terminar el combate.",
    "Geen baasspreuken gestart voor het gevecht eindigde.",
    "Nessun lancio del boss iniziato prima della fine.",
    "Aucune incantation du boss lancée avant la fin du combat."
  ],
  "MAX ACTIVITY": [
    "MAXIMALE AKTIVITÄT",
    "ACTIVIDAD MÁXIMA",
    "MAXIMALE ACTIVITEIT",
    "ATTIVITÀ MASSIMA",
    "ACTIVITÉ MAXIMALE"
  ],
  "PROTECTED": [
    "GESCHÜTZT",
    "PROTEGIDO",
    "BESCHERMD",
    "PROTETTO",
    "PROTÉGÉ"
  ],
  "BUILDING": [
    "IM AUFBAU",
    "EN PROGRESO",
    "IN OPBOUW",
    "IN CRESCITA",
    "EN PROGRESSION"
  ],
  "Voted": [
    "Abgestimmt",
    "Votado",
    "Gestemd",
    "Votato",
    "Vote enregistré"
  ],
  "Vote": [
    "Abstimmen",
    "Votar",
    "Stemmen",
    "Vota",
    "Voter"
  ],
  "No bulletin posted.": [
    "Keine Mitteilung veröffentlicht.",
    "No hay boletín publicado.",
    "Geen bulletin geplaatst.",
    "Nessun bollettino pubblicato.",
    "Aucun bulletin publié."
  ],
  "Development Project": [
    "Entwicklungsprojekt",
    "Proyecto de desarrollo",
    "Ontwikkelingsproject",
    "Progetto di sviluppo",
    "Projet de développement"
  ],
  "Recommended": [
    "Empfohlen",
    "Recomendado",
    "Aanbevolen",
    "Consigliato",
    "Recommandé"
  ],
  "Recommend": [
    "Empfehlen",
    "Recomendar",
    "Aanbevelen",
    "Consiglia",
    "Recommander"
  ],
  "ENDS SOON": [
    "ENDET BALD",
    "TERMINA PRONTO",
    "EINDIGT BINNENKORT",
    "TERMINA PRESTO",
    "SE TERMINE BIENTÔT"
  ],
  "DONE": [
    "FERTIG",
    "HECHO",
    "KLAAR",
    "FATTO",
    "TERMINÉ"
  ],
  "BOARD CLEARED": [
    "TAFEL ABGESCHLOSSEN",
    "TABLÓN COMPLETADO",
    "BORD VOLTOOID",
    "BACHECA COMPLETATA",
    "TABLEAU TERMINÉ"
  ],
  "REMAINING": [
    "VERBLEIBEND",
    "RESTANTE",
    "RESTEREND",
    "RIMANENTE",
    "RESTANT"
  ],
  "COMPLETE": [
    "ABGESCHLOSSEN",
    "COMPLETO",
    "VOLTOOID",
    "COMPLETATO",
    "TERMINÉ"
  ],
  "Close create": [
    "Gründung schließen",
    "Cerrar creación",
    "Oprichten sluiten",
    "Chiudi creazione",
    "Fermer la création"
  ],
  "Create": [
    "Erstellen",
    "Crear",
    "Maken",
    "Crea",
    "Créer"
  ],
  "Instant join": [
    "Sofort beitreten",
    "Acceso inmediato",
    "Direct toetreden",
    "Accesso immediato",
    "Adhésion immédiate"
  ],
  "Officer review": [
    "Offiziersprüfung",
    "Revisión de oficial",
    "Officiersbeoordeling",
    "Revisione ufficiale",
    "Examen par un officier"
  ],
  "Loading…": [
    "Wird geladen…",
    "Cargando…",
    "Laden…",
    "Caricamento…",
    "Chargement…"
  ],
  "Join": [
    "Beitreten",
    "Unirse",
    "Toetreden",
    "Unisciti",
    "Rejoindre"
  ],
  "Apply": [
    "Bewerben",
    "Solicitar",
    "Aanmelden",
    "Candidati",
    "Postuler"
  ],
  "Invite only": [
    "Nur auf Einladung",
    "Solo invitación",
    "Alleen op uitnodiging",
    "Solo su invito",
    "Sur invitation uniquement"
  ],
  "Leader / Officer access": [
    "Anführer- / Offizierszugriff",
    "Acceso de líder / oficial",
    "Toegang leider / officier",
    "Accesso capo / ufficiale",
    "Accès chef / officier"
  ],
  "Read-only · Leader or Officer required": [
    "Schreibgeschützt · Anführer oder Offizier erforderlich",
    "Solo lectura · Requiere líder u oficial",
    "Alleen-lezen · Leider of officier vereist",
    "Sola lettura · Richiede capo o ufficiale",
    "Lecture seule · Chef ou officier requis"
  ],
  "UNSAVED": [
    "UNGESPEICHERT",
    "SIN GUARDAR",
    "NIET OPGESLAGEN",
    "NON SALVATO",
    "NON ENREGISTRÉ"
  ],
  "SAVED": [
    "GESPEICHERT",
    "GUARDADO",
    "OPGESLAGEN",
    "SALVATO",
    "ENREGISTRÉ"
  ],
  "Change pending": [
    "Änderung ausstehend",
    "Cambio pendiente",
    "Wijziging in afwachting",
    "Modifica in attesa",
    "Modification en attente"
  ],
  "Permanent identity": [
    "Dauerhafte Identität",
    "Identidad permanente",
    "Permanente identiteit",
    "Identità permanente",
    "Identité permanente"
  ],
  "Available": [
    "Verfügbar",
    "Disponible",
    "Beschikbaar",
    "Disponibile",
    "Disponible"
  ],
  "Guild achievement required": [
    "Gildenerfolg erforderlich",
    "Requiere logro de gremio",
    "Gildeprestatie vereist",
    "Richiede impresa di gilda",
    "Succès de guilde requis"
  ],
  "Saving…": [
    "Wird gespeichert…",
    "Guardando…",
    "Opslaan…",
    "Salvataggio…",
    "Enregistrement…"
  ],
  "Save Guild Appearance": [
    "Gildenaussehen speichern",
    "Guardar aspecto del gremio",
    "Gilde-uiterlijk opslaan",
    "Salva aspetto gilda",
    "Enregistrer l’apparence de guilde"
  ],
  "Appearance Saved": [
    "Aussehen gespeichert",
    "Aspecto guardado",
    "Uiterlijk opgeslagen",
    "Aspetto salvato",
    "Apparence enregistrée"
  ],
  "Refreshing…": [
    "Wird aktualisiert…",
    "Actualizando…",
    "Vernieuwen…",
    "Aggiornamento…",
    "Actualisation…"
  ],
  "Refresh Guild Hall": [
    "Gildenhalle aktualisieren",
    "Actualizar sala del gremio",
    "Gildehal vernieuwen",
    "Aggiorna sala gilda",
    "Actualiser le hall de guilde"
  ],
  "Already joined": [
    "Bereits beigetreten",
    "Ya unido",
    "Al lid",
    "Già membro",
    "Déjà membre"
  ],
  "Guild Leader": [
    "Gildenanführer",
    "Líder del gremio",
    "Gildeleider",
    "Capo gilda",
    "Chef de guilde"
  ],
  "Leader controls": [
    "Anführerverwaltung",
    "Controles del líder",
    "Leidersbeheer",
    "Gestione capo",
    "Commandes du chef"
  ],
  "Membership": [
    "Mitgliedschaft",
    "Membresía",
    "Lidmaatschap",
    "Appartenenza",
    "Adhésion"
  ],
  "NOT CHECKED IN": [
    "NICHT ANWESEND",
    "SIN REGISTRAR",
    "NIET AANGEMELD",
    "NON PRESENTE",
    "ABSENT"
  ],
  "RALLY MARK": [
    "VERSAMMLUNGSMARKE",
    "MARCA DE MOVILIZACIÓN",
    "SAMENKOMSTMERK",
    "MARCA RADUNO",
    "MARQUE DE RASSEMBLEMENT"
  ],
  "IN PROGRESS": [
    "IN BEARBEITUNG",
    "EN CURSO",
    "BEZIG",
    "IN CORSO",
    "EN COURS"
  ],
  "4 OF 7": [
    "4 VON 7",
    "4 DE 7",
    "4 VAN 7",
    "4 SU 7",
    "4 SUR 7"
  ],
  "Refresh Muster": [
    "Appell aktualisieren",
    "Actualizar reunión",
    "Appèl vernieuwen",
    "Aggiorna adunata",
    "Actualiser l’appel"
  ],
  "Save Notice": [
    "Mitteilung speichern",
    "Guardar aviso",
    "Bericht opslaan",
    "Salva avviso",
    "Enregistrer l’annonce"
  ],
  "No Changes": [
    "Keine Änderungen",
    "Sin cambios",
    "Geen wijzigingen",
    "Nessuna modifica",
    "Aucune modification"
  ],
  "Edit Notice": [
    "Mitteilung bearbeiten",
    "Editar aviso",
    "Bericht bewerken",
    "Modifica avviso",
    "Modifier l’annonce"
  ],
  "Post Notice": [
    "Mitteilung veröffentlichen",
    "Publicar aviso",
    "Bericht plaatsen",
    "Pubblica avviso",
    "Publier l’annonce"
  ],
  "Refresh Projects": [
    "Projekte aktualisieren",
    "Actualizar proyectos",
    "Projecten vernieuwen",
    "Aggiorna progetti",
    "Actualiser les projets"
  ],
  "Voting…": [
    "Wird abgestimmt…",
    "Votando…",
    "Stemmen…",
    "Votazione…",
    "Vote en cours…"
  ],
  "Starting…": [
    "Wird gestartet…",
    "Iniciando…",
    "Starten…",
    "Avvio…",
    "Démarrage…"
  ],
  "Start Project": [
    "Projekt starten",
    "Iniciar proyecto",
    "Project starten",
    "Avvia progetto",
    "Démarrer le projet"
  ],
  "Weekly": [
    "Wöchentlich",
    "Semanal",
    "Wekelijks",
    "Settimanale",
    "Hebdomadaire"
  ],
  "Development": [
    "Entwicklung",
    "Desarrollo",
    "Ontwikkeling",
    "Sviluppo",
    "Développement"
  ],
  "Event": [
    "Event",
    "Evento",
    "Evenement",
    "Evento",
    "Événement"
  ],
  "Loading Guild PvE…": [
    "Gilden-PvE wird geladen…",
    "Cargando JcE del gremio…",
    "Gilde-PvE laden…",
    "Caricamento PvE gilda…",
    "Chargement du JcE de guilde…"
  ],
  "Refresh weekly PvE": [
    "Wöchentliches PvE aktualisieren",
    "Actualizar JcE semanal",
    "Wekelijkse PvE vernieuwen",
    "Aggiorna PvE settimanale",
    "Actualiser le JcE hebdomadaire"
  ],
  "Claimed": [
    "Abgeholt",
    "Reclamado",
    "Opgehaald",
    "Riscattato",
    "Réclamé"
  ],
  "Locked": [
    "Gesperrt",
    "Bloqueado",
    "Vergrendeld",
    "Bloccato",
    "Verrouillé"
  ],
  "Current Party": [
    "Aktuelle Gruppe",
    "Grupo actual",
    "Huidige groep",
    "Gruppo attuale",
    "Groupe actuel"
  ],
  "Reward eligible": [
    "Belohnungsberechtigt",
    "Con derecho a recompensa",
    "Beloning beschikbaar",
    "Idoneo alla ricompensa",
    "Éligible à la récompense"
  ],
  "Needs more contribution": [
    "Mehr Beitrag nötig",
    "Necesita más contribución",
    "Meer bijdrage nodig",
    "Serve più contributo",
    "Contribution supplémentaire requise"
  ],
  "Adventure Together": [
    "Gemeinsam Abenteuer erleben",
    "Aventura en equipo",
    "Samen op avontuur",
    "Avventura insieme",
    "L’aventure ensemble"
  ],
  "Find Members": [
    "Mitglieder suchen",
    "Buscar miembros",
    "Leden zoeken",
    "Trova membri",
    "Trouver des membres"
  ],
  "Find Party": [
    "Gruppe suchen",
    "Buscar grupo",
    "Groep zoeken",
    "Trova gruppo",
    "Trouver un groupe"
  ],
  "Reward claimed": [
    "Belohnung abgeholt",
    "Recompensa reclamada",
    "Beloning opgehaald",
    "Ricompensa riscattata",
    "Récompense réclamée"
  ],
  "PLAYERS LOOKING FOR PARTY": [
    "SPIELER SUCHEN GRUPPE",
    "JUGADORES BUSCAN GRUPO",
    "SPELERS ZOEKEN GROEP",
    "GIOCATORI CERCANO GRUPPO",
    "JOUEURS CHERCHANT UN GROUPE"
  ],
  "PARTIES LOOKING FOR MEMBERS": [
    "GRUPPEN SUCHEN MITGLIEDER",
    "GRUPOS BUSCAN MIEMBROS",
    "GROEPEN ZOEKEN LEDEN",
    "GRUPPI CERCANO MEMBRI",
    "GROUPES CHERCHANT DES MEMBRES"
  ],
  "Weekly Contract": [
    "Wochenvertrag",
    "Contrato semanal",
    "Weekcontract",
    "Contratto settimanale",
    "Contrat hebdomadaire"
  ],
  "Ranked Mini-Event": [
    "Gewertetes Mini-Event",
    "Minievento clasificatorio",
    "Mini-evenement met ranglijst",
    "Mini-evento classificato",
    "Mini-événement classé"
  ],
  "All": [
    "Alle",
    "Todos",
    "Alle",
    "Tutti",
    "Tous"
  ],
  "Adventurer": [
    "Abenteurer",
    "Aventurero",
    "Avonturier",
    "Avventuriero",
    "Aventurier"
  ],
  "Post Party Listing": [
    "Gruppenanzeige veröffentlichen",
    "Publicar anuncio de grupo",
    "Groepsadvertentie plaatsen",
    "Pubblica annuncio gruppo",
    "Publier une annonce de groupe"
  ],
  "Advertise Myself": [
    "Eigene Anzeige veröffentlichen",
    "Anunciarme",
    "Mezelf adverteren",
    "Pubblica il mio annuncio",
    "Publier mon annonce"
  ],
  "Language · optional": [
    "Sprache · optional",
    "Idioma · opcional",
    "Taal · optioneel",
    "Lingua · facoltativa",
    "Langue · facultative"
  ],
  "Region · optional": [
    "Region · optional",
    "Región · opcional",
    "Regio · optioneel",
    "Regione · facoltativa",
    "Région · facultative"
  ],
  "Minimum Combat": [
    "Mindestkampfstufe",
    "Combate mínimo",
    "Minimaal gevechtsniveau",
    "Combattimento minimo",
    "Combat minimum"
  ],
  "Minimum Total": [
    "Mindestgesamtstufe",
    "Total mínimo",
    "Minimaal totaalniveau",
    "Totale minimo",
    "Total minimum"
  ],
  "Publishing…": [
    "Wird veröffentlicht…",
    "Publicando…",
    "Publiceren…",
    "Pubblicazione…",
    "Publication…"
  ],
  "Publish advert": [
    "Anzeige veröffentlichen",
    "Publicar anuncio",
    "Advertentie plaatsen",
    "Pubblica annuncio",
    "Publier l’annonce"
  ],
  "Hide filters": [
    "Filter ausblenden",
    "Ocultar filtros",
    "Filters verbergen",
    "Nascondi filtri",
    "Masquer les filtres"
  ],
  "Filters": [
    "Filter",
    "Filtros",
    "Filters",
    "Filtri",
    "Filtres"
  ],
  "Guild seeker": [
    "Gildensuchender",
    "Busca gremio",
    "Gildezoeker",
    "Cerca gilda",
    "Recherche de guilde"
  ],
  "Guild recruiting": [
    "Gilde rekrutiert",
    "Gremio reclutando",
    "Gilde werft",
    "Gilda recluta",
    "Guilde recrute"
  ],
  "Language": [
    "Sprache",
    "Idioma",
    "Taal",
    "Lingua",
    "Langue"
  ],
  "Region": [
    "Region",
    "Región",
    "Regio",
    "Regione",
    "Région"
  ],
  "My Combat level": [
    "Meine Kampfstufe",
    "Mi nivel de combate",
    "Mijn gevechtsniveau",
    "Il mio livello combattimento",
    "Mon niveau de combat"
  ],
  "My Total level": [
    "Meine Gesamtstufe",
    "Mi nivel total",
    "Mijn totaalniveau",
    "Il mio livello totale",
    "Mon niveau total"
  ]
,
  "Online chat unavailable": [
    "Online-Chat nicht verfügbar",
    "Chat en línea no disponible",
    "Online chat niet beschikbaar",
    "Chat online non disponibile",
    "Chat en ligne indisponible"
  ],
  "This release is missing its online service configuration. Update or reinstall the production build rather than using temporary demo chat.": [
    "In dieser Version fehlt die Konfiguration der Onlinedienste. Aktualisiere oder installiere die Produktionsversion neu, statt den temporären Demo-Chat zu verwenden.",
    "A esta versión le falta la configuración de los servicios en línea. Actualiza o reinstala la versión de producción en lugar de usar el chat de demostración temporal.",
    "In deze versie ontbreekt de configuratie van de online diensten. Werk de productieversie bij of installeer die opnieuw in plaats van de tijdelijke demo-chat te gebruiken.",
    "In questa versione manca la configurazione dei servizi online. Aggiorna o reinstalla la versione di produzione invece di usare la chat demo temporanea.",
    "La configuration des services en ligne manque dans cette version. Mettez à jour ou réinstallez la version de production plutôt que d’utiliser le chat de démonstration temporaire."
  ],
 // Party hub compact redesign.
 "No pending invitations.": ["Keine ausstehenden Einladungen.","No hay invitaciones pendientes.","Geen openstaande uitnodigingen.","Nessun invito in sospeso.","Aucune invitation en attente."],
 "Party locked": ["Gruppe gesperrt","Grupo bloqueado","Party vergrendeld","Gruppo bloccato","Groupe verrouillé"],
 "Parties unlock at Level {level}": ["Gruppen werden ab Stufe {level} freigeschaltet","Los grupos se desbloquean en el nivel {level}","Party's worden ontgrendeld op niveau {level}","I gruppi si sbloccano al livello {level}","Les groupes se débloquent au niveau {level}"],
 "Reach Level {level} to create or join a Party.": ["Erreiche Stufe {level}, um eine Gruppe zu erstellen oder ihr beizutreten.","Alcanza el nivel {level} para crear un grupo o unirte.","Bereik niveau {level} om een party te maken of toe te treden.","Raggiungi il livello {level} per creare un gruppo o unirti.","Atteignez le niveau {level} pour créer ou rejoindre un groupe."],
 "My Party": ["Meine Gruppe","Mi grupo","Mijn party","Il mio gruppo","Mon groupe"],
 "Find or Create a Party": ["Gruppe finden oder erstellen","Buscar o crear un grupo","Party zoeken of maken","Trova o crea un gruppo","Trouver ou créer un groupe"],
 "PARTY HUB": ["GRUPPENZENTRALE","CENTRO DE GRUPOS","PARTYOVERZICHT","CENTRO GRUPPI","CENTRE DE GROUPE"],
 "Your team, weekly progress and rewards.": ["Dein Team, Wochenfortschritt und Belohnungen.","Tu equipo, progreso semanal y recompensas.","Je team, weekvoortgang en beloningen.","Squadra, progressi settimanali e ricompense.","Votre équipe, progression et récompenses hebdomadaires."],
 "Team up for combat, skilling and shared rewards.": ["Schließe dich für Kämpfe, Fertigkeiten und gemeinsame Belohnungen zusammen.","Forma equipo para combatir, entrenar y ganar recompensas.","Werk samen voor gevechten, vaardigheden en beloningen.","Fai squadra per combattere, allenarti e ottenere ricompense.","Unissez-vous pour combattre, progresser et gagner des récompenses."],
 "Recruitment": ["Rekrutierung","Reclutamiento","Werving","Reclutamento","Recrutement"],
 "ACTIVE PARTY": ["AKTIVE GRUPPE","GRUPO ACTIVO","ACTIEVE PARTY","GRUPPO ATTIVO","GROUPE ACTIF"],
 "{count} open spots": ["{count} freie Plätze","{count} plazas libres","{count} vrije plekken","{count} posti liberi","{count} places libres"],
 "Full": ["Voll","Completo","Vol","Completo","Complet"],
 "Find members": ["Mitglieder finden","Buscar miembros","Leden zoeken","Trova membri","Trouver des membres"],
 "Party options · {count}": ["Gruppenoptionen · {count}","Opciones del grupo · {count}","Partyopties · {count}","Opzioni gruppo · {count}","Options du groupe · {count}"],
 "Party options": ["Gruppenoptionen","Opciones del grupo","Partyopties","Opzioni gruppo","Options du groupe"],
 "Open {name} profile": ["Profil von {name} öffnen","Abrir perfil de {name}","Profiel van {name} openen","Apri il profilo di {name}","Ouvrir le profil de {name}"],
 "PARTY LEADER": ["GRUPPENLEITER","LÍDER DEL GRUPO","PARTYLEIDER","CAPOGRUPPO","CHEF DE GROUPE"],
 "Manage {name}": ["{name} verwalten","Gestionar a {name}","{name} beheren","Gestisci {name}","Gérer {name}"],
 "{count} available party slots": ["{count} freie Gruppenplätze","{count} plazas disponibles","{count} vrije partyplekken","{count} posti disponibili","{count} places disponibles"],
 "Recruit": ["Rekrutieren","Reclutar","Werven","Recluta","Recruter"],
 "Weekly progress and claimable rewards": ["Wochenfortschritt und abholbare Belohnungen","Progreso semanal y recompensas disponibles","Weekvoortgang en op te halen beloningen","Progressi e ricompense settimanali","Progression et récompenses hebdomadaires"],
 "Hide reward details": ["Belohnungsdetails ausblenden","Ocultar detalles","Beloningsdetails verbergen","Nascondi dettagli ricompense","Masquer les détails"],
 "View reward details": ["Belohnungsdetails ansehen","Ver detalles","Beloningsdetails bekijken","Vedi dettagli ricompense","Voir les détails"],
 "Claim {gold} Gold": ["{gold} Gold abholen","Reclamar {gold} de oro","{gold} goud ophalen","Riscatta {gold} oro","Récupérer {gold} or"],
 "START A TEAM": ["TEAM GRÜNDEN","CREAR EQUIPO","START EEN TEAM","CREA UNA SQUADRA","CRÉER UNE ÉQUIPE"],
 "Create a Party": ["Gruppe erstellen","Crear un grupo","Party maken","Crea un gruppo","Créer un groupe"],
 "Up to 4": ["Bis zu 4","Hasta 4","Maximaal 4","Fino a 4","Jusqu'à 4"],
 "Choose a role and focus. Your Party stays together between activities.": ["Wähle Rolle und Schwerpunkt. Deine Gruppe bleibt zwischen Aktivitäten bestehen.","Elige un rol y un tipo de actividad. Tu grupo permanece unido entre actividades.","Kies een rol en focus. Je party blijft tussen activiteiten bestaan.","Scegli ruolo e obiettivo. Il gruppo resta unito tra le attività.","Choisissez un rôle et une activité. Le groupe reste uni entre les sessions."],
 "Discover available players and recruiting teams.": ["Entdecke verfügbare Spieler und suchende Gruppen.","Encuentra jugadores disponibles y grupos que buscan miembros.","Vind beschikbare spelers en wervende party's.","Scopri giocatori disponibili e gruppi in cerca.","Découvrez des joueurs et groupes qui recrutent."],
 "Browse recruiting parties or advertise yourself.": ["Durchsuche Gruppen oder erstelle eine Anzeige.","Consulta los grupos que buscan miembros o publica tu propio anuncio.","Bekijk wervende party's of plaats zelf een advertentie.","Esplora gruppi o pubblica un annuncio.","Parcourez les groupes ou publiez une annonce."],
 "Parties recruiting": ["Gruppen suchen Mitglieder","Grupos reclutando","Party's zoeken leden","Gruppi in reclutamento","Groupes qui recrutent"],
 "Players seeking": ["Spieler auf Gruppensuche","Jugadores buscando grupo","Spelers zoeken party","Giocatori in cerca","Joueurs en recherche"],
 "AVAILABLE ADVERTS": ["VERFÜGBARE ANZEIGEN","ANUNCIOS DISPONIBLES","BESCHIKBARE ADVERTENTIES","ANNUNCI DISPONIBILI","ANNONCES DISPONIBLES"],
 "{count} results": ["{count} Ergebnisse","{count} resultados","{count} resultaten","{count} risultati","{count} résultats"],
 "No matching adverts.": ["Keine passenden Anzeigen.","No hay anuncios coincidentes.","Geen passende advertenties.","Nessun annuncio corrispondente.","Aucune annonce correspondante."],
 "Try different filters, or post your own advert.": ["Passe die Filter an oder erstelle eine eigene Anzeige.","Cambia los filtros o publica tu propio anuncio.","Pas de filters aan of plaats zelf een advertentie.","Cambia i filtri o pubblica un annuncio.","Modifiez les filtres ou publiez une annonce."],
 "open spots": ["freie Plätze","plazas libres","vrije plekken","posti liberi","places libres"],
 "PARTY MANAGEMENT": ["GRUPPENVERWALTUNG","GESTIÓN DEL GRUPO","PARTYBEHEER","GESTIONE DEL GRUPPO","GESTION DU GROUPE"],
 "Leave Party": ["Gruppe verlassen","Salir del grupo","Party verlaten","Lascia il gruppo","Quitter le groupe"],
 "Disband Party": ["Gruppe auflösen","Disolver grupo","Party ontbinden","Sciogli il gruppo","Dissoudre le groupe"],
 "Leaving or disbanding requires confirmation.": ["Verlassen oder Auflösen erfordert eine Bestätigung.","Salir o disolver requiere confirmación.","Verlaten of ontbinden vereist bevestiging.","Uscire o sciogliere richiede conferma.","Quitter ou dissoudre nécessite une confirmation."],
 "Manage member": ["Mitglied verwalten","Gestionar miembro","Lid beheren","Gestisci membro","Gérer un membre"],
 "Transfer leadership": ["Leitung übertragen","Transferir liderazgo","Leiderschap overdragen","Trasferisci comando","Transférer le commandement"],
 "Remove member": ["Mitglied entfernen","Eliminar miembro","Lid verwijderen","Rimuovi membro","Retirer le membre"],
 "points": ["Punkte","puntos","punten","punti","points"],
 "NEW PARTY": ["NEUE GRUPPE","NUEVO GRUPO","NIEUWE GROEP","NUOVO GRUPPO","NOUVEAU GROUPE"],
 "PARTY SETTINGS": ["GRUPPENEINSTELLUNGEN","AJUSTES DEL GRUPO","GROEPSINSTELLINGEN","IMPOSTAZIONI DEL GRUPPO","PARAMÈTRES DU GROUPE"],
 "Party preferences": ["Gruppeneinstellungen","Preferencias del grupo","Groepsvoorkeuren","Preferenze del gruppo","Préférences du groupe"],
 "Change how other players discover your Party. Existing members stay.": ["Ändere, wie andere deine Gruppe finden. Mitglieder bleiben erhalten.","Cambia cómo pueden encontrar tu grupo los demás jugadores. Los miembros actuales permanecen en él.","Pas aan hoe anderen je groep vinden. Leden blijven in de groep.","Modifica come gli altri trovano il gruppo. I membri restano.","Modifie la façon dont les joueurs trouvent ton groupe. Les membres restent."],
 "Choose the kind of teammates you want to play with.": ["Wähle, mit welchen Mitspielern du spielen möchtest.","Elige con qué tipo de compañeros quieres jugar.","Kies met wat voor teamgenoten je wilt spelen.","Scegli con che tipo di compagni vuoi giocare.","Choisis le type de coéquipiers avec qui jouer."],
 "Activity level": ["Aktivitätsniveau","Nivel de actividad","Activiteitsniveau","Livello di attività","Niveau d’activité"],
 "Tryhard": ["Ehrgeizig","Muy competitivo","Fanatiek","Competitivo","Très investi"],
 "Regular": ["Regelmäßig","Habitual","Regelmatig","Regolare","Régulier"],
 "Play whenever you like": ["Spiele, wann du möchtest","Juega cuando quieras","Speel wanneer je wilt","Gioca quando vuoi","Joue quand tu veux"],
 "Regular play and group activities": ["Regelmäßiges Spielen und Gruppenaktivitäten","Juego habitual y actividades en grupo","Regelmatig spelen en groepsactiviteiten","Gioco regolare e attività di gruppo","Jeu régulier et activités de groupe"],
 "Push progression and efficiency": ["Fortschritt und Effizienz im Fokus","Prioriza el progreso y la eficiencia","Gericht op voortgang en efficiëntie","Punta a progressi ed efficienza","Priorité à la progression et à l’efficacité"],
 "Preferred language": ["Bevorzugte Sprache","Idioma preferido","Voorkeurstaal","Lingua preferita","Langue préférée"],
 "Any language": ["Beliebige Sprache","Cualquier idioma","Elke taal","Qualsiasi lingua","Toute langue"],
 "For discovery and communication only. Players are not blocked by language.": ["Nur zur Suche und Verständigung. Niemand wird wegen der Sprache ausgeschlossen.","Solo para encontrar y comunicarse. El idioma no impide unirse.","Alleen om elkaar te vinden en te communiceren. Taal blokkeert niemand.","Solo per ricerca e comunicazione. La lingua non blocca i giocatori.","Pour la recherche et les échanges. La langue ne bloque aucun joueur."],
 "Minimum combat level": ["Mindest-Kampfstufe","Nivel mínimo de combate","Minimaal gevechtsniveau","Livello minimo di combattimento","Niveau de combat minimum"],
 "Optional · all levels welcome by default": ["Optional · Standardmäßig alle Stufen willkommen","Opcional · Se admiten todos los niveles por defecto","Optioneel · Standaard zijn alle niveaus welkom","Facoltativo · Tutti i livelli ammessi per impostazione predefinita","Facultatif · Tous les niveaux acceptés par défaut"],
 "Required level": ["Erforderliche Stufe","Nivel necesario","Vereist niveau","Livello richiesto","Niveau requis"],
 "Up to 4 players · All classes welcome": ["Bis zu 4 Spieler · Alle Klassen willkommen","Hasta 4 jugadores · Todas las clases bienvenidas","Maximaal 4 spelers · Alle klassen welkom","Fino a 4 giocatori · Tutte le classi ammesse","4 joueurs max. · Toutes les classes acceptées"],
 "Save preferences": ["Einstellungen speichern","Guardar preferencias","Voorkeuren opslaan","Salva preferenze","Enregistrer les préférences"],
 "PARTY RECRUITMENT": ["GRUPPENSUCHE","RECLUTAMIENTO DE GRUPO","GROEPSWERVING","RICERCA GIOCATORI","RECRUTEMENT DE GROUPE"],
 "Find teammates": ["Mitspieler finden","Buscar compañeros","Teamgenoten zoeken","Trova compagni","Trouver des coéquipiers"],
 "Looking for a Party": ["Suche eine Gruppe","Busco grupo","Groep gezocht","Cerco un gruppo","Recherche un groupe"],
 "Make your Party easy for others to find.": ["Mach deine Gruppe für andere leicht auffindbar.","Haz que otros encuentren fácilmente tu grupo.","Maak je groep makkelijk vindbaar voor anderen.","Rendi il tuo gruppo facile da trovare.","Aide les autres à trouver ton groupe."],
 "Tell Party leaders what you are looking for.": ["Zeige Gruppenleitern, was du suchst.","Cuenta a los líderes de grupo qué buscas.","Vertel groepsleiders wat je zoekt.","Spiega ai capigruppo cosa cerchi.","Dis aux chefs de groupe ce que tu recherches."],
 "Your Party": ["Deine Gruppe","Tu grupo","Jouw groep","Il tuo gruppo","Ton groupe"],
 "{count} open": ["{count} frei","{count} libres","{count} vrij","{count} liberi","{count} places"],
 "Language and minimum level follow your Party settings.": ["Sprache und Mindeststufe stammen aus den Gruppeneinstellungen.","El idioma y el nivel mínimo siguen los ajustes del grupo.","Taal en minimumniveau volgen je groepsinstellingen.","Lingua e livello minimo seguono le impostazioni del gruppo.","La langue et le niveau minimum suivent les paramètres du groupe."],
 "How active is your Party?": ["Wie aktiv ist deine Gruppe?","¿Qué actividad tiene tu grupo?","Hoe actief is je groep?","Quanto è attivo il gruppo?","À quel point ton groupe est-il actif ?"],
 "How active are you?": ["Wie aktiv bist du?","¿Cuánto juegas?","Hoe actief ben je?","Quanto giochi?","À quelle fréquence joues-tu ?"],
 "Choose how often you plan to play together.": ["Wähle, wie oft ihr gemeinsam spielen wollt.","Elige con qué frecuencia queréis jugar juntos.","Kies hoe vaak jullie samen willen spelen.","Scegli quanto spesso volete giocare insieme.","Choisis la fréquence à laquelle vous voulez jouer ensemble."],
 "Post title": ["Titel des Beitrags","Título del anuncio","Berichttitel","Titolo annuncio","Titre de l’annonce"],
 "Recruitment title": ["Rekrutierungstitel","Título de reclutamiento","Wervingstitel","Titolo reclutamento","Titre du recrutement"],
 "Looking for active teammates": ["Suche aktive Mitspieler","Busco compañeros activos","Actieve teamgenoten gezocht","Cerco compagni attivi","Recherche des coéquipiers actifs"],
 "Description": ["Beschreibung","Descripción","Beschrijving","Descrizione","Description"],
 "Recruitment description": ["Rekrutierungsbeschreibung","Descripción del anuncio","Wervingsbeschrijving","Descrizione reclutamento","Description du recrutement"],
 "What would you like to do together?": ["Was möchtet ihr gemeinsam unternehmen?","¿Qué os gustaría hacer juntos?","Wat willen jullie samen doen?","Cosa vorreste fare insieme?","Que souhaitez-vous faire ensemble ?"],
 "Expires automatically after 24 hours": ["Läuft nach 24 Stunden automatisch ab","Caduca automáticamente después de 24 horas","Verloopt automatisch na 24 uur","Scade automaticamente dopo 24 ore","Expire automatiquement après 24 heures"],
 "Publish recruitment post": ["Rekrutierungsbeitrag veröffentlichen","Publicar anuncio de reclutamiento","Wervingsbericht plaatsen","Pubblica annuncio di reclutamento","Publier l’annonce de recrutement"],
 "Active play": ["Aktives Spielen","Juego activo","Actief spelen","Gioco attivo","Jeu actif"],
 "FIND YOUR FELLOWSHIP": ["FINDE DEINE GEMEINSCHAFT","ENCUENTRA TU COMPAÑÍA","VIND JE GROEP","TROVA LA TUA COMPAGNIA","TROUVE TES ALLIÉS"],
 "Find players, Parties and Guilds": ["Finde Spieler, Gruppen und Gilden","Encuentra jugadores, grupos y gremios","Vind spelers, groepen en gildes","Trova giocatori, gruppi e gilde","Trouve des joueurs, groupes et guildes"],
 "Browse": ["Durchsuchen","Explorar","Bekijken","Esplora","Parcourir"],
 "My Posts": ["Meine Beiträge","Mis anuncios","Mijn berichten","I miei annunci","Mes annonces"],
 "Hide": ["Ausblenden","Ocultar","Verbergen","Nascondi","Masquer"],
 "View": ["Ansehen","Ver","Bekijken","Visualizza","Voir"],
 "GUILD RECRUITMENT": ["GILDENREKRUTIERUNG","RECLUTAMIENTO DE GREMIO","GILDEWERVING","RECLUTAMENTO GILDA","RECRUTEMENT DE GUILDE"],
 "Find the right teammates": ["Finde passende Mitspieler","Encuentra compañeros adecuados","Vind de juiste teamgenoten","Trova i compagni giusti","Trouve les bons coéquipiers"],
 "Find your Guild connection": ["Finde deine passende Gilde","Encuentra tu gremio ideal","Vind een gilde die bij je past","Trova la tua gilda","Trouve ta guilde"],
 "Find a Party or teammates.": ["Finde eine Gruppe oder Mitspieler.","Encuentra un grupo o compañeros.","Zoek een groep of teamgenoten.","Trova un gruppo o compagni.","Trouve un groupe ou des coéquipiers."],
 "Find a Guild or recruit players.": ["Finde eine Gilde oder rekrutiere Spieler.","Encuentra un gremio o recluta jugadores.","Zoek een gilde of werf spelers.","Trova una gilda o recluta giocatori.","Trouve une guilde ou recrute des joueurs."],
 "+ Post for Party": ["+ Gruppenanzeige","+ Anunciar grupo","+ Groepsbericht","+ Annuncio gruppo","+ Annonce de groupe"],
 "+ Create advert": ["+ Anzeige erstellen","+ Crear anuncio","+ Advertentie maken","+ Crea annuncio","+ Créer une annonce"],
 "Invite friends privately": ["Freunde privat einladen","Invitar amigos en privado","Vrienden privé uitnodigen","Invita amici in privato","Inviter des amis en privé"],
 "Guilds recruiting": ["Gilden suchen Mitglieder","Gremios reclutando","Gildes werven","Gilde in cerca di membri","Guildes qui recrutent"],
 "Recruiting groups": ["Gruppen auf Mitgliedersuche","Grupos que reclutan","Wervende groepen","Gruppi in cerca di membri","Groupes qui recrutent"],
 "Available players": ["Verfügbare Spieler","Jugadores disponibles","Beschikbare spelers","Giocatori disponibili","Joueurs disponibles"],
 "Checking Recruitment…": ["Rekrutierung wird geprüft…","Comprobando anuncios…","Wervingsberichten controleren…","Verifica annunci…","Recherche d’annonces…"],
 "No matching adverts": ["Keine passenden Anzeigen","No hay anuncios coincidentes","Geen passende berichten","Nessun annuncio corrispondente","Aucune annonce correspondante"],
 "Try different filters or publish your own advert.": ["Versuche andere Filter oder erstelle eine Anzeige.","Prueba otros filtros o publica tu propio anuncio.","Probeer andere filters of plaats je eigen bericht.","Prova altri filtri o pubblica un annuncio.","Essaie d’autres filtres ou publie une annonce."],
 "Create advert": ["Anzeige erstellen","Crear anuncio","Advertentie maken","Crea annuncio","Créer une annonce"],
 "Party posts: 1 day · Guild posts: 1–3 days.": ["Gruppen: 1 Tag · Gilden: 1–3 Tage.","Grupos: 1 día · Gremios: 1–3 días.","Groepen: 1 dag · Gildes: 1–3 dagen.","Gruppi: 1 giorno · Gilde: 1–3 giorni.","Groupes : 1 jour · Guildes : 1 à 3 jours."],
 "Your active adverts": ["Deine aktiven Anzeigen","Tus anuncios activos","Je actieve berichten","I tuoi annunci attivi","Tes annonces actives"],
 "+ New post": ["+ Neuer Beitrag","+ Nuevo anuncio","+ Nieuw bericht","+ Nuovo annuncio","+ Nouvelle annonce"],
 "Invite friends": ["Freunde einladen","Invitar amigos","Vrienden uitnodigen","Invita amici","Inviter des amis"],
 "No active adverts": ["Keine aktiven Anzeigen","No hay anuncios activos","Geen actieve berichten","Nessun annuncio attivo","Aucune annonce active"],
 "Create a post to find players.": ["Erstelle eine Anzeige, um Spieler zu finden.","Publica un anuncio para encontrar jugadores.","Plaats een bericht om spelers te vinden.","Pubblica un annuncio per trovare giocatori.","Publie une annonce pour trouver des joueurs."],
 "One active post per type · 6h refresh cooldown.": ["Eine aktive Anzeige pro Typ · Aktualisierung alle 6 Std.","Un anuncio activo por tipo · 6 h de espera para actualizar.","Eén actief bericht per type · 6 uur tussen verversingen.","Un annuncio attivo per tipo · 6 ore tra gli aggiornamenti.","Une annonce active par type · Délai de 6 h entre les actualisations."],
 "Open my Party": ["Meine Gruppe öffnen","Abrir mi grupo","Mijn groep openen","Apri il mio gruppo","Ouvrir mon groupe"],
 "Open Guild": ["Gilde öffnen","Abrir gremio","Gilde openen","Apri gilda","Ouvrir la guilde"],
 "What are you looking for?": ["Was suchst du?","¿Qué estás buscando?","Waar zoek je naar?","Cosa stai cercando?","Que recherches-tu ?"],
 "Choose a post type.": ["Wähle eine Anzeigenart.","Elige un tipo de anuncio.","Kies een berichttype.","Scegli il tipo di annuncio.","Choisis un type d’annonce."],
 "Looking for a Guild": ["Suche eine Gilde","Busco gremio","Gilde gezocht","Cerco una gilda","Recherche une guilde"],
 "Recruit for my Party": ["Für meine Gruppe suchen","Reclutar para mi grupo","Leden zoeken voor mijn groep","Recluta per il mio gruppo","Recruter pour mon groupe"],
 "Recruit for my Guild": ["Für meine Gilde suchen","Reclutar para mi gremio","Leden zoeken voor mijn gilde","Recluta per la mia gilda","Recruter pour ma guilde"],
 "Find a persistent team": ["Finde ein dauerhaftes Team","Encuentra un equipo estable","Vind een vaste groep","Trova un gruppo stabile","Trouve une équipe durable"],
 "Find members for open Party slots": ["Besetze freie Gruppenplätze","Encuentra miembros para plazas libres","Zoek leden voor vrije groepsplekken","Trova membri per i posti liberi","Trouve des membres pour les places libres"],
 "Your Party has no open slots": ["Deine Gruppe ist voll","Tu grupo no tiene plazas libres","Je groep zit vol","Il tuo gruppo è al completo","Ton groupe est complet"],
 "Let Guilds discover you": ["Mach dich für Gilden auffindbar","Deja que los gremios te encuentren","Laat gildes jou vinden","Lascia che le gilde ti trovino","Permets aux guildes de te trouver"],
 "Leader or Officer access": ["Nur Anführer oder Offiziere","Solo líder u oficial","Alleen leider of officier","Solo capo o ufficiale","Chef ou officier uniquement"],
 "{count} compatible recruitment adverts": ["{count} passende Anzeigen","{count} anuncios compatibles","{count} passende berichten","{count} annunci compatibili","{count} annonces compatibles"],
 "You are no longer in a Party.": ["Du bist nicht mehr in einer Gruppe.","Ya no estás en un grupo.","Je zit niet meer in een groep.","Non fai più parte di un gruppo.","Tu ne fais plus partie d’un groupe."],
 "Only the Party leader can invite friends.": ["Nur der Gruppenleiter kann Freunde einladen.","Solo el líder del grupo puede invitar amigos.","Alleen de groepsleider kan vrienden uitnodigen.","Solo il capo del gruppo può invitare amici.","Seul le chef du groupe peut inviter des amis."],
 "Your Party is full.": ["Deine Gruppe ist voll.","Tu grupo está completo.","Je groep zit vol.","Il tuo gruppo è al completo.","Ton groupe est complet."],
 "This friend is already in a Party.": ["Dieser Freund ist bereits in einer Gruppe.","Este amigo ya está en un grupo.","Deze vriend zit al in een groep.","Questo amico fa già parte di un gruppo.","Cet ami fait déjà partie d’un groupe."],
 "This friend already has a pending invitation.": ["Dieser Freund hat bereits eine offene Einladung.","Este amigo ya tiene una invitación pendiente.","Deze vriend heeft al een openstaande uitnodiging.","Questo amico ha già un invito in sospeso.","Cet ami a déjà une invitation en attente."],
 "This player is unavailable for invitations.": ["Dieser Spieler kann keine Einladungen empfangen.","Este jugador no está disponible para invitaciones.","Deze speler kan geen uitnodigingen ontvangen.","Questo giocatore non può ricevere inviti.","Ce joueur ne peut pas recevoir d’invitations."],
 "This friend cannot receive a Party invitation right now.": ["Dieser Freund kann derzeit keine Gruppeneinladung empfangen.","Este amigo no puede recibir invitaciones de grupo ahora mismo.","Deze vriend kan nu geen groepsuitnodiging ontvangen.","Questo amico non può ricevere un invito al gruppo ora.","Cet ami ne peut pas recevoir d’invitation de groupe pour le moment."],
 "Your Party changed. Reopen the invitation list.": ["Deine Gruppe hat sich geändert. Öffne die Einladungsliste erneut.","Tu grupo ha cambiado. Vuelve a abrir la lista de invitaciones.","Je groep is veranderd. Open de uitnodigingslijst opnieuw.","Il tuo gruppo è cambiato. Riapri l’elenco degli inviti.","Ton groupe a changé. Rouvre la liste des invitations."],
 "Could not send the invitation.": ["Einladung konnte nicht gesendet werden.","No se pudo enviar la invitación.","Uitnodiging versturen mislukt.","Impossibile inviare l’invito.","Impossible d’envoyer l’invitation."],
 "PRIVATE PARTY INVITATIONS": ["PRIVATE GRUPPENEINLADUNGEN","INVITACIONES PRIVADAS DE GRUPO","PRIVÉ-GROEPSUITNODIGINGEN","INVITI PRIVATI AL GRUPPO","INVITATIONS PRIVÉES DE GROUPE"],
 "Choose a friend to send a Party invitation. It appears with their Party invites, not in public chat. Expires after 24 hours.": ["Wähle einen Freund für eine Gruppeneinladung. Sie erscheint bei den Einladungen, nicht im öffentlichen Chat. Gültig für 24 Stunden.","Elige a un amigo para enviarle una invitación de grupo. Aparecerá en su lista de invitaciones, no en el chat público. Caduca a las 24 horas.","Kies een vriend voor een groepsuitnodiging. Deze komt bij de uitnodigingen, niet in de openbare chat. Verloopt na 24 uur.","Scegli un amico da invitare nel gruppo. L’invito appare nella sua lista e non nella chat pubblica. Scade dopo 24 ore.","Choisis un ami à inviter. L’invitation apparaît dans ses invitations de groupe, pas dans le chat public. Elle expire après 24 h."],
 "{count} open slot": ["{count} freier Platz","{count} plaza libre","{count} vrije plek","{count} posto libero","{count} place libre"],
 "{count} open slots": ["{count} freie Plätze","{count} plazas libres","{count} vrije plekken","{count} posti liberi","{count} places libres"],
 "Party leader only": ["Nur Gruppenleiter","Solo líder de grupo","Alleen groepsleider","Solo capo del gruppo","Chef de groupe uniquement"],
 "Loading friends…": ["Freunde werden geladen…","Cargando amigos…","Vrienden laden…","Caricamento amici…","Chargement des amis…"],
 "Search friends for Party invites": ["Freunde für Gruppeneinladungen suchen","Buscar amigos para invitarlos al grupo","Vrienden zoeken voor groepsuitnodigingen","Cerca amici da invitare al gruppo","Chercher des amis à inviter dans le groupe"],
 "Search friends": ["Freunde suchen","Buscar amigos","Vrienden zoeken","Cerca amici","Rechercher des amis"],
 "No friends yet. Add friends through the Friends screen to invite them privately.": ["Noch keine Freunde. Füge Freunde hinzu, um sie privat einzuladen.","Aún no tienes amigos. Añádelos en Amigos para invitarlos en privado.","Nog geen vrienden. Voeg vrienden toe via Vrienden om ze privé uit te nodigen.","Non hai ancora amici. Aggiungili da Amici per invitarli in privato.","Pas encore d’amis. Ajoute-en depuis Amis pour les inviter en privé."],
 "No matching friends.": ["Keine passenden Freunde.","No hay amigos coincidentes.","Geen passende vrienden.","Nessun amico corrispondente.","Aucun ami correspondant."],
 "Invited": ["Eingeladen","Invitado","Uitgenodigd","Invitato","Invité"],
 "Invite": ["Einladen","Invitar","Uitnodigen","Invita","Inviter"],
 "Done": ["Fertig","Listo","Klaar","Fatto","Terminé"],
 "Join a Guild to take part in daily Muster and the shared weekly Rally.": ["Tritt einer Gilde bei, um am täglichen Appell und der Wochen-Rallye teilzunehmen.","Únete a un gremio para participar en la reunión diaria y en la movilización semanal compartida.","Word lid van een gilde om mee te doen aan de dagelijkse opkomst en wekelijkse rally.","Unisciti a una gilda per partecipare all'appello giornaliero e alla sfida settimanale.","Rejoins une guilde pour participer au rassemblement quotidien et au rallye hebdomadaire."],
 "Check in by playing. Combat and Skilling add progress automatically.": ["Spiele mit, um teilzunehmen. Kampf und Fertigkeiten zählen automatisch.","Participa jugando. El combate y las habilidades suman progreso automáticamente.","Speel mee om deel te nemen. Gevechten en vaardigheden tellen automatisch mee.","Partecipa giocando. Combattimento e abilità fanno progredire automaticamente.","Joue pour participer. Combat et compétences comptent automatiquement."],
 "{current}/{max} contribution": ["{current}/{max} Beitrag","{current}/{max} contribución","{current}/{max} bijdrage","{current}/{max} contributo","{current}/{max} contribution"],
 "Earn 1 Rally Mark at {count} points today.": ["Erhalte heute bei {count} Punkten 1 Rallye-Marke.","Consigue 1 marca de rally al llegar a {count} puntos hoy.","Verdien vandaag 1 rallyteken bij {count} punten.","Ottieni 1 marchio rally con {count} punti oggi.","Gagne 1 marque de rallye à {count} points aujourd'hui."],
 "{current}/{max} Rally days · {points} points": ["{current}/{max} Rallye-Tage · {points} Punkte","{current}/{max} días de rally · {points} puntos","{current}/{max} rallydagen · {points} punten","{current}/{max} giorni rally · {points} punti","{current}/{max} jours de rallye · {points} points"],
 "Play on {days} days this week. No daily streak required.": ["Spiele diese Woche an {days} Tagen. Keine tägliche Serie nötig.","Juega {days} días esta semana. No se exige una racha diaria.","Speel deze week op {days} dagen. Geen dagelijkse reeks vereist.","Gioca per {days} giorni questa settimana. Non serve una serie consecutiva.","Joue {days} jours cette semaine. Aucune série quotidienne requise."],
 "{current} OF {goal}": ["{current} VON {goal}","{current} DE {goal}","{current} VAN {goal}","{current} SU {goal}","{current} SUR {goal}"],
 "Rally tiers: 35% / 70% / 100%. Guild Projects earn +5% / +10% / +15% Hall Progress.": ["Rallye-Stufen: 35 % / 70 % / 100 %. Gildenprojekte bringen +5 % / +10 % / +15 % Hallenfortschritt.","Niveles de movilización: 35 % / 70 % / 100 %. Los proyectos de gremio otorgan +5 % / +10 % / +15 % de progreso de la sala.","Rallyniveaus: 35% / 70% / 100%. Gildeprojecten geven +5% / +10% / +15% zaalvoortgang.","Fasce rally: 35% / 70% / 100%. I progetti danno +5% / +10% / +15% avanzamento sala.","Paliers du rallye : 35 % / 70 % / 100 %. Les projets donnent +5 % / +10 % / +15 % de progression de la salle."],
 "{percent}% Guild Activity": ["{percent} % Gildenaktivität","{percent} % de actividad del gremio","{percent}% gildeactiviteit","{percent}% attività gilda","{percent} % d'activité de guilde"],
 "{percent}% NEXT": ["{percent} % ALS NÄCHSTES","SIGUIENTE: {percent} %","VOLGEND: {percent}%","PROSSIMO: {percent}%","SUIVANT : {percent} %"],
 "Complete Guild Quests, Muster and Projects to raise activity.": ["Erledige Gildenaufträge, Appell und Projekte, um die Aktivität zu steigern.","Completa misiones, reuniones y proyectos del gremio para aumentar la actividad.","Voltooi gildeopdrachten, opkomsten en projecten om de activiteit te verhogen.","Completa missioni, appelli e progetti di gilda per aumentare l'attività.","Termine les quêtes, rassemblements et projets de guilde pour gagner de l'activité."],
 "Activity secured today.": ["Aktivität heute gesichert.","Actividad asegurada hoy.","Activiteit vandaag veiliggesteld.","Attività protetta per oggi.","Activité préservée aujourd'hui."],
 "More activity helps prevent a drop.": ["Mehr Aktivität schützt vor Rückgang.","Más actividad ayuda a evitar pérdidas.","Meer activiteit voorkomt achteruitgang.","Più attività aiuta a evitare perdite.","Plus d'activité limite la baisse."],
 "Stay active to avoid losing progress.": ["Bleib aktiv, damit kein Fortschritt verloren geht.","Mantente activo para no perder progreso.","Blijf actief om geen voortgang te verliezen.","Resta attivo per non perdere progressi.","Reste actif pour ne pas perdre de progression."],
 "Bonuses: +{gather}% Gathering · +{production}% Production · +{skill}% Skill XP · +{mastery}% Mastery XP · +{rare}% Rare Materials.": ["Boni: +{gather} % Sammeln · +{production} % Produktion · +{skill} % Fertigkeits-EP · +{mastery} % Meisterschafts-EP · +{rare} % seltene Materialien.","Bonos: +{gather} % recolección · +{production} % producción · +{skill} % EXP de habilidad · +{mastery} % EXP de maestría · +{rare} % materiales raros.","Bonussen: +{gather}% verzamelen · +{production}% productie · +{skill}% vaardigheids-XP · +{mastery}% meesterschaps-XP · +{rare}% zeldzame materialen.","Bonus: +{gather}% raccolta · +{production}% produzione · +{skill}% PE abilità · +{mastery}% PE maestria · +{rare}% materiali rari.","Bonus : +{gather} % récolte · +{production} % production · +{skill} % XP de compétence · +{mastery} % XP de maîtrise · +{rare} % matériaux rares."],
 "{count} members": ["{count} Mitglieder","{count} miembros","{count} leden","{count} membri","{count} membres"],
 "{role} · {days}/{goal} Rally days": ["{role} · {days}/{goal} Rallye-Tage","{role} · {days}/{goal} días de movilización","{role} · {days}/{goal} rallydagen","{role} · {days}/{goal} giorni rally","{role} · {days}/{goal} jours de rallye"],
 "today {count}": ["heute {count}","hoy {count}","vandaag {count}","oggi {count}","aujourd'hui {count}"],
 "+{count} more contributors": ["+{count} weitere Mitwirkende","+{count} contribuyentes más","+{count} extra bijdragers","+{count} partecipanti in più","+{count} contributeurs supplémentaires"],
 "RALLY I": ["RALLYE I","MOVILIZACIÓN I","RALLY I","RALLY I","RALLYE I"],
 "RALLY II": ["RALLYE II","MOVILIZACIÓN II","RALLY II","RALLY II","RALLYE II"],
 "RALLY III": ["RALLYE III","MOVILIZACIÓN III","RALLY III","RALLY III","RALLYE III"],
 "Gathering Momentum": ["Sammel-Schwung","Impulso de recolección","Verzamelimpuls","Slancio della raccolta","Élan de récolte"],
 "Workshop Momentum": ["Werkstatt-Schwung","Impulso de taller","Werkplaatsimpuls","Slancio del laboratorio","Élan d'atelier"],
 "Learning Momentum": ["Lern-Schwung","Impulso de aprendizaje","Leerimpuls","Slancio di apprendimento","Élan d'apprentissage"],
 "Mastery Momentum": ["Meisterschafts-Schwung","Impulso de maestría","Meesterschapsimpuls","Slancio della maestria","Élan de maîtrise"],
 "Guild Momentum": ["Gilden-Schwung","Impulso de gremio","Gilde-impuls","Slancio della gilda","Élan de guilde"],
 "+5% gathering speed while the Guild remains active.": ["+5 % Sammelgeschwindigkeit, solange die Gilde aktiv bleibt.","+5 % de velocidad de recolección mientras el gremio siga activo.","+5% verzamelsnelheid zolang de gilde actief blijft.","+5% velocità di raccolta finché la gilda è attiva.","+5 % de vitesse de récolte tant que la guilde est active."],
 "+5% crafting and processing speed.": ["+5 % Herstellungs- und Verarbeitungstempo.","+5 % de velocidad de fabricación y procesamiento.","+5% maak- en verwerkingssnelheid.","+5% velocità di creazione e lavorazione.","+5 % de vitesse de fabrication et de transformation."],
 "+5% non-combat Skill XP.": ["+5 % Nicht-Kampf-Fertigkeits-EP.","+5 % de EXP de habilidades no bélicas.","+5% XP voor niet-gevechtsvaardigheden.","+5% PE abilità non di combattimento.","+5 % d'XP des compétences hors combat."],
 "+5% non-combat Mastery XP.": ["+5 % Nicht-Kampf-Meisterschafts-EP.","+5 % de EXP de maestría no bélica.","+5% meesterschaps-XP buiten gevechten.","+5% PE maestria fuori dal combattimento.","+5 % d'XP de maîtrise hors combat."],
 "+5% relative rare-material chance from eligible non-combat activities.": ["+5 % relative Chance auf seltene Materialien bei geeigneten Nicht-Kampf-Aktivitäten.","+5 % de probabilidad relativa de materiales raros en actividades no bélicas aptas.","+5% relatieve kans op zeldzaam materiaal bij geschikte activiteiten buiten gevechten.","+5% di probabilità relativa di materiali rari nelle attività valide fuori dal combattimento.","+5 % de chance relative de matériaux rares dans les activités hors combat admissibles."],

 // Active Live recruitment, combat inspection and terminal outcome copy.
 "Uses your verified role and sends you to the eligible dungeon where your role helps matchmaking most. The matched party still uses Auto Tier.": ["Deine bestätigte Rolle wird automatisch dem passenden Dungeon mit dem größten Gruppenbedarf zugeordnet. Die Gruppe nutzt weiterhin Auto-Stufe.","Usa tu rol verificado y te envía a la mazmorra disponible donde más se necesita tu rol para formar un grupo. El grupo resultante sigue utilizando la dificultad automática.","Je geverifieerde rol brengt je naar de geschikte kerker waar je het meest helpt. De groep gebruikt automatisch niveau.","Il tuo ruolo verificato ti indirizza al dungeon idoneo dove sei più utile. Il gruppo usa il livello automatico.","Votre rôle vérifié vous dirige vers le donjon où votre aide est la plus utile. Le groupe garde le palier automatique."],
 "Short-lived dungeon adverts only. Posts disappear after 30 minutes and never create a second Party system.": ["Nur kurzzeitige Dungeon-Anzeigen. Sie verschwinden nach 30 Minuten und bilden keine zweite Gruppensuche.","Solo anuncios temporales de mazmorras. Desaparecen a los 30 minutos y no crean un sistema de grupos adicional.","Alleen tijdelijke kerkeroproepen. Ze verdwijnen na 30 minuten; er komt geen tweede groepssysteem.","Solo annunci temporanei per dungeon. Scadono dopo 30 minuti, senza creare un secondo sistema di gruppi.","Annonces temporaires de donjon uniquement. Elles expirent après 30 minutes, sans second système de groupe."],
 "{count} LIVE": ["{count} LIVE","{count} EN VIVO","{count} LIVE","{count} LIVE","{count} EN DIRECT"],
 "{count}/140 · expires 30 minutes after posting": ["{count}/140 · verfällt 30 Minuten nach Veröffentlichung","{count}/140 · caduca 30 minutos después de publicar","{count}/140 · verloopt 30 minuten na plaatsen","{count}/140 · scade 30 minuti dopo la pubblicazione","{count}/140 · expire 30 minutes après publication"],
 "Your post · {name} · {time}": ["Deine Anzeige · {name} · {time}","Tu anuncio · {name} · {time}","Jouw oproep · {name} · {time}","Il tuo annuncio · {name} · {time}","Votre annonce · {name} · {time}"],
 "Auto Tier ≤ {tier}": ["Auto-Stufe ≤ {tier}","Nivel automático ≤ {tier}","Automatisch niveau ≤ {tier}","Livello automatico ≤ {tier}","Palier automatique ≤ {tier}"],
 "Combat details for {name}": ["Kampfdetails für {name}","Detalles de combate de {name}","Gevechtsdetails van {name}","Dettagli combattimento di {name}","Détails du combat de {name}"],
 "Focus → {name}": ["Fokus → {name}","Objetivo → {name}","Doelwit → {name}","Bersaglio → {name}","Cible → {name}"],
 "+{count} more active effects": ["+{count} weitere aktive Effekte","+{count} efectos activos más","+{count} extra actieve effecten","+{count} altri effetti attivi","+{count} effets actifs supplémentaires"],
 "Effect Gem": ["Effektstein","Gema de efecto","Effectedelsteen","Gemma effetto","Gemme d'effet"],
 "Damage over time": ["Schaden über Zeit","Daño continuo","Schade na verloop van tijd","Danni nel tempo","Dégâts sur la durée"],
 "Healing over time": ["Heilung über Zeit","Curación continua","Genezing na verloop van tijd","Cura nel tempo","Soins sur la durée"],
 "Debuff": ["Schwächung","Perjuicio","Verzwakking","Malus","Malus"],
 "Buff": ["Verstärkung","Mejora","Versterking","Potenziamento","Bonus"],
 "Final Boss": ["Endboss","Jefe final","Eindbaas","Boss finale","Boss final"],
 "Dungeon Enemy": ["Dungeon-Gegner","Enemigo de mazmorra","Kerkervijand","Nemico del dungeon","Ennemi du donjon"],
   "NEW EFFECT RECIPE UNLOCKED": ["NEUES EFFEKTREZEPT FREIGESCHALTET","NUEVA RECETA DE EFECTO DESBLOQUEADA","NIEUW EFFECTRECEPT ONTGRENDELD","NUOVA RICETTA EFFETTO SBLOCCATA","NOUVELLE RECETTE D’EFFET DÉBLOQUÉE"],
  "Effect Gem Recipe": ["Effektedelstein-Rezept","Receta de gema de efecto","Recept voor effectedelsteen","Ricetta gemma effetto","Recette de gemme d’effet"],
  "Permanently learned. Combine this Effect Gem family in Enchanting; this unlock is not a gem item.": ["Dauerhaft erlernt. Kombiniere diese Effektedelstein-Familie in Verzauberung. Die Freischaltung ist kein Edelstein-Gegenstand.","Aprendida permanentemente. Combina esta familia de gemas de efecto en Encantamiento. El desbloqueo no es una gema.","Blijvend geleerd. Combineer deze familie effectedelstenen bij Betoveren. Deze ontgrendeling is geen edelsteen als voorwerp.","Appresa permanentemente. Combina questa famiglia di gemme effetto in Incantamento. Lo sblocco non è una gemma da usare.","Recette apprise définitivement. Combinez cette famille de gemmes d’effet en Enchantement. Ce déblocage n’est pas une gemme."],
  "Any additional gems or catalysts are delivered directly to your account on claim. Check your Gem Pouch and Enchanting.": ["Zusätzliche Edelsteine oder Katalysatoren werden beim Abholen direkt deinem Konto gutgeschrieben. Sieh in deinem Edelsteinbeutel und bei Verzauberung nach.","Las gemas o catalizadores adicionales se entregan directamente a tu cuenta al reclamar. Consulta tu bolsa de gemas y Encantamiento.","Extra edelstenen of katalysatoren worden bij het claimen direct aan je account toegevoegd. Kijk in je edelsteenzak en bij Betoveren.","Eventuali gemme o catalizzatori aggiuntivi vengono inviati direttamente al tuo account al riscatto. Controlla il Sacchetto gemme e Incantamento.","Les gemmes ou catalyseurs supplémentaires sont ajoutés directement à votre compte lors de la récupération. Consultez votre sac à gemmes et l’Enchantement."],
  "Your expedition rewards are secured. Return when you are ready.": ["Deine Expeditionsbelohnungen sind gesichert. Kehre zurück, wenn du bereit bist.","Las recompensas de la expedición están guardadas. Regresa cuando quieras.","Je expeditiebeloningen zijn veiliggesteld. Keer terug wanneer je wilt.","Le ricompense della spedizione sono al sicuro. Torna quando vuoi.","Vos récompenses d'expédition sont acquises. Revenez quand vous le souhaitez."],
 "Final encounter cleared. Collect the expedition reward below.": ["Letzten Kampf gewonnen. Hole unten deine Expeditionsbelohnung ab.","Encuentro final superado. Recoge la recompensa abajo.","Laatste gevecht gewonnen. Claim hieronder je expeditiebeloning.","Scontro finale superato. Riscatta la ricompensa qui sotto.","Dernier combat remporté. Récupérez la récompense ci-dessous."],
 "Final encounter cleared. Your reward entitlement is being prepared.": ["Letzten Kampf gewonnen. Deine Belohnung wird vorbereitet.","Encuentro final superado. Tu recompensa se está preparando.","Laatste gevecht gewonnen. Je beloning wordt voorbereid.","Scontro finale superato. La ricompensa è in preparazione.","Dernier combat remporté. Votre récompense est en préparation."],
 "This expedition has ended. Review any available rewards before returning.": ["Diese Expedition ist beendet. Prüfe verfügbare Belohnungen vor der Rückkehr.","Esta expedición ha terminado. Revisa las recompensas antes de regresar.","Deze expeditie is afgelopen. Bekijk beschikbare beloningen voordat je terugkeert.","Spedizione terminata. Controlla le ricompense disponibili prima di tornare.","Cette expédition est terminée. Vérifiez les récompenses disponibles avant de revenir."],
  // Dungeon Marks: distinguish already-credited combat from claimable completion.
  "This run · Expedition Marks": ["Dieser Durchlauf · Expeditionsmarken","Esta expedición · Marcas de expedición","Deze run · Expeditietekens","Questa spedizione · Marchi spedizione","Cette expédition · Marques d'expédition"],
  "Enemy encounters · already credited": ["Gegnerbegegnungen · bereits gutgeschrieben","Encuentros enemigos · ya acreditados","Vijandgevechten · al bijgeschreven","Scontri con nemici · già accreditati","Rencontres ennemies · déjà créditées"],
  "Normal: {normal} × 3 · Elite: {elite} × 5": ["Normal: {normal} × 3 · Elite: {elite} × 5","Normales: {normal} × 3 · Élite: {elite} × 5","Gewoon: {normal} × 3 · Elite: {elite} × 5","Normali: {normal} × 3 · Élite: {elite} × 5","Normaux : {normal} × 3 · Élites : {elite} × 5"],
  "Combat Marks breakdown unavailable. Refresh to retry.": ["Kampfmarken nicht verfügbar. Zum erneuten Versuch aktualisieren.","Desglose de marcas de combate no disponible. Actualiza para reintentar.","Overzicht gevechtstekens niet beschikbaar. Vernieuw om opnieuw te proberen.","Dettaglio marchi da combattimento non disponibile. Aggiorna per riprovare.","Détail des marques de combat indisponible. Actualisez pour réessayer."],
  "Completion reward · claim below": ["Abschlussbelohnung · unten abholen","Recompensa final · reclámala abajo","Eindbeloning · hieronder claimen","Ricompensa finale · riscuoti sotto","Récompense finale · à récupérer ci-dessous"],
  "Total Marks from this run": ["Gesamte Marken aus diesem Durchlauf","Total de marcas de esta expedición","Totaal aantal tekens van deze run","Marchi totali di questa spedizione","Total des marques de cette expédition"],
  "Combat Marks are already in your wallet. Completion Marks are added only when claimed.": ["Kampfmarken sind bereits in deinem Guthaben. Abschlussmarken werden erst beim Abholen gutgeschrieben.","Las marcas de combate ya están en tu saldo. Las marcas finales se añaden solo al reclamarlas.","Gevechtstekens staan al in je saldo. Eindtekens worden pas bij het claimen toegevoegd.","I marchi da combattimento sono già nel saldo. Quelli finali sono aggiunti solo al riscatto.","Les marques de combat sont déjà créditées. Les marques finales ne le sont qu'après récupération."],
  "Total is estimated until the claim is complete.": ["Gesamtwert bleibt geschätzt, bis die Belohnung abgeholt wurde.","El total es estimado hasta que reclames la recompensa.","Het totaal is een schatting tot je de beloning claimt.","Il totale è stimato finché non riscuoti la ricompensa.","Le total est estimé jusqu'à la récupération de la récompense."],
  // Frostfall Aurora Hollow: depth, daily allowance and practice-only state.
  "{cleared}/{total} rooms cleared": ["{cleared}/{total} Räume abgeschlossen","{cleared}/{total} salas completadas","{cleared}/{total} kamers voltooid","{cleared}/{total} stanze completate","{cleared}/{total} salles terminées"],
  "Practice only — no currency payout.": ["Nur Training – keine Eventwährung.","Solo práctica: no otorga moneda.","Alleen oefenen – geen valutabeloning.","Solo allenamento: nessuna valuta come ricompensa.","Entraînement uniquement : aucune monnaie en récompense."],
  "Boss exit every 7 rooms": ["Boss zum Ausstieg alle 7 Räume","Salida con jefe cada 7 salas","Boss-uitgang om de 7 kamers","Uscita con boss ogni 7 stanze","Sortie avec boss toutes les 7 salles"],
  "PRACTICE": ["TRAINING","PRÁCTICA","OEFENEN","ALLENAMENTO","ENTRAÎNEMENT"],
  "Daily reward status unavailable. Return to the dungeon list and refresh.": ["Status der Tagesbelohnungen nicht verfügbar. Kehre zur Dungeonliste zurück und aktualisiere sie.","Estado de recompensa diaria no disponible. Vuelve a la lista de mazmorras y actualízala.","Dagelijkse beloningsstatus niet beschikbaar. Ga terug naar de dungeonlijst en vernieuw deze.","Stato delle ricompense giornaliere non disponibile. Torna all'elenco dei dungeon e aggiornalo.","Statut des récompenses quotidiennes indisponible. Retournez à la liste des donjons et actualisez-la."],
  "Launch practice expedition": ["Trainingsexpedition starten","Iniciar expedición de práctica","Oefenexpeditie starten","Avvia spedizione di allenamento","Lancer une expédition d'entraînement"],
  "{rooms} rooms": ["{rooms} Räume","{rooms} salas","{rooms} kamers","{rooms} stanze","{rooms} salles"],
  "{remaining}/2 rewarded clears left": ["{remaining}/2 Abschlüsse mit Belohnung übrig","Expediciones con recompensa restantes: {remaining}/2","{remaining}/2 voltooiingen met beloning over","Restano {remaining}/2 completamenti con ricompensa","{remaining}/2 expéditions récompensées restantes"],
  "Boss exit every 7 rooms. Campfire or Boon to continue; final boss after room 42.": ["Alle 7 Räume kannst du gegen einen Boss kämpfen und den Lauf abschließen. Wähle zum Weiterspielen Lagerfeuer oder Segen; Endboss nach Raum 42.","Salida con jefe cada 7 salas. Elige una hoguera o una bendición para continuar; jefe final tras la sala 42.","Boss-uitgang om de 7 kamers. Kampvuur of zegen om door te gaan; eindbaas na kamer 42.","Uscita con boss ogni 7 stanze. Falò o benedizione per proseguire; boss finale dopo la stanza 42.","Sortie avec boss toutes les 7 salles. Feu de camp ou bénédiction pour continuer ; boss final après la salle 42."],
  "Reward allowance resets at 00:00 UTC. Failed attempts do not consume a clear.": ["Das Belohnungslimit wird um 00:00 Uhr (UTC) zurückgesetzt. Fehlversuche zählen nicht zum Limit.","El límite de recompensas se restablece a las 00:00 UTC. Los intentos fallidos no consumen un derecho.","Het beloningslimiet wordt om 00:00 UTC gereset. Mislukte pogingen kosten geen voltooiingsrecht.","Il limite di ricompense si azzera alle 00:00 UTC. I tentativi falliti non consumano un completamento.","Le quota de récompenses se réinitialise à 00:00 UTC. Les tentatives échouées ne consomment pas de droit."],
  "Practice — no rewards": ["Training – keine Belohnungen","Práctica: sin recompensas","Oefenen – geen beloningen","Allenamento: nessuna ricompensa","Entraînement : aucune récompense"],
  "Both daily rewarded clears have been used.": ["Du hast beide Abschlüsse mit Tagesbelohnung bereits genutzt.","Ya has agotado las dos expediciones diarias con recompensa.","Beide dagelijkse voltooiingen met beloning zijn gebruikt.","Entrambi i completamenti giornalieri con ricompensa sono stati utilizzati.","Les deux expéditions quotidiennes récompensées ont été utilisées."],
  "Base reward; deeper boss exits increase the completion base up to 1.52×.": ["Grundbelohnung; Boss-Siege in tieferen Räumen erhöhen die Grundbelohnung auf bis zu das 1,52-Fache.","Recompensa base; las salidas con jefe a mayor profundidad multiplican la recompensa base por un máximo de 1,52.","Basisbeloning; diepere boss-uitgangen verhogen de basisbeloning tot 1,52×.","Ricompensa base; le uscite con boss più in profondità aumentano la base di completamento fino a 1,52×.","Récompense de base ; les sorties avec boss plus profondes augmentent la base de fin jusqu'à 1,52×."],
  "Practice only": ["Nur Training","Solo práctica","Alleen oefenen","Solo allenamento","Entraînement uniquement"],
  "42 rooms · 6 boss exits · 7-room checkpoints": ["42 Räume · 6 Boss-Ausstiege · Kontrollpunkte alle 7 Räume","42 salas · 6 salidas con jefe · puntos de control cada 7 salas","42 kamers · 6 boss-uitgangen · checkpoints om de 7 kamers","42 stanze · 6 uscite con boss · punti di controllo ogni 7 stanze","42 salles · 6 sorties avec boss · points de contrôle toutes les 7 salles"],
  "Practice clear — no currency payout.": ["Training abgeschlossen – keine Eventwährung.","Práctica completada: no otorga moneda.","Oefenrun voltooid – geen valutabeloning.","Allenamento completato: nessuna valuta come ricompensa.","Entraînement terminé : aucune monnaie en récompense."],
  // Guild 2.0: This week, raid stage, activity stripes and quest postings.
  "Claiming…": ["Wird abgeholt …","Reclamando…","Ophalen…","Riscatto in corso…","Récupération…"],
  "{count} Guild rewards to claim": ["{count} Gildenbelohnungen abholbereit","{count} recompensas del gremio por reclamar","{count} gildebeloningen klaar om op te halen","{count} ricompense di gilda da riscattare","{count} récompenses de guilde à récupérer"],
  "One Guild reward to claim": ["Eine Gildenbelohnung abholbereit","Una recompensa del gremio por reclamar","Eén gildebeloning klaar om op te halen","Una ricompensa di gilda da riscattare","Une récompense de guilde à récupérer"],
  "Guild rewards claimed": ["Gildenbelohnungen abgeholt","Recompensas del gremio reclamadas","Gildebeloningen opgehaald","Ricompense di gilda riscattate","Récompenses de guilde récupérées"],
  "Claim {count}": ["{count} abholen","Reclamar {count}","{count} ophalen","Riscatta {count}","Récupérer {count}"],
  "Token Shop": ["Token-Shop","Tienda de fichas","Tokenwinkel","Negozio gettoni","Boutique de jetons"],
  "Roadmap": ["Fahrplan","Hoja de ruta","Routekaart","Tabella di marcia","Feuille de route"],
  "Vote open": ["Abstimmung offen","Votación abierta","Stemming open","Votazione aperta","Vote ouvert"],
  "{done} of {total} complete": ["{done} von {total} abgeschlossen","{done} de {total} completadas","{done} van {total} voltooid","{done} su {total} completate","{done} sur {total} terminées"],
  "Weekly Rally": ["Wöchentliche Versammlung","Movilización semanal","Wekelijkse samenkomst","Raduno settimanale","Rassemblement hebdomadaire"],
  "{marks} of {target} Rally Marks": ["{marks} von {target} Versammlungsmarken","{marks} de {target} marcas de movilización","{marks} van {target} samenkomstmerken","{marks} su {target} marche raduno","{marks} sur {target} marques de rassemblement"],
  "Colors locked": ["Farben gesperrt","Colores bloqueados","Kleuren vergrendeld","Colori bloccati","Couleurs verrouillées"],
  "Complete Guild Hall I to change the guild name color and tag color. Your current colors stay as they are.": ["Schließe Gildenhalle I ab, um die Farbe von Gildenname und Gildenkürzel zu ändern. Deine aktuellen Farben bleiben unverändert.","Completa la Sala del gremio I para cambiar el color del nombre y de la etiqueta del gremio. Tus colores actuales no cambian.","Voltooi Gildehal I om de kleur van de gildenaam en de gildetag te wijzigen. Je huidige kleuren blijven ongewijzigd.","Completa la Sala di gilda I per cambiare il colore del nome e del tag della gilda. I colori attuali restano invariati.","Terminez le Hall de guilde I pour changer la couleur du nom et du tag de la guilde. Vos couleurs actuelles restent inchangées."],
  "Your Guild has only unlocked one name color so far. More arrive from events and milestones.": ["Deine Gilde hat bisher nur eine Namensfarbe freigeschaltet. Weitere kommen durch Events und Meilensteine.","Tu gremio solo ha desbloqueado un color de nombre por ahora. Llegarán más con eventos e hitos.","Je gilde heeft tot nu toe maar één naamkleur vrijgespeeld. Meer volgen via evenementen en mijlpalen.","La tua gilda finora ha sbloccato un solo colore del nome. Altri arriveranno da eventi e traguardi.","Votre guilde n’a débloqué qu’une seule couleur de nom pour l’instant. D’autres arriveront avec les événements et les jalons."],
  "Only colors already unlocked by your Guild are selectable. Construction never awards a color.": ["Nur Farben, die deine Gilde bereits freigeschaltet hat, sind wählbar. Bauarbeiten vergeben nie eine Farbe.","Solo se pueden elegir los colores que tu gremio ya ha desbloqueado. La construcción nunca otorga un color.","Alleen kleuren die je gilde al heeft vrijgespeeld zijn te kiezen. Bouwen levert nooit een kleur op.","Sono selezionabili solo i colori già sbloccati dalla tua gilda. La costruzione non assegna mai un colore.","Seules les couleurs déjà débloquées par votre guilde sont sélectionnables. La construction n’octroie jamais de couleur."],
  "Artwork pending": ["Artwork ausstehend","Ilustración pendiente","Artwork in afwachting","Illustrazione in arrivo","Illustration à venir"],
  "Built by your Guild": ["Von deiner Gilde erbaut","Construido por tu gremio","Gebouwd door je gilde","Costruito dalla tua gilda","Construit par votre guilde"],
  "Guild Hall I required": ["Gildenhalle I erforderlich","Requiere Sala del gremio I","Gildehal I vereist","Richiede Sala di gilda I","Hall de guilde I requis"],
  "How Muster works": ["So funktioniert der Gildenappell","Cómo funciona la reunión del gremio","Zo werkt het gildeappèl","Come funziona l’adunata di gilda","Comment fonctionne l’appel de guilde"],
  "Play anything today — combat, gathering or crafting — and you earn Muster points. Your first activity of the day also gives a {points}-point check-in.": ["Spiele heute irgendetwas – Kampf, Sammeln oder Handwerk – und du verdienst Appellpunkte. Deine erste Aktivität des Tages bringt zusätzlich {points} Punkte als Anmeldung.","Juega a lo que sea hoy —combate, recolección o artesanía— y ganarás puntos de reunión. Tu primera actividad del día también da {points} puntos de registro.","Speel vandaag wat dan ook — gevechten, verzamelen of ambachten — en je verdient appèlpunten. Je eerste activiteit van de dag geeft daarnaast {points} punten als aanmelding.","Gioca a qualsiasi cosa oggi — combattimento, raccolta o artigianato — e guadagni punti adunata. La tua prima attività del giorno dà anche {points} punti di presenza.","Jouez à n’importe quoi aujourd’hui — combat, récolte ou artisanat — et vous gagnez des points d’appel. Votre première activité du jour donne aussi {points} points de présence."],
  "{threshold} points in one day earns you a Rally Mark for that day.": ["{threshold} Punkte an einem Tag bringen dir eine Versammlungsmarke für diesen Tag.","{threshold} puntos en un día te dan una marca de movilización para ese día.","{threshold} punten op één dag leveren je een samenkomstmerk voor die dag op.","{threshold} punti in un giorno ti fanno guadagnare una marca raduno per quel giorno.","{threshold} points en une journée vous rapportent une marque de rassemblement pour ce jour."],
  "Every Rally Mark from every member counts toward the guild’s Weekly Rally. The higher the Rally tier, the bigger the Guild Hall bonus everyone gets.": ["Jede Versammlungsmarke jedes Mitglieds zählt für die wöchentliche Versammlung der Gilde. Je höher die Versammlungsstufe, desto größer der Gildenhallen-Bonus für alle.","Cada marca de movilización de cada miembro cuenta para la movilización semanal del gremio. Cuanto mayor sea el nivel de movilización, mayor será el bono de Sala del gremio para todos.","Elk samenkomstmerk van elk lid telt mee voor de wekelijkse samenkomst van de gilde. Hoe hoger de samenkomstrang, hoe groter de Gildehal-bonus voor iedereen.","Ogni marca raduno di ogni membro conta per il raduno settimanale della gilda. Più alto è il livello di raduno, maggiore è il bonus Sala di gilda per tutti.","Chaque marque de rassemblement de chaque membre compte pour le rassemblement hebdomadaire de la guilde. Plus le palier de rassemblement est élevé, plus le bonus de Hall de guilde est important pour tous."],
  "{current}/{max} points today · Rally Mark at {threshold}": ["{current}/{max} Punkte heute · Versammlungsmarke bei {threshold}","{current}/{max} puntos hoy · marca de movilización a los {threshold}","{current}/{max} punten vandaag · samenkomstmerk bij {threshold}","{current}/{max} punti oggi · marca raduno a {threshold}","{current}/{max} points aujourd’hui · marque de rassemblement à {threshold}"],
  "SKILLING & CRAFTING": ["FERTIGKEITEN & HANDWERK","HABILIDADES Y ARTESANÍA","VAARDIGHEDEN & AMBACHT","ABILITÀ E ARTIGIANATO","COMPÉTENCES ET ARTISANAT"],
  "Rally Mark earned today. Anything else you play still adds to your weekly points.": ["Versammlungsmarke heute verdient. Alles Weitere, was du spielst, zählt trotzdem zu deinen Wochenpunkten.","Marca de movilización conseguida hoy. Todo lo demás que juegues sigue sumando a tus puntos semanales.","Samenkomstmerk vandaag verdiend. Alles wat je verder speelt telt nog steeds mee voor je weekpunten.","Marca raduno ottenuta oggi. Tutto il resto che giochi continua ad aggiungersi ai tuoi punti settimanali.","Marque de rassemblement obtenue aujourd’hui. Tout ce que vous jouez ensuite compte toujours pour vos points hebdomadaires."],
  "{points} more points today for your Rally Mark. Points arrive as your activities finish, so a check-in on its own is not enough.": ["Noch {points} Punkte heute für deine Versammlungsmarke. Punkte kommen, sobald deine Aktivitäten abgeschlossen sind – eine Anmeldung allein reicht nicht.","Te faltan {points} puntos hoy para tu marca de movilización. Los puntos llegan al terminar tus actividades, así que el registro por sí solo no basta.","Nog {points} punten vandaag voor je samenkomstmerk. Punten komen binnen zodra je activiteiten klaar zijn, dus alleen aanmelden is niet genoeg.","Ti mancano {points} punti oggi per la tua marca raduno. I punti arrivano quando le attività finiscono, quindi la sola presenza non basta.","Encore {points} points aujourd’hui pour votre marque de rassemblement. Les points arrivent à la fin de vos activités : la présence seule ne suffit pas."],
  "Open the Raid Gate": ["Das Raidtor öffnen","Abrir la puerta de incursión","De raidpoort openen","Apri il portale del raid","Ouvrir la porte du raid"],
  "Rally {tier} reached: every member has a +{bonus}% Guild Hall bonus this week.": ["Versammlungsstufe {tier} erreicht: Jedes Mitglied hat diese Woche +{bonus}% Gildenhallen-Bonus.","Movilización {tier} alcanzada: cada miembro tiene un +{bonus}% de bono de Sala del gremio esta semana.","Samenkomst {tier} bereikt: elk lid heeft deze week +{bonus}% Gildehal-bonus.","Raduno {tier} raggiunto: ogni membro ha un bonus Sala di gilda del +{bonus}% questa settimana.","Rassemblement {tier} atteint : chaque membre a un bonus de Hall de guilde de +{bonus}% cette semaine."],
  "No Rally tier yet this week. Rally tiers give the whole guild a Guild Hall bonus of +5%, +10%, then +15%.": ["Diese Woche noch keine Versammlungsstufe. Versammlungsstufen geben der ganzen Gilde einen Gildenhallen-Bonus von +5%, +10% und dann +15%.","Aún no hay nivel de movilización esta semana. Los niveles de movilización dan a todo el gremio un bono de Sala del gremio del +5%, +10% y luego +15%.","Deze week nog geen samenkomstrang. Samenkomstrangen geven de hele gilde een Gildehal-bonus van +5%, +10% en daarna +15%.","Nessun livello di raduno questa settimana. I livelli di raduno danno a tutta la gilda un bonus Sala di gilda del +5%, +10% e poi +15%.","Aucun palier de rassemblement cette semaine. Les paliers de rassemblement donnent à toute la guilde un bonus de Hall de guilde de +5%, +10%, puis +15%."],
  "{marks} more Rally Marks for the next tier.": ["Noch {marks} Versammlungsmarken bis zur nächsten Stufe.","Faltan {marks} marcas de movilización para el siguiente nivel.","Nog {marks} samenkomstmerken tot de volgende rang.","Mancano {marks} marche raduno per il livello successivo.","Encore {marks} marques de rassemblement pour le palier suivant."],
  "A separate meter from the Rally: it tracks how many members played recently and gives the guild speed and XP bonuses.": ["Eine eigene Anzeige neben der Versammlung: Sie zeigt, wie viele Mitglieder kürzlich gespielt haben, und gibt der Gilde Tempo- und XP-Boni.","Un medidor independiente de la movilización: registra cuántos miembros han jugado hace poco y otorga al gremio bonos de velocidad y XP.","Een aparte meter naast de samenkomst: hij houdt bij hoeveel leden recent hebben gespeeld en geeft de gilde snelheids- en XP-bonussen.","Un indicatore separato dal raduno: tiene traccia di quanti membri hanno giocato di recente e dà alla gilda bonus di velocità e XP.","Une jauge distincte du rassemblement : elle suit combien de membres ont joué récemment et donne à la guilde des bonus de vitesse et d’XP."],
  "{count} members today": ["Heute {count} Mitglieder","{count} miembros hoy","Vandaag {count} leden","{count} membri oggi","{count} membres aujourd’hui"],
  "{percent}% HP left": ["Noch {percent} % LP","Queda un {percent}% de PV","Nog {percent}% HP","{percent}% PS rimanenti","{percent} % de PV restants"],
  "Hardened +{percent}% HP": ["Verstärkt +{percent} % LP","Reforzado +{percent}% de PV","Versterkt +{percent}% HP","Rafforzato +{percent}% PS","Renforcé +{percent} % de PV"],
  "Hardened +{percent}%": ["Verstärkt +{percent} %","Reforzado +{percent}%","Versterkt +{percent}%","Rafforzato +{percent}%","Renforcé +{percent} %"],
  "Hardened threat": ["Verstärkte Bedrohung","Amenaza reforzada","Versterkte dreiging","Minaccia rafforzata","Menace renforcée"],
  "Your guild has been clearing this boss with attempts to spare, so this week it has {percent}% more health. Needing every attempt brings it back down.": ["Deine Gilde besiegt diesen Boss zuletzt mit ungenutzten Versuchen, daher hat er diese Woche {percent} % mehr Lebenspunkte. Wenn ihr alle Versuche braucht, sinkt der Wert wieder.","Tu gremio ha estado derrotando a este jefe con intentos de sobra, así que esta semana tiene un {percent}% más de vida. Si necesitáis todos los intentos, volverá a bajar.","Je gilde versloeg deze baas de laatste weken met pogingen over, dus deze week heeft hij {percent}% meer leven. Als jullie alle pogingen nodig hebben, zakt dat weer.","La tua gilda ha sconfitto questo boss con tentativi da spendere, quindi questa settimana ha il {percent}% di salute in più. Se servono tutti i tentativi, tornerà a scendere.","Votre guilde vainc ce boss avec des tentatives en réserve : cette semaine, il a {percent} % de points de vie en plus. S’il vous faut toutes vos tentatives, cela redescendra."],
  "Clearing weeks with attempts to spare raises this boss’s health, up to 75%. Needing every attempt lowers it again.": ["Wochen mit ungenutzten Versuchen erhöhen die Lebenspunkte dieses Bosses um bis zu 75 %. Werden alle Versuche gebraucht, sinken sie wieder.","Superar semanas con intentos de sobra aumenta la vida de este jefe hasta un 75%. Si hacen falta todos los intentos, vuelve a bajar.","Weken met pogingen over verhogen het leven van deze baas met maximaal 75%. Zijn alle pogingen nodig, dan daalt het weer.","Settimane superate con tentativi da spendere aumentano la salute di questo boss fino al 75%. Se servono tutti i tentativi, torna a scendere.","Des semaines remportées avec des tentatives en réserve augmentent les points de vie de ce boss, jusqu’à 75 %. S’il faut toutes les tentatives, ils redescendent."],
  "Loading this week…": ["Diese Woche wird geladen …","Cargando esta semana…","Deze week laden…","Caricamento della settimana…","Chargement de la semaine…"],
  "Fight {name}": ["{name} bekämpfen","Luchar contra {name}","Vecht tegen {name}","Combatti {name}","Combattre {name}"],
  "{count} attempts left today": ["Heute noch {count} Versuche","Te quedan {count} intentos hoy","Vandaag nog {count} pogingen","{count} tentativi rimasti oggi","Encore {count} tentatives aujourd’hui"],
  "Fight": ["Kämpfen","Luchar","Vechten","Combatti","Combattre"],
  "Rally Mark earned today": ["Versammlungsmarke heute verdient","Marca de movilización obtenida hoy","Samenkomstmerk vandaag verdiend","Marca raduno ottenuta oggi","Marque de rassemblement obtenue aujourd’hui"],
  "{points} Muster points today": ["Heute {points} Appellpunkte","{points} puntos de reunión hoy","Vandaag {points} appèlpunten","{points} punti adunata oggi","{points} points d’appel aujourd’hui"],
  "Earn a Rally Mark today": ["Verdiene heute eine Versammlungsmarke","Consigue hoy una marca de movilización","Verdien vandaag een samenkomstmerk","Ottieni oggi una marca raduno","Obtiens une marque de rassemblement aujourd’hui"],
  "{points} of {threshold} Muster points · combat, gathering and crafting all count": ["{points} von {threshold} Appellpunkten · Kampf, Sammeln und Handwerk zählen","{points} de {threshold} puntos de reunión · cuentan el combate, la recolección y la artesanía","{points} van {threshold} appèlpunten · gevechten, verzamelen en ambachten tellen","{points} su {threshold} punti adunata · contano combattimento, raccolta e artigianato","{points} sur {threshold} points d’appel · combat, récolte et artisanat comptent"],
  "Resets in {time}": ["Zurücksetzung in {time}","Se reinicia en {time}","Reset over {time}","Si azzera tra {time}","Réinitialisation dans {time}"],
  "Your to-do": ["Deine Aufgaben","Tus tareas","Jouw taken","Le tue attività","Tes tâches"],
  "Guild goals": ["Gildenziele","Objetivos del gremio","Gildedoelen","Obiettivi di gilda","Objectifs de guilde"],
  "Guild activity": ["Gildenaktivität","Actividad del gremio","Gildeactiviteit","Attività di gilda","Activité de guilde"],
  "Notice Board": ["Anschlagbrett","Tablón de anuncios","Prikbord","Bacheca","Tableau d’affichage"],
  "More Guild destinations": ["Weitere Gildenbereiche","Más secciones del gremio","Meer gildeonderdelen","Altre sezioni di gilda","Autres sections de guilde"],
  "Guild Chat": ["Gildenchat","Chat del gremio","Gildechat","Chat di gilda","Discussion de guilde"],
  "{count} new": ["{count} neu","{count} nuevos","{count} nieuw","{count} nuovi","{count} nouveaux"],
  "Max activity": ["Maximale Aktivität","Actividad máxima","Maximale activiteit","Attività massima","Activité maximale"],
  "Protected": ["Geschützt","Protegida","Beschermd","Protetta","Protégée"],
  "Building": ["Im Aufbau","En aumento","In opbouw","In crescita","En progression"],
  "Active Guild": ["Aktive Gilde","Gremio activo","Actieve gilde","Gilda attiva","Guilde active"],
  "Milestone rewards": ["Meilensteinbelohnungen","Recompensas por hitos","Mijlpaalbeloningen","Ricompense dei traguardi","Récompenses de palier"],
  "Ends soon": ["Endet bald","Termina pronto","Eindigt binnenkort","Termina a breve","Se termine bientôt"],
  "Featured": ["Hervorgehoben","Destacada","Uitgelicht","In evidenza","À la une"],
  "Complete": ["Abgeschlossen","Completada","Voltooid","Completata","Terminée"],
  "Recorded": ["Erfasst","Registrada","Geregistreerd","Registrato","Enregistrée"],
  "Not recorded yet": ["Noch nicht erfasst","Aún sin registrar","Nog niet geregistreerd","Non ancora registrato","Pas encore enregistrée"],
} as const satisfies Record<string,readonly [string,string,string,string,string]>;
export type SocialMessageKey=keyof typeof socialTranslationRows;
export const socialCatalogs=Object.fromEntries(SUPPORTED_LANGUAGES.map((language,index)=>[
 language,Object.fromEntries(Object.entries(socialTranslationRows).map(([key,values])=>[key,language==='id'?idText(key):language==='ru'||language==='tr'?socialEarlyText(language,key)??key:language==='pt'?portuguese(key):index===0?key:values[index-1]??key])),
])) as Record<Language,Record<SocialMessageKey,string>>;
export const socialText=createTranslator(socialCatalogs);
export function useSocialText(preferredLanguage?:Language){
 const contextLanguage=useGameLanguage(),language=preferredLanguage??contextLanguage;
 return useMemo(()=>(key:string,params?:TranslationParams)=>socialText(language,key as SocialMessageKey,params),[language]);
}

// Only for labels from controlled UI/content definitions, never player-authored text.
function socialLabelBase(language:Language,label:string):string{
 return Object.prototype.hasOwnProperty.call(socialTranslationRows,label)?socialText(language,label as SocialMessageKey):label;
}
export function socialExpiry(language:Language,expiresAtMs:number,nowMs:number){
 const remaining=expiresAtMs-nowMs,hours=Math.ceil(remaining/3_600_000);
 return {text:remaining<=0?socialText(language,'Expired'):hours<24?socialText(language,'{count}h left',{count:hours}):socialText(language,'{count}d left',{count:Math.ceil(hours/24)}),urgency:remaining<=0?'expired' as const:hours<=6?'soon' as const:'normal' as const};
}
export function socialLabel(language:Language,label:string):string{return fillGap(language,label,socialLabelBase(language,label));}
