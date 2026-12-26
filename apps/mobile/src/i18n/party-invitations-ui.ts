import type {Language} from './languages';
const copy:Record<Language,readonly [string,string,string,string,string,string]>={
 en:['Invitations','Received','Sent','No received invitations.','No sent invitations.','Open Invitations to manage invites, Party options to leave, and Recruitment to find members.'],
 de:['Einladungen','Erhalten','Gesendet','Keine erhaltenen Einladungen.','Keine gesendeten Einladungen.','Verwalte Einladungen unter Einladungen, verlasse die Gruppe in den Gruppenoptionen und finde Mitglieder in der Rekrutierung.'],
 es:['Invitaciones','Recibidas','Enviadas','No hay invitaciones recibidas.','No hay invitaciones enviadas.','Gestiona las invitaciones en Invitaciones, sal en Opciones del grupo y busca miembros en Reclutamiento.'],
 nl:['Uitnodigingen','Ontvangen','Verzonden','Geen ontvangen uitnodigingen.','Geen verzonden uitnodigingen.','Beheer uitnodigingen via Uitnodigingen, verlaat je party via Partyopties en vind leden via Werving.'],
 it:['Inviti','Ricevuti','Inviati','Nessun invito ricevuto.','Nessun invito inviato.','Gestisci gli inviti in Inviti, esci dalle Opzioni gruppo e cerca membri in Reclutamento.'],
 fr:['Invitations','Reçues','Envoyées','Aucune invitation reçue.','Aucune invitation envoyée.','Gérez les invitations dans Invitations, quittez via Options du groupe et trouvez des membres dans Recrutement.'],
 ru:['Приглашения','Полученные','Отправленные','Нет полученных приглашений.','Нет отправленных приглашений.','Управляйте приглашениями во вкладке приглашений, выходите через параметры группы и ищите участников в наборе.'],
 tr:['Davetler','Alınan','Gönderilen','Alınan davet yok.','Gönderilen davet yok.','Davetleri Davetler bölümünden yönet, Grup seçeneklerinden ayrıl ve Üye Arama ile üye bul.'],
 id:['Undangan','Diterima','Dikirim','Tidak ada undangan diterima.','Tidak ada undangan dikirim.','Kelola undangan di Undangan, keluar lewat opsi Party, dan cari anggota lewat Rekrutmen.'],
 pt:['Convites','Recebidos','Enviados','Nenhum convite recebido.','Nenhum convite enviado.','Gerencie convites em Convites, saia nas Opções do Grupo e encontre membros em Recrutamento.'],
 zh:['邀请','收到','已发送','没有收到的邀请。','没有已发送的邀请。','在邀请中管理邀请，在队伍选项中离开队伍，并通过招募寻找成员。'],
};
export function partyInvitationCopy(language:Language){return copy[language]??copy.en;}
