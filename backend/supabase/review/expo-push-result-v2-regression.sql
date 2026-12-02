-- Review-only synthetic classifier fixtures; no outbound HTTP.
do $$
declare v record; n int:=0; result jsonb;
begin
 for v in select * from (values ('ticket',200::integer,'{"data":{"status":"ok","id":"qa-ticket"}}'::jsonb,null::text,'ticket_accepted'),
('ticket',200::integer,'{"data":[{"status":"ok","id":"qa-ticket"}]}'::jsonb,null::text,'ticket_accepted'),
('ticket',200::integer,'{"data":{"status":"ok"}}'::jsonb,null::text,'submission_unknown'),
('ticket',200::integer,'{"data":[{"status":"ok","id":"a"},{"status":"ok","id":"b"}]}'::jsonb,null::text,'submission_unknown'),
('ticket',null::integer,'{}'::jsonb,null::text,'submission_unknown'),
('ticket',503::integer,'{}'::jsonb,null::text,'submission_unknown'),
('ticket',408::integer,'{}'::jsonb,null::text,'submission_unknown'),
('ticket',429::integer,'{}'::jsonb,null::text,'retry_send'),
('ticket',400::integer,'{}'::jsonb,null::text,'failed'),
('ticket',200::integer,'{"data":{"status":"error","details":{"error":"DeviceNotRegistered"}}}'::jsonb,null::text,'invalidate_token'),
('ticket',200::integer,'{"data":{"status":"error","details":{"error":"InvalidCredentials"}}}'::jsonb,null::text,'credential_hold'),
('ticket',200::integer,'{"data":{"status":"error","details":{"error":"MessageTooBig"}}}'::jsonb,null::text,'failed'),
('receipt',200::integer,'{"data":{"qa-ticket":{"status":"ok"}}}'::jsonb,'qa-ticket'::text,'provider_accepted'),
('receipt',200::integer,'{"data":{}}'::jsonb,'qa-ticket'::text,'receipt_pending'),
('receipt',200::integer,'{"data":{"other-ticket":{"status":"ok"}}}'::jsonb,'qa-ticket'::text,'receipt_pending'),
('receipt',200::integer,'{"data":{"qa-ticket":{"status":"error","details":{"error":"DeviceNotRegistered"}}}}'::jsonb,'qa-ticket'::text,'invalidate_token'),
('receipt',200::integer,'{"data":{"qa-ticket":{"status":"error","details":{"error":"MessageRateExceeded"}}}}'::jsonb,'qa-ticket'::text,'retry_send'),
('receipt',200::integer,'{"data":{"qa-ticket":{"status":"error","details":{"error":"MismatchSenderId"}}}}'::jsonb,'qa-ticket'::text,'credential_hold'),
('receipt',503::integer,'{}'::jsonb,'qa-ticket'::text,'receipt_pending'),
('receipt',429::integer,'{}'::jsonb,'qa-ticket'::text,'receipt_pending')) as f(phase,http_status,body,ticket_id,expected) loop
 result:=private.expo_push_result_v2(v.phase,v.http_status,v.body,v.ticket_id);
 if result->>'state' is distinct from v.expected then raise exception 'classifier_fixture_%',n;end if;
 if v.expected='ticket_accepted' and result->>'ticketId' is distinct from 'qa-ticket' then raise exception 'ticket_lost';end if;
 n:=n+1;
 end loop;
 if n<>20 then raise exception 'fixture_count';end if;
end $$;
