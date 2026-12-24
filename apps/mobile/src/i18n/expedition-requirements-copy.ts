import {withIndonesian} from './indonesian';
import type {Language} from './languages';
type Copy={covered:string;missing:string;settledOne:string;settledMany:string;settledBody:string;gotIt:string};
/** Role and affinity slots of an expedition, and the one-time notice about trips the 2.0.7 update ended. */
export const EXPEDITION_REQUIREMENTS_COPY:Record<Language,Copy>=withIndonesian({
 en:{covered:'covered',missing:'missing',settledOne:'1 expedition finished early',settledMany:'{count} expeditions finished early',settledBody:'The update ended running trips. You received the full rewards:',gotIt:'Got it'},
 de:{covered:'erfüllt',missing:'fehlt',settledOne:'1 Expedition vorzeitig beendet',settledMany:'{count} Expeditionen vorzeitig beendet',settledBody:'Das Update hat laufende Reisen beendet. Du hast die vollen Belohnungen erhalten:',gotIt:'Verstanden'},
 es:{covered:'cumplido',missing:'falta',settledOne:'1 expedición terminada antes de tiempo',settledMany:'{count} expediciones terminadas antes de tiempo',settledBody:'La actualización terminó los viajes en curso. Has recibido todas las recompensas:',gotIt:'Entendido'},
 nl:{covered:'vervuld',missing:'ontbreekt',settledOne:'1 expeditie eerder afgerond',settledMany:'{count} expedities eerder afgerond',settledBody:'De update heeft lopende reizen beëindigd. Je hebt de volledige beloningen gekregen:',gotIt:'Begrepen'},
 it:{covered:'soddisfatto',missing:'mancante',settledOne:'1 spedizione conclusa in anticipo',settledMany:'{count} spedizioni concluse in anticipo',settledBody:'L’aggiornamento ha concluso i viaggi in corso. Hai ricevuto le ricompense complete:',gotIt:'Ho capito'},
 fr:{covered:'rempli',missing:'manquant',settledOne:'1 expédition terminée en avance',settledMany:'{count} expéditions terminées en avance',settledBody:'La mise à jour a mis fin aux voyages en cours. Tu as reçu toutes les récompenses :',gotIt:'Compris'},
 ru:{covered:'выполнено',missing:'не хватает',settledOne:'Досрочно завершена 1 экспедиция',settledMany:'Досрочно завершено экспедиций: {count}',settledBody:'Обновление завершило текущие походы. Вы получили полные награды:',gotIt:'Понятно'},
 tr:{covered:'karşılandı',missing:'eksik',settledOne:'1 sefer erken tamamlandı',settledMany:'{count} sefer erken tamamlandı',settledBody:'Güncelleme süren yolculukları bitirdi. Ödüllerin tamamını aldın:',gotIt:'Anladım'},
 id:{covered:'terpenuhi',missing:'kurang',settledOne:'1 ekspedisi selesai lebih awal',settledMany:'{count} ekspedisi selesai lebih awal',settledBody:'Pembaruan mengakhiri perjalanan yang sedang berlangsung. Kamu menerima hadiah penuh:',gotIt:'Mengerti'},
 pt:{covered:'cumprido',missing:'falta',settledOne:'1 expedição concluída antes do tempo',settledMany:'{count} expedições concluídas antes do tempo',settledBody:'A atualização encerrou as viagens em andamento. Você recebeu as recompensas completas:',gotIt:'Entendi'},
});
