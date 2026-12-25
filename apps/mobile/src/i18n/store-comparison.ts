import type {Language} from './languages';
// Order: German, Spanish, Dutch, Italian, French, Russian, Turkish, Indonesian, Brazilian Portuguese, Chinese.
const locales=['de','es','nl','it','fr','ru','tr','id','pt','zh'] as const;
const rows:Readonly<Record<string,readonly string[]>>={
 'Membership benefits comparison':['Mitgliedschaftsvorteile vergleichen','Comparación de ventajas','Lidmaatschapsvoordelen vergelijken','Confronto dei vantaggi','Comparaison des avantages','Сравнение преимуществ','Üyelik avantajları karşılaştırması','Perbandingan manfaat keanggotaan','Comparação de benefícios','会员权益对比'],
 'Per membership':['Pro Mitgliedschaft','Por membresía','Per lidmaatschap','Per abbonamento','Par abonnement','Для каждого вида членства','Üyelik başına','Per keanggotaan','Por assinatura','每种会员'],
 "Offline reserve":["Offline-Reserve","Reserva sin conexión","Offlinereserve","Riserva offline","Réserve hors ligne","Офлайн-резерв","Çevrimdışı süre","Cadangan offline","Reserva offline","离线储备"],
 "Inventory slots":["Inventarplätze","Espacios de inventario","Inventarisplaatsen","Slot inventario","Places d’inventaire","Ячейки инвентаря","Envanter yuvaları","Slot inventaris","Espaços do inventário","背包栏位"],
 "Bank slots":["Bankplätze","Espacios del banco","Bankplaatsen","Slot banca","Places de banque","Ячейки банка","Banka yuvaları","Slot bank","Espaços do banco","银行栏位"],
 "Waiting queue slot":["Warteplatz für Aktivitäten","Espacio de cola","Wachtrijplaats","Slot in coda","Place en file d’attente","Место в очереди","Bekleme kuyruğu yuvası","Slot antrean","Espaço na fila","等待队列栏位"],
 "Active Forge slot":["Aktiver Schmiedeplatz","Espacio de forja activo","Actieve smidsplaats","Slot forgia attivo","Place de forge active","Активная ячейка кузницы","Etkin demirhane yuvası","Slot tempa aktif","Espaço ativo da Forja","活跃锻造栏位"],
 "Solid name colors":["Einfarbige Namensfarben","Colores de nombre sólidos","Effen naamkleuren","Colori nome uniformi","Couleurs de nom unies","Однотонные цвета имени","Düz isim renkleri","Warna nama solid","Cores de nome sólidas","纯色名称颜色"],
 "Dungeon Combat Replay Speed":["Wiedergabetempo im Dungeonkampf","Velocidad de repetición de mazmorra","Afspeelsnelheid kerkergevecht","Velocità replay combattimento dungeon","Vitesse de replay en donjon","Скорость повтора боя в подземелье","Zindan savaşı tekrar hızı","Kecepatan replay pertarungan dungeon","Velocidade do replay de masmorra","地下城战斗回放速度"],
};
export function storeComparisonText(language:Language,source:string){const index=locales.indexOf(language as typeof locales[number]);return index>=0?rows[source]?.[index]??source:source;}
