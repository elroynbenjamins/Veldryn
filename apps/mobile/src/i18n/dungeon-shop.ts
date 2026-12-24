import {ITEMS} from '../content/items';
import {SHOP_TEMPLATES} from './content-templates';
import {gapText,templateText} from './gap-fill';
import {localizedItemName} from './starter-item-names';
import {withIndonesian} from './indonesian';
import type {Language} from './languages';
import {accountText} from './account';
import {fillGap,interpolateTranslation} from './translator';

/**
 * Source-checked German presentation for the server-authoritative Expedition Shop.
 * Never localize arbitrary server responses, player names or persisted offer IDs.
 */
export const germanDungeonShopCopy:Readonly<Record<string,string>>={
 'Expedition Marks':'Expeditionsmarken',
 'Permanent account currency':'Dauerhafte Kontowährung',
 'Shop not available yet':'Shop derzeit nicht verfügbar',
 'Refresh':'Aktualisieren',
 '{count} chest ready to open':'{count} Truhe bereit zum Öffnen',
 '{count} chests ready to open':'{count} Truhen bereit zum Öffnen',
 'Your first 3 dungeon clears per region each week earn a chest.':'Deine ersten 3 Dungeon-Abschlüsse pro Region bringen jede Woche je eine Truhe.',
 'Open':'Öffnen',
 'View':'Ansehen',
 'Open {count}':'{count} öffnen',
 'Chest opened':'Truhe geöffnet',
 '{count} chests opened':'{count} Truhen geöffnet',
 'Asterfall Chest':'Sternenfall-Truhe',
 'Sunscar Chest':'Sonnennarbe-Truhe',
 'Frostmarch Chest':'Frostmarsch-Truhe',
 'Grade I Effect Gem Chest':'Effektedelstein-Truhe Grad I',
 'One guaranteed gem. Each family has the same chance.':'Ein garantierter Edelstein. Jede Familie hat die gleiche Chance.',
 'Shop {bought}/3 this week · 1 guaranteed gem':'Shop {bought}/3 diese Woche · 1 garantierter Edelstein',
 'Effect Gem Chests are shop-only and give one Grade I Effect Gem. All 14 families have equal odds.':'Effektedelstein-Truhen sind nur im Shop erhältlich und enthalten einen Effektedelstein Grad I. Alle 14 Familien haben die gleiche Chance.',
 '1 guaranteed Grade I Effect Gem · 14 equally likely families (7.14% each)':'1 garantierter Effektedelstein Grad I · 14 gleich wahrscheinliche Familien (je 7,14 %)',
 'Added to your account':'Deinem Konto hinzugefügt',
 'Done':'Fertig',
 'Each regional chest gives 2 rewards. Earn one from each of your first 3 dungeon clears per region every week, or buy up to 3 per region in the shop. Resets Monday 00:00 UTC.':'Jede regionale Truhe gibt 2 Belohnungen. Verdiene je eine mit deinen ersten 3 Dungeon-Abschlüssen pro Region und Woche oder kaufe bis zu 3 pro Region im Shop. Zurücksetzung montags um 00:00 UTC.',
 'Dungeon clears {earned}/3 · Shop {bought}/3 this week':'Dungeon-Abschlüsse {earned}/3 · Shop {bought}/3 diese Woche',
 'Possible rewards':'Mögliche Belohnungen',
 'Hide rewards':'Belohnungen ausblenden',
 'Companion Essence':'Gefährtenessenz',
 'Bondstones':'Bindungssteine',
 'Your inventory and Bank are full. Free a slot, then open the chest again.':'Dein Inventar und deine Bank sind voll. Schaffe einen Platz und öffne die Truhe erneut.',
 'Opened {opened} of {requested}. Free inventory or Bank space to open the rest.':'{opened} von {requested} geöffnet. Schaffe Platz im Inventar oder in der Bank, um den Rest zu öffnen.',
 'Rewards granted. Reopen your inventory to see them.':'Belohnungen gewährt. Öffne dein Inventar erneut, um sie zu sehen.',
 'Another Dungeon Candy is still active. Wait until it runs out.':'Ein anderes Dungeon-Bonbon ist noch aktiv. Warte, bis es abgelaufen ist.',
 'Weekly limit reached. Resets Monday 00:00 UTC.':'Wochenlimit erreicht. Zurücksetzung montags um 00:00 UTC.',
 'Clear a dungeon in this region first.':'Schließe zuerst einen Dungeon in dieser Region ab.',
 'This offer is not available right now.':'Dieses Angebot ist derzeit nicht verfügbar.',
 'No chest of this region left to open.':'Keine Truhe dieser Region mehr zum Öffnen.',
 'Regional Chests are not available right now.':'Regionale Truhen sind derzeit nicht verfügbar.',
 'Unable to load your chests. Try again.':'Deine Truhen konnten nicht geladen werden. Versuche es erneut.',
 'Unable to open the chest. Try again.':'Die Truhe konnte nicht geöffnet werden. Versuche es erneut.',
 'Weekly supplies reset Monday 00:00 UTC. Permanent collectibles do not rotate.':'Wöchentliche Vorräte werden montags um 00:00 UTC zurückgesetzt. Dauerhafte Sammlerstücke wechseln nicht.',
 'Supplies':'Vorräte',
 'Resources & Materials':'Rohstoffe und Materialien',
 'Companion Materials':'Gefährtenmaterialien',
 'Pets':'Haustiere',
 'Cosmetics':'Kosmetik',
 'material':'Material',
 'Equipment crafting materials · 100 per bundle':'Ausrüstungsmaterialien · 100 pro Bündel',
 'Choose a tier and resource. Purchases go directly to your shared Bank.':'Wähle eine Stufe und einen Rohstoff. Einkäufe landen direkt in deiner gemeinsamen Bank.',
 'Collections':'Sammlerstücke',
 'Owned':'Im Besitz',
 'Unable to refresh the Dungeon Shop. Please retry.':'Dungeon-Shop konnte nicht aktualisiert werden. Bitte versuche es erneut.',
 'Purchase confirmed. Refresh to view your balance and reward.':'Kauf bestätigt. Aktualisiere den Shop, um dein Guthaben und deine Belohnung zu sehen.',
 'Already owned. No Marks spent.':'Bereits im Besitz. Keine Marken ausgegeben.',
 'Purchase confirmed, but refresh failed. Reopen the shop to synchronize your account.':'Kauf bestätigt, aber die Aktualisierung ist fehlgeschlagen. Öffne den Shop erneut, um dein Konto zu synchronisieren.',
 'Unable to confirm purchase. Refresh before retrying.':'Kauf konnte nicht bestätigt werden. Aktualisiere den Shop vor einem erneuten Versuch.',
 'The server has not supplied a verified Dungeon Shop catalogue.':'Der Server hat noch keinen bestätigten Dungeon-Shop-Katalog bereitgestellt.',
 'Dungeon Shop is being prepared. Purchases are unavailable.':'Der Dungeon-Shop wird vorbereitet. Käufe sind derzeit nicht möglich.',
 'Processing purchase':'Kauf wird verarbeitet',
 'Not available yet':'Noch nicht verfügbar',
 'Available':'Verfügbar',
 'Preview only':'Nur Vorschau',
 'Need more Marks':'Mehr Marken benötigt',
 'Region locked':'Region gesperrt',
 'Weekly limit reached':'Wochenlimit erreicht',
 'Coming soon':'Demnächst verfügbar',
 'Owned permanently':'Dauerhaft im Besitz',
 '{count} purchases left this UTC week':'Diese UTC-Woche noch {count} Käufe möglich',
 'Processing…':'Wird verarbeitet …',
 'Confirm purchase · {marks} Marks':'Kauf bestätigen · {marks} Marken',
 'Buy 1 · {marks}':'1 kaufen · {marks}',
 'Buy All ({count}) · {marks}':'Alle kaufen ({count}) · {marks}',
 'Buy {count} · {marks}':'{count} kaufen · {marks}',
 '{count} purchases confirmed. Refresh to view your balance and rewards.':'{count} Käufe bestätigt. Aktualisiere den Shop, um dein Guthaben und deine Belohnungen zu sehen.',
 'Not enough Expedition Marks.':'Nicht genügend Expeditionsmarken.',
 'No offers in this category yet.':'In dieser Kategorie gibt es noch keine Angebote.',
 '{name}, {marks} Expedition Marks, {status}':'{name}, {marks} Expeditionsmarken, {status}',
 'Shop preview only — no purchases are available.':'Nur Shop-Vorschau – Käufe sind nicht möglich.',
 'Not yet released — no Marks can be spent on this offer.':'Noch nicht freigeschaltet – für dieses Angebot können keine Marken ausgegeben werden.',
 'The Expedition Shop is temporarily unavailable.':'Der Expeditionsshop ist vorübergehend nicht verfügbar.',
 'Purchase confirmed. Reopen your inventory to refresh rewards.':'Kauf bestätigt. Öffne dein Inventar erneut, um die Belohnungen zu aktualisieren.',
 '‹ Back to Dungeons':'‹ Zurück zu den Dungeons',
 'Loading Expedition Shop…':'Expeditionsshop wird geladen …',
 'Rare':'Selten',
 'Epic':'Episch',
 'supply':'Vorrat',
 'companion':'Gefährten',
 'icon':'Profilsymbol',
 'border':'Rahmen',
 'background':'Hintergrund',
 'pet':'Haustier',
 'Profile icon · visual only':'Profilsymbol · nur optisch',
 'Regional Chests':'Regionale Truhen',
 'Regional Chest · 2 reward rolls':'Regionale Truhe · 2 Belohnungswürfe',
 'chest':'Truhe',
 'candy':'Bonbon',
 'Dungeon Candy':'Dungeon-Bonbons',
};

