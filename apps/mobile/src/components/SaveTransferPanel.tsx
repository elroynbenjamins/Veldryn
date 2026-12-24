import {gameErrorText} from '../i18n/game-error-text';
import {accountText,accountError} from '../i18n/account';
import type {Language} from '../i18n/languages';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {GameTextInput as TextInput} from './GameTextInput';
import {useMemo,useState} from 'react';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {GameModalHeader,GameModalSurface} from './GameModalSurface';
import {Panel} from './Panel';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

export function SaveTransferPanel({language:languageOverride,onExport,onImport,reduceMotion=false}:{language?:Language;onExport:()=>Promise<void>;onImport:(raw:string)=>Promise<void>;reduceMotion?:boolean}){
 const contextLanguage=useGameLanguage(),language=languageOverride??contextLanguage;
 const a=(text:string,params?:Record<string,string|number>)=>accountText(language,text,params);

  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
  const [visible,setVisible]=useState(false),[raw,setRaw]=useState(''),[busy,setBusy]=useState(false),[exportBusy,setExportBusy]=useState(false),[error,setError]=useState('');
  const exportSave=async()=>{if(exportBusy)return;setExportBusy(true);try{setError('');await onExport()}catch(value){setError(gameErrorText(language,value,'The save could not be exported.'))}finally{setExportBusy(false)}};
  const importSave=async()=>{if(busy)return;setBusy(true);setError('');try{await onImport(raw);setRaw('');setVisible(false)}catch(value){setError(gameErrorText(language,value,"The save could not be imported."))}finally{setBusy(false)}};
  const close=()=>{if(!busy)setVisible(false)};
  return <Panel flat>
    <Text style={s.title}>{a("Save backup")}</Text>
    <Text style={s.body}>{a("Export a versioned JSON backup through your phone's share sheet, or paste one back into VELDRYN.")}</Text>
    {!visible&&!!error?<Text accessibilityRole="alert" style={s.error}>{accountError(language,error,'The save could not be exported.')}</Text>:null}<View style={s.actions}><View style={s.flex}><GameButton title={a("Export save")} tone="secondary" loading={exportBusy} disabled={busy} onPress={()=>exportSave()}/></View><View style={s.flex}><GameButton title={a("Import save…")} tone="secondary" disabled={busy||exportBusy} onPress={()=>{setError('');setVisible(true)}}/></View></View>
    <GameModalSurface visible={visible} presentation="dialog" reduceMotion={reduceMotion} onClose={close} backdropLabel={a("Cancel save import")}>
      <GameModalHeader eyebrow={a("SAVE BACKUP")} title={a("Import save backup")} onClose={close} closeDisabled={busy}/>
      <Text style={s.body}>{a("Paste the complete JSON backup. It is validated and migrated before replacing the current local save.")}</Text>
      <ScrollView keyboardShouldPersistTaps="handled" style={s.scroll} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><TextInput accessibilityLabel={a("VELDRYN save backup JSON")} value={raw} onChangeText={setRaw} multiline autoCapitalize="none" autoCorrect={false} placeholder={a("Paste backup JSON here")} style={s.input}/></ScrollView>
      {!!error&&<Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.error}>{accountError(language,error,'The save could not be imported.')}</Text>}
      <View style={s.actions}><View style={s.flex}><GameButton title={a("Cancel")} tone="secondary" disabled={busy} onPress={close}/></View><View style={s.flex}><GameButton title={a("Validate & import")} loading={busy} disabled={!raw.trim()} onPress={()=>importSave()}/></View></View>
    </GameModalSurface>
  </Panel>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({title:{...typography.title,color:C.text},body:{...typography.body,color:C.muted},scroll:{maxHeight:360},input:{minHeight:190,textAlignVertical:'top',padding:spacing.md},error:{...typography.bodyStrong,color:C.bad,padding:spacing.sm,borderWidth:1,borderColor:C.bad,borderRadius:8,backgroundColor:C.badSurface},actions:{flexDirection:'row',gap:spacing.sm},flex:{flex:1,minWidth:0}});}
