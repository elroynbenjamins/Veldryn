import type {Language} from './languages';
import {contentText} from './content-text';

type Row=readonly [string,string,string,string,string,string,string,string,string,string,string];
const ORDER:readonly Language[]=['en','de','es','nl','it','fr','ru','tr','id','pt','zh'];
const COPY={
 title:['Stat Tree Limits','Wertebaum-Grenzen','Límites del árbol de atributos','Statboomlimieten','Limiti dell’albero statistiche','Limites de l’arbre de stats','Пределы дерева характеристик','Stat Ağacı Sınırları','Batas Pohon Stat','Limites da árvore de atributos','属性树上限'],
 note:['Tree bonuses only. Final combat stats may have separate limits.','Nur Wertebaum-Boni. Endgültige Kampfwerte können eigene Grenzen haben.','Solo bonos del árbol. Los atributos finales de combate pueden tener otros límites.','Alleen statboombonussen. Uiteindelijke gevechtsstats kunnen andere limieten hebben.','Solo bonus dell’albero. Le statistiche finali di combattimento possono avere altri limiti.','Bonus de l’arbre uniquement. Les stats finales de combat peuvent avoir d’autres limites.','Только бонусы дерева. Итоговые боевые характеристики могут иметь отдельные пределы.','Yalnızca stat ağacı bonusları. Nihai savaş değerlerinin ayrı sınırları olabilir.','Hanya bonus pohon stat. Stat tempur akhir bisa memiliki batas terpisah.','Apenas bônus da árvore. Atributos finais de combate podem ter outros limites.','仅限属性树加成。最终战斗属性可能有独立上限。'],
 preview:['Preview only · not saved','Nur Vorschau · nicht gespeichert','Solo vista previa · sin guardar','Alleen voorbeeld · niet opgeslagen','Solo anteprima · non salvata','Aperçu uniquement · non enregistré','Только предпросмотр · не сохранено','Yalnızca önizleme · kaydedilmedi','Hanya pratinjau · belum disimpan','Apenas prévia · não salva','仅预览 · 未保存'],
 unavailable:['Limits cannot be confirmed for this tree.','Die Grenzen dieses Wertebaums können nicht bestätigt werden.','No se pueden confirmar los límites de este árbol.','De limieten van deze statboom kunnen niet worden bevestigd.','Impossibile confermare i limiti di questo albero.','Les limites de cet arbre ne peuvent pas être confirmées.','Не удалось подтвердить пределы этого дерева.','Bu ağacın sınırları doğrulanamıyor.','Batas pohon ini tidak dapat dikonfirmasi.','Não foi possível confirmar os limites desta árvore.','无法确认此属性树的上限。'],
 max:['MAX','MAX','MÁX','MAX','MAX','MAX','МАКС','MAKS','MAKS','MÁX','已达上限'],
 current:['Current','Aktuell','Actual','Huidig','Attuale','Actuel','Текущее','Mevcut','Saat ini','Atual','当前'],
 limit:['Limit','Grenze','Límite','Limiet','Limite','Limite','Предел','Sınır','Batas','Limite','上限'],
} satisfies Record<string,Row>;
type CopyKey=keyof typeof COPY;
export function statTreeLimitText(language:Language,key:CopyKey){return COPY[key][ORDER.indexOf(language)]??COPY[key][0];}