/** Translate only the exact English name tied to its immutable catalogue ID. */
export const germanDungeonShopOfferNames:Readonly<Record<string,readonly [string,string]>>={
 dshop_tempering_satchel:['Delver Tempering Satchel','Härtestaubbeutel des Erkunders'],
 dshop_gem_dust_cache:['Gem Dust Cache','Edelsteinstaub-Vorrat'],
 dshop_tempering_core_cache:['Tempering Core Cache','Härtekern-Vorrat'],
 dshop_moss_fiber_100:['Moss Fiber ×100','Moosfaser ×100'],
 dshop_greenwood_log_100:['Greenwood Log ×100','Grünholzstamm ×100'],
 dshop_wolf_pelt_100:['Wolf Pelt ×100','Wolfspelz ×100'],
 dshop_ironwood_log_100:['Ironwood Log ×100','Eisenholzstamm ×100'],
 dshop_dunewood_100:['Dunewood ×100','Dünenholz ×100'],
 dshop_sunscale_100:['Sunscale ×100','Sonnenschuppe ×100'],
 dshop_sunstone_ingot_100:['Sunstone Ingot ×100','Sonnensteinbarren ×100'],
 dshop_companion_essence:['Companion Essence Cache','Gefährtenessenz-Vorrat'],
 dshop_bondstone:['Bondstone','Bindungsstein'],
 dshop_asterfall_icon:['Thornwarden','Dornenwächter'],
 dshop_asterfall_border:['Briarbound Frame','Dornengebundener Rahmen'],
 dshop_asterfall_background:['Rootbound Sanctuary','Wurzelgebundenes Heiligtum'],
 dshop_asterfall_pet:['Oathroot Seedling','Eidwurzel-Spross'],
 dshop_sunscar_icon:['Dune Sovereign','Dünenherrscher'],
 dshop_sunscar_border:['Amberglass Loop','Bernsteinglas-Rahmen'],
 dshop_sunscar_background:['Buried Observatory','Verschüttetes Observatorium'],
 dshop_sunscar_pet:['Vaultscarab','Gewölbeskarabäus'],
 dshop_frostmarch_icon:['Rimebound','Reifgebundener'],
 dshop_frostmarch_border:['Frostbound Chime','Frostgebundenes Glockenspiel'],
 dshop_frostmarch_background:['Shiverlake Reflections','Spiegelungen des Zittersees'],
 dshop_frostmarch_pet:['Choirbell Sprite','Chorglocken-Wicht'],
 dshop_asterfall_chest:['Asterfall Chest','Sternenfall-Truhe'],
 dshop_sunscar_chest:['Sunscar Chest','Sonnennarbe-Truhe'],
 dshop_frostmarch_chest:['Frostmarch Chest','Frostmarsch-Truhe'],
 dshop_effect_gem_chest:['Grade I Effect Gem Chest','Effektedelstein-Truhe Grad I'],
 dshop_candy_combat_xp:['Delver Combat Candy','Erkunder-Kampfbonbon'],
 dshop_candy_skill_xp:['Delver Skill Candy','Erkunder-Fertigkeitsbonbon'],
 dshop_candy_gathering_speed:['Delver Gathering Candy','Erkunder-Sammelbonbon'],
};

