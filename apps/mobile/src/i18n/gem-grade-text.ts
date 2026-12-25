import {GEM_GRADE_LABEL_V2,type GemGradeV2} from '../content/gems-v2';
import {contentText} from './content-text';
import type {Language} from './languages';

/** The grade on its own. The general word "Refined" counts finished work, so the grades have a table of their own. */
const GRADES:Readonly<Record<Exclude<Language,'en'>,Readonly<Record<GemGradeV2,string>>>>={
 de:{1:'Geschliffen',2:'Poliert',3:'Veredelt',4:'Makellos',5:'Strahlend'},
 es:{1:'Tallada',2:'Pulida',3:'Refinada',4:'Impecable',5:'Radiante'},
 nl:{1:'Geslepen',2:'Gepolijst',3:'Verfijnd',4:'Smetteloos',5:'Stralend'},
 it:{1:'Tagliata',2:'Lucidata',3:'Raffinata',4:'Perfetta',5:'Radiosa'},
 fr:{1:'Taillée',2:'Polie',3:'Raffinée',4:'Parfaite',5:'Radieuse'},
 ru:{1:'Огранённый',2:'Полированный',3:'Очищенный',4:'Безупречный',5:'Сияющий'},
 tr:{1:'Kesilmiş',2:'Cilalı',3:'İşlenmiş',4:'Kusursuz',5:'Işıltılı'},
 id:{1:'Potongan',2:'Poles',3:'Murni',4:'Sempurna',5:'Bercahaya'},
 pt:{1:'Lapidada',2:'Polida',3:'Refinada',4:'Impecável',5:'Radiante'},
 zh:{1:'切割',2:'抛光',3:'精炼',4:'无瑕',5:'光耀'},
};
export function gemGradeText(language:Language,grade:GemGradeV2):string{
 return language==='en'?GEM_GRADE_LABEL_V2[grade]:GRADES[language][grade];
}
/** "Cut Might Gem" as one phrase: the languages put grade and family in their own order. */
export function gemTitleText(language:Language,grade:GemGradeV2,familyName:string):string{
 return contentText(language,`${GEM_GRADE_LABEL_V2[grade]} ${familyName} Gem`);
}
