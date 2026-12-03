-- READ ONLY. Counts only; no raw identifiers, account IDs or provider payloads.
-- Run on the intended environment before any backfill. Missing or conflicting
-- ancestry requires trusted provider reconciliation; zero rows is not evidence
-- that a populated production ledger is ready. This is not a deletion allowlist.
with purchases as (
 select purchase_token,account_id,linked_purchase_token
 from private.google_play_purchases_v1
), links as (
 select linked_purchase_token as token,count(distinct account_id) as owners
 from purchases where linked_purchase_token is not null group by 1
)
select
 (select count(*) from purchases) as purchase_rows,
 (select count(*) from purchases where linked_purchase_token is not null) as linked_rows,
 (select count(*) from links where owners>1) as ambiguous_link_owners,
 (select count(*) from purchases x join purchases y on x.linked_purchase_token=y.purchase_token
  where x.account_id<>y.account_id) as cross_owner_links,
 (select count(*) from purchases x where x.linked_purchase_token is not null
  and not exists(select 1 from purchases y where y.purchase_token=x.linked_purchase_token)) as missing_link_rows,
 (select count(*) from purchases where purchase_token=linked_purchase_token) as self_links,
 (select count(*) from purchases where octet_length(purchase_token) not between 1 and 8192
  or (linked_purchase_token is not null and octet_length(linked_purchase_token) not between 1 and 8192)) as invalid_identifier_rows;
