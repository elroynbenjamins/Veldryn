import {Component,type ErrorInfo,type ReactNode} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {recordRenderCrash} from '../online/crash-reporter';
import {textB} from '../i18n/screen-copy-b';
import {AsyncStorageGameRepository} from '../storage/async-storage-repository';
import type {Language} from '../i18n/languages';

type Props={children:ReactNode};
type State={error:Error|null;language:Language};

/**
 * Last line of defence around the whole app. Without it, an error thrown while any screen
 * renders closes the app. Here the error is recorded for upload and the player gets a way
 * back in: "Try again" mounts the app afresh from saved state.
 */
export class AppErrorBoundary extends Component<Props,State> {
 state:State={error:null,language:'en'};
 static getDerivedStateFromError(error:Error):Pick<State,'error'> {return {error};}
 componentDidCatch(error:Error,info:ErrorInfo){
  recordRenderCrash(error,info.componentStack);
  // This boundary sits outside GameLanguageProvider, so read the saved language directly.
  new AsyncStorageGameRepository().loadLanguage().then(language=>this.setState({language})).catch(()=>{});
 }
 reset=()=>{this.setState({error:null});};
 render(){
  if(!this.state.error)return this.props.children;
  return <View style={s.root}>
   <Text accessibilityRole="alert" style={s.title}>{textB(this.state.language,'Something went wrong')}</Text>
   <Text style={s.body}>{textB(this.state.language,'Veldryn ran into a problem on this screen. Try again, and if this keeps happening, close and reopen the app.')}</Text>
   {__DEV__?<Text style={s.detail} selectable numberOfLines={12}>{this.state.error.message}{'\n'}{this.state.error.stack}</Text>:null}
   <Pressable accessibilityRole="button" onPress={this.reset} style={({pressed})=>[s.retry,pressed&&{opacity:.6}]}>
    <Text style={s.retryText}>{textB(this.state.language,'Try again')}</Text>
   </Pressable>
  </View>;
 }
}

const s=StyleSheet.create({
 root:{flex:1,justifyContent:'center',padding:28,gap:16,backgroundColor:'#0d0d0f'},
 title:{fontSize:22,fontWeight:'900',color:'#fff'},
 body:{fontSize:14,lineHeight:21,color:'#aaa'},
 detail:{fontSize:10,color:'#f99'},
 retry:{alignSelf:'flex-start',paddingHorizontal:22,paddingVertical:12,borderRadius:8,backgroundColor:'#333'},
 retryText:{fontSize:15,fontWeight:'800',color:'#fff'},
});
