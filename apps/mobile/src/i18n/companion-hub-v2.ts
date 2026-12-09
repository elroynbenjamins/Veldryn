import type {Language} from './languages';

/** Copy for the 2.0 companion hub. English is the key; each row lists
 * de, es, nl, it, fr, ru, tr in that order. Placeholders use {name}. */
const rows={
 'Outstanding expeditions':['Ausstehende Expeditionen','Expediciones pendientes','Openstaande expedities','Spedizioni in sospeso','Expéditions en attente','Незавершённые экспедиции','Bekleyen seferler'],
 'Collect existing expedition rewards here. No new expeditions can be started.':['Hole hier bestehende Expeditionsbelohnungen ab. Neue Expeditionen sind nicht verfügbar.','Recoge aquí las recompensas de expediciones anteriores. No se pueden iniciar nuevas expediciones.','Claim hier bestaande expeditiebeloningen. Nieuwe expedities starten is niet mogelijk.','Riscatta qui le ricompense delle spedizioni esistenti. Non si possono avviare nuove spedizioni.','Récupérez ici les récompenses des expéditions existantes. Aucune nouvelle expédition ne peut être lancée.','Заберите награды за текущие экспедиции здесь. Новые экспедиции недоступны.','Mevcut sefer ödüllerini buradan topla. Yeni sefer başlatılamaz.'],
 'Claim expedition':['Expedition abholen','Reclamar expedición','Expeditie claimen','Riscatta spedizione','Récupérer l’expédition','Забрать награду экспедиции','Sefer ödülünü al'],
 'Ready now':['Jetzt bereit','Listo ahora','Nu klaar','Pronto ora','Prêt maintenant','Готово сейчас','Şimdi hazır'],
 'Collect all':['Alles einsammeln','Recoger todo','Alles ophalen','Raccogli tutto','Tout récupérer','Забрать всё','Tümünü topla'],
 'Collecting…':['Wird eingesammelt …','Recogiendo…','Ophalen…','Raccolta…','Récupération…','Сбор…','Toplanıyor…'],
 'Start timers':['Timer starten','Iniciar temporizadores','Timers starten','Avvia timer','Lancer les minuteurs','Запустить таймеры','Zamanlayıcıları başlat'],
 'Essence Basin':['Essenzbecken','Pila de esencia','Essentiebekken','Vasca di essenza','Bassin d’essence','Чаша эссенции','Öz Havuzu'],
 'Daily XP':['Tägliche EP','EXP diaria','Dagelijkse XP','EXP giornaliera','EXP quotidienne','Ежедневный опыт','Günlük TP'],
 'Bond reward':['Bindungsbelohnung','Recompensa de vínculo','Bandbeloning','Ricompensa legame','Récompense de lien','Награда за связь','Bağ ödülü'],
 'Codex reward':['Kodex-Belohnung','Recompensa del códice','Codexbeloning','Ricompensa del codice','Récompense du codex','Награда кодекса','Kodeks ödülü'],
 'Timer':['Timer','Temporizador','Timer','Timer','Minuteur','Таймер','Zamanlayıcı'],
 'Nothing to collect. Next: {time}':['Nichts einzusammeln. Nächstes: {time}','Nada que recoger. Siguiente: {time}','Niets op te halen. Volgende: {time}','Niente da raccogliere. Prossimo: {time}','Rien à récupérer. Prochain : {time}','Нечего забирать. Далее: {time}','Toplanacak bir şey yok. Sonraki: {time}'],
 'Nothing to collect right now.':['Gerade gibt es nichts einzusammeln.','No hay nada que recoger ahora.','Er is nu niets op te halen.','Al momento non c’è niente da raccogliere.','Rien à récupérer pour le moment.','Сейчас нечего забирать.','Şu an toplanacak bir şey yok.'],
 'Collected':['Eingesammelt','Recogido','Opgehaald','Raccolto','Récupéré','Получено','Toplandı'],
 'Timers started. Come back when they fill.':['Timer gestartet. Komm zurück, wenn sie voll sind.','Temporizadores iniciados. Vuelve cuando se llenen.','Timers gestart. Kom terug als ze vol zijn.','Timer avviati. Torna quando sono pieni.','Minuteurs lancés. Reviens quand ils sont pleins.','Таймеры запущены. Возвращайтесь, когда они заполнятся.','Zamanlayıcılar başladı. Dolduklarında geri gel.'],
 '{name} reached Lv {level}':['{name} hat Stufe {level} erreicht','{name} alcanzó el nivel {level}','{name} bereikte niveau {level}','{name} ha raggiunto il liv. {level}','{name} a atteint le niv. {level}','{name} достигает ур. {level}','{name} Sv {level} oldu'],
 'Dismiss':['Schließen','Cerrar','Sluiten','Chiudi','Fermer','Закрыть','Kapat'],
 'Assisting':['Unterstützt dich','Te ayuda','Assisteert','Ti assiste','T’assiste','Помогает','Yardım ediyor'],
 'No companion assisting':['Kein Begleiter aktiv','Ningún compañero ayuda','Geen metgezel actief','Nessun compagno attivo','Aucun compagnon actif','Нет помощника','Yardımcı yoldaş yok'],
 'Pick one from your companions below.':['Wähle unten einen Begleiter aus.','Elige uno de tus compañeros abajo.','Kies hieronder een metgezel.','Scegline uno tra i compagni qui sotto.','Choisis-en un parmi tes compagnons ci-dessous.','Выберите спутника ниже.','Aşağıdan bir yoldaş seç.'],
 'Train':['Trainieren','Entrenar','Trainen','Allena','Entraîner','Тренировать','Eğit'],
 'All':['Alle','Todos','Alle','Tutti','Tous','Все','Tümü'],
 'Your companions':['Deine Begleiter','Tus compañeros','Je metgezellen','I tuoi compagni','Tes compagnons','Ваши спутники','Yoldaşların'],
 '{owned} of {total}':['{owned} von {total}','{owned} de {total}','{owned} van {total}','{owned} di {total}','{owned} sur {total}','{owned} из {total}','{owned}/{total}'],
 'No companions match this filter.':['Kein Begleiter passt zu diesem Filter.','Ningún compañero coincide con este filtro.','Geen metgezellen voor dit filter.','Nessun compagno corrisponde al filtro.','Aucun compagnon ne correspond à ce filtre.','Нет спутников под этот фильтр.','Bu filtreye uyan yoldaş yok.'],
 'Ready to recruit':['Bereit zur Rekrutierung','Listo para reclutar','Klaar om te rekruteren','Pronto da reclutare','Prêt à recruter','Можно нанять','Katılmaya hazır'],
 'Recruit':['Rekrutieren','Reclutar','Rekruteren','Recluta','Recruter','Нанять','Katıl'],
 '{pct}% found':['{pct} % gefunden','{pct}% encontrado','{pct}% gevonden','{pct}% trovato','{pct} % trouvé','{pct}% найдено','%{pct} bulundu'],
 'Can train':['Kann trainieren','Puede entrenar','Kan trainen','Può allenarsi','Peut s’entraîner','Можно тренировать','Eğitilebilir'],
 'Make assisting':['Als Helfer wählen','Elegir como ayudante','Als helper kiezen','Scegli come aiutante','Choisir comme soutien','Сделать помощником','Yardımcı yap'],
 'Stop assisting':['Nicht mehr helfen lassen','Dejar de ayudar','Stoppen met assisteren','Smetti di assistere','Arrêter l’assistance','Убрать помощника','Yardımı bırak'],
 'Train, Bond and Ascension':['Training, Bindung und Aufstieg','Entrenamiento, vínculo y ascensión','Training, band en hemelvaart','Allenamento, legame e ascensione','Entraînement, lien et ascension','Тренировка, связь и возвышение','Eğitim, bağ ve yükseliş'],
 'Abilities':['Fähigkeiten','Habilidades','Vaardigheden','Abilità','Capacités','Способности','Yetenekler'],
 'Active · {seconds}s':['Aktiv · {seconds} s','Activa · {seconds} s','Actief · {seconds} s','Attiva · {seconds} s','Active · {seconds} s','Активная · {seconds} с','Aktif · {seconds} sn'],
 'Passive':['Passiv','Pasiva','Passief','Passiva','Passive','Пассивная','Pasif'],
 'Bond trait':['Bindungsmerkmal','Rasgo de vínculo','Bandeigenschap','Tratto del legame','Trait de lien','Черта связи','Bağ özelliği'],
 'Unlocks at Bond {level}':['Ab Bindung {level}','Se desbloquea con vínculo {level}','Vrij bij band {level}','Si sblocca a legame {level}','Débloqué au lien {level}','Откроется на связи {level}','Bağ {level} ile açılır'],
 'Level':['Stufe','Nivel','Niveau','Livello','Niveau','Уровень','Seviye'],
 'Power':['Stärke','Poder','Kracht','Potenza','Puissance','Сила','Güç'],
 'Bond':['Bindung','Vínculo','Band','Legame','Lien','Связь','Bağ'],
 'Tier':['Rang','Rango','Rang','Grado','Rang','Ранг','Kademe'],
 'How to recruit':['So rekrutierst du','Cómo reclutar','Zo rekruteer je','Come reclutare','Comment recruter','Как нанять','Nasıl katılır'],
 'Codex':['Kodex','Códice','Codex','Codice','Codex','Кодекс','Kodeks'],
 'Sanctuary':['Heiligtum','Santuario','Heiligdom','Santuario','Sanctuaire','Святилище','Sığınak'],
 'Expeditions now live in Exploration':['Expeditionen findest du jetzt unter Erkundung','Las expediciones ahora están en Exploración','Expedities staan nu bij Verkenning','Le spedizioni ora sono in Esplorazione','Les expéditions sont désormais dans Exploration','Экспедиции теперь в разделе «Исследование»','Seferler artık Keşif bölümünde'],
 'Back to companions':['Zurück zu den Begleitern','Volver a compañeros','Terug naar metgezellen','Torna ai compagni','Retour aux compagnons','Назад к спутникам','Yoldaşlara dön'],
 'Ascension complete':['Aufstieg abgeschlossen','Ascensión completada','Hemelvaart voltooid','Ascensione completata','Ascension terminée','Возвышение завершено','Yükseliş tamamlandı'],
 'Tier {tier}':['Rang {tier}','Rango {tier}','Rang {tier}','Grado {tier}','Rang {tier}','Ранг {tier}','Kademe {tier}'],
 'Level cap':['Stufengrenze','Nivel máximo','Niveaugrens','Livello massimo','Niveau max.','Предел уровня','Seviye sınırı'],
 'Continue':['Weiter','Continuar','Verder','Continua','Continuer','Продолжить','Devam'],
 'Open training':['Training öffnen','Abrir entrenamiento','Training openen','Apri allenamento','Ouvrir l’entraînement','Открыть тренировку','Eğitimi aç'],
 'Action failed':['Aktion fehlgeschlagen','La acción falló','Actie mislukt','Azione non riuscita','Action échouée','Действие не выполнено','İşlem başarısız'],
 'Essence':['Essenz','Esencia','Essentie','Essenza','Essence','Эссенция','Öz'],
 'Bondstones':['Bindungssteine','Piedras de vínculo','Bandstenen','Pietre del legame','Pierres de lien','Камни связи','Bağ taşları'],
 'Gold':['Gold','Oro','Goud','Oro','Or','Золото','Altın'],
 'Companion XP':['Begleiter-EP','EXP de compañero','Metgezel-XP','EXP compagno','EXP de compagnon','Опыт спутника','Yoldaş TP'],
} as const;

export type CompanionHubKey=keyof typeof rows;
const order:readonly Exclude<Language,'en'>[]=['de','es','nl','it','fr','ru','tr'];

export function companionHubText(language:Language,key:CompanionHubKey,values:Record<string,string|number>={}){
 const index=language==='en'?-1:order.indexOf(language);
 const template:string=index<0?key:rows[key][index]??key;
 return template.replace(/\{(\w+)\}/g,(match,name:string)=>values[name]===undefined?match:String(values[name]));
}

export const COMPANION_HUB_KEYS=Object.keys(rows) as CompanionHubKey[];
export const COMPANION_HUB_ROWS=rows;