/** Friendly text for the purchase rejections the shop RPCs raise; undefined for anything else, which the shared error helper words. */
export function dungeonShopErrorText(language:Language,error:unknown):string|undefined{
 const message=error instanceof Error?error.message:String(error??'');
 const known=message.includes('dungeon_candy_already_active')?'Another Dungeon Candy is still active. Wait until it runs out.'
  :message.includes('dungeon_shop_weekly_limit')?'Weekly limit reached. Resets Monday 00:00 UTC.'
  :message.includes('insufficient_expedition_marks')?'Not enough Expedition Marks.'
  :message.includes('dungeon_shop_region_locked')?'Clear a dungeon in this region first.'
  :/dungeon_shop_(offer_)?unreleased|unknown_dungeon_shop_offer/.test(message)?'This offer is not available right now.'
  :'';
 return known?dungeonShopText(language,known):undefined;
}

function dungeonShopTextBase(language:Language,source:string,params:Record<string,string|number>={}):string{
 if(language==='de'&&Object.prototype.hasOwnProperty.call(germanDungeonShopCopy,source))
  return interpolateTranslation(germanDungeonShopCopy[source],params);
 return accountText(language,source,params);
}

/** Legacy server text for three SKUs whose artwork has become character portraits.
 * Guard every other catalogue row and pass through unknown future server names. */
