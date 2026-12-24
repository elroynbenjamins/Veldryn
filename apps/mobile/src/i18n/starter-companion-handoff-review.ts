import {withIndonesian} from './indonesian';
import type {Language} from './languages';
const messages:Record<Language,readonly [string,string,string,string,string,string,string]>=withIndonesian({
 en:['Equipped','Recruited','Your companion helps automatically in combat.','Your companion is recruited but not equipped.','Your companion is ready to explore while your character trains. If equipped, stop combat assistance before dispatch.','View combat','Continue to Exploration'],
 de:['Ausgerüstet','Rekrutiert','Dein Begleiter hilft automatisch im Kampf.','Dein Begleiter ist rekrutiert, aber nicht ausgerüstet.','Dein Begleiter kann erkunden, während dein Charakter trainiert. Beende bei Bedarf die Kampfhilfe vor dem Entsenden.','Kampf ansehen','Weiter zur Erkundung'],
 es:['Equipado','Reclutado','Tu compañero ayuda automáticamente en combate.','Tu compañero está reclutado, pero no equipado.','Tu compañero puede explorar mientras tu personaje entrena. Si está equipado, deja de usar su ayuda en combate antes de enviarlo.','Ver combate','Continuar a Exploración'],
 nl:['Uitgerust','Gerekruteerd','Je metgezel helpt automatisch tijdens gevechten.','Je metgezel is gerekruteerd, maar niet uitgerust.','Je metgezel kan verkennen terwijl je personage traint. Stop indien nodig met assisteren voordat je hem op pad stuurt.','Bekijk gevechten','Verder naar Exploration'],
 it:['Equipaggiato','Reclutato','Il tuo compagno ti aiuta automaticamente in battaglia.','Il tuo compagno è reclutato, ma non equipaggiato.','Il compagno può esplorare mentre il personaggio si allena. Se equipaggiato, interrompi l’assistenza prima di inviarlo.','Vedi combattimento','Continua a Esplorazione'],
 fr:['Équipé','Recruté','Votre compagnon vous aide automatiquement au combat.','Votre compagnon est recruté, mais pas équipé.','Votre compagnon peut explorer pendant que votre personnage s’entraîne. S’il est équipé, arrêtez son assistance avant de l’envoyer.','Voir le combat','Continuer vers Exploration'],
 ru:['Экипирован','Нанят','Спутник автоматически помогает в бою.','Спутник нанят, но не экипирован.','Спутник может исследовать мир, пока персонаж тренируется. Если он экипирован, отключите помощь в бою перед отправкой.','Открыть бой','Перейти к исследованию'],
 tr:['Kuşanıldı','Alındı','Yoldaşın savaşta otomatik olarak yardım eder.','Yoldaşın alındı ancak kuşanılmadı.','Karakterin antrenman yaparken yoldaşın keşfe çıkabilir. Kuşanılıysa göndermeden önce savaş desteğini bırak.','Savaşı görüntüle','Keşfe devam et'],pt:['Equipado','Recrutado','Seu companheiro ajuda automaticamente no combate.','Seu companheiro foi recrutado, mas não está equipado.','Seu companheiro pode explorar enquanto seu personagem treina. Se equipado, desative o apoio em combate antes de enviar.','Ver combate','Continuar para Exploração'],
});
export function starterHandoffText(language:Language){
 const [equipped,recruited,combat,notEquipped,guide,hunt,scouting]=messages[language]??messages.en;
 return {equipped,recruited,combat,notEquipped,guide,hunt,scouting};
}
