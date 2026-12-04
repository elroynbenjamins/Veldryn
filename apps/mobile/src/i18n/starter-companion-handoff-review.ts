import type {Language} from './languages';
const messages:Record<Language,readonly [string,string,string,string,string,string,string]>={
 en:['Equipped','Recruited','Your companion helps automatically in combat.','Your companion is recruited but not equipped.','One companion is enough for Scouting. Keep your combat partner equipped and use the free local guide if you prefer.','View combat','Continue to Exploration'],
 de:['Ausgerüstet','Rekrutiert','Dein Begleiter hilft automatisch im Kampf.','Dein Begleiter ist rekrutiert, aber nicht ausgerüstet.','Ein Begleiter genügt für die Erkundung. Du kannst deinen Kampfgefährten ausgerüstet lassen und den kostenlosen Führer nutzen.','Kampf ansehen','Weiter zur Erkundung'],
 es:['Equipado','Reclutado','Tu compañero ayuda automáticamente en combate.','Tu compañero está reclutado, pero no equipado.','Un compañero basta para explorar. Puedes mantener equipado a tu aliado y usar al guía local gratuito.','Ver combate','Continuar a Exploración'],
 nl:['Uitgerust','Gerekruteerd','Je metgezel helpt automatisch tijdens gevechten.','Je metgezel is gerekruteerd, maar niet uitgerust.','Eén metgezel is genoeg voor verkenning. Je kunt je gevechtsmetgezel uitgerust laten en de gratis lokale gids gebruiken.','Bekijk gevechten','Verder naar Exploration'],
 it:['Equipaggiato','Reclutato','Il tuo compagno ti aiuta automaticamente in battaglia.','Il tuo compagno è reclutato, ma non equipaggiato.','Un compagno basta per esplorare. Puoi tenerlo equipaggiato e usare la guida locale gratuita.','Vedi combattimento','Continua a Esplorazione'],
 fr:['Équipé','Recruté','Votre compagnon vous aide automatiquement au combat.','Votre compagnon est recruté, mais pas équipé.','Un compagnon suffit pour explorer. Vous pouvez le garder équipé et utiliser le guide local gratuit.','Voir le combat','Continuer vers Exploration'],
 ru:['Экипирован','Нанят','Спутник автоматически помогает в бою.','Спутник нанят, но не экипирован.','Для разведки достаточно одного спутника. Можно оставить боевого спутника экипированным и воспользоваться бесплатным проводником.','Открыть бой','Перейти к исследованию'],
 tr:['Kuşanıldı','Alındı','Yoldaşın savaşta otomatik olarak yardım eder.','Yoldaşın alındı ancak kuşanılmadı.','Keşif için bir yoldaş yeterli. Savaş yoldaşını kuşanılı tutup ücretsiz yerel rehberi kullanabilirsin.','Savaşı görüntüle','Keşfe devam et'],
};
export function starterHandoffText(language:Language){
 const [equipped,recruited,combat,notEquipped,guide,hunt,scouting]=messages[language]??messages.en;
 return {equipped,recruited,combat,notEquipped,guide,hunt,scouting};
}