const LEGACY_DUNGEON_PROFILE_ICON_NAMES:Readonly<Record<string,string>>={
 dshop_asterfall_icon:"Warden's Lantern",
 dshop_sunscar_icon:'Solar Vault Key',
 dshop_frostmarch_icon:'Resonant Bell',
};
export function dungeonShopOfferName(language:Language,id:string,source:string):string{
 const known=germanDungeonShopOfferNames[id];
 const legacy=LEGACY_DUNGEON_PROFILE_ICON_NAMES[id];
 if(known&&legacy&&(source===legacy||source===known[0]))
  return language==='de'?known[1]:gapText(language,known[0])??known[0];
 return language==='de'&&known?.[0]===source?known[1]:gapText(language,source)??source;
}

const materialNames:Readonly<Record<string,string>>={
 'MOSS FIBER':'Moosfaser',
 'GREENWOOD LOG':'Grünholzstamm',
 'WOLF PELT':'Wolfspelz',
 'IRONWOOD LOG':'Eisenholzstamm',
 'DUNEWOOD':'Dünenholz',
 'SUNSCALE':'Sonnenschuppe',
 'SUNSTONE INGOT':'Sonnensteinbarren',
 'TEMPERING DUST':'Härtungsstaub',
 'GEM DUST':'Edelsteinstaub',
 'TEMPERING CORE':'Härtekern',
};
const bonusNames:Readonly<Record<string,Readonly<Record<Language,string>>>>={
 craftingSpeed:withIndonesian({en:'Crafting speed',de:'Herstellungsgeschwindigkeit',es:'Velocidad de fabricación',nl:'Productiesnelheid',it:'Velocità di creazione',fr:'Vitesse de fabrication',ru:'Скорость изготовления',tr:'Üretim hızı',pt:'Velocidade de criação'}),
 skillXp:withIndonesian({en:'Skill XP',de:'Fertigkeits-EP',es:'Experiencia de habilidades',nl:'Vaardigheids-XP',it:'PE abilità',fr:'XP de compétence',ru:'Опыт навыков',tr:'Beceri XP',pt:'XP de habilidade'}),
 dropChance:withIndonesian({en:'Drop chance',de:'Beutechance',es:'Probabilidad de botín',nl:'Dropkans',it:'Probabilità di bottino',fr:'Chances de butin',ru:'Шанс добычи',tr:'Düşürme şansı',pt:'Chance de drop'}),
 gatheringYield:withIndonesian({en:'Gathering yield',de:'Sammelertrag',es:'Rendimiento de recolección',nl:'Verzamelopbrengst',it:'Resa di raccolta',fr:'Rendement de récolte',ru:'Объём сбора',tr:'Toplama verimi',pt:'Rendimento de coleta'}),
 hp:withIndonesian({en:'Health',de:'Lebenspunkte',es:'Salud',nl:'Levenspunten',it:'Salute',fr:'Points de vie',ru:'Здоровье',tr:'Can',pt:'Vida'}),
 healingEffectiveness:withIndonesian({en:'Healing effectiveness',de:'Heilwirkung',es:'Eficacia de curación',nl:'Genezingseffectiviteit',it:'Efficacia delle cure',fr:'Efficacité des soins',ru:'Эффективность лечения',tr:'İyileştirme etkisi',pt:'Eficácia de cura'}),
 fishingSpeed:withIndonesian({en:'Fishing speed',de:'Angelgeschwindigkeit',es:'Velocidad de pesca',nl:'Vissnelheid',it:'Velocità di pesca',fr:'Vitesse de pêche',ru:'Скорость рыбалки',tr:'Balık tutma hızı',pt:'Velocidade de pesca'}),
 defense:withIndonesian({en:'Defense',de:'Verteidigung',es:'Defensa',nl:'Verdediging',it:'Difesa',fr:'Défense',ru:'Защита',tr:'Savunma',pt:'Defesa'}),
  actionSpeed:withIndonesian({en:"Combat & Gathering Speed",de:"Kampf- & Sammelgeschwindigkeit",es:"Velocidad de combate y recolección",nl:"Gevechts- en verzamelsnelheid",it:"Velocità di combattimento e raccolta",fr:"Vitesse de combat et de récolte",ru:"Скорость боя и сбора",tr:"Savaş ve toplama hızı",pt:'Velocidade de combate e coleta'}),
};
const bonusContext:Readonly<Record<Language,Readonly<{equipped:string;owned:string}>>>=withIndonesian({
 en:{equipped:'when equipped',owned:'while owned'},
 de:{equipped:'ausgerüstet',owned:'im Besitz'},
 es:{equipped:'al equipar',owned:'al poseer'},
 nl:{equipped:'uitgerust',owned:'in bezit'},
 it:{equipped:'quando equipaggiato',owned:'quando posseduto'},
 fr:{equipped:'si équipé',owned:'si possédé'},
 ru:{equipped:'при экипировке',owned:'при владении'},
 tr:{equipped:'kuşanıldığında',owned:'sahip olunduğunda'},pt:{equipped:'ao equipar',owned:'ao possuir'},
});
const bonusSummaryPattern=/^\+ ([0-9]+(?:\.[0-9]{1,2})?)% (craftingSpeed|skillXp|dropChance|gatheringYield|hp|healingEffectiveness|fishingSpeed|defense|actionSpeed) equipped; \+([0-9]+(?:\.[0-9]{1,2})?)% owned$/;

