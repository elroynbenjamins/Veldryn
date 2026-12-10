import {STANDARD_REWORK_REPLACEMENTS} from './profile-standard-replacement-catalogue';
/** Matching profile scenes for the eight standard animated sets.
 *
 * Pure cosmetic: a scene is owned exactly when its set's frame is owned, it grants no
 * collection bonus (scene IDs are not collectible catalog entries) and it never appears
 * in the wardrobe until its artwork is registered in theme/profile-standard-scene-assets.
 * Art brief and prompts: docs/roadmap/standard-set-scene-art-brief.md. */
export type StandardSetScene={setKey:string;setName:string;sceneId:string;sceneName:string;borderId:string};

export const STANDARD_SET_SCENES:readonly StandardSetScene[]=[
 {setKey:'gloamward',setName:'Gloamward',sceneId:'cosmetic:gloamward:scene',sceneName:'Gloamward Reliquary',borderId:'cosmetic:gloamward:arcane-frame'},
 {setKey:'frostbound',setName:'Frostbound Chime',sceneId:'cosmetic:frostbound:scene',sceneName:'Chime of the Frozen Spire',borderId:'cosmetic:frostbound:chime-frame'},
 {setKey:'amberglass',setName:'Amberglass Loop',sceneId:'cosmetic:amberglass:scene',sceneName:'Amberglass Atelier',borderId:'cosmetic:amberglass:loop-frame'},
 {setKey:'briarbound',setName:'Briarbound',sceneId:'cosmetic:briarbound:scene',sceneName:'Briarbound Hollow',borderId:'cosmetic:briarbound:verdant-frame'},
 {setKey:'tideborne',setName:'Tideborne',sceneId:'cosmetic:tideborne:scene',sceneName:'Pearl Tide Grotto',borderId:'cosmetic:tideborne:pearlframe'},
 {setKey:'clockwork',setName:'Clockwork Covenant',sceneId:'cosmetic:clockwork:scene',sceneName:'Covenant Orrery',borderId:'cosmetic:clockwork:mechanism'},
 {setKey:'stormforged',setName:'Stormforged',sceneId:'cosmetic:stormforged:scene',sceneName:'Thunderforge Peak',borderId:'cosmetic:stormforged:thunderframe'},
 {setKey:'crimson-oath',setName:'Crimson Oath',sceneId:'cosmetic:crimson-oath:scene',sceneName:'Oathguard Bastion',borderId:'cosmetic:crimson-oath:oathguard'},
];

const bySceneId=new Map([...STANDARD_SET_SCENES,...STANDARD_REWORK_REPLACEMENTS.filter(row=>row.ready)].map(row=>[row.sceneId,row]));
export function standardSetScene(id:string|null|undefined){return id?bySceneId.get(id)??null:null;}
