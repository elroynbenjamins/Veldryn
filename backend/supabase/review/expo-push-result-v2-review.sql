-- REVIEW ONLY: pure response classifier; never sends a push or schedules work.
-- One recipient per submission. Persist ticket ID before receipt lookup.
-- Unknown or ambiguous send outcomes must not be blindly retried.
create or replace function private.expo_push_result_v2(
 p_phase text,p_http_status integer,p_body jsonb,p_ticket_id text default null
) returns jsonb language plpgsql immutable set search_path='' as $$
declare v_item jsonb; v_code text; v_ticket text;
begin
 if p_phase is null or p_phase not in ('ticket','receipt') then raise exception 'invalid_push_phase';end if;
 if p_http_status is null or p_http_status>=500 or p_http_status=408 then
  return jsonb_build_object('state',case when p_phase='ticket' then 'submission_unknown' else 'receipt_pending' end);
 end if;
 if p_http_status=429 then return jsonb_build_object('state',case when p_phase='ticket' then 'retry_send' else 'receipt_pending' end);end if;
 if p_http_status not between 200 and 299 then return jsonb_build_object('state','failed');end if;
 if p_phase='ticket' then
  v_item:=p_body->'data';
  if jsonb_typeof(v_item)='array' then
   if jsonb_array_length(v_item)<>1 then return jsonb_build_object('state','submission_unknown');end if;
   v_item:=v_item->0;
  end if;
 else
  if p_ticket_id is null or length(p_ticket_id)=0 then raise exception 'ticket_id_required';end if;
  v_item:=p_body->'data'->p_ticket_id;
 end if;
 if v_item->>'status'='ok' then
  if p_phase='receipt' then return jsonb_build_object('state','provider_accepted');end if;
  v_ticket:=v_item->>'id';
  if jsonb_typeof(v_item->'id')='string' and length(v_ticket) between 1 and 200 then
   return jsonb_build_object('state','ticket_accepted','ticketId',v_ticket);
  end if;
 elsif v_item->>'status'='error' then
  v_code:=v_item#>>'{details,error}';
  if v_code='DeviceNotRegistered' then return jsonb_build_object('state','invalidate_token');end if;
  if v_code in ('MessageRateExceeded','TOO_MANY_REQUESTS') then return jsonb_build_object('state','retry_send');end if;
  if v_code in ('InvalidCredentials','MismatchSenderId') then return jsonb_build_object('state','credential_hold');end if;
  return jsonb_build_object('state','failed');
 end if;
 return jsonb_build_object('state',case when p_phase='ticket' then 'submission_unknown' else 'receipt_pending' end);
end $$;
revoke all on function private.expo_push_result_v2(text,integer,jsonb,text) from public,anon,authenticated;
grant execute on function private.expo_push_result_v2(text,integer,jsonb,text) to service_role;