const bonusTileLabels:Readonly<Record<Language,Readonly<{equipped:string;owned:string;preview:string}>>>=withIndonesian({
 en:{equipped:'While equipped',owned:'Permanent when owned',preview:'Preview price'},
 de:{equipped:'Beim Ausrüsten',owned:'Dauerhaft im Besitz',preview:'Vorschaupreis'},
 es:{equipped:'Al equipar',owned:'Permanente al poseer',preview:'Precio de vista previa'},
 nl:{equipped:'Bij uitrusten',owned:'Permanent bij bezit',preview:'Voorbeeldprijs'},
 it:{equipped:'Se equipaggiato',owned:'Permanente se posseduto',preview:'Prezzo di anteprima'},
 fr:{equipped:'Si équipé',owned:'Permanent si possédé',preview:'Prix indicatif'},
 ru:{equipped:'При экипировке',owned:'Навсегда при владении',preview:'Предварительная цена'},
 tr:{equipped:'Kuşanıldığında',owned:'Sahipken kalıcı',preview:'Önizleme fiyatı'},pt:{equipped:'Enquanto equipado',owned:'Permanente ao possuir',preview:'Preço de prévia'},
});
export function dungeonShopBonusLabel(language:Language,kind:'equipped'|'owned'|'preview'):string{return bonusTileLabels[language][kind];}

