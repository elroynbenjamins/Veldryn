import {type PropsWithChildren,type ReactNode,useEffect,useMemo,useState} from 'react';
import {Dimensions,Keyboard,KeyboardAvoidingView,Modal,Platform,Pressable,StyleSheet,Text,View,useWindowDimensions,type StyleProp,type ViewStyle} from 'react-native';
import {SafeAreaProvider,useSafeAreaFrame,useSafeAreaInsets} from 'react-native-safe-area-context';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {sharedText} from '../i18n/shared';
import {useSystemReduceMotion} from './ScreenTransition';
import {resolveModalBottomInset,resolveModalKeyboardOverlap} from './modal-safe-area';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';

type Presentation='sheet'|'dialog'|'fullscreen';
type GameModalSurfaceProps=PropsWithChildren<{visible:boolean;onClose:()=>void;onDismiss?:()=>void;reduceMotion?:boolean;presentation?:Presentation;fillSafeArea?:boolean;surfaceStyle?:StyleProp<ViewStyle>;backdropLabel?:string;dismissOnBackdrop?:boolean}>;

export function GameModalSurface(props:GameModalSurfaceProps){
  const {visible,onClose,reduceMotion=false,presentation='sheet'}=props;
  const rootInsets=useSafeAreaInsets(),systemReduced=useSystemReduceMotion(visible);
  // A React Native Modal owns a separate native window on Android. Measure
  // safe areas inside that window, not against the underlying app screen.
  return <Modal visible={visible} transparent={presentation!=='fullscreen'} statusBarTranslucent navigationBarTranslucent={Platform.OS==='android'} animationType={reduceMotion||systemReduced?'none':'fade'} onRequestClose={onClose} onDismiss={props.onDismiss}>
    <SafeAreaProvider style={{flex:1}}>
      <GameModalWindow {...props} rootBottom={rootInsets.bottom} rootTop={rootInsets.top}/>
    </SafeAreaProvider>
  </Modal>;
}

function GameModalWindow({visible,onClose,presentation='sheet',fillSafeArea=false,children,surfaceStyle,backdropLabel:providedBackdropLabel,dismissOnBackdrop=true,rootBottom,rootTop}:GameModalSurfaceProps&{rootBottom:number;rootTop:number}){
  const language=useGameLanguage(),backdropLabel=providedBackdropLabel??sharedText(language,'Close dialog');
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),insets=useSafeAreaInsets(),frame=useSafeAreaFrame(),{height:windowHeight,width:windowWidth,fontScale}=useWindowDimensions(),sheet=presentation==='sheet',fullscreen=presentation==='fullscreen',fullHeightSheet=sheet&&fillSafeArea;
  const [androidKeyboardTop,setAndroidKeyboardTop]=useState<number|null>(null);
  useEffect(()=>{
    if(Platform.OS!=='android'||!visible){setAndroidKeyboardTop(null);return;}
    setAndroidKeyboardTop(Keyboard.metrics()?.screenY??null);
    const show=Keyboard.addListener('keyboardDidShow',event=>setAndroidKeyboardTop(event.endCoordinates.screenY));
    const hide=Keyboard.addListener('keyboardDidHide',()=>setAndroidKeyboardTop(null));
    return ()=>{show.remove();hide.remove();};
  },[visible]);
  // Some Android transparent modals do not resize with the IME. Reserve its
  // overlap rather than stacking it on top of the system navigation inset.
  const keyboardOverlap=resolveModalKeyboardOverlap({android:Platform.OS==='android',keyboardTop:androidKeyboardTop,frameY:frame.y,frameHeight:frame.height,windowHeight,screenHeight:Dimensions.get('screen').height});
  // For sheets the navigation inset belongs OUTSIDE the surface, so the
  // footer and its last buttons sit entirely above three-button navigation.
  // Dialogs already reserve extra breathing room; fullscreens pad internally.
  const safeBottom=resolveModalBottomInset({android:Platform.OS==='android',modalBottom:insets.bottom,modalTop:insets.top,rootBottom,rootTop,screenHeight:Dimensions.get('screen').height,frameHeight:frame.height});
  const compact=windowWidth<360||fontScale>=1.3;
  const bottomClearance=sheet?Math.max(safeBottom,keyboardOverlap)
    :fullscreen?keyboardOverlap:Math.max(spacing.lg,safeBottom+spacing.sm,keyboardOverlap);
  return <View style={[s.backdrop,fullscreen&&s.fullscreenBackdrop,!sheet&&!fullscreen&&s.center,{paddingTop:fullscreen?0:Math.max(spacing.sm,insets.top),paddingBottom:bottomClearance}]}>
      {dismissOnBackdrop?<Pressable accessible={false} accessibilityLabel={backdropLabel} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" onPress={onClose} style={StyleSheet.absoluteFill}/>:<View pointerEvents="none" style={StyleSheet.absoluteFill}/>}
      <KeyboardAvoidingView behavior={Platform.OS==='ios'?'padding':undefined} keyboardVerticalOffset={insets.top} style={[s.keyboardAvoider,fullscreen?s.keyboardFullscreen:sheet?s.keyboardSheet:s.keyboardDialog]}>
        <View accessibilityViewIsModal onAccessibilityEscape={onClose} style={[s.surface,fullscreen?s.fullscreen:sheet?s.sheet:s.dialog,sheet&&{paddingBottom:spacing.lg},fullscreen&&{paddingTop:Math.max(spacing.sm,insets.top),paddingBottom:Math.max(spacing.sm,safeBottom-keyboardOverlap)},surfaceStyle,compact&&!fullscreen&&s.compactSurface,fullHeightSheet&&s.fullHeightSheet]}>
          {sheet&&!fullHeightSheet?<View style={s.grabber}/>:null}
          {children}
        </View>
      </KeyboardAvoidingView>
    </View>;
}

