import type {ImageSourcePropType} from 'react-native';
import type {Wave2CosmeticArt} from './profile-cosmetic-render-art';
// Exact Tideborne V2 and Crimson Oath assets. Art import alone does not release or grant any set.
export const WAVE2_ART:readonly Wave2CosmeticArt[]=[{
 borderId:'cosmetic:tideborne:pearlframe',effectId:'effect_tideborne_tidal_reverie',
 border:require('../../assets/profile-cosmetics-wave2/tideborne/pearlframe.png'),wisp:require('../../assets/profile-cosmetics-wave2/tideborne/seafoam.png'),particle:require('../../assets/profile-cosmetics-wave2/tideborne/bubble.png'),staticEffect:require('../../assets/profile-cosmetics-wave2/tideborne/static-effect.png'),
 motion:'rise',motionProfile:'tideborne',effectPeriodMs:13200,
 glows:[
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[374,12,20,20],periodMs:3200,phaseMs:0,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[735,9,20,20],periodMs:3300,phaseMs:550,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[739,197,20,20],periodMs:3100,phaseMs:1100,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[735,403,20,20],periodMs:3500,phaseMs:1700,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[374,400,20,20],periodMs:3200,phaseMs:2300,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[13,403,20,20],periodMs:3500,phaseMs:2900,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[9,197,20,20],periodMs:3100,phaseMs:3500,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),sourceRect:[13,9,20,20],periodMs:3300,phaseMs:4100,peakOpacity:0.86},
 ],
 tracks:[
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/bubble.png'),points:[[0.08,0.98],[0.12,0.75],[0.09,0.44],[0.17,0.17]],phase:8,width:0.039,maxDp:17,opacity:0.7,rotation:0,cycles:1},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/bubble.png'),points:[[0.86,0.96],[0.92,0.75],[0.85,0.48],[0.92,0.12]],phase:31,width:0.032,maxDp:14,opacity:0.58,rotation:0,cycles:0.9},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/bubble.png'),points:[[0.22,0.86],[0.18,0.62],[0.23,0.36],[0.19,0.12]],phase:54,width:0.025,maxDp:11,opacity:0.48,rotation:0,cycles:1.1},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/seafoam.png'),points:[[0.07,0.84],[0.15,0.77],[0.25,0.8],[0.35,0.72]],phase:76,width:0.035,maxDp:16,opacity:0.55,rotation:15,cycles:0.85},
  {source:require('../../assets/profile-cosmetics-wave2/tideborne/pearl-glint.png'),points:[[0.79,0.68],[0.86,0.47],[0.81,0.27],[0.89,0.15]],phase:95,width:0.023,maxDp:10,opacity:0.5,rotation:0,cycles:1},
 ],
},{
 borderId:'cosmetic:crimson-oath:oathguard',effectId:'effect_crimson_oath_scarlet_reverence',
 border:require('../../assets/profile-cosmetics-wave2/crimson-oath/oathguard.png'),wisp:require('../../assets/profile-cosmetics-wave2/crimson-oath/scarlet-petal.png'),particle:require('../../assets/profile-cosmetics-wave2/crimson-oath/ruby-mote.png'),staticEffect:require('../../assets/profile-cosmetics-wave2/crimson-oath/static-effect.png'),
 motion:'rise',motionProfile:'crimson-oath',effectPeriodMs:13200,
 glows:[
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[374,12,20,20],periodMs:3300,phaseMs:0,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[735,9,20,20],periodMs:2900,phaseMs:620,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[739,197,20,20],periodMs:3400,phaseMs:1190,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[735,403,20,20],periodMs:3100,phaseMs:1740,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[374,400,20,20],periodMs:3300,phaseMs:2380,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[13,403,20,20],periodMs:3100,phaseMs:2960,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[9,197,20,20],periodMs:3400,phaseMs:3560,peakOpacity:0.86},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),sourceRect:[13,9,20,20],periodMs:2900,phaseMs:4240,peakOpacity:0.86},
 ],
 tracks:[
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/scarlet-petal.png'),points:[[0.1,0.12],[0.18,0.33],[0.14,0.58],[0.28,0.91]],phase:5,width:0.037,maxDp:17,opacity:0.68,rotation:145,cycles:0.9},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/scarlet-petal.png'),points:[[0.88,0.03],[0.76,0.26],[0.82,0.51],[0.7,0.89]],phase:29,width:0.033,maxDp:15,opacity:0.6,rotation:-160,cycles:1.05},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/scarlet-petal.png'),points:[[0.4,0.1],[0.3,0.34],[0.41,0.58],[0.36,0.84]],phase:52,width:0.03,maxDp:13,opacity:0.56,rotation:180,cycles:0.8},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/ruby-mote.png'),points:[[0.78,0.82],[0.84,0.64],[0.75,0.42],[0.9,0.23]],phase:76,width:0.026,maxDp:12,opacity:0.52,rotation:-60,cycles:1.1},
  {source:require('../../assets/profile-cosmetics-wave2/crimson-oath/oath-glint.png'),points:[[0.15,0.75],[0.24,0.58],[0.17,0.38],[0.3,0.25]],phase:96,width:0.022,maxDp:10,opacity:0.46,rotation:0,cycles:1.0},
 ],
}];
export const WAVE2_PORTRAIT_ART:Readonly<Record<string,ImageSourcePropType>>={
 'cosmetic:tideborne:portrait-siren':require('../../assets/profile-cosmetics-wave2/tideborne/siren.webp'),
 'cosmetic:tideborne:portrait-corsair':require('../../assets/profile-cosmetics-wave2/tideborne/corsair.webp'),
 'cosmetic:crimson-oath:portrait-justicar':require('../../assets/profile-cosmetics-wave2/crimson-oath/justicar.webp'),
 'cosmetic:crimson-oath:portrait-knight':require('../../assets/profile-cosmetics-wave2/crimson-oath/knight.webp'),
};
