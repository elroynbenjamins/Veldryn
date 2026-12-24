import {fillGap} from './translator';
import {withIndonesian} from './indonesian';
import {Language} from './languages';
import {earlyLocaleText} from './early-locales';
export {LANGUAGE_NAMES,SUPPORTED_LANGUAGES,isSupportedLanguage} from './languages';
export type {Language} from './languages';
export {OPERATIONAL_MESSAGE_COUNT,ot} from './operational';
export type {OperationalKey} from './operational';
export {COOP_MESSAGE_COUNT,coopPolicyText,ct,translatedCoopMessageCount} from './coop';
export type {CoopMessageKey,CoopPolicyCopyKey} from './coop';
export {COOP_LOADOUT_MESSAGE_COUNT,clt,translatedCoopLoadoutMessageCount} from './coop-loadout';
export type {CoopLoadoutMessageKey} from './coop-loadout';

const en={
"onboarding.whoEnters":"Who enters Asterfall?","onboarding.identityHelp":"Choose a name. Your class emblem is your first profile icon.","onboarding.characterName":"CHARACTER NAME","onboarding.nameIdeas":"NAME IDEAS","onboarding.bodyPresentation":"Character identity",
  'nav.home':'Home','nav.world':'World','nav.character':'Character','nav.inventory':'Inventory','nav.more':'More',
  'common.back':'Back',
  'roster.title':'Account roster','roster.skillsSlots':'Account skills','roster.active':'active','roster.switch':'Switch','roster.create':'Create character','roster.cancel':'Cancel',
  'coopUi.galleryKicker':'DEVELOPMENT COMPONENT LAB','coopUi.galleryTitle':'Co-op visual kit','coopUi.galleryIntro':'Presentation fixtures only. No matchmaking, rewards, or server success is simulated here.',
  'coopUi.actions':'Actions','coopUi.normal':'Normal','coopUi.pressed':'Pressed','coopUi.selected':'Selected','coopUi.disabled':'Disabled','coopUi.loading':'Loading…','coopUi.error':'Error',
  'coopUi.panels':'Panel states','coopUi.panelBody':'Live text reflows inside code-rendered borders.','coopUi.ready':'Ready','coopUi.roles':'Roles and states','coopUi.tank':'Tank','coopUi.damage':'Damage','coopUi.support':'Support','coopUi.searching':'Searching',
  'coopUi.images':'Approved image slots','coopUi.heroArt':'Rootbound expedition artwork','coopUi.nodeArt':'Elite node artwork','coopUi.boonArt':'Rooted boon artwork','coopUi.skillArt':'Guard skill artwork','coopUi.missing':'Missing','coopUi.missingArt':'Missing artwork fallback','coopUi.navigation':'Five-tab integration',
  'onboarding.createFirst':'CREATE YOUR FIRST CHARACTER','onboarding.stepClass':'CLASS','onboarding.stepIdentity':'IDENTITY','onboarding.stepReview':'REVIEW',
  'onboarding.chooseCalling':'Choose your calling','onboarding.callingHelp':'Swipe the emblem or use the arrows. Emblems represent classes, not starting equipment.',
  'onboarding.male':'Male','onboarding.female':'Female','onboarding.chooseIdentity':'Choose identity','onboarding.reviewCharacter':'Review character',
  'onboarding.ready':'Ready to begin?','onboarding.reviewPermanent':'Review the permanent choices saved for this character.',
  'settings.title':'Settings','settings.intro':'Tune your local prototype experience. Changes save automatically.','settings.account':'Account & profile','settings.gameplay':'Gameplay',
  'settings.notifications':'Notifications','settings.accessibility':'Display & accessibility','settings.language':'Language','settings.session':'Session controls','settings.privacy':'Privacy & data',
  'settings.languageStatus':'Core navigation and setup are translated. Untranslated gameplay text falls back to English.',
  'more.intro':'Progression and account destinations that do not need permanent space in the phone navigation bar.',
  'more.quests':'Quests','more.skills':'Skills','more.events':'Events','more.friends':'Friends','more.guild':'Guild','more.settings':'Settings',
  'more.questsDescription':'Objectives, contracts, and claimable rewards','more.skillsDescription':'Gathering, crafting, and novice equipment',
  'more.eventsDescription':'Limited-time activities, milestone rewards, and collections','more.friendsDescription':'Player search, requests, friends, and blocked players','more.guildDescription':'Guild profile, projects, and guild chat',
  'more.settingsDescription':'Account, accessibility, chat, and testing tools',
} as const;

