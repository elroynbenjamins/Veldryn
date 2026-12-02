-- Local disposable PostgreSQL only.
\set ON_ERROR_STOP on
\ir guild-erasure-transaction.sql
create function erasure_fixture.uid(i integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid
$$;
insert into erasure_fixture.accounts select erasure_fixture.uid(i) from generate_series(1,10) i;
insert into erasure_fixture.guilds values
 (erasure_fixture.uid(101),erasure_fixture.uid(1),1000,500),
 (erasure_fixture.uid(102),erasure_fixture.uid(7),2000,600),
 (erasure_fixture.uid(103),erasure_fixture.uid(9),3000,700);
insert into erasure_fixture.members select erasure_fixture.uid(g),erasure_fixture.uid(a),r,now()-j*interval '1 day',now()-s*interval '1 day'
 from (values (101,1,'leader',60,1),(101,2,'member',55,1),(101,3,'officer',40,1),(101,4,'officer',50,21),(101,5,'officer',45,1),(101,6,'officer',40,1),
 (102,7,'leader',40,1),(102,8,'member',30,22),(103,9,'leader',40,1)) as v(g,a,r,j,s);
insert into erasure_fixture.jobs values
 (erasure_fixture.uid(201),erasure_fixture.uid(1),'approved',true),
 (erasure_fixture.uid(202),erasure_fixture.uid(5),'pending',false),
 (erasure_fixture.uid(203),erasure_fixture.uid(7),'approved',true),
 (erasure_fixture.uid(204),erasure_fixture.uid(9),'approved',true),
 (erasure_fixture.uid(205),erasure_fixture.uid(2),'approved',false),
 (erasure_fixture.uid(206),erasure_fixture.uid(10),'approved',true);
insert into erasure_fixture.invitations values
 (erasure_fixture.uid(301),erasure_fixture.uid(101),erasure_fixture.uid(1),'pending'),
 (erasure_fixture.uid(302),erasure_fixture.uid(101),erasure_fixture.uid(3),'pending'),
 (erasure_fixture.uid(303),erasure_fixture.uid(101),erasure_fixture.uid(1),'accepted');
-- Deliberate rollback proves owner/members/invitations/receipt change together.
begin;
select erasure_fixture.depart(erasure_fixture.uid(201));
rollback;
do $$
begin
 if (select owner_account_id from erasure_fixture.guilds where id=erasure_fixture.uid(101))<>erasure_fixture.uid(1)
 or (select count(*) from erasure_fixture.members where guild_id=erasure_fixture.uid(101))<>6
 or exists(select 1 from erasure_fixture.receipts)
 or (select state from erasure_fixture.invitations where id=erasure_fixture.uid(301))<>'pending' then raise exception 'rollback failed';end if;
end $$;
do $$
declare a jsonb;b jsonb;
begin
 a:=erasure_fixture.depart(erasure_fixture.uid(201));
 b:=erasure_fixture.depart(erasure_fixture.uid(201));
 if a is distinct from b or a->>'action' is distinct from 'transfer_then_leave' or (a->>'successor')::uuid is distinct from erasure_fixture.uid(3) then raise exception 'succession/replay failed';end if;
 if (select owner_account_id from erasure_fixture.guilds where id=erasure_fixture.uid(101))<>erasure_fixture.uid(3)
 or (select count(*) from erasure_fixture.members where guild_id=erasure_fixture.uid(101) and role='leader')<>1
 or exists(select 1 from erasure_fixture.members where account_id=erasure_fixture.uid(1))
 or (select count(*) from erasure_fixture.members where guild_id=erasure_fixture.uid(101))<>5 then raise exception 'ownership/membership failed';end if;
 if (select state from erasure_fixture.invitations where id=erasure_fixture.uid(301))<>'cancelled'
 or (select state from erasure_fixture.invitations where id=erasure_fixture.uid(302))<>'pending'
 or (select state from erasure_fixture.invitations where id=erasure_fixture.uid(303))<>'accepted' then raise exception 'invitation preservation failed';end if;
 if (erasure_fixture.depart(erasure_fixture.uid(203)))->>'reason' is distinct from 'no_active_successor'
 or (erasure_fixture.depart(erasure_fixture.uid(204)))->>'reason' is distinct from 'sole_member' then raise exception 'review failed';end if;
 begin
  perform erasure_fixture.depart(erasure_fixture.uid(205));
  raise exception 'expected fence failure';
 exception when others then if sqlerrm<>'ERASURE_APPROVAL_REQUIRED' then raise;end if;end;
 if (erasure_fixture.depart(erasure_fixture.uid(206)))->>'action' is distinct from 'no_membership' then raise exception 'no membership failed';end if;
end $$;
update erasure_fixture.jobs set writes_fenced=true where request_id=erasure_fixture.uid(205);
do $$
begin
 if (erasure_fixture.depart(erasure_fixture.uid(205)))->>'action' is distinct from 'leave' then raise exception 'ordinary leave failed';end if;
 if (select owner_account_id from erasure_fixture.guilds where id=erasure_fixture.uid(101))<>erasure_fixture.uid(3)
 or (select sum(xp) from erasure_fixture.guilds)<>6000 or (select sum(bank_gold) from erasure_fixture.guilds)<>1800
 or (select count(*) from erasure_fixture.guilds)<>3 or (select count(*) from erasure_fixture.accounts)<>10
 or (select count(*) from erasure_fixture.receipts)<>3 then raise exception 'preservation failed';end if;
end $$;
select 'PASS isolated guild departure transaction and rollback';
