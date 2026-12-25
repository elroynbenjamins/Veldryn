import type {Language} from './languages';
import {SUPPORTED_LANGUAGES} from './languages';

// Interface copy only. Order matches supported languages, excluding English.
// Device names, player names, release metadata and audio track names are not translated here.
const labels={
 'Quick settings':['Schnelleinstellungen','Ajustes rápidos','Snelle instellingen','Impostazioni rapide','Réglages rapides','Быстрые настройки','Hızlı ayarlar','Pengaturan cepat','Configurações rápidas','快捷设置'],
 'Game':['Spiel','Juego','Spel','Gioco','Jeu','Игра','Oyun','Permainan','Jogo','游戏'],
 'Device':['Gerät','Dispositivo','Apparaat','Dispositivo','Appareil','Устройство','Cihaz','Perangkat','Dispositivo','设备'],
 'Account':['Konto','Cuenta','Account','Account','Compte','Аккаунт','Hesap','Akun','Conta','账户'],
 'Support':['Hilfe','Soporte','Ondersteuning','Supporto','Assistance','Поддержка','Destek','Dukungan','Suporte','支持'],
 'Account & security':['Konto und Sicherheit','Cuenta y seguridad','Account en beveiliging','Account e sicurezza','Compte et sécurité','Аккаунт и безопасность','Hesap ve güvenlik','Akun & keamanan','Conta e segurança','账户与安全'],
 'Display & accessibility':['Anzeige und Barrierefreiheit','Pantalla y accesibilidad','Weergave en toegankelijkheid','Schermo e accessibilità','Affichage et accessibilité','Экран и доступность','Ekran ve erişilebilirlik','Tampilan & aksesibilitas','Exibição e acessibilidade','显示与无障碍'],
 'Safety & travel':['Sicherheit und Reisen','Seguridad y viajes','Veiligheid en reizen','Sicurezza e viaggio','Sécurité et déplacements','Безопасность и перемещения','Güvenlik ve seyahat','Keamanan & perjalanan','Segurança e viagem','安全与旅行'],
 'Dock & emotes':['Chatleiste und Emotes','Barra de chat y gestos','Chatbalk en emotes','Barra chat ed emote','Barre de chat et émotes','Панель чата и эмоции','Sohbet çubuğu ve ifadeler','Bilah chat & emote','Barra de chat e emotes','聊天栏与表情'],
 'Theme & accessibility':['Design und Barrierefreiheit','Tema y accesibilidad','Thema en toegankelijkheid','Tema e accessibilità','Thème et accessibilité','Тема и доступность','Tema ve erişilebilirlik','Tema & aksesibilitas','Tema e acessibilidade','主题与无障碍'],
 'Levels & area themes':['Lautstärke und Gebietsthemen','Volumen y temas de zona','Volume en gebiedsthema’s','Volume e temi delle zone','Volume et thèmes de zone','Громкость и темы областей','Ses düzeyleri ve bölge temaları','Volume & tema area','Volume e temas de área','音量与区域音乐'],
 'Save & data':['Spielstand und Daten','Guardado y datos','Opslag en gegevens','Salvataggio e dati','Sauvegarde et données','Сохранение и данные','Kayıt ve veriler','Simpanan & data','Salvamento e dados','存档与数据'],
 'Build details':['Build-Details','Detalles de compilación','Buildgegevens','Dettagli della build','Détails de version','Данные сборки','Derleme ayrıntıları','Rincian build','Detalhes da compilação','构建详情'],
 'Combat safety':['Kampfsicherheit','Seguridad en combate','Gevechtsveiligheid','Sicurezza in combattimento','Sécurité en combat','Безопасность в бою','Savaş güvenliği','Keamanan pertempuran','Segurança no combate','战斗安全'],
 'Activity & travel':['Aktivitäten und Reisen','Actividad y viajes','Activiteit en reizen','Attività e viaggio','Activité et déplacements','Активность и перемещения','Etkinlik ve seyahat','Aktivitas & perjalanan','Atividade e viagem','活动与旅行'],
 'Reminders':['Erinnerungen','Recordatorios','Herinneringen','Promemoria','Rappels','Напоминания','Hatırlatıcılar','Pengingat','Lembretes','提醒'],
 'Available offline time':['Verfügbare Offline-Zeit','Tiempo sin conexión disponible','Beschikbare offlinetijd','Tempo offline disponibile','Temps hors ligne disponible','Доступное время вне сети','Kullanılabilir çevrimdışı süre','Waktu offline tersedia','Tempo offline disponível','可用离线时间'],
 'Language changes apply to the interface, not the chat channel.':['Die Sprache betrifft die Oberfläche, nicht den Chatkanal.','El idioma se aplica a la interfaz, no al canal de chat.','De taal geldt voor de interface, niet voor het chatkanaal.','La lingua si applica all’interfaccia, non al canale chat.','La langue s’applique à l’interface, pas au canal de chat.','Язык интерфейса не меняет канал чата.','Dil arayüzü değiştirir, sohbet kanalını değil.','Perubahan bahasa berlaku untuk antarmuka, bukan kanal chat.','O idioma muda a interface, não o canal de chat.','语言更改仅适用于界面，不会更改聊天频道。'],
 'Master volume':['Gesamtlautstärke','Volumen general','Hoofdvolume','Volume generale','Volume principal','Общая громкость','Ana ses düzeyi','Volume utama','Volume geral','主音量'],
 'Chat display':['Chatanzeige','Visualización del chat','Chatweergave','Visualizzazione chat','Affichage du chat','Отображение чата','Sohbet görünümü','Tampilan chat','Exibição do chat','聊天显示'],
 'Release notes and history':['Versionshinweise und Verlauf','Notas y registro de versiones','Releaseopmerkingen en geschiedenis','Note e cronologia versioni','Notes et historique des versions','Заметки и история версий','Sürüm notları ve geçmişi','Catatan & riwayat rilis','Notas e histórico de versões','更新说明与历史'],
 'Tutorials and guides':['Tutorials und Anleitungen','Tutoriales y guías','Tutorials en gidsen','Tutorial e guide','Tutoriels et guides','Обучение и руководства','Öğreticiler ve rehberler','Tutorial & panduan','Tutoriais e guias','教程与指南'],
 'Visual effects':['Visuelle Effekte','Efectos visuales','Visuele effecten','Effetti visivi','Effets visuels','Визуальные эффекты','Görsel efektler','Efek visual','Efeitos visuais','视觉效果'],
} as const satisfies Record<string,readonly [string,string,string,string,string,string,string,string,string,string]>;
export type SettingsDashboardKey=keyof typeof labels;
export function settingsDashboardText(language:Language,key:SettingsDashboardKey):string{
 const index=SUPPORTED_LANGUAGES.indexOf(language)-1;
 return index<0?key:labels[key][index]??key;
}
