import {useEffect,useMemo,useSyncExternalStore} from 'react';
import {AppState} from 'react-native';
import type {RealtimeChannel} from '@supabase/supabase-js';
import {appendLiveForgeChat,liveForgeChatRow,type LiveForgeChatRow} from '../core/live-forge-chat';
import {supabase} from './supabase';

type Snapshot={rows:readonly LiveForgeChatRow[];hidden:boolean};
const empty:Snapshot={rows:[],hidden:false};
const entries=new Map<string,Entry>();
let sequence=0;
class Entry{
 snapshot:Snapshot=empty;
 listeners=new Set<()=>void>();
 consumers=0;
 stop:(()=>void)|null=null;
 seen=new Set<string>();
 blocked=new Set<string>();
 subscribe=(listener:()=>void)=>{this.listeners.add(listener);return()=>{this.listeners.delete(listener);}};
 getSnapshot=()=>this.snapshot;
 publish(next:Snapshot){this.snapshot=next;for(const listener of this.listeners)listener();}
 clear(){this.seen.clear();if(this.snapshot.rows.length)this.publish({...this.snapshot,rows:[]});}
 toggle=()=>{this.publish({rows:[],hidden:!this.snapshot.hidden});};
 receive(raw:Record<string,unknown>){
  if(this.snapshot.hidden)return;
  const row=liveForgeChatRow(raw);
  if(!row||this.blocked.has(row.account_id)||this.seen.has(row.id))return;
  this.seen.add(row.id);
  if(this.seen.size>256){const oldest=this.seen.values().next().value;if(oldest)this.seen.delete(oldest);}
  this.publish({...this.snapshot,rows:appendLiveForgeChat(this.snapshot.rows,row)});
 }
}
function getEntry(accountId:string){
 let entry=entries.get(accountId);
 if(!entry){entry=new Entry();entries.set(accountId,entry);}
 return entry;
}
function watch(entry:Entry,accountId:string){
 let channel:RealtimeChannel|undefined,closed=false,generation=0;
 const disconnect=()=>{generation++;entry.clear();if(channel){const previous=channel;channel=undefined;void supabase?.removeChannel(previous);}};
 const connect=()=>{
  if(closed||channel||!supabase)return;
  const current=++generation;
  channel=supabase.channel('live-forge:'+accountId+':'+(++sequence))
   .on('postgres_changes',{event:'INSERT',schema:'public',table:'world_milestone_feed',filter:'kind=in.(forge_epic,forge_legendary,forge_mythic)'},payload=>{
    if(!closed&&current===generation&&AppState.currentState==='active')entry.receive(payload.new);
   })
   .subscribe(status=>{if(current===generation&&status!=='SUBSCRIBED')entry.clear();});
 };
 const appState=AppState.addEventListener('change',next=>{if(next==='active')connect();else disconnect();});
 if(AppState.currentState==='active'||AppState.currentState===null)connect();
 return()=>{closed=true;appState.remove();disconnect();};
}
export function updateLiveForgeBlock(viewer:string,other:string,blocked:boolean){
 const entry=entries.get(viewer);if(!entry)return;
 if(blocked){entry.blocked.add(other);entry.publish({...entry.snapshot,rows:entry.snapshot.rows.filter(row=>row.account_id!==other)});}
 else entry.blocked.delete(other);
}
const noopSubscribe=()=>()=>{};
const emptySnapshot=()=>empty;
export function useLiveForgeChat(accountId:string,active:boolean){
 const entry=useMemo(()=>accountId?getEntry(accountId):null,[accountId]);
 const snapshot=useSyncExternalStore(entry?.subscribe??noopSubscribe,entry?.getSnapshot??emptySnapshot,entry?.getSnapshot??emptySnapshot);
 useEffect(()=>{
  if(!entry||!active||!supabase)return;
  entry.consumers++;
  if(entry.consumers===1)entry.stop=watch(entry,accountId);
  return()=>{entry.consumers--;if(entry.consumers===0){entry.stop?.();entry.stop=null;}};
 },[entry,accountId,active]);
 useEffect(()=>{
  for(const [id,old] of entries)if(id!==accountId&&old.consumers===0){old.clear();entries.delete(id);}
 },[accountId]);
 return {...snapshot,toggle:entry?.toggle??(()=>{})};
}
