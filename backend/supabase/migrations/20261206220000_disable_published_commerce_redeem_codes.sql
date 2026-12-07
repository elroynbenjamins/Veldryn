-- Disable the twelve commerce redeem codes whose hashes are in this public repository.
--
-- The six "Testing" codes were seeded with an unsalted SHA-256 hash and a hint that
-- shows all but three characters of the code, so each can be recovered offline in
-- about 32,768 guesses. They grant VIP, VIP+ and Supporter (including lifetime) and
-- had no total claim limit. The six earlier complimentary codes share the same
-- unsalted hashing and were made reusable by the same migration.
--
-- Rows are kept, not deleted: private.commerce_redeem_code_claims_v1 references them
-- and is the audit trail of who redeemed what. Existing grants are not revoked here;
-- review those claims separately. redeem_commerce_code_v1 already rejects a disabled
-- code with INVALID_REDEEM_CODE.
--
-- New codes must be created through admin_create_commerce_redeem_code_v1 and must
-- never be committed, hashed or hinted, in a migration.
begin;

update private.commerce_redeem_codes_v1
set enabled=false
where enabled
  and code_hash in (
    -- complimentary codes (20261028000040)
    '98840a89a256f0f4ef37ff154ef9cba395232fbb2a94da7f0c64aa60a2fa7d10',
    '98f6331bb827d35a1a159a500e54f257688fbf13e5155712f37eca497a7537f6',
    '58803f8f258a2aeb3e875d8893d5fd10398c89cd7b49a92266cee73559985903',
    'c1de233df0d5277aac67c9714966fa5eae6bc27281a63cfd9341c33290b73128',
    'f864e52f1b69cd7513ac735aa646a9ec953e9ee222b17805265f5c7c914e8f84',
    '6f4a1712c479d1f0b2a031967a705e3de9d5502ffd6c7c111525ce717be99963',
    -- "Testing" codes with published hints (20261028000060)
    'bbb6109f742094f0e87765bbdc391c53132599a507cdf4b752c254c17e21ffc3',
    'bd0da084342c20c15bff5b36c7f3d3cb7f0f54e6fbc9b5fc074659a92b8e20b5',
    'ae12d975c0cc0e17b5b4b55917a4fed147ebbc796af89dcac1f9967bf0d9e12f',
    '761c86f1641664e472ab66e0ec480db4230bc70fcb349f0ff0102d8a75e0dc8f',
    'd64cdcce0a9ab483f8bb950fb92b6c49ad7516542b4bc456889a07252cff01ea',
    'ccad4ff31aa162e190ac84c1ac74734b27d8d6af399a520b9a690c2b30db0c01'
  );

-- Fail the migration rather than leave any of them redeemable.
do $$
begin
  if exists (
    select 1 from private.commerce_redeem_codes_v1
    where enabled and code_hash in (
      '98840a89a256f0f4ef37ff154ef9cba395232fbb2a94da7f0c64aa60a2fa7d10',
      '98f6331bb827d35a1a159a500e54f257688fbf13e5155712f37eca497a7537f6',
      '58803f8f258a2aeb3e875d8893d5fd10398c89cd7b49a92266cee73559985903',
      'c1de233df0d5277aac67c9714966fa5eae6bc27281a63cfd9341c33290b73128',
      'f864e52f1b69cd7513ac735aa646a9ec953e9ee222b17805265f5c7c914e8f84',
      '6f4a1712c479d1f0b2a031967a705e3de9d5502ffd6c7c111525ce717be99963',
      'bbb6109f742094f0e87765bbdc391c53132599a507cdf4b752c254c17e21ffc3',
      'bd0da084342c20c15bff5b36c7f3d3cb7f0f54e6fbc9b5fc074659a92b8e20b5',
      'ae12d975c0cc0e17b5b4b55917a4fed147ebbc796af89dcac1f9967bf0d9e12f',
      '761c86f1641664e472ab66e0ec480db4230bc70fcb349f0ff0102d8a75e0dc8f',
      'd64cdcce0a9ab483f8bb950fb92b6c49ad7516542b4bc456889a07252cff01ea',
      'ccad4ff31aa162e190ac84c1ac74734b27d8d6af399a520b9a690c2b30db0c01'
    )
  ) then
    raise exception 'published commerce redeem codes are still enabled';
  end if;
end $$;

commit;