/** `domain` applies the 2.0 gameplay accent: a heading marker and accent title on the neutral surface. */
export function GameModalHeader({eyebrow,title,onClose,closeDisabled=false,closeHitSlop,leading,trailing,titleColor,domain}:{eyebrow?:string;title:string;titleColor?:string;onClose:()=>void;closeDisabled?:boolean;closeHitSlop?:number;leading?:ReactNode;trailing?:ReactNode;domain?:GameplayDomainV2}){
  const language=useGameLanguage();
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),accent=domain?gameplayAccentV2(C,domain):undefined;
  return <View style={s.header}>
    {leading}
    <View style={[s.headerCopy,accent?[s.headerMarked,{borderLeftColor:accent}]:undefined]}>{eyebrow?<Text style={[s.eyebrow,accent?{color:accent}:undefined]}>{eyebrow}</Text>:null}<Text accessibilityRole="header" style={[s.title,titleColor?{color:titleColor}:accent&&!eyebrow?{color:accent}:undefined]}>{title}</Text></View>
    {trailing}
    <Pressable accessibilityRole="button" accessibilityLabel={sharedText(language,'Close')} accessibilityState={{disabled:closeDisabled}} disabled={closeDisabled} hitSlop={closeHitSlop} onPress={onClose} style={({pressed})=>[s.close,pressed&&!closeDisabled&&s.pressed,closeDisabled&&s.disabled]}>
      <Text style={s.closeText}>×</Text>
    </Pressable>
  </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
  backdrop:{flex:1,justifyContent:'flex-end',backgroundColor:C.overlay},
  center:{justifyContent:'center',alignItems:'center',padding:spacing.lg},
  fullscreenBackdrop:{backgroundColor:C.bg,justifyContent:'flex-start'},
  keyboardAvoider:{width:'100%',flex:1,alignItems:'center'},
  keyboardSheet:{justifyContent:'flex-end'},
  keyboardDialog:{justifyContent:'center'},
  keyboardFullscreen:{justifyContent:'flex-start'},
  surface:{width:'100%',minHeight:0,flexShrink:1,alignSelf:'center',backgroundColor:C.panelRaised,borderWidth:1,borderColor:C.lineStrong},
  sheet:{maxWidth:720,maxHeight:'92%',paddingHorizontal:14,paddingTop:8,borderTopLeftRadius:radii.lg,borderTopRightRadius:radii.lg},
  // Opt-in sheets stretch only within the modal's existing safe-area and keyboard container.
  // The caller's maxWidth remains in force on tablets; no other presentation changes.
  fullHeightSheet:{flex:1,maxHeight:'100%',minHeight:0,borderTopLeftRadius:0,borderTopRightRadius:0},
  dialog:{maxWidth:520,maxHeight:'96%',padding:spacing.lg,borderRadius:radii.lg},
  fullscreen:{flex:1,borderWidth:0,paddingHorizontal:spacing.md,backgroundColor:C.bg},
  grabber:{width:42,height:4,alignSelf:'center',marginBottom:8,borderRadius:99,backgroundColor:C.lineStrong},
  header:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10},
  compactSurface:{paddingHorizontal:spacing.sm},headerCopy:{flex:1,minWidth:0},headerMarked:{borderLeftWidth:3,paddingLeft:spacing.sm},
  eyebrow:{...typography.caption,color:C.accent,fontWeight:'900',letterSpacing:1},
  title:{...typography.title,color:C.text},
  close:{width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:22},
  closeText:{fontSize:28,lineHeight:30,color:C.muted},
  pressed:{backgroundColor:C.panel2},
  disabled:{opacity:.4},
});}
