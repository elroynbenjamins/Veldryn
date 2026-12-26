import {SUPPORTED_LANGUAGES,type Language} from './languages';
type Row=readonly [string,string,string,string,string,string,string,string,string,string,string];
const rows={
 title:['Account layout','Kontolayout','Diseño de cuenta','Accountindeling','Layout account','Disposition du compte','Вид аккаунта','Hesap düzeni','Tata letak akun','Layout da conta','账户布局'],
 glyph:['Glyph','Symbole','Iconos','Pictogrammen','Icone','Icônes','Значки','Simgeler','Ikon','Ícones','图标'],
 tiles:['Tiles','Kacheln','Mosaicos','Tegels','Riquadri','Tuiles','Плитки','Kutular','Ubin','Blocos','卡片'],
 dropdown:['Dropdown','Ausklappmenü','Desplegable','Uitklapmenu','Menu a discesa','Menu déroulant','Раскрывающийся список','Açılır menü','Menu lipat','Menu suspenso','折叠菜单'],
 default:['Default','Standard','Predeterminado','Standaard','Predefinito','Par défaut','По умолчанию','Varsayılan','Bawaan','Padrão','默认'],
 hint:['Changes immediately on this device.','Ändert sich sofort auf diesem Gerät.','Cambia al instante en este dispositivo.','Wijzigt direct op dit apparaat.','Cambia subito su questo dispositivo.','Change immédiatement sur cet appareil.','Меняется сразу на этом устройстве.','Bu cihazda hemen değişir.','Langsung berubah di perangkat ini.','Muda imediatamente neste dispositivo.','在此设备上立即生效。'],
 saveFailed:['Layout changed for this session, but could not be saved.','Layout für diese Sitzung geändert, aber nicht gespeichert.','El diseño cambió para esta sesión, pero no se pudo guardar.','Indeling gewijzigd voor deze sessie, maar niet opgeslagen.','Layout cambiato per questa sessione, ma non salvato.','Disposition modifiée pour cette session, mais non enregistrée.','Вид изменён на этот сеанс, но не сохранён.','Düzen bu oturum için değişti ancak kaydedilemedi.','Tata letak berubah untuk sesi ini, tetapi tidak tersimpan.','Layout alterado nesta sessão, mas não salvo.','当前会话布局已更改，但无法保存。'],
 new:['Newly available','Neu verfügbar','Disponible ahora','Nieuw beschikbaar','Ora disponibile','Désormais disponible','Теперь доступно','Yeni açıldı','Baru tersedia','Agora disponível','现已开放'],
 dismiss:['Dismiss','Schließen','Cerrar','Sluiten','Chiudi','Fermer','Закрыть','Kapat','Tutup','Fechar','关闭'],
 daily:['Daily','Täglich','Diario','Dagelijks','Giorno','Quotidien','Ежедневно','Günlük','Harian','Diário','每日'],
 inbox:['Inbox','Postfach','Buzón','Inbox','Posta','Réception','Входящие','Gelenler','Kotak masuk','Caixa de entrada','收件箱'],
 bonuses:['Bonuses','Boni','Bonos','Bonussen','Bonus','Bonus','Бонусы','Bonuslar','Bonus','Bônus','加成'],
 unlocks:['Unlocks','Freigaben','Desbloqueos','Vrijspelen','Sblocchi','Déblocages','Открытия','Açılanlar','Terbuka','Desbloqueios','解锁'],
 monsters:['Monsters','Monster','Monstruos','Monsters','Mostri','Monstres','Монстры','Canavarlar','Monster','Monstros','怪物'],
 classes:['Classes','Klassen','Clases','Klassen','Classi','Classes','Классы','Sınıflar','Kelas','Classes','职业'],
 guide:['Guide','Ratgeber','Guía','Gids','Guida','Guide','Руководство','Rehber','Panduan','Guia','指南'],
 mastery:['Mastery','Meisterschaft','Maestría','Meesterschap','Maestria','Maîtrise','Мастерство','Ustalık','Penguasaan','Maestria','精通'],
 events:['Events','Events','Eventos','Evenementen','Eventi','Événements','События','Etkinlikler','Event','Eventos','活动'],
 rankings:['Rankings','Ranglisten','Clasificación','Ranglijsten','Classifiche','Classements','Рейтинги','Sıralamalar','Peringkat','Rankings','排行榜'],
 recruit:['Recruit','Rekrutieren','Reclutar','Werven','Recluta','Recruter','Набор','Üye bul','Rekrut','Recrutar','招募'],
 roadmap:['Roadmap','Roadmap','Hoja de ruta','Routekaart','Tabella di marcia','Feuille de route','Планы','Yol haritası','Peta jalan','Roteiro','路线图'],
 discord:['Discord','Discord','Discord','Discord','Discord','Discord','Discord','Discord','Discord','Discord','Discord'],
 highlights:['What’s New','Was ist neu','Novedades','Nieuw','Novità','Nouveautés','Что нового','Yenilikler','Yang baru','Novidades','更新亮点'],
 patchNotes:['Patch Notes','Patchnotizen','Notas del parche','Patchnotes','Note patch','Notes de patch','Примечания к патчу','Yama notları','Catatan patch','Notas do patch','更新日志'],
} satisfies Record<string,Row>;
export type AccountNavigationCopy=keyof typeof rows;
export function accountNavigationText(language:Language,key:AccountNavigationCopy){return rows[key][SUPPORTED_LANGUAGES.indexOf(language)]??rows[key][0];}
