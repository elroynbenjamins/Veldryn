import type {ImageSourcePropType} from 'react-native';
import type {ProfileMotionProfile} from './profile-cosmetic-runtime-v1';
// First-pass original pixel sprites, 39x39 RGBA (13px grid at 3x).
// No recolored premium art or shared entitlement changes.
const frostCrystal=require('../../assets/profile-cosmetics-particles/frost-crystal.png');
const frostShard=require('../../assets/profile-cosmetics-particles/frost-shard.png');
const frostDust=require('../../assets/profile-cosmetics-particles/frost-dust.png');
const wisp=require('../../assets/profile-cosmetics-particles/arcane-wisp.png');
const spark=require('../../assets/profile-cosmetics-particles/arcane-spark.png');
const ember=require('../../assets/profile-cosmetics-particles/ember-flare.png');
const cinder=require('../../assets/profile-cosmetics-particles/ember-spark.png');
const leaf=require('../../assets/profile-cosmetics-particles/verdant-leaf.png');
const mote=require('../../assets/profile-cosmetics-particles/verdant-mote.png');
const sources:Partial<Record<ProfileMotionProfile,readonly ImageSourcePropType[]>>={
 frostbound:[frostCrystal,frostDust,frostShard,frostDust,frostShard,frostCrystal,frostCrystal],
 gloamward:[wisp,wisp,spark,wisp,spark],
 amberglass:[ember,cinder,ember,cinder,cinder],
 briarbound:[leaf,leaf,leaf,mote,mote],
};
export function standardParticleArtwork(profile:ProfileMotionProfile,index:number):ImageSourcePropType|undefined{
 return sources[profile]?.[index];
}