export type MessageKey=keyof typeof en;
type Catalog=Record<MessageKey,string>;

const earlyCatalog=(language:Language):Catalog=>Object.fromEntries(Object.entries(en).map(([key,value])=>[key,earlyLocaleText(language,value)??value])) as Catalog;

const catalogs:Record<Language,Catalog>=withIndonesian({
  en,
  de:{
"onboarding.whoEnters":"Wer betritt Asterfall?","onboarding.identityHelp":"Wähle einen Namen. Dein Klassenwappen ist dein erstes Profilsymbol.","onboarding.characterName":"CHARAKTERNAME","onboarding.nameIdeas":"NAMENSIDEEN","onboarding.bodyPresentation":"Charakteridentität",
    'nav.home':'Startseite','nav.world':'Welt','nav.character':'Charakter','nav.inventory':'Inventar','nav.more':'Mehr','common.back':'Zurück','roster.title':'Charaktere des Kontos','roster.skillsSlots':'Kontofertigkeiten','roster.active':'aktiv','roster.switch':'Wechseln','roster.create':'Charakter erstellen','roster.cancel':'Abbrechen',
    'coopUi.galleryKicker':'ENTWICKLUNGS-KOMPONENTENLABOR','coopUi.galleryTitle':'Koop-Designsystem','coopUi.galleryIntro':'Nur Darstellungsbeispiele. Matchmaking, Belohnungen und Servererfolg werden hier nicht simuliert.',
    'coopUi.actions':'Aktionen','coopUi.normal':'Normal','coopUi.pressed':'Gedrückt','coopUi.selected':'Ausgewählt','coopUi.disabled':'Deaktiviert','coopUi.loading':'Wird geladen…','coopUi.error':'Fehler',
    'coopUi.panels':'Panelzustände','coopUi.panelBody':'Live-Text passt sich innerhalb codebasierter Rahmen an.','coopUi.ready':'Bereit','coopUi.roles':'Rollen und Zustände','coopUi.tank':'Tank','coopUi.damage':'Schaden','coopUi.support':'Unterstützung','coopUi.searching':'Suche läuft',
    'coopUi.images':'Freigegebene Bildfelder','coopUi.heroArt':'Wurzelbund-Expeditionsgrafik','coopUi.nodeArt':'Elite-Knotengrafik','coopUi.boonArt':'Rooted-Segensgrafik','coopUi.skillArt':'Guard-Fertigkeitsgrafik','coopUi.missing':'Fehlt','coopUi.missingArt':'Ersatz für fehlende Grafik','coopUi.navigation':'Fünf-Tab-Integration',
    'onboarding.createFirst':'ERSTELLE DEINEN ERSTEN CHARAKTER','onboarding.stepClass':'KLASSE','onboarding.stepIdentity':'IDENTITÄT','onboarding.stepReview':'PRÜFEN',
    'onboarding.chooseCalling':'Wähle deine Berufung','onboarding.callingHelp':'Wische über das Emblem oder nutze die Pfeile. Embleme stehen für Klassen, nicht für Startausrüstung.',
    'onboarding.male':'Männlich','onboarding.female':'Weiblich','onboarding.chooseIdentity':'Identität wählen','onboarding.reviewCharacter':'Charakter prüfen',
    'onboarding.ready':'Bereit für den Anfang?','onboarding.reviewPermanent':'Prüfe die dauerhaften Entscheidungen für diesen Charakter.',
    'settings.title':'Einstellungen','settings.intro':'Passe dein lokales Prototyp-Erlebnis an. Änderungen werden automatisch gespeichert.','settings.account':'Konto & Profil','settings.gameplay':'Gameplay',
    'settings.notifications':'Benachrichtigungen','settings.accessibility':'Anzeige & Barrierefreiheit','settings.language':'Sprache','settings.session':'Sitzungssteuerung','settings.privacy':'Datenschutz & Daten',
    'settings.languageStatus':'Navigation und Einrichtung sind übersetzt. Nicht übersetzte Spieltexte werden auf Englisch angezeigt.',
    'more.intro':'Fortschritts- und Kontobereiche, die keinen festen Platz in der Navigation benötigen.','more.quests':'Quests','more.skills':'Fertigkeiten','more.events':'Events','more.friends':'Freunde','more.guild':'Gilde','more.settings':'Einstellungen',
    'more.questsDescription':'Ziele, Aufträge und abholbare Belohnungen','more.skillsDescription':'Sammeln, Herstellen und Anfängerausrüstung','more.eventsDescription':'Zeitlich begrenzte Aktivitäten, Meilensteine und Sammlungen','more.friendsDescription':'Spielersuche, Anfragen, Freunde und blockierte Spieler','more.guildDescription':'Gildenprofil, Projekte und Gildenchat','more.settingsDescription':'Konto, Barrierefreiheit, Chat und Testwerkzeuge',
  },
  es:{
"onboarding.characterName":"NOMBRE DEL PERSONAJE","onboarding.nameIdeas":"IDEAS DE NOMBRES","onboarding.bodyPresentation":"Identidad del personaje",
    'nav.home':'Inicio','nav.world':'Mundo','nav.character':'Personaje','nav.inventory':'Inventario','nav.more':'Más','common.back':'Atrás','roster.title':'Personajes de la cuenta','roster.skillsSlots':'Habilidades de cuenta','roster.active':'activo','roster.switch':'Cambiar','roster.create':'Crear personaje','roster.cancel':'Cancelar',
    'coopUi.galleryKicker':'LABORATORIO DE COMPONENTES','coopUi.galleryTitle':'Kit visual cooperativo','coopUi.galleryIntro':'Solo ejemplos de presentación. Aquí no se simulan emparejamiento, recompensas ni éxitos del servidor.',
    'coopUi.actions':'Acciones','coopUi.normal':'Normal','coopUi.pressed':'Pulsado','coopUi.selected':'Seleccionado','coopUi.disabled':'Desactivado','coopUi.loading':'Cargando…','coopUi.error':'Error',
    'coopUi.panels':'Estados de panel','coopUi.panelBody':'El texto dinámico se adapta dentro de bordes dibujados con código.','coopUi.ready':'Listo','coopUi.roles':'Roles y estados','coopUi.tank':'Tanque','coopUi.damage':'Daño','coopUi.support':'Apoyo','coopUi.searching':'Buscando',
    'coopUi.images':'Espacios de imagen aprobados','coopUi.heroArt':'Arte de expedición del Arraigo','coopUi.nodeArt':'Arte de nodo de élite','coopUi.boonArt':'Arte de bendición Rooted','coopUi.skillArt':'Arte de habilidad Guard','coopUi.missing':'Falta','coopUi.missingArt':'Alternativa para arte ausente','coopUi.navigation':'Integración de cinco pestañas',
    'onboarding.createFirst':'CREA TU PRIMER PERSONAJE','onboarding.stepClass':'CLASE','onboarding.stepIdentity':'IDENTIDAD','onboarding.stepReview':'REVISIÓN',
    'onboarding.chooseCalling':'Elige tu vocación','onboarding.callingHelp':'Desliza el emblema o usa las flechas. Los emblemas representan clases, no equipo inicial.',
    "onboarding.whoEnters":"¿Quién entra en Asterfall?","onboarding.identityHelp":"Elige un nombre. Tu emblema de clase es tu primer icono de perfil.",
    'onboarding.male':'Masculina','onboarding.female':'Femenina','onboarding.chooseIdentity':'Elegir identidad','onboarding.reviewCharacter':'Revisar personaje',
    'onboarding.ready':'¿Todo listo?','onboarding.reviewPermanent':'Revisa las decisiones permanentes guardadas para este personaje.',
    'settings.title':'Ajustes','settings.intro':'Personaliza la experiencia del prototipo local. Los cambios se guardan automáticamente.','settings.account':'Cuenta y perfil','settings.gameplay':'Jugabilidad',
    'settings.notifications':'Notificaciones','settings.accessibility':'Pantalla y accesibilidad','settings.language':'Idioma','settings.session':'Controles de sesión','settings.privacy':'Privacidad y datos',
    'settings.languageStatus':'La navegación y la configuración están traducidas. Los textos de juego sin traducir se muestran en inglés.',
    'more.intro':'Destinos de progreso y cuenta que no necesitan un espacio permanente en la navegación.','more.quests':'Misiones','more.skills':'Habilidades','more.events':'Eventos','more.friends':'Amigos','more.guild':'Gremio','more.settings':'Ajustes',
    'more.questsDescription':'Objetivos, contratos y recompensas disponibles','more.skillsDescription':'Recolección, fabricación y equipo de principiante','more.eventsDescription':'Actividades temporales, hitos y colecciones','more.friendsDescription':'Búsqueda, solicitudes, amigos y jugadores bloqueados','more.guildDescription':'Perfil, proyectos y chat del gremio','more.settingsDescription':'Cuenta, accesibilidad, chat y herramientas de prueba',
  },
  nl:{
"onboarding.whoEnters":"Wie betreedt Asterfall?","onboarding.identityHelp":"Kies een naam. Je klasse-embleem is je eerste profielicoon.","onboarding.characterName":"PERSONAGENAAM","onboarding.nameIdeas":"NAAMIDEEËN","onboarding.bodyPresentation":"Personage-identiteit",
    'nav.home':'Home','nav.world':'Wereld','nav.character':'Personage','nav.inventory':'Inventaris','nav.more':'Meer','common.back':'Terug','roster.title':'Accountpersonages','roster.skillsSlots':'Accountvaardigheden','roster.active':'actief','roster.switch':'Wisselen','roster.create':'Personage maken','roster.cancel':'Annuleren',
    'coopUi.galleryKicker':'ONTWIKKELCOMPONENTENLAB','coopUi.galleryTitle':'Coöp-visuele set','coopUi.galleryIntro':'Alleen presentatiefixtures. Matchmaking, beloningen en serversucces worden hier niet gesimuleerd.',
    'coopUi.actions':'Acties','coopUi.normal':'Normaal','coopUi.pressed':'Ingedrukt','coopUi.selected':'Geselecteerd','coopUi.disabled':'Uitgeschakeld','coopUi.loading':'Laden…','coopUi.error':'Fout',
    'coopUi.panels':'Paneelstatussen','coopUi.panelBody':'Live tekst loopt door binnen kaders die met code zijn getekend.','coopUi.ready':'Klaar','coopUi.roles':'Rollen en statussen','coopUi.tank':'Tank','coopUi.damage':'Schade','coopUi.support':'Ondersteuning','coopUi.searching':'Zoeken',
    'coopUi.images':'Goedgekeurde afbeeldingsvakken','coopUi.heroArt':'Afbeelding van de Wortelverbond-expeditie','coopUi.nodeArt':'Elite-knooppuntafbeelding','coopUi.boonArt':'Rooted-zegenafbeelding','coopUi.skillArt':'Guard-vaardigheidsafbeelding','coopUi.missing':'Ontbreekt','coopUi.missingArt':'Vervanging voor ontbrekende afbeelding','coopUi.navigation':'Integratie met vijf tabbladen',
    'onboarding.createFirst':'MAAK JE EERSTE PERSONAGE','onboarding.stepClass':'KLASSE','onboarding.stepIdentity':'IDENTITEIT','onboarding.stepReview':'CONTROLEREN',
    'onboarding.chooseCalling':'Kies je roeping','onboarding.callingHelp':'Veeg over het embleem of gebruik de pijlen. Emblemen staan voor klassen, niet voor startuitrusting.',
    'onboarding.male':'Mannelijk','onboarding.female':'Vrouwelijk','onboarding.chooseIdentity':'Identiteit kiezen','onboarding.reviewCharacter':'Personage controleren',
    'onboarding.ready':'Klaar om te beginnen?','onboarding.reviewPermanent':'Controleer de permanente keuzes voor dit personage.',
    'settings.title':'Instellingen','settings.intro':'Pas je lokale prototype-ervaring aan. Wijzigingen worden automatisch opgeslagen.','settings.account':'Account en profiel','settings.gameplay':'Gameplay',
    'settings.notifications':'Meldingen','settings.accessibility':'Weergave en toegankelijkheid','settings.language':'Taal','settings.session':'Sessiebeheer','settings.privacy':'Privacy en gegevens',
    'settings.languageStatus':'Navigatie en configuratie zijn vertaald. Niet-vertaalde gametekst valt terug op Engels.',
    'more.intro':'Voortgangs- en accountonderdelen die geen vaste plek in de navigatie nodig hebben.','more.quests':'Missies','more.skills':'Vaardigheden','more.events':'Evenementen','more.friends':'Vrienden','more.guild':'Gilde','more.settings':'Instellingen',
    'more.questsDescription':'Doelen, contracten en beschikbare beloningen','more.skillsDescription':'Verzamelen, maken en beginnersuitrusting','more.eventsDescription':'Tijdelijke activiteiten, mijlpalen en verzamelingen','more.friendsDescription':'Spelers zoeken, verzoeken, vrienden en geblokkeerde spelers','more.guildDescription':'Gildeprofiel, projecten en gildechat','more.settingsDescription':'Account, toegankelijkheid, chat en testhulpmiddelen',
  },
  it:{
"onboarding.characterName":"NOME DEL PERSONAGGIO","onboarding.nameIdeas":"IDEE PER IL NOME","onboarding.bodyPresentation":"Identità del personaggio",
    'nav.home':'Home','nav.world':'Mondo','nav.character':'Personaggio','nav.inventory':'Inventario','nav.more':'Altro','common.back':'Indietro','roster.title':'Personaggi dell’account','roster.skillsSlots':'Abilità dell’account','roster.active':'attivo','roster.switch':'Cambia','roster.create':'Crea personaggio','roster.cancel':'Annulla',
    'coopUi.galleryKicker':'LABORATORIO COMPONENTI','coopUi.galleryTitle':'Kit visivo cooperativo','coopUi.galleryIntro':'Solo esempi di presentazione. Matchmaking, ricompense e successi del server non vengono simulati.',
    'coopUi.actions':'Azioni','coopUi.normal':'Normale','coopUi.pressed':'Premuto','coopUi.selected':'Selezionato','coopUi.disabled':'Disattivato','coopUi.loading':'Caricamento…','coopUi.error':'Errore',
    'coopUi.panels':'Stati dei pannelli','coopUi.panelBody':'Il testo dinamico si adatta nei bordi disegnati tramite codice.','coopUi.ready':'Pronto','coopUi.roles':'Ruoli e stati','coopUi.tank':'Tank','coopUi.damage':'Danno','coopUi.support':'Supporto','coopUi.searching':'Ricerca',
    'coopUi.images':'Spazi immagine approvati','coopUi.heroArt':'Grafica della spedizione radicata','coopUi.nodeArt':'Grafica nodo élite','coopUi.boonArt':'Grafica beneficio Rooted','coopUi.skillArt':'Grafica abilità Guard','coopUi.missing':'Mancante','coopUi.missingArt':'Alternativa per grafica mancante','coopUi.navigation':'Integrazione a cinque schede',
    'onboarding.createFirst':'CREA IL TUO PRIMO PERSONAGGIO','onboarding.stepClass':'CLASSE','onboarding.stepIdentity':'IDENTITÀ','onboarding.stepReview':'RIEPILOGO',
    'onboarding.chooseCalling':'Scegli la tua vocazione','onboarding.callingHelp':'Scorri sull’emblema o usa le frecce. Gli emblemi rappresentano le classi, non l’equipaggiamento iniziale.',
    "onboarding.whoEnters":"Chi entra ad Asterfall?","onboarding.identityHelp":"Scegli un nome. Il tuo emblema di classe è la tua prima icona del profilo.",
    'onboarding.male':'Maschile','onboarding.female':'Femminile','onboarding.chooseIdentity':'Scegli identità','onboarding.reviewCharacter':'Rivedi personaggio',
    'onboarding.ready':'Pronto per iniziare?','onboarding.reviewPermanent':'Controlla le scelte permanenti salvate per questo personaggio.',
    'settings.title':'Impostazioni','settings.intro':'Personalizza l’esperienza del prototipo locale. Le modifiche vengono salvate automaticamente.','settings.account':'Account e profilo','settings.gameplay':'Gameplay',
    'settings.notifications':'Notifiche','settings.accessibility':'Schermo e accessibilità','settings.language':'Lingua','settings.session':'Controlli sessione','settings.privacy':'Privacy e dati',
    'settings.languageStatus':'Navigazione e configurazione sono tradotte. I testi di gioco non tradotti vengono mostrati in inglese.',
    'more.intro':'Aree di progressione e account che non richiedono uno spazio fisso nella navigazione.','more.quests':'Missioni','more.skills':'Abilità','more.events':'Eventi','more.friends':'Amici','more.guild':'Gilda','more.settings':'Impostazioni',
    'more.questsDescription':'Obiettivi, contratti e ricompense disponibili','more.skillsDescription':'Raccolta, creazione ed equipaggiamento da principiante','more.eventsDescription':'Attività a tempo, traguardi e collezioni','more.friendsDescription':'Ricerca giocatori, richieste, amici e giocatori bloccati','more.guildDescription':'Profilo, progetti e chat della gilda','more.settingsDescription':'Account, accessibilità, chat e strumenti di test',
  },
  fr:{
"onboarding.characterName":"NOM DU PERSONNAGE","onboarding.nameIdeas":"IDÉES DE NOMS","onboarding.bodyPresentation":"Identité du personnage",
    'nav.home':'Accueil','nav.world':'Monde','nav.character':'Personnage','nav.inventory':'Inventaire','nav.more':'Plus','common.back':'Retour','roster.title':'Personnages du compte','roster.skillsSlots':'Compétences du compte','roster.active':'actif','roster.switch':'Changer','roster.create':'Créer un personnage','roster.cancel':'Annuler',
    'coopUi.galleryKicker':'LABORATOIRE DE COMPOSANTS','coopUi.galleryTitle':'Kit visuel coopératif','coopUi.galleryIntro':'Exemples de présentation uniquement. Aucun matchmaking, gain ou succès serveur n’est simulé ici.',
    'coopUi.actions':'Actions','coopUi.normal':'Normal','coopUi.pressed':'Appuyé','coopUi.selected':'Sélectionné','coopUi.disabled':'Désactivé','coopUi.loading':'Chargement…','coopUi.error':'Erreur',
    'coopUi.panels':'États des panneaux','coopUi.panelBody':'Le texte dynamique se réorganise dans des cadres dessinés en code.','coopUi.ready':'Prêt','coopUi.roles':'Rôles et états','coopUi.tank':'Tank','coopUi.damage':'Dégâts','coopUi.support':'Soutien','coopUi.searching':'Recherche',
    'coopUi.images':'Emplacements d’images approuvés','coopUi.heroArt':'Illustration de l’expédition enracinée','coopUi.nodeArt':'Illustration de nœud élite','coopUi.boonArt':'Illustration de faveur Rooted','coopUi.skillArt':'Illustration de compétence Guard','coopUi.missing':'Manquant','coopUi.missingArt':'Remplacement d’illustration manquante','coopUi.navigation':'Intégration à cinq onglets',
    'onboarding.createFirst':'CRÉEZ VOTRE PREMIER PERSONNAGE','onboarding.stepClass':'CLASSE','onboarding.stepIdentity':'IDENTITÉ','onboarding.stepReview':'VÉRIFIER',
    'onboarding.chooseCalling':'Choisissez votre vocation','onboarding.callingHelp':'Faites glisser l’emblème ou utilisez les flèches. Les emblèmes représentent les classes, pas l’équipement de départ.',
    "onboarding.whoEnters":"Qui entre à Asterfall ?","onboarding.identityHelp":"Choisissez un nom. Votre emblème de classe est votre première icône de profil.",
    'onboarding.male':'Masculine','onboarding.female':'Féminine','onboarding.chooseIdentity':'Choisir l’identité','onboarding.reviewCharacter':'Vérifier le personnage',
    'onboarding.ready':'Prêt à commencer ?','onboarding.reviewPermanent':'Vérifiez les choix permanents enregistrés pour ce personnage.',
    'settings.title':'Paramètres','settings.intro':'Personnalisez votre prototype local. Les modifications sont enregistrées automatiquement.','settings.account':'Compte et profil','settings.gameplay':'Gameplay',
    'settings.notifications':'Notifications','settings.accessibility':'Affichage et accessibilité','settings.language':'Langue','settings.session':'Contrôles de session','settings.privacy':'Confidentialité et données',
    'settings.languageStatus':'La navigation et la configuration sont traduites. Les textes de jeu non traduits s’affichent en anglais.',
    'more.intro':'Destinations de progression et de compte qui ne nécessitent pas une place permanente dans la navigation.','more.quests':'Quêtes','more.skills':'Compétences','more.events':'Événements','more.friends':'Amis','more.guild':'Guilde','more.settings':'Paramètres',
    'more.questsDescription':'Objectifs, contrats et récompenses à récupérer','more.skillsDescription':'Récolte, fabrication et équipement de novice','more.eventsDescription':'Activités temporaires, jalons et collections','more.friendsDescription':'Recherche, demandes, amis et joueurs bloqués','more.guildDescription':'Profil, projets et chat de guilde','more.settingsDescription':'Compte, accessibilité, chat et outils de test',
  },
  ru:earlyCatalog('ru'),
  tr:earlyCatalog('tr'),pt:{"onboarding.whoEnters":'Quem entra em Asterfall?',"onboarding.identityHelp":'Escolha um nome. O emblema da classe é seu primeiro ícone de perfil.',"onboarding.characterName":'NOME DO PERSONAGEM',"onboarding.nameIdeas":'IDEIAS DE NOME',"onboarding.bodyPresentation":'Identidade do personagem','nav.home':'Início','nav.world':'Mundo','nav.character':'Personagem','nav.inventory':'Inventário','nav.more':'Mais','common.back':'Voltar','roster.title':'Personagens da conta','roster.skillsSlots':'Habilidades da conta','roster.active':'ativo','roster.switch':'Trocar','roster.create':'Criar personagem','roster.cancel':'Cancelar','coopUi.galleryKicker':'LABORATÓRIO DE COMPONENTES (DEV)','coopUi.galleryTitle':'Kit visual cooperativo','coopUi.galleryIntro':'Apenas amostras de interface. Nada de pareamento, recompensas ou respostas do servidor é simulado aqui.','coopUi.actions':'Ações','coopUi.normal':'Normal','coopUi.pressed':'Pressionado','coopUi.selected':'Selecionado','coopUi.disabled':'Desativado','coopUi.loading':'Carregando…','coopUi.error':'Erro','coopUi.panels':'Estados do painel','coopUi.panelBody':'O texto dinâmico se ajusta dentro das bordas desenhadas por código.','coopUi.ready':'Pronto','coopUi.roles':'Funções e estados','coopUi.tank':'Tanque','coopUi.damage':'Dano','coopUi.support':'Suporte','coopUi.searching':'Buscando','coopUi.images':'Espaços de imagem aprovados','coopUi.heroArt':'Arte da expedição do Elo de Raízes','coopUi.nodeArt':'Arte do ponto de elite','coopUi.boonArt':'Arte da bênção enraizada','coopUi.skillArt':'Arte da habilidade de guarda','coopUi.missing':'Falta','coopUi.missingArt':'Substituta para arte ausente','coopUi.navigation':'Integração de cinco abas','onboarding.createFirst':'CRIE SEU PRIMEIRO PERSONAGEM','onboarding.stepClass':'CLASSE','onboarding.stepIdentity':'IDENTIDADE','onboarding.stepReview':'REVISÃO','onboarding.chooseCalling':'Escolha sua vocação','onboarding.callingHelp':'Deslize o emblema ou use as setas. Os emblemas representam classes, não o equipamento inicial.','onboarding.male':'Masculina','onboarding.female':'Feminina','onboarding.chooseIdentity':'Escolha a identidade','onboarding.reviewCharacter':'Revisar personagem','onboarding.ready':'Pronto para começar?','onboarding.reviewPermanent':'Revise as escolhas permanentes salvas para este personagem.','settings.title':'Configurações','settings.intro':'Ajuste sua experiência no protótipo local. As alterações são salvas automaticamente.','settings.account':'Conta e perfil','settings.gameplay':'Jogabilidade','settings.notifications':'Notificações','settings.accessibility':'Tela e acessibilidade','settings.language':'Idioma','settings.session':'Controles da sessão','settings.privacy':'Privacidade e dados','settings.languageStatus':'A navegação principal e a configuração estão traduzidas. Textos do jogo sem tradução aparecem em inglês.','more.intro':'Destinos de progressão e conta que não precisam de espaço fixo na barra de navegação.','more.quests':'Missões','more.skills':'Habilidades','more.events':'Eventos','more.friends':'Amigos','more.guild':'Guilda','more.settings':'Configurações','more.questsDescription':'Objetivos, contratos e recompensas a resgatar','more.skillsDescription':'Coleta, criação e equipamento de novato','more.eventsDescription':'Atividades por tempo limitado, recompensas de marcos e coleções','more.friendsDescription':'Busca de jogadores, pedidos, amigos e bloqueados','more.guildDescription':'Perfil, projetos e chat da guilda','more.settingsDescription':'Ferramentas de conta, acessibilidade, chat e testes'},
});

function tBase(language:Language,key:MessageKey):string{
  return catalogs[language]?.[key]??en[key];
}

export function translatedMessageCount(language:Language):number{
  return Object.keys(catalogs[language]).length;
}

export const MESSAGE_COUNT=Object.keys(en).length;
export function t(language:Language,key:MessageKey):string{return fillGap(language,tBase('en',key),tBase(language,key));}
