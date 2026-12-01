import {SUPPORTED_LANGUAGES,type Language} from './languages';
type Row=readonly [string,string,string,string,string,string,string,string];
const rows={
 title:['Turning of the Age','Wende des Zeitalters','Cambio de Era','Wending van het Tijdperk','Svolta dell’era','Tournant de l’âge','Смена эпохи','Çağın Dönüşü'],
 subtitle:['Remember the adventures. Welcome a new year.','Erinnere dich an die Abenteuer. Begrüße das neue Jahr.','Recuerda las aventuras. Da la bienvenida al nuevo año.','Herbeleef de avonturen. Verwelkom het nieuwe jaar.','Ricorda le avventure. Accogli il nuovo anno.','Souvenez-vous des aventures. Accueillez la nouvelle année.','Вспомните приключения. Встречайте новый год.','Maceraları hatırla. Yeni yılı karşıla.'],
 year:['Your Year','Dein Jahr','Tu año','Jouw jaar','Il tuo anno','Votre année','Ваш год','Senin Yılın'],
 shop:['Remembrance Shop','Erinnerungsladen','Tienda de recuerdos','Herinneringswinkel','Negozio dei ricordi','Boutique des souvenirs','Лавка воспоминаний','Hatıra Dükkânı'],
 chronicle:['Adventurer’s Chronicle','Chronik des Abenteurers','Crónica del aventurero','Kroniek van de avonturier','Cronaca dell’avventuriero','Chronique de l’aventurier','Хроника искателя приключений','Maceracının Günlüğü'],
 sealed:['Your story is almost ready','Deine Geschichte ist fast bereit','Tu historia está casi lista','Jouw verhaal is bijna klaar','La tua storia è quasi pronta','Votre histoire est presque prête','Ваша история почти готова','Hikâyen neredeyse hazır'],
 opens:['Your Chronicle unlocks on','Deine Chronik öffnet sich am','Tu crónica se desbloquea el','Je kroniek opent op','La cronaca si sblocca il','Votre chronique s’ouvre le','Хроника откроется','Günlüğün şu tarihte açılır'],
 pending:['Your Chronicle is being prepared.','Deine Chronik wird vorbereitet.','Tu crónica se está preparando.','Je kroniek wordt voorbereid.','La tua cronaca è in preparazione.','Votre chronique est en préparation.','Ваша хроника готовится.','Günlüğün hazırlanıyor.'],
 unavailable:['No Chronicle is available for this period.','Für diesen Zeitraum gibt es keine Chronik.','No hay crónica para este período.','Er is geen kroniek voor deze periode.','Nessuna cronaca per questo periodo.','Aucune chronique pour cette période.','За этот период хроники нет.','Bu dönem için günlük yok.'],
 joined:['Your adventure began','Dein Abenteuer begann','Tu aventura comenzó','Jouw avontuur begon','La tua avventura è iniziata','Votre aventure a commencé','Ваше приключение началось','Maceran başladı'],
 tracked:['Tracked since','Erfasst seit','Registrado desde','Bijgehouden sinds','Registrato dal','Suivi depuis','Учёт с','Takip başlangıcı'],
 partial:['Some early activity may not be included.','Frühere Aktivitäten können fehlen.','Puede faltar actividad anterior.','Eerdere activiteiten kunnen ontbreken.','Alcune attività precedenti potrebbero mancare.','Certaines activités antérieures peuvent manquer.','Ранние действия могут отсутствовать.','Önceki etkinlikler eksik olabilir.'],
 noMetrics:['No verified activity totals are available.','Keine bestätigten Aktivitätszahlen verfügbar.','No hay totales de actividad verificados.','Geen geverifieerde activiteitstotalen beschikbaar.','Nessun totale verificato disponibile.','Aucun total d’activité vérifié.','Нет подтверждённых итогов активности.','Doğrulanmış etkinlik toplamı yok.'],
 pet:['Pets','Begleiter (Tiere)','Mascotas','Huisdieren','Mascotte','Familiers','Питомцы','Evcil Hayvanlar'],
 companion:['Companions','Gefährten','Compañeros','Metgezellen','Compagni','Compagnons','Спутники','Yoldaşlar'],
 emote:['Emotes','Emotes','Gestos','Emotes','Emote','Emotes','Эмоции','İfadeler'],
 vouchers:['Vouchers remaining','Verbleibende Gutscheine','Vales restantes','Resterende vouchers','Buoni rimasti','Coupons restants','Осталось купонов','Kalan kuponlar'],
 account:['Permanent account unlock','Dauerhaft kontoweit','Desbloqueo permanente de cuenta','Permanent voor je account','Sblocco permanente per l’account','Déblocage permanent du compte','Навсегда для аккаунта','Kalıcı hesap açılımı'],
 available:['Available','Verfügbar','Disponible','Beschikbaar','Disponibile','Disponible','Доступно','Mevcut'],
 owned:['Owned','Im Besitz','En posesión','In bezit','Posseduto','Possédé','Получено','Sahip olundu'],
 spent:['No vouchers left','Keine Gutscheine übrig','Sin vales','Geen vouchers over','Nessun buono rimasto','Plus de coupons','Купоны закончились','Kupon kalmadı'],
 closed:['Unavailable','Nicht verfügbar','No disponible','Niet beschikbaar','Non disponibile','Indisponible','Недоступно','Kullanılamıyor'],
 ineligible:['Not eligible','Nicht berechtigt','No elegible','Niet gerechtigd','Non idoneo','Non éligible','Нет доступа','Uygun değil'],
 confirm:['Redeem one voucher','Einen Gutschein einlösen','Canjear un vale','Wissel één voucher in','Riscatta un buono','Utiliser un coupon','Использовать купон','Bir kupon kullan'],
 irreversible:['This choice is permanent.','Diese Wahl ist endgültig.','Esta elección es definitiva.','Deze keuze is definitief.','Questa scelta è definitiva.','Ce choix est définitif.','Этот выбор окончателен.','Bu seçim kalıcıdır.'],
 refresh:['Refresh','Aktualisieren','Actualizar','Vernieuwen','Aggiorna','Actualiser','Обновить','Yenile'],
 retry:['Could not confirm. Refresh before trying again.','Nicht bestätigt. Vor erneutem Versuch aktualisieren.','No se pudo confirmar. Actualiza antes de reintentar.','Niet bevestigd. Vernieuw voor je opnieuw probeert.','Non confermato. Aggiorna prima di riprovare.','Non confirmé. Actualisez avant de réessayer.','Не подтверждено. Обновите перед повтором.','Doğrulanamadı. Tekrar denemeden önce yenile.'],
 expires:['Redeem by','Einlösen bis','Canjear antes del','Inwisselen tot','Riscatta entro','Utiliser avant le','Использовать до','Son kullanım'],
 empty:['No offers in this category.','Keine Angebote in dieser Kategorie.','No hay ofertas en esta categoría.','Geen aanbiedingen in deze categorie.','Nessuna offerta in questa categoria.','Aucune offre dans cette catégorie.','Нет предложений в этой категории.','Bu kategoride teklif yok.'],
 monstersDefeated:['Monsters defeated','Besiegte Monster','Monstruos derrotados','Verslagen monsters','Mostri sconfitti','Monstres vaincus','Побеждённые монстры','Yenilen canavarlar'],
 oreMined:['Ore mined','Abgebautes Erz','Mineral extraído','Gedolven erts','Minerale estratto','Minerai extrait','Добытая руда','Çıkarılan cevher'],
 woodCollected:['Wood collected','Gesammeltes Holz','Madera recogida','Verzameld hout','Legna raccolta','Bois récolté','Собранная древесина','Toplanan odun'],
 fishCaught:['Fish caught','Gefangene Fische','Peces capturados','Gevangen vis','Pesci catturati','Poissons pêchés','Пойманная рыба','Tutulan balık'],
 herbsGathered:['Herbs gathered','Gesammelte Kräuter','Hierbas recolectadas','Verzamelde kruiden','Erbe raccolte','Herbes récoltées','Собранные травы','Toplanan bitkiler'],
 itemsCrafted:['Items crafted','Hergestellte Gegenstände','Objetos fabricados','Gemaakte voorwerpen','Oggetti creati','Objets fabriqués','Созданные предметы','Üretilen eşyalar'],
 professionActions:['Profession actions','Berufsaktionen','Acciones de profesión','Beroepsacties','Azioni di professione','Actions de métier','Действия профессий','Meslek işlemleri'],
 estimatedOnlineSeconds:['Estimated online time','Geschätzte Onlinezeit','Tiempo en línea estimado','Geschatte online tijd','Tempo online stimato','Temps en ligne estimé','Примерное время онлайн','Tahmini çevrimiçi süre'],
 activitySeconds:['Tracked activity time','Erfasste Aktivitätszeit','Tiempo de actividad registrado','Bijgehouden activiteitstijd','Tempo di attività registrato','Temps d’activité suivi','Учтённое время активности','Takip edilen etkinlik süresi'],
 activeDays:['Active days','Aktive Tage','Días activos','Actieve dagen','Giorni attivi','Jours actifs','Активные дни','Aktif günler'],
 charactersCreated:['Heroes created','Erstellte Helden','Héroes creados','Gemaakte helden','Eroi creati','Héros créés','Созданные герои','Oluşturulan kahramanlar'],
} satisfies Record<string,Row>;
export type RemembranceTextKey=keyof typeof rows;
export function remembranceText(language:Language,key:RemembranceTextKey){
 // Explicit ordering matches SUPPORTED_LANGUAGES: en,de,es,nl,it,fr,ru,tr.
 return rows[key][SUPPORTED_LANGUAGES.indexOf(language)]??rows[key][0];
}
