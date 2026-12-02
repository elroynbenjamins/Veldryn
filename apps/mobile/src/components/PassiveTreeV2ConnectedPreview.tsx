/** Hidden host for authenticated QA transport; no production route configured. */
import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {PassiveTreeV2Modal,type PassiveTreeUiV2,type PassiveTreeCommandV2} from './PassiveTreeV2Modal';
import type {PassiveTreeRepositoryV2} from '../core/passive-tree-repository-v2';
import {useGameTheme} from '../theme/ThemeContext';
export function PassiveTreeV2ConnectedPreview({repository,onClose}:{repository:PassiveTreeRepositoryV2;onClose:()=>void}){
 const C=useGameTheme();
 const [loaded,setLoaded]=useState<{repository:PassiveTreeRepositoryV2;tree:PassiveTreeUiV2}|null>(null);
 const [failed,setFailed]=useState(false);
 const current=useRef<PassiveTreeRepositoryV2|null>(null);
 const refresh=async()=>{
  const tree=await repository.refresh();
  if(current.current===repository){setLoaded({repository,tree});setFailed(false);}
 };
 useEffect(()=>{
  current.current=repository;setFailed(false);setLoaded(null);
  void refresh().catch(()=>{if(current.current===repository)setFailed(true);});
  return ()=>{current.current=null;};
 },[repository]);
 const mutate=async(command:PassiveTreeCommandV2)=>{
  const tree=await repository.execute(command);
  if(current.current===repository)setLoaded({repository,tree});
 };
 if(loaded?.repository!==repository)return <View style={{padding:12,gap:8}}>
  <Text style={{color:C.text}}>{failed?'Passive tree unavailable. Retry to recover pending changes.':'Loading passive tree…'}</Text>
  {failed?<GameButton title="Retry" onPress={()=>refresh().catch(()=>setFailed(true))}/>:null}
  <GameButton title="Back" tone="secondary" onPress={onClose}/>
 </View>;
 return <PassiveTreeV2Modal visible tree={loaded.tree} onClose={onClose} onMutate={mutate} onRefresh={refresh}/>;
}
