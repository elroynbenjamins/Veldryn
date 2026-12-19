import {supabase} from './supabase';
import {parseGuildFocusState,type GuildFocusState,type GuildFocusKind} from '../core/guild-focus';

function client(){if(!supabase)throw new Error('Online services are unavailable.');return supabase;}
/** Members read the pinned focus; only the server decides who may change it. */
export async function loadGuildFocus():Promise<GuildFocusState|null>{
 const {data,error}=await client().rpc('guild_focus_v1');
 // Older servers have no focus yet: show nothing rather than an error.
 if(error){if(['PGRST202','42883'].includes(error.code??''))return null;throw new Error(error.message);}
 return parseGuildFocusState(data);
}
export async function setGuildFocus(kind:GuildFocusKind,targetId:string):Promise<GuildFocusState|null>{
 const {data,error}=await client().rpc('set_guild_focus_v1',{p_kind:kind,p_target:targetId});
 if(error)throw new Error(error.message);return parseGuildFocusState(data);
}
export async function clearGuildFocus():Promise<GuildFocusState|null>{
 const {data,error}=await client().rpc('clear_guild_focus_v1');
 if(error)throw new Error(error.message);return parseGuildFocusState(data);
}