const SPECIAL:Readonly<Record<string,Row>>={
 defenseFlat:['Armor · flat','Rüstung · fest','Armadura · fija','Pantser · vast','Armatura · fissa','Armure · fixe','Броня · фикс.','Zırh · sabit','Zirah · tetap','Armadura · fixa','护甲 · 固定值'],
 defenseBps:['Armor · %','Rüstung · %','Armadura · %','Pantser · %','Armatura · %','Armure · %','Броня · %','Zırh · %','Zirah · %','Armadura · %','护甲 · %'],
 maxHpFlat:['Max HP · flat','Max. LP · fest','PV máx. · fijos','Max. HP · vast','PS max · fissi','PV max · fixes','Макс. здоровье · фикс.','Azami Can · sabit','HP Maks · tetap','HP máx. · fixo','最大HP · 固定值'],
 maxHpBps:['Max HP · %','Max. LP · %','PV máx. · %','Max. HP · %','PS max · %','PV max · %','Макс. здоровье · %','Azami Can · %','HP Maks · %','HP máx. · %','最大HP · %'],
 healingPowerFlat:['Ability Power · flat','Fähigkeitskraft · fest','Poder de habilidad · fijo','Vaardigheidskracht · vast','Potere delle abilità · fisso','Puissance des compétences · fixe','Сила умений · фикс.','Yetenek Gücü · sabit','Kekuatan Ability · tetap','Poder de habilidade · fixo','技能强度 · 固定值'],
 healingPowerBps:['Ability Power · healing nodes','Fähigkeitskraft · Heilknoten','Poder de habilidad · nodos de curación','Vaardigheidskracht · genezingsknopen','Potere delle abilità · nodi di cura','Puissance des compétences · nœuds de soin','Сила умений · узлы лечения','Yetenek Gücü · iyileştirme düğümleri','Kekuatan Ability · simpul penyembuhan','Poder de habilidade · nós de cura','技能强度 · 治疗节点'],
 shieldStrengthBps:['Ability Power · shield nodes','Fähigkeitskraft · Schildknoten','Poder de habilidad · nodos de escudo','Vaardigheidskracht · schildknopen','Potere delle abilità · nodi scudo','Puissance des compétences · nœuds de bouclier','Сила умений · узлы щита','Yetenek Gücü · kalkan düğümleri','Kekuatan Ability · simpul perisai','Poder de habilidade · nós de escudo','技能强度 · 护盾节点'],
 accuracyFlat:['Accuracy · converted rating','Trefferchance · umgerechneter Wert','Precisión · índice convertido','Nauwkeurigheid · omgerekende waarde','Precisione · valore convertito','Précision · indice converti','Точность · пересчёт рейтинга','İsabet · dönüştürülmüş değer','Akurasi · nilai terkonversi','Precisão · índice convertido','命中 · 评分换算'],
 iceDamageBps:['Ice Damage','Eisschaden','Daño de hielo','IJsschade','Danni da ghiaccio','Dégâts de glace','Урон льдом','Buz Hasarı','Damage Es','Dano de gelo','冰霜伤害'],
 fireResistanceBps:['Fire Resistance','Feuerwiderstand','Resistencia al fuego','Vuurweerstand','Resistenza al fuoco','Résistance au feu','Сопротивление огню','Ateş Direnci','Ketahanan Api','Resistência ao fogo','火焰抗性'],
 iceResistanceBps:['Ice Resistance','Eiswiderstand','Resistencia al hielo','IJsweerstand','Resistenza al ghiaccio','Résistance à la glace','Сопротивление льду','Buz Direnci','Ketahanan Es','Resistência ao gelo','冰霜抗性'],
 shadowResistanceBps:['Shadow Resistance','Schattenwiderstand','Resistencia a las sombras','Schaduwweerstand','Resistenza all’ombra','Résistance à l’ombre','Сопротивление тьме','Gölge Direnci','Ketahanan Bayangan','Resistência às sombras','暗影抗性'],
 natureResistanceBps:['Nature Resistance','Naturwiderstand','Resistencia a la naturaleza','Natuurweerstand','Resistenza alla natura','Résistance à la nature','Сопротивление природе','Doğa Direnci','Ketahanan Alam','Resistência à natureza','自然抗性'],
};
const STANDARD:Readonly<Record<string,string>>={
 attackFlat:'Attack',accuracyBps:'Accuracy',hasteBps:'Speed',critChanceBps:'Crit Rate',critDamageBps:'Crit Damage',damageReductionBps:'Damage Reduction',retaliationBps:'Damage Retaliation',wardBps:'Elemental Ward',penetrationBps:'Penetration',physicalDamageBps:'Physical Damage',fireDamageBps:'Fire Damage',shadowDamageBps:'Shadow Damage',arcaneDamageBps:'Arcane Damage',natureDamageBps:'Nature Damage',arcaneResistanceBps:'Arcane Resistance',
};
export function statTreeLimitLabel(language:Language,stat:string){
 const row=SPECIAL[stat];
 return row?(row[ORDER.indexOf(language)]??row[0]):contentText(language,STANDARD[stat]??stat);
}
