import {fillGap} from './translator';
import type {Language} from './languages';
import {accountText} from './account';

/** Source-exact copy for the non-destructive account-erasure support panel.
 * The request/approval flow is gated separately until every string is authored. */
const publicCopy:Record<string,Partial<Record<Language,string>>>={
 'Online account deletion':{
  de:'Online-Konto löschen',es:'Eliminar cuenta en línea',nl:'Onlineaccount verwijderen',
  it:'Elimina account online',fr:'Supprimer le compte en ligne',ru:'Удаление онлайн-аккаунта',tr:'Çevrimiçi hesabı silme',pt:'Exclusão da conta online',
 },
 'This is different from deleting a character or removing a local save.':{
  de:'Das ist nicht dasselbe wie das Löschen eines Charakters oder eines lokalen Spielstands.',
  es:'No es lo mismo que eliminar un personaje o una partida guardada en el dispositivo.',
  nl:'Dit is iets anders dan een personage of een lokale opslag verwijderen.',
  it:'È diverso dall’eliminare un personaggio o un salvataggio locale.',
  fr:'Ce n’est pas la même chose que supprimer un personnage ou une sauvegarde locale.',
  ru:'Это не то же самое, что удалить персонажа или локальное сохранение.',
  tr:'Bu, bir karakteri veya yerel kayıt dosyasını silmekten farklıdır.',pt:'Isso é diferente de excluir um personagem ou remover um salvamento local.',
 },
 'Deleting your online account can permanently remove all characters, inventory, guild participation and account-wide rewards.':{
  de:'Durch das Löschen deines Online-Kontos können alle Charaktere, Gegenstände, Gildenmitgliedschaften und kontoweiten Belohnungen dauerhaft verloren gehen.',
  es:'Eliminar la cuenta en línea puede borrar permanentemente todos tus personajes, objetos, participación en gremios y recompensas de cuenta.',
  nl:'Als je je onlineaccount verwijdert, kunnen al je personages, voorwerpen, gildedeelname en accountbrede beloningen definitief verdwijnen.',
  it:'Eliminare l’account online può cancellare per sempre personaggi, inventario, partecipazione alle gilde e ricompense dell’account.',
  fr:'La suppression du compte en ligne peut effacer définitivement les personnages, les objets, la participation aux guildes et les récompenses du compte.',
  ru:'Удаление онлайн-аккаунта может навсегда удалить всех персонажей, инвентарь, участие в гильдиях и награды аккаунта.',
  tr:'Çevrimiçi hesabı silmek, tüm karakterlerini, envanterini, lonca katılımını ve hesap genelindeki ödüllerini kalıcı olarak kaldırabilir.',pt:'Excluir sua conta online pode remover permanentemente todos os personagens, o inventário, a participação em guildas e as recompensas de toda a conta.',
 },
  "Deleting your account does not cancel subscriptions. Manage active subscriptions through the App Store or Google Play. Purchases and transaction records may require separate handling under the Privacy Policy.": {
    "de": "Das Löschen deines Kontos kündigt keine Abonnements. Verwalte aktive Abonnements im App Store oder bei Google Play. Käufe und Transaktionsdaten können gemäß Datenschutzrichtlinie gesondert behandelt werden.",
    "es": "Eliminar tu cuenta no cancela las suscripciones. Gestiona las suscripciones activas en App Store o Google Play. Las compras y los registros de transacciones pueden requerir un tratamiento aparte según la Política de privacidad.",
    "nl": "Je account verwijderen annuleert geen abonnementen. Beheer actieve abonnementen via de App Store of Google Play. Aankopen en transactiegegevens kunnen volgens het privacybeleid apart worden verwerkt.",
    "it": "Eliminare l’account non annulla gli abbonamenti. Gestisci gli abbonamenti attivi tramite App Store o Google Play. Acquisti e transazioni potrebbero richiedere una gestione separata secondo l’Informativa sulla privacy.",
    "fr": "Supprimer votre compte ne résilie pas vos abonnements. Gérez les abonnements actifs dans l’App Store ou Google Play. Les achats et les transactions peuvent être traités séparément selon la politique de confidentialité.",
    "ru": "Удаление аккаунта не отменяет подписки. Управляйте активными подписками в App Store или Google Play. Покупки и записи транзакций могут обрабатываться отдельно согласно Политике конфиденциальности.",
    "tr": "Hesabını silmek abonelikleri iptal etmez. Etkin aboneliklerini App Store veya Google Play üzerinden yönet. Satın alımlar ve işlem kayıtları Gizlilik Politikası kapsamında ayrıca ele alınabilir.",pt:'Excluir sua conta não cancela assinaturas. Gerencie as assinaturas ativas pela App Store ou pelo Google Play. Compras e registros de transações podem exigir tratamento separado conforme a Política de Privacidade.'
  },
  "Manage subscriptions": {
    "de": "Abonnements verwalten",
    "es": "Gestionar suscripciones",
    "nl": "Abonnementen beheren",
    "it": "Gestisci abbonamenti",
    "fr": "Gérer les abonnements",
    "ru": "Управление подписками",
    "tr": "Abonelikleri yönet",pt:'Gerenciar assinaturas'
  },
 'Self-service deletion requests are not yet enabled. Use the Privacy Policy contact information to request full-account deletion. This screen does not delete any data.':{
  de:'Die selbstständige Kontolöschung ist noch nicht verfügbar. Nutze die Kontaktdaten in der Datenschutzrichtlinie, um die vollständige Löschung anzufragen. Dieser Bildschirm löscht keine Daten.',
  es:'Las solicitudes de eliminación desde el juego aún no están disponibles. Usa los datos de contacto de la Política de privacidad para solicitar la eliminación completa. Esta pantalla no borra datos.',
  nl:'Zelf een verwijderverzoek indienen is nog niet beschikbaar. Gebruik de contactgegevens in het privacybeleid om volledige accountverwijdering aan te vragen. Dit scherm verwijdert geen gegevens.',
  it:'Le richieste di eliminazione autonome non sono ancora disponibili. Usa i contatti nell’Informativa sulla privacy per richiedere la cancellazione completa. Questa schermata non elimina dati.',
  fr:'Les demandes de suppression en libre-service ne sont pas encore disponibles. Utilisez les coordonnées de la politique de confidentialité pour demander la suppression complète. Cet écran ne supprime aucune donnée.',
  ru:'Самостоятельная отправка запроса на удаление пока недоступна. Для полного удаления аккаунта воспользуйтесь контактами в Политике конфиденциальности. Этот экран не удаляет данные.',
  tr:'Oyun içinden silme talebi henüz etkin değil. Hesabının tamamen silinmesini istemek için Gizlilik Politikası iletişim bilgilerini kullan. Bu ekran hiçbir veriyi silmez.',pt:'Os pedidos de exclusão por conta própria ainda não estão ativados. Use o contato da Política de Privacidade para pedir a exclusão completa da conta. Esta tela não exclui nenhum dado.',
 },
 'Privacy & deletion support':{
  de:'Datenschutz und Löschanfrage',es:'Privacidad y ayuda para eliminar la cuenta',nl:'Privacy en hulp bij verwijderen',
  it:'Privacy e assistenza per l’eliminazione',fr:'Confidentialité et aide à la suppression',
  ru:'Конфиденциальность и помощь с удалением',tr:'Gizlilik ve hesap silme desteği',pt:'Suporte de privacidade e exclusão',
 },
};

