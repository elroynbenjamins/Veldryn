import {Component,type ReactNode} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textB} from '../i18n/screen-copy-b';

type Props={children:ReactNode;onRetry?:()=>void;onHome?:()=>void;inline?:boolean};
type State={error:Error|null};

export class GuildErrorBoundary extends Component<Props,State> {
 state:State={error:null};
 static getDerivedStateFromError(error:Error):State {return {error};}
 reset=()=>{this.setState({error:null});this.props.onRetry?.();};
 render(){
  if(!this.state.error)return this.props.children;
  return <GuildCrashFallback message={this.state.error.message} stack={this.state.error.stack} onRetry={this.reset} onHome={this.props.onHome} inline={this.props.inline}/>;
 }
}

function GuildCrashFallback({message,stack,onRetry,onHome,inline}:{message:string;stack?:string;onRetry:()=>void;onHome?:()=>void;inline?:boolean}){
 const language=useGameLanguage();
 const content=<>

  <Text accessibilityRole="alert" style={s.title}>{textB(language,inline?'Guild section could not load':'Guild could not load')}</Text>
  <Text style={s.body}>{textB(language,'This part of the Guild could not open. Try again or return to another section.')}</Text>
  {__DEV__?<View style={s.errorBox}><Text style={s.errorText} selectable>{message}</Text>{stack?<Text style={s.stackText} selectable numberOfLines={12}>{stack}</Text>:null}</View>:null}
  <Pressable accessibilityRole="button" onPress={onRetry} style={({pressed})=>[s.retry,pressed&&{opacity:.6}]}>
   <Text style={s.retryText}>{textB(language,'Retry')}</Text>
  </Pressable>
  {onHome?<Pressable accessibilityRole="button" onPress={onHome} style={s.retry}><Text style={s.retryText}>{textB(language,'Guild Home')}</Text></Pressable>:null}
 </>;
 return inline?<View style={s.root}>{content}</View>:<ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{content}</ScrollView>;
}

const s=StyleSheet.create({
 root:{padding:20,gap:16},
 title:{fontSize:20,fontWeight:'900',color:'#e55'},
 body:{fontSize:13,lineHeight:19,color:'#aaa'},
 errorBox:{padding:12,borderRadius:10,backgroundColor:'#1a1a1a',borderWidth:1,borderColor:'#333'},
 errorText:{fontSize:12,color:'#f99',fontWeight:'700'},
 stackText:{fontSize:9,color:'#777',marginTop:8},
 retry:{alignSelf:'flex-start',paddingHorizontal:20,paddingVertical:10,borderRadius:8,backgroundColor:'#333'},
 retryText:{fontSize:14,fontWeight:'800',color:'#fff'},
});
