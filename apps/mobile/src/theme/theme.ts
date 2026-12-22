import {Platform} from 'react-native';

// Use native UI fonts so compact headings stay crisp alongside body text.
export const displayFont=Platform.select({ios:'System',android:'sans-serif',default:'system-ui'});
export const spacing={xs:4,sm:8,md:12,lg:16,xl:24};
export const radii={sm:6,md:10,lg:14};
export const typography={caption:{fontSize:12,lineHeight:16},body:{fontSize:14,lineHeight:20},bodyStrong:{fontSize:14,lineHeight:21,fontWeight:'600' as const},title:{fontFamily:displayFont,fontSize:19,lineHeight:25,fontWeight:'700' as const},hero:{fontFamily:displayFont,fontSize:26,lineHeight:33,fontWeight:'700' as const}};
export const touchTargetMin=44;
export const touchTargetPreferred=48;

export type UiThemeId='obsidian'|'onyx'|'ember'|'ivory';
/** Picker order: Navy, Black, Red, Light. */
export const UI_THEME_IDS:readonly UiThemeId[]=['obsidian','onyx','ember','ivory'];
export type ThemeColors={id:UiThemeId;name:string;dark:boolean;bg:string;panel:string;panel2:string;panelRaised:string;stage:string;line:string;lineStrong:string;text:string;muted:string;disabled:string;accent:string;accentSoft:string;accentSurface:string;selection:string;selectionLine:string;good:string;bad:string;warning:string;info:string;special:string;goodSurface:string;badSurface:string;warningSurface:string;infoSurface:string;specialSurface:string;notification:string;notificationText:string;navBg:string;inputBg:string;overlay:string;primaryButton:string;primaryButtonBorder:string;primaryButtonText:string;secondaryButton:string;secondaryButtonBorder:string;secondaryButtonText:string;dangerButton:string;dangerButtonBorder:string;dangerButtonText:string;};
export const UI_THEMES:Record<UiThemeId,ThemeColors>={
// Deep navy canvas with cool hairlines; the long-standing default.
obsidian:{id:'obsidian',name:'Navy',dark:true,bg:'#0B111C',panel:'#121D2C',panel2:'#172536',panelRaised:'#1E2D40',stage:'#0E1825',line:'#29394D',lineStrong:'#41546C',text:'#EEF2F7',muted:'#AAB9C9',disabled:'#78889B',accent:'#D5B575',accentSoft:'#E1C58B',accentSurface:'#29271F',selection:'#1B3636',selectionLine:'#79BFA6',good:'#9BD5B8',bad:'#E78E98',warning:'#E4BE80',info:'#A1D4EA',special:'#C3A8E8',goodSurface:'#17352F',badSurface:'#35222D',warningSurface:'#332C20',infoSurface:'#192E40',specialSurface:'#292139',notification:'#C13F53',notificationText:'#FFFFFF',navBg:'#101B29',inputBg:'#0B1420',overlay:'rgba(0,0,0,.84)',primaryButton:'#24483E',primaryButtonBorder:'#79BFA6',primaryButtonText:'#E3F8EF',secondaryButton:'#1A2939',secondaryButtonBorder:'#41546C',secondaryButtonText:'#EEF2F7',dangerButton:'#27191D',dangerButtonBorder:'#E58C96',dangerButtonText:'#F6AAB2'},
// True neutral black: no blue cast, so gold, green and amber accents carry the colour.
onyx:{id:'onyx',name:'Black',dark:true,bg:'#0A0A0B',panel:'#161617',panel2:'#1C1C1E',panelRaised:'#242426',stage:'#101011',line:'#2E2E31',lineStrong:'#48484D',text:'#F0F0F2',muted:'#B3B3B8',disabled:'#808086',accent:'#D5B575',accentSoft:'#E1C58B',accentSurface:'#29271F',selection:'#1B302C',selectionLine:'#79BFA6',good:'#9BD5B8',bad:'#E78E98',warning:'#E4BE80',info:'#A1D4EA',special:'#C3A8E8',goodSurface:'#17302A',badSurface:'#332124',warningSurface:'#332C20',infoSurface:'#1A2A33',specialSurface:'#2A2236',notification:'#C13F53',notificationText:'#FFFFFF',navBg:'#101011',inputBg:'#0D0D0E',overlay:'rgba(0,0,0,.86)',primaryButton:'#24483E',primaryButtonBorder:'#79BFA6',primaryButtonText:'#E3F8EF',secondaryButton:'#1F1F21',secondaryButtonBorder:'#48484D',secondaryButtonText:'#F0F0F2',dangerButton:'#27191D',dangerButtonBorder:'#E58C96',dangerButtonText:'#F6AAB2'},
ember:{id:'ember',name:'Red',dark:true,bg:'#100909',panel:'#211313',panel2:'#2C1A1A',panelRaised:'#382020',stage:'#1A0E0F',line:'#553232',lineStrong:'#75443C',text:'#FFF3EE',muted:'#C9AAA2',disabled:'#896F6B',accent:'#FF9A72',accentSoft:'#FFC0A4',accentSurface:'#4B251D',selection:'#3D211C',selectionLine:'#FFB08F',good:'#9DE3A8',bad:'#F18B95',warning:'#EAC477',info:'#9EC5D9',special:'#D0A9E8',goodSurface:'#172B1D',badSurface:'#351D22',warningSurface:'#32291C',infoSurface:'#192B33',specialSurface:'#2C2237',notification:'#C13F53',notificationText:'#FFFFFF',navBg:'#160B0C',inputBg:'#0C0707',overlay:'rgba(0,0,0,.8)',primaryButton:'#54291F',primaryButtonBorder:'#FFB08F',primaryButtonText:'#FFE2D2',secondaryButton:'#211313',secondaryButtonBorder:'#75443C',secondaryButtonText:'#FFF3EE',dangerButton:'#2A181B',dangerButtonBorder:'#F18B95',dangerButtonText:'#F6AAB2'},
ivory:{id:'ivory',name:'Light',dark:false,bg:'#F2F7F4',panel:'#FFFFFF',panel2:'#E5F0EB',panelRaised:'#FBFDFC',stage:'#DCECE4',line:'#B7C9BF',lineStrong:'#6F9C8B',text:'#172722',muted:'#5C7168',disabled:'#8A9C94',accent:'#287967',accentSoft:'#2F7A68',accentSurface:'#D8EEE7',selection:'#D7ECE5',selectionLine:'#287967',good:'#28734D',bad:'#B4232B',warning:'#966B25',info:'#2F7184',special:'#7250A1',goodSurface:'#E3F3E9',badSurface:'#FDE9EA',warningSurface:'#F8EFD9',infoSurface:'#E4F1F4',specialSurface:'#EFE6F7',notification:'#B4232B',notificationText:'#FFFFFF',navBg:'#FFFFFF',inputBg:'#FFFFFF',overlay:'rgba(23,39,34,.32)',primaryButton:'#287967',primaryButtonBorder:'#1F6253',primaryButtonText:'#FFFFFF',secondaryButton:'#FFFFFF',secondaryButtonBorder:'#8EA99D',secondaryButtonText:'#172722',dangerButton:'#FFF0F0',dangerButtonBorder:'#B4232B',dangerButtonText:'#8D151B'}};
const luminance=(hex:string)=>{const [r,g,b]=[1,3,5].map(i=>{const v=parseInt(hex.slice(i,i+2),16)/255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4;});return .2126*r+.7152*g+.0722*b;};
const readableCache=new Map<string,string>();
/** Player and guild colours are authored for dark panels. On a light theme, keep
 * the hue but darken it until it reads as text (4.5:1 on the light panels). */
