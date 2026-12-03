import {useCallback,useState} from 'react';
import {useWindowDimensions,type LayoutChangeEvent} from 'react-native';
/** Ignore fractional/duplicate layout callbacks. A real container measurement wins over window width. */
export function usePanelWidthV2(inset=24){
 const {width,fontScale}=useWindowDimensions(),[measured,setMeasured]=useState<{windowWidth:number;value:number}|null>(null);
 const onLayout=useCallback((event:LayoutChangeEvent)=>{const value=Math.floor(event.nativeEvent.layout.width);if(value<=0)return;setMeasured(previous=>previous?.windowWidth===width&&previous.value===value?previous:{windowWidth:width,value});},[width]);
 return {width:measured?.windowWidth===width?measured.value:Math.max(0,Math.floor(width-inset)),fontScale,onLayout};
}