/** Decode only the published server bonus format; never display raw code keys. */
export function dungeonShopOfferBonusDetails(language:Language,source:string):{stat:string;equipped:string;owned:string}|null{
 const match=bonusSummaryPattern.exec(source);
 const stat=match?bonusNames[match[2]]?.[language]:undefined;
 if(!match||!stat)return null;
 const percent=(value:string)=>'+'+(language==='en'||language==='zh'?String(Number(value)):String(Number(value)).replace('.',','))+'%';
 return {stat,equipped:percent(match[1]),owned:percent(match[3])};
}

/** Decode only reviewed catalogue summary formats; raw stat IDs are never UI copy. */
export function dungeonShopOfferSummary(language:Language,source:string):string{
 const bonus=bonusSummaryPattern.exec(source);
 if(bonus){
  const label=bonusNames[bonus[2]]?.[language];
  if(label){
   const percent=(value:string)=>language==='en'?value:value.replace('.',',');
   const context=bonusContext[language];
   if(language==='zh')return label+'+'+bonus[1]+'%（'+context.equipped+'）；+'+bonus[3]+'%（'+context.owned+'）';
   return '+'+percent(bonus[1])+'% '+label+' ('+context.equipped+'); +'+percent(bonus[3])+'% ('+context.owned+')';
  }
 }
 const candy=/^\+(\d+)% (combat xp|skill xp|gathering speed) · (\d+)h$/.exec(source);
 if(candy){
  if(language==='de'){
   const stat=candy[2]==='combat xp'?'Kampf-EP':candy[2]==='skill xp'?'Fertigkeits-EP':'Sammelgeschwindigkeit';
   return '+'+candy[1]+'% '+stat+' · '+candy[3]+' Std.';
  }
  return templateText(language,SHOP_TEMPLATES,source,name=>name)??source;
 }
 if(language==='de'){
  const bundle=/^100 × (MOSS FIBER|GREENWOOD LOG|WOLF PELT|IRONWOOD LOG|DUNEWOOD|SUNSCALE|SUNSTONE INGOT) · Shared Bank$/.exec(source);
  if(bundle)return '100 × '+materialNames[bundle[1]]+' · Gemeinsame Bank';
  const material=/^(\d+) × (TEMPERING DUST|GEM DUST|TEMPERING CORE)$/.exec(source);
  if(material)return material[1]+' × '+materialNames[material[2]];
  const essence=/^(\d+) (Bondstones|Companion Essence)$/.exec(source);
  if(essence)return essence[1]+' '+(essence[2]==='Bondstones'?(essence[1]==='1'?'Bindungsstein':'Bindungssteine'):'Gefährtenessenz');
 }
 else{
  const counted=/^(\d+)( ×)? (.+?)( · Shared Bank)?$/.exec(source);
  if(counted&&language!=='en'){
   const title=counted[3].toLowerCase().replace(/\b\w/g,letter=>letter.toUpperCase()),material=shopMaterialName(language,title);
   if(material!==title)return counted[4]?templateText(language,SHOP_TEMPLATES,counted[1]+' × '+title+' · Shared Bank',()=>material)??source:counted[1]+(counted[2]??'')+' '+material;
  }
 }
 return dungeonShopText(language,source);
}
/** Dust, cores, logs and essences by their item name; the server writes them in capitals. */
function shopMaterialName(language:Language,title:string):string{
 const item=ITEMS.find(row=>row.name.toLowerCase()===title.toLowerCase());
 return item?localizedItemName(language,item.id):dungeonShopText(language,title);
}

/** Unknown server lock reasons stay as sent. */
export function dungeonShopLockReason(language:Language,source:string):string{
 if(language!=='de')return templateText(language,SHOP_TEMPLATES,source,name=>name)??dungeonShopText(language,source);
 const region=/^Clear a (Asterfall|Sunscar|Frostmarch) dungeon first\.$/.exec(source);
 return region?'Schließe zuerst einen Dungeon in '+region[1]+' ab.':dungeonShopText(language,source);
}
export function dungeonShopText(language:Language,source:string,params:Record<string,string|number>={}):string{return fillGap(language,source,dungeonShopTextBase(language,source,params),params);}
