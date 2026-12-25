import {JOURNAL_TITLES_V42} from '../core/adventurers-journal-v42';
import {LIVE_EVENT_CATALOG} from '../content/live-events';
import {CLASSES} from '../content/classes';
import {PROFILE_TITLES} from '../core/profile-unlocks';
import {ULTRA_LUXE_TITLES} from '../core/ultra-luxe-titles';
import {contentText} from './content-text';
import type {Language} from './languages';

let authored:Set<string>|undefined;
function authoredTitles():Set<string>{
 return authored??=new Set([...PROFILE_TITLES,...JOURNAL_TITLES_V42,...ULTRA_LUXE_TITLES,
  ...LIVE_EVENT_CATALOG.flatMap(event=>[...event.shop,...CLASSES.flatMap(row=>event.milestones(row.id))].map(row=>row.reward).filter(reward=>reward.kind==='title'))].map(row=>row.name));
}
/** A title as others see it. Titles of the game are translated; what a player typed as their own title stays exactly as typed.
 * For display only: the saved title, and every comparison with it, keeps the English name. */
export function profileTitleText(language:Language,title:string):string{
 return language!=='en'&&authoredTitles().has(title)?contentText(language,title):title;
}
