import type {Language} from './languages';

type Copy={title:string;grade:string;items:string;bondstones:string;route:string;landmark:string;elite:string;inventory:string;next:string};

export const SCOUTING_LOOT_COPY:Record<Language,Copy>={
 en:{title:'Loot collected',grade:'Grade',items:'Items',bondstones:'Bondstones',route:'New route discovered',landmark:'Landmark discovered',elite:'Hidden encounter discovered',inventory:'View inventory',next:'Continue'},
 nl:{title:'Buit verzameld',grade:'Rang',items:'Voorwerpen',bondstones:'Bandstenen',route:'Nieuwe route ontdekt',landmark:'Bezienswaardigheid ontdekt',elite:'Verborgen ontmoeting ontdekt',inventory:'Bekijk inventaris',next:'Doorgaan'},
 de:{title:'Beute eingesammelt',grade:'Rang',items:'Gegenstände',bondstones:'Bindungssteine',route:'Neue Route entdeckt',landmark:'Wahrzeichen entdeckt',elite:'Verborgene Begegnung entdeckt',inventory:'Inventar ansehen',next:'Weiter'},
 es:{title:'Botín recogido',grade:'Rango',items:'Objetos',bondstones:'Piedras de vínculo',route:'Nueva ruta descubierta',landmark:'Monumento descubierto',elite:'Encuentro oculto descubierto',inventory:'Ver inventario',next:'Continuar'},
 it:{title:'Bottino raccolto',grade:'Grado',items:'Oggetti',bondstones:'Pietre del legame',route:'Nuovo percorso scoperto',landmark:'Luogo notevole scoperto',elite:'Incontro nascosto scoperto',inventory:'Vedi inventario',next:'Continua'},
 fr:{title:'Butin récupéré',grade:'Rang',items:'Objets',bondstones:'Pierres de lien',route:'Nouvelle route découverte',landmark:'Lieu remarquable découvert',elite:'Rencontre cachée découverte',inventory:'Voir l’inventaire',next:'Continuer'},
 ru:{title:'Добыча получена',grade:'Ранг',items:'Предметы',bondstones:'Камни связи',route:'Открыт новый маршрут',landmark:'Открыта достопримечательность',elite:'Открыта скрытая встреча',inventory:'Открыть инвентарь',next:'Продолжить'},
 tr:{title:'Ganimet toplandı',grade:'Derece',items:'Eşyalar',bondstones:'Bağ Taşları',route:'Yeni rota keşfedildi',landmark:'Keşif noktası bulundu',elite:'Gizli karşılaşma bulundu',inventory:'Envantere bak',next:'Devam'},
 pt:{title:'Saque coletado',grade:'Nota',items:'Itens',bondstones:'Pedras de Vínculo',route:'Nova rota descoberta',landmark:'Ponto de referência descoberto',elite:'Encontro oculto descoberto',inventory:'Ver inventário',next:'Continuar'},
 id:{title:'Jarahan diambil',grade:'Peringkat',items:'Barang',bondstones:'Bondstone',route:'Rute baru ditemukan',landmark:'Tempat penting ditemukan',elite:'Pertemuan tersembunyi ditemukan',inventory:'Lihat inventaris',next:'Lanjut'},
 zh:{title:'已领取战利品',grade:'等级',items:'物品',bondstones:'羁绊石',route:'发现新路线',landmark:'发现地标',elite:'发现隐藏遭遇',inventory:'查看背包',next:'继续'},
};
