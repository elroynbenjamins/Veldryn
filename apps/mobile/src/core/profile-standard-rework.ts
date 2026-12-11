import {STANDARD_SET_SCENES} from './profile-standard-scenes';

/** Approved target lineup for the standard animated rework.
 * Target lineup for normal account-owned cosmetics. Existing legacy IDs stay valid;
 * this does not authorize public checkout or grants.
 */
export const STANDARD_REWORK_RETAINED_KEYS=['frostbound','tideborne','briarbound','amberglass','crimson-oath'] as const;
export const STANDARD_REWORK_LEGACY_KEYS=['gloamward','clockwork','stormforged'] as const;

export {STANDARD_REWORK_REPLACEMENTS} from './profile-standard-replacement-catalogue';
import {STANDARD_REWORK_REPLACEMENTS} from './profile-standard-replacement-catalogue';

const retained=STANDARD_REWORK_RETAINED_KEYS.map(setKey=>{
 const scene=STANDARD_SET_SCENES.find(row=>row.setKey===setKey);
 if(!scene)throw new Error('standard_rework_missing_retained_scene:'+setKey);
 return {...scene,backgroundFile:'bg_'+setKey.replace(/-/g,'_')+'.webp',status:'retained' as const};
});
/** Exactly eight target scenes, independent of the legacy ownership catalogue. */
export const STANDARD_REWORK_TARGET_SETS=[
 ...retained,
 ...STANDARD_REWORK_REPLACEMENTS.map(row=>({...row,status:'private-candidate' as const})),
] as const;
