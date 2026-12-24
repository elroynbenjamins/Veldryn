import type {Language} from './languages';
/** Names and menu copy of the modes the server opens per account (testers first). */
const ROWS={
 'World Bosses':{de:'Weltbosse',es:'Jefes mundiales',nl:'Wereldbazen',it:'Boss mondiali',fr:'Boss mondiaux',ru:'Мировые боссы',tr:'Dünya Patronları',id:'World Boss',pt:'Chefes Mundiais'},
 'Party Events':{de:'Gruppen-Events',es:'Eventos de grupo',nl:'Groepsevenementen',it:'Eventi di gruppo',fr:'Événements de groupe',ru:'Групповые события',tr:'Grup Etkinlikleri',id:'Event Party',pt:'Eventos de Grupo'},
 'Player Market':{de:'Spielermarkt',es:'Mercado de jugadores',nl:'Spelersmarkt',it:'Mercato dei giocatori',fr:'Marché des joueurs',ru:'Рынок игроков',tr:'Oyuncu Pazarı',id:'Pasar Pemain',pt:'Mercado de Jogadores'},
 'Early access':{de:'Früher Zugang',es:'Acceso anticipado',nl:'Vroege toegang',it:'Accesso anticipato',fr:'Accès anticipé',ru:'Ранний доступ',tr:'Erken erişim',id:'Akses awal',pt:'Acesso antecipado'},
} as const satisfies Record<string,Record<Exclude<Language,'en'>,string>>;
export type LiveModeTextKey=keyof typeof ROWS;
export function liveModeText(language:Language,key:LiveModeTextKey):string{return language==='en'?key:ROWS[key][language];}