export function readableAccent(C:Pick<ThemeColors,'dark'|'panel2'>,color:string):string{
 if(C.dark||!/^#[0-9a-f]{6}$/i.test(color))return color;
 const key=C.panel2+color,cached=readableCache.get(key);if(cached)return cached;
 const surface=luminance(C.panel2);let result=color;
 for(let factor=1;factor>0&&(surface+.05)/(luminance(result)+.05)<4.5;factor-=.04)result='#'+[1,3,5].map(i=>Math.round(parseInt(color.slice(i,i+2),16)*factor).toString(16).padStart(2,'0')).join('');
 readableCache.set(key,result);return result;
}
export const DEFAULT_UI_THEME:UiThemeId='onyx';
export function resolveTheme(id?:UiThemeId){return UI_THEMES[id??DEFAULT_UI_THEME]??UI_THEMES.obsidian;}
export function equipmentTheme(C:ThemeColors){return {background:C.bg,stage:C.stage,panel:C.panel,panelRaised:C.panelRaised,line:C.lineStrong,lineStrong:C.lineStrong,gold:C.accent,goldSoft:C.accentSoft,selected:C.selection,selectedLine:C.selectionLine};}
export const C={bg:UI_THEMES.onyx.bg,panel:UI_THEMES.onyx.panel,panel2:UI_THEMES.onyx.panel2,line:UI_THEMES.onyx.line,text:UI_THEMES.onyx.text,muted:UI_THEMES.onyx.muted,disabled:UI_THEMES.onyx.disabled,accent:UI_THEMES.onyx.accent,good:UI_THEMES.onyx.good,bad:UI_THEMES.onyx.bad,warning:UI_THEMES.onyx.warning,info:UI_THEMES.onyx.info};
export const equipmentColors=equipmentTheme(UI_THEMES.onyx);
