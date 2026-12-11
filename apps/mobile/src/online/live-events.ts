import type {LiveEventRuntime} from '../core/types';
import {supabase} from './supabase';
import {RequestSingleflight} from '../core/request-singleflight';

type ActiveEventRow={event_id:string;starts_at:string|null;ends_at:string|null;grace_ends_at?:string|null;claim_ends_at?:string|null;priority?:number|null;modules?:string[]|null};
type CalendarEventRow={event_id:string;name:string;starts_at:string|null;ends_at:string|null;grace_ends_at:string|null;priority:number|null};

export type PublicEventSchedule={eventId:string;name:string;startsAtMs?:number;endsAtMs?:number;graceEndsAtMs?:number;priority:number};

const activeEventReads=new RequestSingleflight<ActiveEventRow|undefined>();

/** Reads only the server's public active-event window; reward settlement remains server-authoritative online. */
export async function fetchActiveEventRuntime(nowMs=Date.now(),authoritativeSchedule=false):Promise<LiveEventRuntime|undefined>{
  if(!supabase)return undefined;
  // visible_live_events is authenticated-only. Startup may run this before a
  // guest or restored account session exists; do not send an anonymous RPC.
  const {data:auth,error:authError}=await supabase.auth.getSession();
  if(authError)throw authError;
  if(!auth.session)return undefined;
  // Share only overlapping reads for the same session and query semantics.
  // Project each caller's fallback dates separately and never retain a completed result.
  const client=supabase;
  const session=auth.session;
  const row=await activeEventReads.run(JSON.stringify([session.user.id,session.access_token,authoritativeSchedule]),async()=>{
    // PostgREST projects only fields this caller consumes; leave the legacy RPC and ordering intact.
    const supabase=client;
    const query=supabase.rpc('visible_live_events').select('event_id,starts_at,ends_at,grace_ends_at,claim_ends_at,priority,modules');
    // Keep the wire credential equal to the singleflight key even if Auth
    // refreshes or switches accounts before PostgREST sends the request.
    query.setHeader('Authorization','Bearer '+session.access_token);
    // Match load_online_game_server_v1: undated entries do not own an online gameplay window.
    const {data,error}=await (authoritativeSchedule?query.not('starts_at','is',null).not('ends_at','is',null):query).limit(1);
    if(error)throw error;
    return (data as ActiveEventRow[]|null)?.[0];
  });
  if(!row)return undefined;
  const graceEnd=row.grace_ends_at??(authoritativeSchedule?row.claim_ends_at:undefined);
  return {eventId:row.event_id,enabled:true,startsAtMs:row.starts_at?Date.parse(row.starts_at):nowMs-60_000,endsAtMs:row.ends_at?Date.parse(row.ends_at):nowMs+86400_000,...(graceEnd?{graceEndsAtMs:Date.parse(graceEnd)}:{}),...(row.priority!==null&&row.priority!==undefined?{priority:row.priority}:{}),...(row.modules?.length?{modules:row.modules}:{})};
}

/** Public planning dates include disabled festivals; activation remains server-controlled. */
export async function fetchPublicEventCalendar():Promise<PublicEventSchedule[]>{
  if(!supabase)return [];
  const {data,error}=await supabase.rpc('public_event_calendar');
  if(error)throw error;
  return ((data as CalendarEventRow[]|null)??[]).map(row=>({
    eventId:row.event_id,
    name:row.name,
    ...(row.starts_at?{startsAtMs:Date.parse(row.starts_at)}:{}),
    ...(row.ends_at?{endsAtMs:Date.parse(row.ends_at)}:{}),
    ...(row.grace_ends_at?{graceEndsAtMs:Date.parse(row.grace_ends_at)}:{}),
    priority:row.priority??0,
  }));
}