const requestCopy:Record<string,Partial<Record<Language,string>>>={
  "Sign in to the account you want to delete.": {
    "de": "Melde dich bei dem Konto an, das du löschen möchtest.",
    "es": "Inicia sesión en la cuenta que deseas eliminar.",
    "nl": "Meld je aan bij het account dat je wilt verwijderen.",
    "it": "Accedi all’account che desideri eliminare.",
    "fr": "Connectez-vous au compte que vous souhaitez supprimer.",
    "ru": "Войдите в аккаунт, который хотите удалить.",
    "tr": "Silmek istediğin hesapta oturum aç.",pt:'Entre na conta que você quer excluir.'
  },
  "Guest account": {
    "de": "Gastkonto",
    "es": "Cuenta de invitado",
    "nl": "Gastaccount",
    "it": "Account ospite",
    "fr": "Compte invité",
    "ru": "Гостевой аккаунт",
    "tr": "Misafir hesabı",pt:'Conta de convidado'
  },
  "Submitting a request does not delete your account immediately. Your account remains usable until an authorized review completes.": {
    "de": "Eine Anfrage löscht dein Konto nicht sofort. Bis zum Abschluss der autorisierten Prüfung kannst du es weiter nutzen.",
    "es": "Enviar una solicitud no elimina tu cuenta de inmediato. Podrás seguir usándola hasta que termine la revisión autorizada.",
    "nl": "Een verzoek verwijdert je account niet meteen. Je kunt het blijven gebruiken totdat de bevoegde beoordeling is afgerond.",
    "it": "Inviare una richiesta non elimina subito l'account. Puoi continuare a usarlo fino al termine della verifica autorizzata.",
    "fr": "Envoyer une demande ne supprime pas immédiatement votre compte. Il reste utilisable jusqu'à la fin de l'examen autorisé.",
    "ru": "Отправка запроса не удаляет аккаунт сразу. Им можно пользоваться до завершения проверки уполномоченным сотрудником.",
    "tr": "Talep göndermek hesabını hemen silmez. Yetkili inceleme tamamlanana kadar hesabını kullanabilirsin.",pt:'Enviar um pedido não exclui sua conta na hora. Sua conta continua utilizável até a conclusão de uma análise autorizada.'
  },
  "We delete your account and its data within 30 days of your request. You can withdraw the request until deletion starts.": {
    "de": "Wir löschen dein Konto und die zugehörigen Daten innerhalb von 30 Tagen nach deiner Anfrage. Bis die Löschung beginnt, kannst du die Anfrage zurückziehen.",
    "es": "Eliminamos tu cuenta y sus datos en un plazo de 30 días desde tu solicitud. Puedes retirar la solicitud hasta que comience la eliminación.",
    "nl": "We verwijderen je account en de bijbehorende gegevens binnen 30 dagen na je verzoek. Je kunt het verzoek intrekken totdat het verwijderen begint.",
    "it": "Eliminiamo l'account e i relativi dati entro 30 giorni dalla richiesta. Puoi ritirare la richiesta finché l'eliminazione non ha inizio.",
    "fr": "Nous supprimons votre compte et ses données dans les 30 jours suivant votre demande. Vous pouvez retirer la demande tant que la suppression n'a pas commencé.",
    "ru": "Мы удаляем аккаунт и его данные в течение 30 дней после запроса. Запрос можно отозвать, пока удаление не началось.",
    "tr": "Hesabını ve verilerini talebinden sonraki 30 gün içinde sileriz. Silme başlayana kadar talebini geri çekebilirsin.",pt:'Excluímos sua conta e os dados dela em até 30 dias após o pedido. Você pode retirar o pedido até a exclusão começar.'
  },
  "Signed-in VELDRYN account": {
    "de": "Angemeldetes VELDRYN-Konto",
    "es": "Cuenta de VELDRYN activa",
    "nl": "Aangemeld VELDRYN-account",
    "it": "Account VELDRYN connesso",
    "fr": "Compte VELDRYN connecté",
    "ru": "Текущий аккаунт VELDRYN",
    "tr": "Oturum açılan VELDRYN hesabı",pt:'Conta VELDRYN conectada'
  },
  "Linked account": {
    "de": "Verknüpftes Konto",
    "es": "Cuenta vinculada",
    "nl": "Gekoppeld account",
    "it": "Account collegato",
    "fr": "Compte lié",
    "ru": "Привязанный аккаунт",
    "tr": "Bağlı hesap",pt:'Conta vinculada'
  },
  "Refresh request status": {
    "de": "Anfragestatus aktualisieren",
    "es": "Actualizar estado de la solicitud",
    "nl": "Verzoekstatus vernieuwen",
    "it": "Aggiorna stato richiesta",
    "fr": "Actualiser le statut de la demande",
    "ru": "Обновить статус запроса",
    "tr": "Talep durumunu yenile",pt:'Atualizar status do pedido'
  },
  "Requested on": {
    "de": "Angefragt am",
    "es": "Solicitado el",
    "nl": "Aangevraagd op",
    "it": "Richiesto il",
    "fr": "Demande envoyée le",
    "ru": "Дата запроса",
    "tr": "Talep tarihi",pt:'Solicitado em'
  },
  "Do not delete your character or local save to try to complete this request.": {
    "de": "Lösche weder deinen Charakter noch deinen lokalen Spielstand, um diese Anfrage abzuschließen.",
    "es": "No elimines tu personaje ni tu partida local para intentar completar esta solicitud.",
    "nl": "Verwijder je personage of lokale opslag niet om dit verzoek af te ronden.",
    "it": "Non eliminare il personaggio o il salvataggio locale per completare questa richiesta.",
    "fr": "Ne supprimez ni votre personnage ni votre sauvegarde locale pour finaliser cette demande.",
    "ru": "Не удаляйте персонажа или локальное сохранение ради выполнения этого запроса.",
    "tr": "Bu talebi tamamlamak için karakterini veya yerel kaydını silme.",pt:'Não exclua seu personagem nem o salvamento local para tentar concluir este pedido.'
  },
  "Withdraw deletion request": {
    "de": "Löschanfrage zurückziehen",
    "es": "Retirar solicitud de eliminación",
    "nl": "Verwijderverzoek intrekken",
    "it": "Ritira richiesta di eliminazione",
    "fr": "Retirer la demande de suppression",
    "ru": "Отозвать запрос на удаление",
    "tr": "Silme talebini geri çek",pt:'Retirar pedido de exclusão'
  },
  "To request deletion, type DELETE ACCOUNT exactly.": {
    "de": "Gib zum Beantragen der Löschung exakt DELETE ACCOUNT ein.",
    "es": "Para solicitar la eliminación, escribe exactamente DELETE ACCOUNT.",
    "nl": "Typ precies DELETE ACCOUNT om verwijdering aan te vragen.",
    "it": "Per richiedere l'eliminazione, digita esattamente DELETE ACCOUNT.",
    "fr": "Pour demander la suppression, saisissez exactement DELETE ACCOUNT.",
    "ru": "Чтобы запросить удаление, введите точно DELETE ACCOUNT.",
    "tr": "Silme talebinde bulunmak için tam olarak DELETE ACCOUNT yaz.",pt:'Para pedir a exclusão, digite exatamente DELETE ACCOUNT.'
  },
  "Type DELETE ACCOUNT to request online account deletion": {
    "de": "DELETE ACCOUNT eingeben, um die Löschung des Online-Kontos anzufragen",
    "es": "Escribe DELETE ACCOUNT para solicitar la eliminación de la cuenta en línea",
    "nl": "Typ DELETE ACCOUNT om verwijdering van je onlineaccount aan te vragen",
    "it": "Digita DELETE ACCOUNT per richiedere l'eliminazione dell'account online",
    "fr": "Saisissez DELETE ACCOUNT pour demander la suppression du compte en ligne",
    "ru": "Введите DELETE ACCOUNT, чтобы запросить удаление онлайн-аккаунта",
    "tr": "Çevrimiçi hesap silme talebi için DELETE ACCOUNT yaz",pt:'Digite DELETE ACCOUNT para pedir a exclusão da conta online'
  },
  "Request online account deletion": {
    "de": "Online-Kontolöschung anfragen",
    "es": "Solicitar eliminación de la cuenta",
    "nl": "Verwijdering onlineaccount aanvragen",
    "it": "Richiedi eliminazione account online",
    "fr": "Demander la suppression du compte",
    "ru": "Запросить удаление аккаунта",
    "tr": "Çevrimiçi hesap silme talebi",pt:'Pedir exclusão da conta online'
  },
  "Checking your deletion request status…": {
    "de": "Löschanfragestatus wird geprüft…",
    "es": "Comprobando el estado de la solicitud…",
    "nl": "Status van verwijderverzoek controleren…",
    "it": "Verifica dello stato della richiesta…",
    "fr": "Vérification de votre demande…",
    "ru": "Проверяем статус запроса…",
    "tr": "Silme talebinin durumu kontrol ediliyor…",pt:'Verificando o status do seu pedido de exclusão…'
  },
  "We could not verify the latest request status. Refresh before submitting anything.": {
    "de": "Der aktuelle Anfragestatus konnte nicht geprüft werden. Bitte aktualisiere ihn, bevor du etwas absendest.",
    "es": "No pudimos verificar el estado actual. Actualízalo antes de enviar otra solicitud.",
    "nl": "We konden de actuele verzoekstatus niet controleren. Vernieuw de status voordat je iets indient.",
    "it": "Impossibile verificare lo stato attuale. Aggiornalo prima di inviare un'altra richiesta.",
    "fr": "Impossible de vérifier l'état actuel. Actualisez-le avant d'envoyer une demande.",
    "ru": "Не удалось проверить текущий статус. Обновите его перед отправкой запроса.",
    "tr": "Güncel talep durumu doğrulanamadı. Yeni bir işlem yapmadan önce durumu yenile.",pt:'Não foi possível verificar o status mais recente do pedido. Atualize antes de enviar qualquer coisa.'
  },
  "Deletion request received": {
    "de": "Löschanfrage eingegangen",
    "es": "Solicitud de eliminación recibida",
    "nl": "Verwijderverzoek ontvangen",
    "it": "Richiesta di eliminazione ricevuta",
    "fr": "Demande de suppression reçue",
    "ru": "Запрос на удаление получен",
    "tr": "Silme talebi alındı",pt:'Pedido de exclusão recebido'
  },
  "Deletion request under review": {
    "de": "Löschanfrage wird geprüft",
    "es": "Solicitud de eliminación en revisión",
    "nl": "Verwijderverzoek wordt beoordeeld",
    "it": "Richiesta di eliminazione in revisione",
    "fr": "Demande de suppression en cours d'examen",
    "ru": "Запрос на удаление рассматривается",
    "tr": "Silme talebi inceleniyor",pt:'Pedido de exclusão em análise'
  },
  "Deletion request needs support review": {
    "de": "Löschanfrage erfordert Supportprüfung",
    "es": "La solicitud requiere revisión de soporte",
    "nl": "Verwijderverzoek moet door support worden beoordeeld",
    "it": "La richiesta richiede la revisione dell'assistenza",
    "fr": "La demande nécessite un examen par l'assistance",
    "ru": "Запрос требует проверки службы поддержки",
    "tr": "Silme talebi destek incelemesi gerektiriyor",pt:'Pedido de exclusão precisa de análise do suporte'
  }
};

function accountDeletionTextBase(language:Language,key:string){
 return requestCopy[key]?.[language]??publicCopy[key]?.[language]??accountText(language,key);
}
export function accountDeletionText(language:Language,key:string):string{return fillGap(language,accountDeletionTextBase('en',key),accountDeletionTextBase(language,key));}
