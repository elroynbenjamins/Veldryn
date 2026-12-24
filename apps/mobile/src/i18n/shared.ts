import {createSourceTranslator,type TranslationRow} from './source-catalog';

export const SHARED_MESSAGES={
 'Retry':['Erneut versuchen','Reintentar','Opnieuw proberen','Riprova','Réessayer'],
 'Unable to check for updates':['Updates konnten nicht geprüft werden','No se pudieron buscar actualizaciones','Kan niet op updates controleren','Impossibile verificare gli aggiornamenti','Impossible de rechercher les mises à jour'],
 'Connect to the internet and retry to verify this version of VELDRYN.':['Verbinde dich mit dem Internet und versuche es erneut, um diese VELDRYN-Version zu überprüfen.','Conéctate a internet y reintenta para verificar esta versión de VELDRYN.','Maak verbinding met internet en probeer opnieuw om deze versie van VELDRYN te controleren.','Connettiti a internet e riprova per verificare questa versione di VELDRYN.','Connecte-toi à Internet et réessaie pour vérifier cette version de VELDRYN.'],
 'Close':['Schließen','Cerrar','Sluiten','Chiudi','Fermer'],
 'Close dialog':['Dialog schließen','Cerrar diálogo','Venster sluiten','Chiudi finestra','Fermer la fenêtre'],
 'Cancel confirmation':['Bestätigung abbrechen','Cancelar confirmación','Bevestiging annuleren','Annulla conferma','Annuler la confirmation'],
 'Cancel':['Abbrechen','Cancelar','Annuleren','Annulla','Annuler'],
 'Continue':['Weiter','Continuar','Doorgaan','Continua','Continuer'],
 'Back':['Zurück','Volver','Terug','Indietro','Retour'],
 'Search':['Suchen','Buscar','Zoeken','Cerca','Rechercher'],
 'Clear search':['Suche löschen','Borrar búsqueda','Zoekopdracht wissen','Cancella ricerca','Effacer la recherche'],
 'Loading…':['Wird geladen…','Cargando…','Laden…','Caricamento…','Chargement…'],
 'SERVICE STATUS':['DIENSTSTATUS','ESTADO DEL SERVICIO','SERVICESTATUS','STATO DEL SERVIZIO','ÉTAT DU SERVICE'],
 'UPDATE REQUIRED':['UPDATE ERFORDERLICH','ACTUALIZACIÓN NECESARIA','UPDATE VEREIST','AGGIORNAMENTO RICHIESTO','MISE À JOUR REQUISE'],
 'Installed':['Installiert','Instalada','Geïnstalleerd','Installata','Installée'],
 'Required':['Erforderlich','Necesaria','Vereist','Richiesta','Requise'],
 'Update VELDRYN':['VELDRYN aktualisieren','Actualizar VELDRYN','VELDRYN bijwerken','Aggiorna VELDRYN','Mettre à jour VELDRYN'],
 'The game will continue normally after the supported version is installed.':['Nach der Installation der unterstützten Version kannst du weiterspielen.','Podrás seguir jugando tras instalar la versión compatible.','Je kunt verder spelen zodra de ondersteunde versie is geïnstalleerd.','Potrai continuare a giocare dopo aver installato la versione supportata.','Tu pourras continuer à jouer après avoir installé la version prise en charge.'],
 'Try again after maintenance has finished.':['Versuche es nach den Wartungsarbeiten erneut.','Inténtalo de nuevo cuando termine el mantenimiento.','Probeer het opnieuw zodra het onderhoud is afgerond.','Riprova al termine della manutenzione.','Réessayez une fois la maintenance terminée.'],
 "Update not showing yet?":["Update noch nicht sichtbar?","¿Aún no aparece la actualización?","Update nog niet zichtbaar?","L’aggiornamento non è ancora visibile?","La mise à jour n’apparaît pas encore ?"],
 "Store updates can take time to appear in every region. If you do not see the update, check the store again later or join Discord for release news.":["Es kann dauern, bis Store-Updates in allen Regionen verfügbar sind. Wenn du das Update nicht siehst, prüfe den Store später erneut oder tritt Discord für Neuigkeiten bei.","Las actualizaciones pueden tardar en aparecer en todas las regiones. Si no ves la actualización, vuelve a consultar la tienda más tarde o únete a Discord para conocer las novedades.","Het kan even duren voordat updates in alle regio’s beschikbaar zijn. Zie je de update niet? Controleer de winkel later opnieuw of word lid van Discord voor releasenieuws.","Gli aggiornamenti possono richiedere tempo per apparire in tutte le regioni. Se non vedi l’aggiornamento, controlla lo store più tardi o unisciti a Discord per le novità.","Les mises à jour peuvent mettre du temps à apparaître dans toutes les régions. Si la mise à jour n’est pas visible, consulte la boutique plus tard ou rejoins Discord pour les annonces."],
 "Join Discord":["Discord beitreten","Unirse a Discord","Lid worden van Discord","Unisciti a Discord","Rejoindre Discord"],
 "Could not open Discord. Please try again.":["Discord konnte nicht geöffnet werden. Bitte versuche es erneut.","No se pudo abrir Discord. Inténtalo de nuevo.","Discord kon niet worden geopend. Probeer het opnieuw.","Impossibile aprire Discord. Riprova.","Impossible d’ouvrir Discord. Réessaie."],
} satisfies Record<string,TranslationRow>;
export const sharedText=createSourceTranslator(SHARED_MESSAGES);
