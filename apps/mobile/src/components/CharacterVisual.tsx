import type {StyleProp,ViewStyle} from 'react-native';
import type {BodyPresentation,ClassId,GameState} from '../core/types';
import {ProfileIcon} from './ProfileIcon';
import {profileAnimatedCosmeticsEnabled,normalAnimatedOwnedVisible} from '../core/profile-cosmetic-access';
export function FixedCharacterPortrait({classId,compact=false,style}:{classId:ClassId;body?:BodyPresentation;view?:'front'|'back';compact?:boolean;style?:StyleProp<ViewStyle>}){return <ProfileIcon classId={classId} size={compact?64:112} style={style}/>;}
export function CharacterPortraitSelection({classId,profileIconId,compact=false,style,allowNormalPreview=false}:{classId:ClassId;body?:BodyPresentation;profileIconId?:string;view?:'front'|'back';compact?:boolean;style?:StyleProp<ViewStyle>;allowNormalPreview?:boolean}){return <ProfileIcon id={profileIconId} classId={classId} size={compact?64:112} style={style} allowNormalPreview={allowNormalPreview}/>;}
export function CharacterPortrait({state,compact=false,style,allowNormalPreview=false}:{state:GameState;view?:'front'|'back';compact?:boolean;style?:StyleProp<ViewStyle>;allowNormalPreview?:boolean}){if(!state.character)return null;return <ProfileIcon id={normalAnimatedOwnedVisible(state,'icon',state.character.profileIconId??'')?state.character.profileIconId:undefined} classId={state.character.classId} size={compact?64:112} style={style} allowNormalPreview={allowNormalPreview&&profileAnimatedCosmeticsEnabled(state)}/>;}
export const EquipmentCharacterPortrait=CharacterPortrait;
export const CharacterVisual=CharacterPortrait;
