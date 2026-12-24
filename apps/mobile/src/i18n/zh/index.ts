import {ZH_ROWS_1} from './rows-1';
import {ZH_ROWS_2} from './rows-2';
import {ZH_ROWS_3} from './rows-3';
import {ZH_ROWS_4} from './rows-4';
import {ZH_ROWS_5} from './rows-5';
import {ZH_ROWS_6} from './rows-6';

/** Simplified Chinese, keyed by the exact English source text; every key stands in one file only.
 * Machine-drafted; not reviewed by a native speaker. */
export const ZH_ROWS:Readonly<Record<string,string>>={...ZH_ROWS_1,...ZH_ROWS_2,...ZH_ROWS_3,...ZH_ROWS_4,...ZH_ROWS_5,...ZH_ROWS_6};
