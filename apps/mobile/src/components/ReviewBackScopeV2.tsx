import {createContext,useCallback,useContext,useEffect,useRef,type ReactNode} from 'react';
type Entry={priority:number;handle:()=>boolean};
type Register=(entry:Entry)=>()=>void;
const Context=createContext<Register|null>(null);
export function useReviewBackStackV2(){
 const entries=useRef(new Set<Entry>());
 const register=useCallback<Register>(entry=>{entries.current.add(entry);return()=>{entries.current.delete(entry)};},[]);
 const handle=()=>{for(const entry of [...entries.current].sort((a,b)=>b.priority-a.priority))if(entry.handle())return true;return false;};
 return {register,handle};
}
export function ReviewBackScopeV2({register,children}:{register:Register;children:ReactNode}){return <Context.Provider value={register}>{children}</Context.Provider>;}
/** Inactive by default outside the isolated review host. */
export function useReviewNestedBackV2(active:boolean,priority:number,handle:()=>void){
 const register=useContext(Context),latest=useRef(handle);latest.current=handle;
 useEffect(()=>{if(!register||!active)return;return register({priority,handle:()=>{latest.current();return true;}});},[register,active,priority]);
}
