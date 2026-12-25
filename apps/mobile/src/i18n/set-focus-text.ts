import {displaySetFocus} from '../core/stat-display';
import type {Language} from './languages';
import {profileSourceText} from './profile';

/** What a gear set is built for, e.g. "DAMAGE + SPEED". The catalog holds the text of the set, not the English display form. */
export function setFocusText(language:Language,buildFocus:string):string{
 return language==='en'?displaySetFocus(buildFocus):profileSourceText(language,buildFocus);
}
