-- Hidden Player Market V16: private, data-driven acquisition-level policy and
-- enforcement inside both purchase RPCs and both buyer claim paths.
-- Source of truth: docs/roadmap/player-market-progression-v16.md and
-- backend/online/market-acquisition-policy-v16.ts (generated seeds below).
--
-- Changes NOTHING about release: market_runtime_guard_v1 stays hard-false, no
-- item becomes tradable, no price or lot is approved, and every object here is
-- private and ungranted. Owner-approved on 2026-11-12 (T1-T4 equipment floors,
-- rarity premiums) and 2026-12-05 (released-source gate for stack SKUs).
-- T5-T9 equipment market floors remain UNAPPROVED and fail closed.
begin;

-- Cumulative combat XP required to REACH each rebased character level.
-- Generated from apps/mobile/src/core/progression.ts characterTotalXpAtLevel so
-- the server never re-derives the curve with its own float rounding.
create table if not exists private.character_level_xp_thresholds_v16(
  level integer primary key check(level between 1 and 100),
  total_xp_required bigint not null check(total_xp_required>=0)
);
insert into private.character_level_xp_thresholds_v16(level,total_xp_required)
values
  (1,0),(2,1000),(3,3816),(4,9064),(5,17272),(6,28912),
  (7,44432),(8,64240),(9,88728),(10,118272),(11,153232),(12,193944),
  (13,240752),(14,293968),(15,353920),(16,420904),(17,495224),(18,577176),
  (19,667040),(20,765096),(21,871624),(22,986896),(23,1111176),(24,1244720),
  (25,1387792),(26,1540648),(27,1703536),(28,1876704),(29,2060392),(30,2254840),
  (31,2460288),(32,2676968),(33,2905120),(34,3144968),(35,3396736),(36,3660656),
  (37,3936944),(38,4225824),(39,4527512),(40,4842232),(41,5170192),(42,5511600),
  (43,5866672),(44,6235616),(45,6618640),(46,7015944),(47,7427736),(48,7854216),
  (49,8295592),(50,8752056),(51,9223808),(52,9711040),(53,10213952),(54,10732736),
  (55,11267584),(56,11818688),(57,12386240),(58,12970432),(59,13571440),(60,14189456),
  (61,14824672),(62,15477264),(63,16147416),(64,16835312),(65,17541136),(66,18265064),
  (67,19007272),(68,19767944),(69,20547256),(70,21345384),(71,22162504),(72,22998792),
  (73,23854416),(74,24729552),(75,25624376),(76,26539056),(77,27473760),(78,28428664),
  (79,29403928),(80,30399728),(81,31416224),(82,32453592),(83,33511992),(84,34591584),
  (85,35692544),(86,36815024),(87,37959192),(88,39125216),(89,40313248),(90,41523456),
  (91,42756000),(92,44011040),(93,45288736),(94,46589240),(95,47912712),(96,49259312),
  (97,50629200),(98,52022528),(99,53439456),(100,54880136)
on conflict(level) do update set total_xp_required=excluded.total_xp_required;

-- Approved market purchase floors per equipment tier. owner_approved=false
-- means the tier must fail closed however high the buyer's level is.
create table if not exists private.market_equipment_tier_policy_v16(
  tier text primary key check(tier ~ '^T[1-9]$'),
  market_purchase_floor integer check(market_purchase_floor between 1 and 100),
  owner_approved boolean not null default false,
  review_ref text not null,
  constraint market_tier_floor_requires_approval_v16
    check(not owner_approved or market_purchase_floor is not null)
);
insert into private.market_equipment_tier_policy_v16(tier,market_purchase_floor,owner_approved,review_ref)
values
  ('T1',6,true,'owner-approved-2026-11-12'),
  ('T2',18,true,'owner-approved-2026-11-12'),
  ('T3',30,true,'owner-approved-2026-11-12'),
  ('T4',52,true,'owner-approved-2026-11-12'),
  ('T5',null,false,'provisional-unapproved'),
  ('T6',null,false,'provisional-unapproved'),
  ('T7',null,false,'provisional-unapproved'),
  ('T8',null,false,'provisional-unapproved'),
  ('T9',null,false,'provisional-unapproved')
on conflict(tier) do update set
  market_purchase_floor=excluded.market_purchase_floor,
  owner_approved=excluded.owner_approved,review_ref=excluded.review_ref;

-- Additional character levels for the PERSISTED rolled instance rarity.
create table if not exists private.market_rarity_level_premium_v16(
  rarity text primary key,
  level_premium integer not null check(level_premium between 0 and 20)
);
insert into private.market_rarity_level_premium_v16(rarity,level_premium)
values
  ('common',0),
  ('uncommon',0),
  ('rare',2),
  ('epic',4),
  ('legendary',6),
  ('mythic',8)
on conflict(rarity) do update set level_premium=excluded.level_premium;

-- Per-item acquisition policy. Equipment carries its own rebased requiredLevel
-- plus its tier; a stack SKU carries its reviewed released-source gate.
-- An item with NO row fails closed.
create table if not exists private.market_item_acquisition_policy_v16(
  item_id text not null check(length(item_id) between 1 and 180),
  asset_kind text not null check(asset_kind in ('resource','gem','equipment')),
  tier text references private.market_equipment_tier_policy_v16(tier),
  item_required_level integer check(item_required_level between 0 and 100),
  source_character_level integer check(source_character_level between 1 and 100),
  review_ref text not null,
  primary key(item_id,asset_kind),
  constraint market_acquisition_policy_shape_v16 check(
    (asset_kind='equipment' and tier is not null and item_required_level is not null
      and source_character_level is null)
    or (asset_kind<>'equipment' and tier is null and item_required_level is null
      and source_character_level is not null)
  )
);
insert into private.market_item_acquisition_policy_v16(
  item_id,asset_kind,tier,item_required_level,source_character_level,review_ref)
values
  ('T1P_001','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_002','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_003','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_004','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_005','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_006','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_007','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_015','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_016','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_017','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_018','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_019','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_020','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_021','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_022','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_023','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_024','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_025','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_026','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_027','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_028','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_036','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_037','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_038','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_039','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_040','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_041','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_042','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_043','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_044','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_045','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_046','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_047','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_048','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_049','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_057','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_058','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_059','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_060','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_061','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_062','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_063','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_064','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_065','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_066','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_067','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_068','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_069','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_070','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_078','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_079','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_080','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_081','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_082','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_083','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_084','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_085','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_086','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_087','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_088','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_089','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_090','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_091','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_099','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_100','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_101','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_102','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_103','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_104','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_105','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_106','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_107','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_108','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_109','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_110','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_111','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_112','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_120','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_121','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_122','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_123','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_124','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_125','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_126','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_127','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_128','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_129','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_130','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_131','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_132','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_133','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_141','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_142','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_143','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_144','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_145','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_146','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_147','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_148','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_149','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_150','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_151','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_152','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_153','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_154','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_162','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_163','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_164','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_165','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_166','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_167','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_168','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_169','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_170','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_171','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_172','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1P_173','equipment','T1',2,null,'v33-catalog-rebased-required-level'),
  ('T1P_174','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_175','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_183','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1P_184','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_185','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1P_186','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1P_187','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_188','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1P_189','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T2P_190','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_191','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_192','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_193','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_194','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_195','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_196','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_204','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_205','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_206','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_207','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_208','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_209','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_210','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_211','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_212','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_213','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_214','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_215','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_216','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_217','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_225','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_226','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_227','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_228','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_229','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_230','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_231','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_232','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_233','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_234','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_235','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_236','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_237','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_238','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_246','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_247','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_248','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_249','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_250','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_251','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_252','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_253','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_254','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_255','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_256','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_257','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_258','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_259','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_267','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_268','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_269','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_270','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_271','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_272','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_273','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_274','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_275','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_276','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_277','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_278','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_279','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_280','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_288','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_289','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_290','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_291','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_292','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_293','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_294','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_295','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_296','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_297','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_298','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_299','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_300','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_301','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_309','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_310','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_311','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_312','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_313','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_314','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_315','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_316','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_317','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_318','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_319','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_320','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_321','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_322','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_330','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_331','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_332','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_333','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_334','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_335','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_336','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_337','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_338','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_339','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_340','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_341','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_342','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_343','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_351','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_352','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_353','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_354','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_355','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_356','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_357','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_358','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_359','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_360','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_361','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_362','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_363','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_364','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_372','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_373','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_374','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_375','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2P_376','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_377','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2P_378','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T3P_379','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_380','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_381','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_382','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_383','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_384','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_385','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_393','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_394','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_395','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_396','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_397','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_398','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_399','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_400','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_401','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_402','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_403','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_404','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_405','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_406','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_414','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_415','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_416','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_417','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_418','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_419','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_420','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_421','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_422','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_423','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_424','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_425','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_426','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_427','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_435','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_436','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_437','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_438','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_439','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_440','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_441','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_442','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_443','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_444','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_445','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_446','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_447','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_448','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_456','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_457','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_458','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_459','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_460','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_461','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_462','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_463','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_464','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_465','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_466','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_467','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_468','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_469','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_477','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_478','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_479','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_480','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_481','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_482','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_483','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_484','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_485','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_486','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_487','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_488','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_489','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_490','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_498','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_499','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_500','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_501','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_502','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_503','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_504','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_505','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_506','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_507','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_508','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_509','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_510','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_511','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_519','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_520','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_521','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_522','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_523','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_524','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_525','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_526','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_527','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_528','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_529','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_530','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_531','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_532','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_540','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_541','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_542','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_543','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_544','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_545','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_546','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_547','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_548','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_549','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_550','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_551','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_552','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_553','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_561','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_562','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_563','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_564','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3P_565','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_566','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3P_567','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T4P_568','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_569','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_570','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_571','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_572','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_573','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_574','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_582','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_583','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_584','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_585','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_586','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_587','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_588','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_589','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_590','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_591','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_592','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_593','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_594','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_595','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_603','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_604','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_605','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_606','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_607','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_608','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_609','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_610','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_611','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_612','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_613','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_614','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_615','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_616','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_624','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_625','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_626','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_627','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_628','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_629','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_630','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_631','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_632','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_633','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_634','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_635','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_636','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_637','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_645','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_646','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_647','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_648','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_649','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_650','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_651','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_652','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_653','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_654','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_655','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_656','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_657','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_658','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_666','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_667','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_668','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_669','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_670','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_671','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_672','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_673','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_674','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_675','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_676','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_677','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_678','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_679','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_687','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_688','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_689','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_690','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_691','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_692','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_693','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_694','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_695','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_696','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_697','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_698','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_699','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_700','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_708','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_709','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_710','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_711','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_712','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_713','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_714','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_715','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_716','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_717','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_718','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_719','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_720','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_721','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_729','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_730','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_731','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_732','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_733','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_734','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_735','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_736','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_737','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_738','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_739','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_740','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_741','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_742','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_750','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_751','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_752','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_753','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4P_754','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_755','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4P_756','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T5P_757','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_758','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_759','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_760','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_761','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_762','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_763','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_771','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_772','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_773','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_774','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_775','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_776','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_777','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_778','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_779','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_780','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_781','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_782','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_783','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_784','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_792','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_793','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_794','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_795','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_796','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_797','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_798','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_799','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_800','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_801','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_802','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_803','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_804','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_805','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_813','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_814','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_815','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_816','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_817','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_818','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_819','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_820','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_821','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_822','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_823','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_824','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_825','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_826','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_834','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_835','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_836','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_837','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_838','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_839','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_840','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_841','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_842','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_843','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_844','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_845','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_846','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_847','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_855','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_856','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_857','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_858','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_859','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_860','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_861','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_862','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_863','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_864','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_865','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_866','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_867','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_868','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_876','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_877','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_878','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_879','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_880','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_881','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_882','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_883','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_884','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_885','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_886','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_887','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_888','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_889','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_897','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_898','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_899','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_900','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_901','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_902','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_903','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_904','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_905','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_906','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_907','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_908','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_909','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_910','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_918','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_919','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_920','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_921','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_922','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_923','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_924','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_925','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_926','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_927','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_928','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_929','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_930','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_931','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_939','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_940','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_941','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_942','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5P_943','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_944','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5P_945','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T6P_946','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_947','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_948','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_949','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_950','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_951','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_952','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_960','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_961','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_962','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_963','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_964','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_965','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_966','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_967','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_968','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_969','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_970','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_971','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_972','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_973','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_981','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_982','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_983','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_984','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_985','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_986','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_987','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_988','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_989','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_990','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_991','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_992','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_993','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_994','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1002','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1003','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1004','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1005','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1006','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1007','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1008','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1009','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1010','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1011','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1012','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1013','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1014','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1015','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1023','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1024','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1025','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1026','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1027','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1028','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1029','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1030','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1031','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1032','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1033','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1034','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1035','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1036','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1044','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1045','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1046','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1047','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1048','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1049','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1050','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1051','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1052','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1053','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1054','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1055','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1056','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1057','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1065','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1066','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1067','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1068','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1069','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1070','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1071','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1072','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1073','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1074','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1075','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1076','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1077','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1078','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1086','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1087','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1088','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1089','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1090','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1091','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1092','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1093','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1094','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1095','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1096','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1097','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1098','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1099','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1107','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1108','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1109','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1110','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1111','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1112','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1113','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1114','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1115','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1116','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1117','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1118','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1119','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1120','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1128','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1129','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1130','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1131','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6P_1132','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1133','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6P_1134','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T7P_1135','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1136','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1137','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1138','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1139','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1140','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1141','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1149','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1150','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1151','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1152','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1153','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1154','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1155','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1156','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1157','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1158','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1159','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1160','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1161','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1162','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1170','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1171','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1172','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1173','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1174','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1175','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1176','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1177','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1178','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1179','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1180','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1181','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1182','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1183','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1191','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1192','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1193','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1194','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1195','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1196','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1197','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1198','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1199','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1200','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1201','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1202','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1203','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1204','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1212','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1213','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1214','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1215','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1216','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1217','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1218','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1219','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1220','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1221','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1222','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1223','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1224','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1225','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1233','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1234','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1235','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1236','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1237','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1238','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1239','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1240','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1241','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1242','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1243','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1244','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1245','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1246','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1254','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1255','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1256','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1257','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1258','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1259','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1260','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1261','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1262','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1263','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1264','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1265','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1266','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1267','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1275','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1276','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1277','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1278','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1279','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1280','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1281','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1282','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1283','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1284','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1285','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1286','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1287','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1288','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1296','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1297','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1298','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1299','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1300','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1301','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1302','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1303','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1304','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1305','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1306','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1307','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1308','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1309','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1317','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1318','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1319','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1320','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7P_1321','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1322','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7P_1323','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T8P_1324','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1325','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1326','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1327','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1328','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1329','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1330','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1338','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1339','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1340','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1341','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1342','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1343','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1344','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1345','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1346','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1347','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1348','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1349','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1350','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1351','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1359','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1360','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1361','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1362','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1363','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1364','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1365','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1366','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1367','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1368','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1369','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1370','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1371','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1372','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1380','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1381','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1382','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1383','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1384','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1385','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1386','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1387','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1388','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1389','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1390','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1391','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1392','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1393','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1401','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1402','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1403','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1404','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1405','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1406','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1407','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1408','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1409','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1410','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1411','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1412','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1413','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1414','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1422','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1423','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1424','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1425','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1426','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1427','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1428','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1429','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1430','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1431','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1432','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1433','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1434','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1435','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1443','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1444','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1445','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1446','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1447','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1448','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1449','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1450','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1451','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1452','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1453','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1454','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1455','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1456','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1464','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1465','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1466','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1467','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1468','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1469','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1470','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1471','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1472','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1473','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1474','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1475','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1476','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1477','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1485','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1486','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1487','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1488','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1489','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1490','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1491','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1492','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1493','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1494','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1495','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1496','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1497','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1498','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1506','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1507','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1508','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1509','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8P_1510','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1511','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8P_1512','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T9P_1513','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1514','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1515','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1516','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1517','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1518','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1519','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1527','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1528','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1529','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1530','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1531','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1532','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1533','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1534','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1535','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1536','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1537','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1538','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1539','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1540','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1548','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1549','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1550','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1551','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1552','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1553','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1554','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1555','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1556','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1557','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1558','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1559','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1560','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1561','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1569','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1570','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1571','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1572','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1573','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1574','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1575','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1576','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1577','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1578','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1579','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1580','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1581','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1582','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1590','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1591','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1592','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1593','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1594','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1595','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1596','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1597','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1598','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1599','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1600','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1601','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1602','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1603','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1611','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1612','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1613','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1614','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1615','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1616','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1617','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1618','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1619','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1620','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1621','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1622','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1623','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1624','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1632','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1633','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1634','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1635','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1636','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1637','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1638','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1639','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1640','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1641','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1642','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1643','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1644','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1645','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1653','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1654','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1655','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1656','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1657','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1658','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1659','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1660','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1661','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1662','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1663','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1664','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1665','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1666','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1674','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1675','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1676','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1677','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1678','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1679','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1680','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1681','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1682','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1683','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1684','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1685','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1686','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1687','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1695','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1696','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1697','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1698','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9P_1699','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1700','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9P_1701','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T1X_001','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_002','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_003','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_007','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_008','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_009','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_010','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_011','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_012','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_016','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_017','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_018','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_019','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_020','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_021','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_025','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_026','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_027','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_028','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_029','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_030','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_034','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_035','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_036','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_037','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_038','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_039','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_043','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_044','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_045','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_046','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_047','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_048','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_052','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_053','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_054','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_055','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_056','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_057','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_061','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_062','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_063','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_064','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_065','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_066','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_070','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_071','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_072','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T1X_073','equipment','T1',2,null,'v33-catalog-rebased-required-level'),('T1X_074','equipment','T1',3,null,'v33-catalog-rebased-required-level'),('T1X_075','equipment','T1',3,null,'v33-catalog-rebased-required-level'),
  ('T1X_079','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_080','equipment','T1',4,null,'v33-catalog-rebased-required-level'),('T1X_081','equipment','T1',4,null,'v33-catalog-rebased-required-level'),
  ('T2X_001','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_002','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_003','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_007','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_008','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_009','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_010','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_011','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_012','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_016','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_017','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_018','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_019','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_020','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_021','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_025','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_026','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_027','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_028','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_029','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_030','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_034','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_035','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_036','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_037','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_038','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_039','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_043','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_044','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_045','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_046','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_047','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_048','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_052','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_053','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_054','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_055','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_056','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_057','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_061','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_062','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_063','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_064','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_065','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_066','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_070','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_071','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_072','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_073','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_074','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_075','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T2X_079','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_080','equipment','T2',10,null,'v33-catalog-rebased-required-level'),('T2X_081','equipment','T2',10,null,'v33-catalog-rebased-required-level'),
  ('T3X_001','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_002','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_003','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_007','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_008','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_009','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_010','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_011','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_012','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_016','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_017','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_018','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_019','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_020','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_021','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_025','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_026','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_027','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_028','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_029','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_030','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_034','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_035','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_036','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_037','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_038','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_039','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_043','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_044','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_045','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_046','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_047','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_048','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_052','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_053','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_054','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_055','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_056','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_057','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_061','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_062','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_063','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_064','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_065','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_066','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_070','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_071','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_072','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_073','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_074','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_075','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T3X_079','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_080','equipment','T3',20,null,'v33-catalog-rebased-required-level'),('T3X_081','equipment','T3',20,null,'v33-catalog-rebased-required-level'),
  ('T4X_001','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_002','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_003','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_007','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_008','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_009','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_010','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_011','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_012','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_016','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_017','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_018','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_019','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_020','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_021','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_025','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_026','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_027','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_028','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_029','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_030','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_034','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_035','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_036','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_037','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_038','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_039','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_043','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_044','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_045','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_046','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_047','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_048','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_052','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_053','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_054','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_055','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_056','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_057','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_061','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_062','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_063','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_064','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_065','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_066','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_070','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_071','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_072','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_073','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_074','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_075','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T4X_079','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_080','equipment','T4',30,null,'v33-catalog-rebased-required-level'),('T4X_081','equipment','T4',30,null,'v33-catalog-rebased-required-level'),
  ('T5X_001','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_002','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_003','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_007','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_008','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_009','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_010','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_011','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_012','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_016','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_017','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_018','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_019','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_020','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_021','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_025','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_026','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_027','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_028','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_029','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_030','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_034','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_035','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_036','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_037','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_038','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_039','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_043','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_044','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_045','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_046','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_047','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_048','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_052','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_053','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_054','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_055','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_056','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_057','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_061','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_062','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_063','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_064','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_065','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_066','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_070','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_071','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_072','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_073','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_074','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_075','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T5X_079','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_080','equipment','T5',40,null,'v33-catalog-rebased-required-level'),('T5X_081','equipment','T5',40,null,'v33-catalog-rebased-required-level'),
  ('T6X_001','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_002','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_003','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_007','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_008','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_009','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_010','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_011','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_012','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_016','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_017','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_018','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_019','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_020','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_021','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_025','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_026','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_027','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_028','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_029','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_030','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_034','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_035','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_036','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_037','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_038','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_039','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_043','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_044','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_045','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_046','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_047','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_048','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_052','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_053','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_054','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_055','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_056','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_057','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_061','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_062','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_063','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_064','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_065','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_066','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_070','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_071','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_072','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_073','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_074','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_075','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T6X_079','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_080','equipment','T6',50,null,'v33-catalog-rebased-required-level'),('T6X_081','equipment','T6',50,null,'v33-catalog-rebased-required-level'),
  ('T7X_001','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_002','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_003','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_007','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_008','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_009','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_010','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_011','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_012','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_016','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_017','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_018','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_019','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_020','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_021','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_025','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_026','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_027','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_028','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_029','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_030','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_034','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_035','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_036','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_037','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_038','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_039','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_043','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_044','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_045','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_046','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_047','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_048','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_052','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_053','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_054','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_055','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_056','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_057','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_061','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_062','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_063','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_064','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_065','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_066','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_070','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_071','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_072','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_073','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_074','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_075','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T7X_079','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_080','equipment','T7',58,null,'v33-catalog-rebased-required-level'),('T7X_081','equipment','T7',58,null,'v33-catalog-rebased-required-level'),
  ('T8X_001','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_002','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_003','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_007','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_008','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_009','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_010','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_011','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_012','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_016','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_017','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_018','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_019','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_020','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_021','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_025','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_026','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_027','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_028','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_029','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_030','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_034','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_035','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_036','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_037','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_038','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_039','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_043','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_044','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_045','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_046','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_047','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_048','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_052','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_053','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_054','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_055','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_056','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_057','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_061','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_062','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_063','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_064','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_065','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_066','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_070','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_071','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_072','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_073','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_074','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_075','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T8X_079','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_080','equipment','T8',65,null,'v33-catalog-rebased-required-level'),('T8X_081','equipment','T8',65,null,'v33-catalog-rebased-required-level'),
  ('T9X_001','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_002','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_003','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_007','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_008','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_009','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_010','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_011','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_012','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_016','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_017','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_018','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_019','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_020','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_021','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_025','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_026','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_027','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_028','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_029','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_030','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_034','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_035','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_036','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_037','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_038','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_039','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_043','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_044','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_045','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_046','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_047','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_048','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_052','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_053','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_054','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_055','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_056','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_057','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_061','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_062','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_063','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_064','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_065','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_066','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_070','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_071','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_072','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_073','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_074','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_075','equipment','T9',70,null,'v33-catalog-rebased-required-level'),
  ('T9X_079','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_080','equipment','T9',70,null,'v33-catalog-rebased-required-level'),('T9X_081','equipment','T9',70,null,'v33-catalog-rebased-required-level')
on conflict(item_id,asset_kind) do update set
  tier=excluded.tier,item_required_level=excluded.item_required_level,
  source_character_level=excluded.source_character_level,review_ref=excluded.review_ref;

-- Stack gates: the authored gate of the cheapest RELEASED source for the SKU.
-- Items whose only sources are unreleased (Ashlands) or not authored in content
-- (salvage outputs, boss-only regional drops) are deliberately ABSENT.
insert into private.market_item_acquisition_policy_v16(
  item_id,asset_kind,tier,item_required_level,source_character_level,review_ref)
values
  ('ASTERFALL_MINERAL_ESSENCE','resource',null,null,1,'owner-approved-2026-12-05-released-source-gate'),
  ('COPPER_INGOT','resource',null,null,1,'owner-approved-2026-12-05-released-source-gate'),
  ('COPPER_ORE','resource',null,null,1,'owner-approved-2026-12-05-released-source-gate'),
  ('GREENWOOD_LOG','resource',null,null,1,'owner-approved-2026-12-05-released-source-gate'),
  ('MEADOW_PERCH','resource',null,null,1,'owner-approved-2026-12-05-released-source-gate'),
  ('MOSS_FIBER','resource',null,null,1,'owner-approved-2026-12-05-released-source-gate'),
  ('WISP_DUST','resource',null,null,2,'owner-approved-2026-12-05-released-source-gate'),
  ('BOAR_HIDE','resource',null,null,3,'owner-approved-2026-12-05-released-source-gate'),
  ('TEMPERING_DUST','resource',null,null,3,'owner-approved-2026-12-05-released-source-gate'),
  ('IRONWOOD_FANG','resource',null,null,6,'owner-approved-2026-12-05-released-source-gate'),
  ('IRONWOOD_LOG','resource',null,null,6,'owner-approved-2026-12-05-released-source-gate'),
  ('WOLF_PELT','resource',null,null,6,'owner-approved-2026-12-05-released-source-gate'),
  ('THORN_SAP','resource',null,null,7,'owner-approved-2026-12-05-released-source-gate'),
  ('TROLL_HIDE','resource',null,null,11,'owner-approved-2026-12-05-released-source-gate'),
  ('ASTER_IRON_INGOT','resource',null,null,13,'owner-approved-2026-12-05-released-source-gate'),
  ('ASTER_IRON_ORE','resource',null,null,13,'owner-approved-2026-12-05-released-source-gate'),
  ('TEMPERING_CORE','resource',null,null,20,'owner-approved-2026-12-05-released-source-gate'),
  ('AMBERGLASS','resource',null,null,26,'owner-approved-2026-12-05-released-source-gate'),
  ('DUNEWOOD','resource',null,null,26,'owner-approved-2026-12-05-released-source-gate'),
  ('SUNSTONE_INGOT','resource',null,null,26,'owner-approved-2026-12-05-released-source-gate'),
  ('SUNSTONE_ORE','resource',null,null,26,'owner-approved-2026-12-05-released-source-gate'),
  ('ASTRAL_SCRIPT','resource',null,null,32,'owner-approved-2026-12-05-released-source-gate'),
  ('GLASSBOUND_CORE','resource',null,null,38,'owner-approved-2026-12-05-released-source-gate'),
  ('FROSTIRON','resource',null,null,51,'owner-approved-2026-12-05-released-source-gate'),
  ('FROSTIRON_INGOT','resource',null,null,51,'owner-approved-2026-12-05-released-source-gate'),
  ('RIMEGLASS','resource',null,null,51,'owner-approved-2026-12-05-released-source-gate'),
  ('CHOIR_BLOOM','resource',null,null,60,'owner-approved-2026-12-05-released-source-gate')
on conflict(item_id,asset_kind) do update set
  tier=excluded.tier,item_required_level=excluded.item_required_level,
  source_character_level=excluded.source_character_level,review_ref=excluded.review_ref;

alter table private.character_level_xp_thresholds_v16 enable row level security;
alter table private.market_equipment_tier_policy_v16 enable row level security;
alter table private.market_rarity_level_premium_v16 enable row level security;
alter table private.market_item_acquisition_policy_v16 enable row level security;
revoke all on table private.character_level_xp_thresholds_v16,
  private.market_equipment_tier_policy_v16,
  private.market_rarity_level_premium_v16,
  private.market_item_acquisition_policy_v16
  from public,anon,authenticated,service_role;

-- Level from stored XP. Fails closed (null) on null, negative or non-integer XP.
create or replace function private.market_character_level_from_xp_v16(p_total_xp bigint)
returns integer language sql stable security invoker set search_path='' as $$
  select case when p_total_xp is null or p_total_xp<0 then null else(
    select pg_catalog.max(t.level) from private.character_level_xp_thresholds_v16 t
    where t.total_xp_required<=p_total_xp) end;
$$;

-- Exact XP of ONE account-owned character inside the authoritative snapshot.
-- Never trusts a stored level field, an account level or another character.
create or replace function private.market_character_total_xp_v16(
  p_state jsonb,p_character_id text
) returns bigint language plpgsql stable security invoker set search_path='' as $$
declare v_xp jsonb;
begin
  if p_state is null or p_character_id is null or p_character_id='' then return null;end if;
  if p_state#>>'{character,id}'=p_character_id then v_xp:=p_state#>'{character,xp}';
  else
    select entry->'character'->'xp' into v_xp
      from pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(p_state->'otherCharacters')='array'
          then p_state->'otherCharacters' else '[]'::jsonb end) as entry
      where entry->'character'->>'id'=p_character_id;
  end if;
  if v_xp is null or pg_catalog.jsonb_typeof(v_xp) is distinct from 'number'
    or (v_xp#>>'{}') !~ '^[0-9]{1,16}$'
  then return null;end if;
  return (v_xp#>>'{}')::bigint;
end;
$$;

-- The one requirement formula, shared by purchase and claim:
-- equipment: max(item requiredLevel, APPROVED tier floor) + rarity premium.
-- stack: the reviewed released-source gate. Rarity adds nothing to a stack.
-- Returns null whenever the policy is incomplete, so callers must fail closed.
create or replace function private.market_acquisition_requirement_v16(
  p_item_id text,p_asset_kind text,p_rarity text
) returns integer language plpgsql stable security invoker set search_path='' as $$
declare
  v_policy private.market_item_acquisition_policy_v16%rowtype;
  v_tier private.market_equipment_tier_policy_v16%rowtype;
  v_premium integer;
begin
  if p_item_id is null or p_asset_kind is null
    or p_asset_kind not in ('resource','gem','equipment')
  then return null;end if;
  select * into v_policy from private.market_item_acquisition_policy_v16
    where item_id=p_item_id and asset_kind=p_asset_kind;
  if not found then return null;end if;
  if p_asset_kind<>'equipment' then
    if p_rarity is not null then
      -- A stack SKU must not arrive with an instance rarity claim.
      return null;
    end if;
    return v_policy.source_character_level;
  end if;
  select * into v_tier from private.market_equipment_tier_policy_v16
    where tier=v_policy.tier;
  if not found or not v_tier.owner_approved
    or v_tier.market_purchase_floor is null
  then return null;end if;
  if p_rarity is null then return null;end if;
  select level_premium into v_premium from private.market_rarity_level_premium_v16
    where rarity=p_rarity;
  if not found then return null;end if;
<<<<<<< HEAD
  return pg_catalog.greatest(v_policy.item_required_level,v_tier.market_purchase_floor)+v_premium;
=======
  -- GREATEST is parsed by the SQL grammar, not resolved through search_path,
  -- so unlike every real function here it CANNOT be schema-qualified:
  -- pg_catalog.greatest(...) raises "function does not exist". Leave it bare.
  return greatest(v_policy.item_required_level,v_tier.market_purchase_floor)+v_premium;
>>>>>>> claude/player-market-v16
end;
$$;

-- Enforcement. Raises market_level_required for an ineligible or unknown case
-- and never returns a permissive default.
create or replace function private.market_assert_acquisition_level_v16(
  p_state jsonb,p_character_id text,p_item_id text,p_asset_kind text,
  p_rarity text,p_stage text
) returns void language plpgsql stable security invoker set search_path='' as $$
declare v_required integer;v_level integer;
begin
  if p_stage is null or p_stage not in ('purchase','claim')
  then raise exception 'market_level_required';end if;
  v_required:=private.market_acquisition_requirement_v16(p_item_id,p_asset_kind,p_rarity);
  if v_required is null then raise exception 'market_level_required';end if;
  v_level:=private.market_character_level_from_xp_v16(
    private.market_character_total_xp_v16(p_state,p_character_id));
  if v_level is null or v_level<v_required
  then raise exception 'market_level_required';end if;
end;
$$;

revoke all on function private.market_character_level_from_xp_v16(bigint),
  private.market_character_total_xp_v16(jsonb,text),
  private.market_acquisition_requirement_v16(text,text,text),
  private.market_assert_acquisition_level_v16(jsonb,text,text,text,text,text)
  from public,anon,authenticated,service_role;

-- Recreated purchase and claim RPCs, byte-identical to their latest definitions
-- apart from the inserted V16 gate. Nothing else about settlement changed.

create or replace function private.market_purchase_stack_offer_v3(
  p_buyer_account_id uuid,
  p_offer_id uuid,
  p_expected_unit_price bigint,
  p_expected_quantity integer,
  p_buyer_expected_revision bigint,
  p_seller_expected_revision bigint,
  p_idempotency_key text,
  p_request_hash text
) returns jsonb
language plpgsql volatile security invoker set search_path=''
as $market_purchase$
declare
  v_seller_account_id uuid;
  v_offer private.market_sale_offers_v3%rowtype;
  v_receipt private.market_purchase_receipts_v3%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
  v_buyer public.online_game_states%rowtype;
  v_seller public.online_game_states%rowtype;
  v_buyer_wallet bigint;
  v_seller_wallet bigint;
  v_buyer_gold bigint;
  v_seller_gold bigint;
  v_buyer_profile_gold bigint;
  v_seller_profile_gold bigint;
  v_new_buyer_gold bigint;
  v_new_seller_gold bigint;
  v_gross bigint;
  v_fee bigint;
  v_payout bigint;
  v_tax jsonb;
  v_stack jsonb;
  v_delivery_id uuid;
  v_result jsonb;
begin
  if p_buyer_account_id is null or p_offer_id is null
    or p_buyer_expected_revision is null or p_buyer_expected_revision<0
    or p_seller_expected_revision is null or p_seller_expected_revision<0
    or p_expected_unit_price is null or p_expected_unit_price<1
    or p_expected_quantity is null or p_expected_quantity<1
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'invalid_market_purchase_request';end if;

  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  -- Initial offer lookup is only a lock-order hint. After both account locks,
  -- the exact offer identity and status are reloaded FOR UPDATE.
  select seller_account_id into v_seller_account_id
  from private.market_sale_offers_v3 where offer_id=p_offer_id;
  if not found then raise exception 'market_offer_not_found';end if;
  if p_buyer_account_id=v_seller_account_id
  then raise exception 'market_self_trade_denied';end if;

  -- Existing gameplay commits take a party-account advisory transaction lock.
  -- Strict UUID lexical order prevents A->B / B->A deadlocks for buyers/sellers.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||least(p_buyer_account_id::text,v_seller_account_id::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||greatest(p_buyer_account_id::text,v_seller_account_id::text),0));

  select * into v_buyer from public.online_game_states
    where account_id=p_buyer_account_id for update;
  select * into v_seller from public.online_game_states
    where account_id=v_seller_account_id for update;
  if v_buyer.state is null or v_seller.state is null
  then raise exception 'market_account_state_missing';end if;

  select * into v_receipt from private.market_purchase_receipts_v3
    where buyer_account_id=p_buyer_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_receipt.request_hash<>p_request_hash
      or v_receipt.offer_id<>p_offer_id
    then raise exception 'market_idempotency_conflict';end if;
    return v_receipt.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;

  if v_buyer.revision<>p_buyer_expected_revision
    or v_seller.revision<>p_seller_expected_revision
  then raise exception 'market_stale_state';end if;

  select * into v_offer from private.market_sale_offers_v3
    where offer_id=p_offer_id for update;
  if not found or v_offer.status<>'active'
    or v_offer.seller_account_id<>v_seller_account_id
    or v_offer.unit_price<>p_expected_unit_price
    or v_offer.quantity<>p_expected_quantity
  then raise exception 'market_offer_not_available';end if;

  select * into v_hold from private.market_custody_holds_v1
    where hold_id=v_offer.source_hold_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_hold.status<>'held' or v_hold.expires_at<=now()
    or v_hold.held_quantity<>v_offer.quantity
  then raise exception 'market_hold_not_available';end if;
  select * into v_asset from private.market_custody_assets_v1
    where asset_id=v_hold.asset_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_asset.verification_state<>'verified'
    or v_asset.source_bound
    or v_asset.asset_kind not in ('resource','gem')
    or v_asset.exact_instance_id is not null
    or v_asset.quantity<>v_offer.quantity
    or v_asset.held_quantity<>v_offer.quantity
  then raise exception 'market_asset_not_eligible';end if;

  if not exists(select 1 from private.market_item_policy_v1
    where item_id=v_asset.item_id and asset_kind=v_asset.asset_kind
      and tradable and binding_policy='unbound')
  then raise exception 'market_item_not_verified';end if;

  -- V16 acquisition level gate: the authenticated buyer's ACTIVE character,
  -- level derived from stored XP, must satisfy the approved source policy.
  perform private.market_assert_acquisition_level_v16(
    v_buyer.state,v_buyer.character_id::text,
    v_asset.item_id,v_asset.asset_kind,null,'purchase');

  v_stack:=v_asset.immutable_attributes->'stack';
  if pg_catalog.jsonb_typeof(v_stack) is distinct from 'object'
    or v_stack->>'itemId' is distinct from v_asset.item_id
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_stack) as k(key)
       where k.key not in ('itemId','quantity'))
  then raise exception 'market_purchase_payload_invalid';end if;
  v_stack:=pg_catalog.jsonb_set(v_stack,'{quantity}',
    pg_catalog.to_jsonb(v_offer.quantity),true);

  -- Reconcile buyer/seller Gold across all THREE authoritative surfaces:
  -- current game snapshot, relational wallet and characters projection.
  -- Stale, missing, wrong-owner, malformed, or out-of-safe-integer accounts
  -- fail closed. No implicit wallet creation or trust in client Gold.
  if v_buyer.character_id is null or v_seller.character_id is null
    or v_buyer.state#>>'{character,id}' is distinct from v_buyer.character_id::text
    or v_seller.state#>>'{character,id}' is distinct from v_seller.character_id::text
    or pg_catalog.jsonb_typeof(v_buyer.state#>'{character,gold}') is distinct from 'number'
    or pg_catalog.jsonb_typeof(v_seller.state#>'{character,gold}') is distinct from 'number'
    or coalesce(v_buyer.state#>>'{character,gold}','') !~ '^[0-9]{1,16}$'
    or coalesce(v_seller.state#>>'{character,gold}','') !~ '^[0-9]{1,16}$'
  then raise exception 'market_wallet_identity_unverified';end if;
  v_buyer_gold:=(v_buyer.state#>>'{character,gold}')::bigint;
  v_seller_gold:=(v_seller.state#>>'{character,gold}')::bigint;

  select gold into v_buyer_wallet from public.character_wallets
    where character_id=v_buyer.character_id for update;
  if not found then raise exception 'market_buyer_wallet_missing';end if;
  select gold into v_seller_wallet from public.character_wallets
    where character_id=v_seller.character_id for update;
  if not found then raise exception 'market_seller_wallet_missing';end if;
  select gold into v_buyer_profile_gold from public.characters
    where id=v_buyer.character_id and account_id=p_buyer_account_id for update;
  if not found then raise exception 'market_buyer_character_not_owned';end if;
  select gold into v_seller_profile_gold from public.characters
    where id=v_seller.character_id and account_id=v_seller_account_id for update;
  if not found then raise exception 'market_seller_character_not_owned';end if;

  if v_buyer_gold is distinct from v_buyer_wallet
    or v_buyer_gold is distinct from v_buyer_profile_gold
    or v_seller_gold is distinct from v_seller_wallet
    or v_seller_gold is distinct from v_seller_profile_gold
    or v_buyer_gold>9007199254740991
    or v_seller_gold>9007199254740991
  then raise exception 'market_wallet_not_reconciled';end if;

  if v_offer.unit_price::numeric*v_offer.quantity::numeric>1000000000000000
  then raise exception 'market_purchase_exceeds_limit';end if;
  -- Before touching either wallet, reject stale/unapproved item bands,
  -- quantities and ambiguous settlement pricing.
  if not private.market_offer_price_valid_v10(
       v_asset.item_id,v_asset.asset_kind,v_asset.immutable_attributes,v_offer.unit_price)
    or not private.market_listing_lot_valid_v11(
       v_asset.item_id,v_asset.asset_kind,v_offer.quantity)
  then raise exception 'market_settlement_policy_changed';end if;
  v_gross:=(v_offer.unit_price::numeric*v_offer.quantity::numeric)::bigint;
  v_tax:=private.market_sale_tax_quote_v11(v_gross);
  if v_tax->>'valid' is distinct from 'true'
  then raise exception 'market_tax_quote_invalid';end if;
  v_fee:=(v_tax->>'feeGold')::bigint;
  v_payout:=(v_tax->>'sellerGold')::bigint;
  if v_gross is distinct from v_fee+v_payout or v_fee<1 or v_payout<1
  then raise exception 'market_gold_conservation_failed';end if;
  if v_buyer_gold<v_gross
  then raise exception 'market_insufficient_gold';end if;
  if v_seller_gold>9007199254740991-v_payout
  then raise exception 'market_seller_gold_overflow';end if;
  v_new_buyer_gold:=v_buyer_gold-v_gross;
  v_new_seller_gold:=v_seller_gold+v_payout;

  -- Gold conservation: buyer -gross, seller +net, fee destroyed. The
  -- durable settlement ledger records gross=fee+net atomically.
  insert into private.market_gold_intents_v2(
    source_hold_id,buyer_account_id,seller_account_id,buyer_character_id,
    unit_price,quantity,gross_gold,fee_gold,seller_payout_gold,status
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,v_buyer.character_id,
    v_offer.unit_price,v_offer.quantity,v_gross,v_fee,v_payout,'settled'
  );

  -- Delivery ownership is durable BEFORE the seller gets paid. All rows and
  -- Gold changes roll back together on any error.
  insert into private.market_purchase_deliveries_v3(
    source_hold_id,buyer_account_id,seller_account_id,item_id,asset_kind,
    quantity,stack_payload
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,
    v_asset.item_id,v_asset.asset_kind,v_offer.quantity,v_stack
  ) returning delivery_id into v_delivery_id;

  update public.character_wallets
    set gold=v_new_buyer_gold,updated_at=now()
    where character_id=v_buyer.character_id and gold=v_buyer_gold;
  if not found then raise exception 'market_buyer_wallet_changed';end if;
  update public.character_wallets
    set gold=v_new_seller_gold,updated_at=now()
    where character_id=v_seller.character_id and gold=v_seller_gold;
  if not found then raise exception 'market_seller_wallet_changed';end if;
  update public.characters
    set gold=v_new_buyer_gold,updated_at=now()
    where id=v_buyer.character_id and account_id=p_buyer_account_id;
  update public.characters
    set gold=v_new_seller_gold,updated_at=now()
    where id=v_seller.character_id and account_id=v_seller_account_id;

  update public.online_game_states set
    state=pg_catalog.jsonb_set(v_buyer.state,'{character,gold}',
      pg_catalog.to_jsonb(v_new_buyer_gold),false),
    revision=v_buyer.revision+1,updated_at=now()
    where account_id=p_buyer_account_id and revision=v_buyer.revision;
  if not found then raise exception 'market_buyer_state_changed';end if;
  update public.online_game_states set
    state=pg_catalog.jsonb_set(v_seller.state,'{character,gold}',
      pg_catalog.to_jsonb(v_new_seller_gold),false),
    revision=v_seller.revision+1,updated_at=now()
    where account_id=v_seller_account_id and revision=v_seller.revision;
  if not found then raise exception 'market_seller_state_changed';end if;

  update private.market_custody_holds_v1
    set status='settled',closed_at=now()
    where hold_id=v_hold.hold_id and status='held';
  if not found then raise exception 'market_hold_not_available';end if;
  update private.market_custody_assets_v1
    set held_quantity=0,updated_at=now()
    where asset_id=v_asset.asset_id and held_quantity=v_offer.quantity;
  if not found then raise exception 'market_asset_not_eligible';end if;
  update private.market_sale_offers_v3
    set status='sold',sold_at=now()
    where offer_id=v_offer.offer_id and status='active';
  if not found then raise exception 'market_offer_not_available';end if;

  v_result:=pg_catalog.jsonb_build_object(
    'offerId',v_offer.offer_id,'deliveryId',v_delivery_id,
    'buyerAccountId',p_buyer_account_id,'sellerAccountId',v_seller_account_id,
    'quantity',v_offer.quantity,'unitPrice',v_offer.unit_price,
    'goldSpent',v_gross,'sellerGoldReceived',v_payout,'feeGold',v_fee,'taxBasisPoints',500,
    'buyerRevision',v_buyer.revision+1,'sellerRevision',v_seller.revision+1,
    'itemStatus','pending_delivery','replayed',false);
  insert into private.market_purchase_receipts_v3(
    buyer_account_id,idempotency_key,request_hash,offer_id,result
  ) values(p_buyer_account_id,p_idempotency_key,p_request_hash,p_offer_id,v_result);

  return v_result;
end;
$market_purchase$;

create or replace function private.market_purchase_equipment_offer_v9(
  p_buyer_account_id uuid,
  p_offer_id uuid,
  p_expected_unit_price bigint,
  p_expected_quantity integer,
  p_buyer_expected_revision bigint,
  p_seller_expected_revision bigint,
  p_idempotency_key text,
  p_request_hash text
) returns jsonb
language plpgsql volatile security invoker set search_path=''
as $market_purchase$
declare
  v_seller_account_id uuid;
  v_offer private.market_sale_offers_v3%rowtype;
  v_receipt private.market_purchase_receipts_v3%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
  v_gear private.market_equipment_escrows_v8%rowtype;
  v_buyer public.online_game_states%rowtype;
  v_seller public.online_game_states%rowtype;
  v_buyer_wallet bigint;
  v_seller_wallet bigint;
  v_buyer_gold bigint;
  v_seller_gold bigint;
  v_buyer_profile_gold bigint;
  v_seller_profile_gold bigint;
  v_new_buyer_gold bigint;
  v_new_seller_gold bigint;
  v_gross bigint;
  v_fee bigint;
  v_payout bigint;
  v_tax jsonb;
  v_stack jsonb;
  v_delivery_id uuid;
  v_result jsonb;
begin
  if p_buyer_account_id is null or p_offer_id is null
    or p_buyer_expected_revision is null or p_buyer_expected_revision<0
    or p_seller_expected_revision is null or p_seller_expected_revision<0
    or p_expected_unit_price is null or p_expected_unit_price<1
    or p_expected_quantity is null or p_expected_quantity<>1
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'invalid_market_purchase_request';end if;

  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  if not exists(select 1 from private.market_equipment_guard_v8 where singleton and equipment_transfers_enabled)
  then raise exception 'market_disabled';end if;

  -- Initial offer lookup is only a lock-order hint. After both account locks,
  -- the exact offer identity and status are reloaded FOR UPDATE.
  select seller_account_id into v_seller_account_id
  from private.market_sale_offers_v3 where offer_id=p_offer_id;
  if not found then raise exception 'market_offer_not_found';end if;
  if p_buyer_account_id=v_seller_account_id
  then raise exception 'market_self_trade_denied';end if;

  -- Existing gameplay commits take a party-account advisory transaction lock.
  -- Strict UUID lexical order prevents A->B / B->A deadlocks for buyers/sellers.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||least(p_buyer_account_id::text,v_seller_account_id::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||greatest(p_buyer_account_id::text,v_seller_account_id::text),0));

  select * into v_buyer from public.online_game_states
    where account_id=p_buyer_account_id for update;
  select * into v_seller from public.online_game_states
    where account_id=v_seller_account_id for update;
  if v_buyer.state is null or v_seller.state is null
  then raise exception 'market_account_state_missing';end if;

  select * into v_receipt from private.market_purchase_receipts_v3
    where buyer_account_id=p_buyer_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_receipt.request_hash<>p_request_hash
      or v_receipt.offer_id<>p_offer_id
    then raise exception 'market_idempotency_conflict';end if;
    return v_receipt.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;

  if v_buyer.revision<>p_buyer_expected_revision
    or v_seller.revision<>p_seller_expected_revision
  then raise exception 'market_stale_state';end if;

  select * into v_offer from private.market_sale_offers_v3
    where offer_id=p_offer_id for update;
  if not found or v_offer.status<>'active'
    or v_offer.seller_account_id<>v_seller_account_id
    or v_offer.unit_price<>p_expected_unit_price
    or v_offer.quantity<>p_expected_quantity
  then raise exception 'market_offer_not_available';end if;

  select * into v_hold from private.market_custody_holds_v1
    where hold_id=v_offer.source_hold_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_hold.status<>'held' or v_hold.expires_at<=now()
    or v_hold.held_quantity<>v_offer.quantity
  then raise exception 'market_hold_not_available';end if;
  select * into v_asset from private.market_custody_assets_v1
    where asset_id=v_hold.asset_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_asset.verification_state<>'verified'
    or v_asset.source_bound
    or v_asset.asset_kind<>'equipment'
    or v_asset.exact_instance_id is null
    or v_asset.quantity<>v_offer.quantity
    or v_asset.held_quantity<>v_offer.quantity
  then raise exception 'market_asset_not_eligible';end if;

  if not exists(select 1 from private.market_item_policy_v1
    where item_id=v_asset.item_id and asset_kind=v_asset.asset_kind
      and tradable and binding_policy='unbound')
  then raise exception 'market_item_not_verified';end if;

  select * into v_gear from private.market_equipment_escrows_v8
    where source_hold_id=v_hold.hold_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_gear.status<>'held'
    or v_gear.asset_id<>v_asset.asset_id
    or v_gear.exact_instance_id<>v_asset.exact_instance_id
    or v_gear.item_id<>v_asset.item_id
    or v_gear.exact_receipt is distinct from v_asset.immutable_attributes->'exactReceipt'
    or v_offer.quantity<>1
  then raise exception 'market_equipment_custody_invalid';end if;

  -- V16 acquisition level gate on the PERSISTED rolled rarity of the exact
  -- escrowed receipt, never a tier default or an asking-price inference.
  perform private.market_assert_acquisition_level_v16(
    v_buyer.state,v_buyer.character_id::text,
    v_gear.item_id,'equipment',v_gear.exact_receipt->>'rarity','purchase');
  v_stack:=v_asset.immutable_attributes->'stack';
  if pg_catalog.jsonb_typeof(v_stack) is distinct from 'object'
    or v_stack->>'itemId' is distinct from v_gear.item_id
    or v_stack->>'instanceId' is distinct from v_gear.exact_instance_id
    or v_stack->>'quantity' is distinct from '1'
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_stack) k(key)
       where k.key not in ('itemId','quantity','instanceId'))
    or v_gear.exact_receipt->>'id' is distinct from v_gear.exact_instance_id
    or v_gear.exact_receipt->>'itemId' is distinct from v_gear.item_id
    or v_gear.exact_receipt->>'ownerCharacterId'
       is distinct from v_gear.original_owner_character_id
  then raise exception 'market_equipment_payload_invalid';end if;
  -- Do not take Gold if the buyer's account receipt ledger cannot hold
  -- the exact purchased copy, even when no duplicate instance ID exists.
  if pg_catalog.jsonb_typeof(v_buyer.state#>'{account,craftedGearInstances}')
       is distinct from 'array'
    or pg_catalog.jsonb_array_length(v_buyer.state#>'{account,craftedGearInstances}')>=500
  then raise exception 'market_equipment_buyer_ledger_unavailable';end if;
  -- Recheck every socket against the current curated policy at settlement;
  -- a policy revoked while an offer waits must halt the sale.
  if (v_gear.exact_receipt#>>'{enhancement,statGemId}' is not null
      and not exists(select 1 from private.market_item_policy_v1
        where item_id=v_gear.exact_receipt#>>'{enhancement,statGemId}'
          and asset_kind='gem' and tradable and binding_policy='unbound'))
    or (v_gear.exact_receipt#>>'{enhancement,effectGemId}' is not null
      and not exists(select 1 from private.market_item_policy_v1
        where item_id=v_gear.exact_receipt#>>'{enhancement,effectGemId}'
          and asset_kind='gem' and tradable and binding_policy='unbound'))
  then raise exception 'market_equipment_socket_policy_changed';end if;

  -- Reject known account-wide collisions before charging Gold.
  if pg_catalog.jsonb_path_exists(v_buyer.state,
        '$.**.stacks[*] ? (@.instanceId == $id)',
        pg_catalog.jsonb_build_object('id',v_gear.exact_instance_id))
    or pg_catalog.jsonb_path_exists(v_buyer.state,
        '$.**.equipmentInstanceIds.* ? (@ == $id)',
        pg_catalog.jsonb_build_object('id',v_gear.exact_instance_id))
    or exists(
      select 1 from pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(v_buyer.state#>'{account,craftedGearInstances}')='array'
          then v_buyer.state#>'{account,craftedGearInstances}'
          else '[]'::jsonb end) e(value)
      where e.value->>'id'=v_gear.exact_instance_id)
  then raise exception 'market_equipment_buyer_identity_collision';end if;

  -- Reconcile buyer/seller Gold across all THREE authoritative surfaces:
  -- current game snapshot, relational wallet and characters projection.
  -- Stale, missing, wrong-owner, malformed, or out-of-safe-integer accounts
  -- fail closed. No implicit wallet creation or trust in client Gold.
  if v_buyer.character_id is null or v_seller.character_id is null
    or v_buyer.state#>>'{character,id}' is distinct from v_buyer.character_id::text
    or v_seller.state#>>'{character,id}' is distinct from v_seller.character_id::text
    or pg_catalog.jsonb_typeof(v_buyer.state#>'{character,gold}') is distinct from 'number'
    or pg_catalog.jsonb_typeof(v_seller.state#>'{character,gold}') is distinct from 'number'
    or coalesce(v_buyer.state#>>'{character,gold}','') !~ '^[0-9]{1,16}$'
    or coalesce(v_seller.state#>>'{character,gold}','') !~ '^[0-9]{1,16}$'
  then raise exception 'market_wallet_identity_unverified';end if;
  v_buyer_gold:=(v_buyer.state#>>'{character,gold}')::bigint;
  v_seller_gold:=(v_seller.state#>>'{character,gold}')::bigint;

  select gold into v_buyer_wallet from public.character_wallets
    where character_id=v_buyer.character_id for update;
  if not found then raise exception 'market_buyer_wallet_missing';end if;
  select gold into v_seller_wallet from public.character_wallets
    where character_id=v_seller.character_id for update;
  if not found then raise exception 'market_seller_wallet_missing';end if;
  select gold into v_buyer_profile_gold from public.characters
    where id=v_buyer.character_id and account_id=p_buyer_account_id for update;
  if not found then raise exception 'market_buyer_character_not_owned';end if;
  select gold into v_seller_profile_gold from public.characters
    where id=v_seller.character_id and account_id=v_seller_account_id for update;
  if not found then raise exception 'market_seller_character_not_owned';end if;

  if v_buyer_gold is distinct from v_buyer_wallet
    or v_buyer_gold is distinct from v_buyer_profile_gold
    or v_seller_gold is distinct from v_seller_wallet
    or v_seller_gold is distinct from v_seller_profile_gold
    or v_buyer_gold>9007199254740991
    or v_seller_gold>9007199254740991
  then raise exception 'market_wallet_not_reconciled';end if;

  if v_offer.unit_price::numeric*v_offer.quantity::numeric>1000000000000000
  then raise exception 'market_purchase_exceeds_limit';end if;
  -- Before touching either wallet, reject stale/unapproved item bands,
  -- quantities and ambiguous settlement pricing.
  if not private.market_offer_price_valid_v10(
       v_asset.item_id,v_asset.asset_kind,v_asset.immutable_attributes,v_offer.unit_price)
    or not private.market_listing_lot_valid_v11(
       v_asset.item_id,v_asset.asset_kind,v_offer.quantity)
  then raise exception 'market_settlement_policy_changed';end if;
  v_gross:=(v_offer.unit_price::numeric*v_offer.quantity::numeric)::bigint;
  v_tax:=private.market_sale_tax_quote_v11(v_gross);
  if v_tax->>'valid' is distinct from 'true'
  then raise exception 'market_tax_quote_invalid';end if;
  v_fee:=(v_tax->>'feeGold')::bigint;
  v_payout:=(v_tax->>'sellerGold')::bigint;
  if v_gross is distinct from v_fee+v_payout or v_fee<1 or v_payout<1
  then raise exception 'market_gold_conservation_failed';end if;
  if v_buyer_gold<v_gross
  then raise exception 'market_insufficient_gold';end if;
  if v_seller_gold>9007199254740991-v_payout
  then raise exception 'market_seller_gold_overflow';end if;
  v_new_buyer_gold:=v_buyer_gold-v_gross;
  v_new_seller_gold:=v_seller_gold+v_payout;

  -- Gold conservation: buyer -gross, seller +net, fee destroyed. The
  -- durable settlement ledger records gross=fee+net atomically.
  insert into private.market_gold_intents_v2(
    source_hold_id,buyer_account_id,seller_account_id,buyer_character_id,
    unit_price,quantity,gross_gold,fee_gold,seller_payout_gold,status
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,v_buyer.character_id,
    v_offer.unit_price,v_offer.quantity,v_gross,v_fee,v_payout,'settled'
  );

  -- Delivery ownership is durable BEFORE the seller gets paid. All rows and
  -- Gold changes roll back together on any error.
  insert into private.market_equipment_purchase_deliveries_v9(
    source_hold_id,buyer_account_id,seller_account_id,
    exact_instance_id,item_id,stack_payload,receipt_payload
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,
    v_gear.exact_instance_id,v_gear.item_id,v_stack,v_gear.exact_receipt
  ) returning delivery_id into v_delivery_id;

  update public.character_wallets
    set gold=v_new_buyer_gold,updated_at=now()
    where character_id=v_buyer.character_id and gold=v_buyer_gold;
  if not found then raise exception 'market_buyer_wallet_changed';end if;
  update public.character_wallets
    set gold=v_new_seller_gold,updated_at=now()
    where character_id=v_seller.character_id and gold=v_seller_gold;
  if not found then raise exception 'market_seller_wallet_changed';end if;
  update public.characters
    set gold=v_new_buyer_gold,updated_at=now()
    where id=v_buyer.character_id and account_id=p_buyer_account_id;
  update public.characters
    set gold=v_new_seller_gold,updated_at=now()
    where id=v_seller.character_id and account_id=v_seller_account_id;

  update public.online_game_states set
    state=pg_catalog.jsonb_set(v_buyer.state,'{character,gold}',
      pg_catalog.to_jsonb(v_new_buyer_gold),false),
    revision=v_buyer.revision+1,updated_at=now()
    where account_id=p_buyer_account_id and revision=v_buyer.revision;
  if not found then raise exception 'market_buyer_state_changed';end if;
  update public.online_game_states set
    state=pg_catalog.jsonb_set(v_seller.state,'{character,gold}',
      pg_catalog.to_jsonb(v_new_seller_gold),false),
    revision=v_seller.revision+1,updated_at=now()
    where account_id=v_seller_account_id and revision=v_seller.revision;
  if not found then raise exception 'market_seller_state_changed';end if;

  update private.market_custody_holds_v1
    set status='settled',closed_at=now()
    where hold_id=v_hold.hold_id and status='held';
  if not found then raise exception 'market_hold_not_available';end if;
  update private.market_custody_assets_v1
    set held_quantity=0,updated_at=now()
    where asset_id=v_asset.asset_id and held_quantity=v_offer.quantity;
  if not found then raise exception 'market_asset_not_eligible';end if;
  update private.market_equipment_escrows_v8
    set status='sold',closed_at=now()
    where source_hold_id=v_hold.hold_id and status='held';
  if not found then raise exception 'market_equipment_custody_invalid';end if;

  update private.market_sale_offers_v3
    set status='sold',sold_at=now()
    where offer_id=v_offer.offer_id and status='active';
  if not found then raise exception 'market_offer_not_available';end if;

  v_result:=pg_catalog.jsonb_build_object(
    'offerId',v_offer.offer_id,'deliveryId',v_delivery_id,
    'buyerAccountId',p_buyer_account_id,'sellerAccountId',v_seller_account_id,
    'quantity',v_offer.quantity,'unitPrice',v_offer.unit_price,
    'goldSpent',v_gross,'sellerGoldReceived',v_payout,'feeGold',v_fee,'taxBasisPoints',500,
    'buyerRevision',v_buyer.revision+1,'sellerRevision',v_seller.revision+1,
    'itemStatus','pending_equipment_delivery','instanceId',v_gear.exact_instance_id,'replayed',false);
  insert into private.market_purchase_receipts_v3(
    buyer_account_id,idempotency_key,request_hash,offer_id,result
  ) values(p_buyer_account_id,p_idempotency_key,p_request_hash,p_offer_id,v_result);

  return v_result;
end;
$market_purchase$;

create or replace function private.market_claim_purchase_delivery_v4(
  p_account_id uuid,
  p_delivery_id uuid,
  p_expected_revision bigint,
  p_destination_location text,
  p_destination_character_id text,
  p_idempotency_key text,
  p_request_hash text
) returns jsonb
language plpgsql volatile security invoker set search_path=''
as $market_claim_purchase$
declare
  v_state public.online_game_states%rowtype;
  v_delivery private.market_purchase_deliveries_v3%rowtype;
  v_receipt private.market_action_receipts_v2%rowtype;
  v_origin_hold private.market_custody_holds_v1%rowtype;
  v_stacks_path text[];
  v_stacks jsonb;
  v_existing jsonb;
  v_payload jsonb;
  v_next_stacks jsonb;
  v_next_state jsonb;
  v_capacity bigint;
  v_existing_qty bigint;
  v_target_ordinal bigint;
  v_new_qty bigint;
  v_ordinal bigint;
  v_result jsonb;
  v_created_slot boolean:=false;
begin
  if p_account_id is null or p_delivery_id is null
    or p_expected_revision is null or p_expected_revision<0
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
    or p_destination_location is null
    or p_destination_location not in ('inventory','bank','gem_pouch')
    or (p_destination_location='inventory' and p_destination_character_id is null)
    or (p_destination_location<>'inventory' and p_destination_character_id is not null)
  then raise exception 'invalid_market_claim_request';end if;

  -- Keep all return claims unavailable until end-to-end market release.
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
  select * into v_state from public.online_game_states
    where account_id=p_account_id for update;
  if not found or v_state.state is null
  then raise exception 'market_claim_account_missing';end if;

  select * into v_receipt from private.market_action_receipts_v2
    where owner_account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_receipt.action<>'claim_purchase'
      or v_receipt.request_hash<>p_request_hash
    then raise exception 'market_idempotency_conflict';end if;
    return v_receipt.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;

  if v_state.revision<>p_expected_revision
  then raise exception 'market_stale_state';end if;

  select * into v_delivery from private.market_purchase_deliveries_v3
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id for update;
  if not found then raise exception 'market_purchase_delivery_not_owned';end if;
  if v_delivery.status<>'pending' then raise exception 'market_purchase_delivery_already_claimed';end if;

  select * into v_origin_hold from private.market_custody_holds_v1
    where hold_id=v_delivery.source_hold_id and owner_account_id=v_delivery.seller_account_id;
  if not found or v_origin_hold.status<>'settled'
    or v_origin_hold.held_quantity<>v_delivery.quantity
  then raise exception 'market_purchase_not_verified';end if;
  if v_delivery.asset_kind not in ('resource','gem')
    or (p_destination_location='gem_pouch' and v_delivery.asset_kind<>'gem')
    or v_delivery.quantity<1 or v_delivery.quantity>2147483647
  then raise exception 'market_purchase_storage_invalid';end if;

  v_payload:=v_delivery.stack_payload;
  if pg_catalog.jsonb_typeof(v_payload) is distinct from 'object'
    or v_payload->>'itemId' is distinct from v_delivery.item_id
    or pg_catalog.jsonb_typeof(v_payload->'quantity') is distinct from 'number'
    or v_payload->>'quantity' is distinct from v_delivery.quantity::text
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_payload) as k(key)
      where k.key not in ('itemId','quantity'))
  then raise exception 'market_purchase_payload_unverified';end if;

  -- Resolve a valid holder and exact authoritative storage path, including
  -- inactive characters, without trusting a client-supplied state snapshot.
  v_stacks_path:=private.market_source_stack_path_v2(
    v_state.state,p_destination_location,p_destination_character_id,0);
  if v_stacks_path is null then raise exception 'market_claim_character_missing';end if;

  -- V16: the RECIPIENT must also satisfy the requirement, so a purchase cannot
  -- be routed to an ineligible character. The delivery stays pending.
  perform private.market_assert_acquisition_level_v16(
    v_state.state,
    coalesce(p_destination_character_id,v_state.state#>>'{character,id}'),
    v_delivery.item_id,v_delivery.asset_kind,null,'claim');
  v_stacks_path:=v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1];
  v_stacks:=v_state.state#>v_stacks_path;
  if pg_catalog.jsonb_typeof(v_stacks) is distinct from 'array'
  then raise exception 'market_destination_not_initialized';end if;

  if p_destination_location='inventory' then
    v_capacity:=(v_state.state#>>(v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1]
      ||array['capacity']))::bigint;
  else
    v_capacity:=(v_state.state#>>(v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1]
      ||array['capacity']))::bigint;
  end if;
  -- Strict finite slot bound. No capacity multiplier or auto-upgrade.
  if v_capacity is null or v_capacity<1 or v_capacity>1000
  then raise exception 'market_storage_capacity_unverified';end if;

  -- Any existing stack with extra ownership/binding metadata is ambiguous.
  -- Refuse the entire claim, rather than merging with a legacy instance.
  for v_existing,v_ordinal in
    select element.value,element.ordinality
    from pg_catalog.jsonb_array_elements(v_stacks)
      with ordinality as element(value,ordinality)
    where element.value->>'itemId'=v_delivery.item_id
  loop
    if pg_catalog.jsonb_typeof(v_existing) is distinct from 'object'
      or pg_catalog.jsonb_typeof(v_existing->'quantity') is distinct from 'number'
      or coalesce(v_existing->>'quantity','') !~ '^[0-9]{1,10}$'
      or exists(select 1 from pg_catalog.jsonb_object_keys(v_existing) as k(key)
        where k.key not in ('itemId','quantity'))
    then raise exception 'market_destination_stack_unverified';end if;
    v_existing_qty:=(v_existing->>'quantity')::bigint;
    if v_existing_qty<1 or v_existing_qty>2147483647
    then raise exception 'market_destination_stack_unverified';end if;
    -- Exactly one plain matching stack; duplicate matches fail closed.
    if v_target_ordinal is not null
    then raise exception 'market_destination_duplicate_stacks';end if;
    v_target_ordinal:=v_ordinal-1;
  end loop;

  if v_target_ordinal is not null then
    v_new_qty:=v_existing_qty+v_delivery.quantity;
    if v_new_qty>2147483647
    then raise exception 'market_destination_quantity_overflow';end if;
    v_next_stacks:=pg_catalog.jsonb_set(
      v_stacks,array[v_target_ordinal::text,'quantity'],
      pg_catalog.to_jsonb(v_new_qty::integer),false);
  else
    if pg_catalog.jsonb_array_length(v_stacks)>=v_capacity
    then raise exception 'market_destination_full';end if;
    v_next_stacks:=v_stacks||pg_catalog.jsonb_build_array(v_payload);
    v_created_slot:=true;
  end if;

  v_next_state:=pg_catalog.jsonb_set(v_state.state,v_stacks_path,v_next_stacks,false);
  update public.online_game_states
    set state=v_next_state,revision=v_state.revision+1,updated_at=now()
    where account_id=p_account_id and revision=v_state.revision;
  if not found then raise exception 'market_stale_state';end if;

  update private.market_purchase_deliveries_v3
    set status='claimed',claimed_at=now(),
      destination_location=p_destination_location,
      destination_character_id=p_destination_character_id,
      destination_revision=v_state.revision+1
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id
      and status='pending';
  if not found then raise exception 'market_purchase_delivery_already_claimed';end if;

  v_result:=pg_catalog.jsonb_build_object(
    'deliveryId',p_delivery_id,'quantity',v_delivery.quantity,
    'itemId',v_delivery.item_id,'destination',p_destination_location,
    'newRevision',v_state.revision+1,'createdSlot',v_created_slot,
    'replayed',false);
  insert into private.market_action_receipts_v2(
    owner_account_id,idempotency_key,request_hash,action,result)
    values(p_account_id,p_idempotency_key,p_request_hash,'claim_purchase',v_result);
  return v_result;
end;
$market_claim_purchase$;

create or replace function private.market_claim_equipment_purchase_v9(
  p_account_id uuid,p_delivery_id uuid,p_expected_revision bigint,
  p_location text,p_holder text,p_idempotency_key text,p_request_hash text
) returns jsonb
language plpgsql volatile security invoker set search_path=''
as $market_gear_claim$
declare
  v_game public.online_game_states%rowtype;
  v_delivery private.market_equipment_purchase_deliveries_v9%rowtype;
  v_gear private.market_equipment_escrows_v8%rowtype;
  v_action private.market_action_receipts_v2%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
  v_path text[];
  v_stack_path text[];
  v_stacks jsonb;
  v_records jsonb;
  v_next_state jsonb;
  v_capacity bigint;
  v_receipt_owner text;
  v_result jsonb;
  v_rebound_receipt jsonb;
  v_holder_count bigint;
  v_storage_holder text;
begin
  if p_account_id is null or p_delivery_id is null
    or p_expected_revision is null or p_expected_revision<0
    or p_location is null or p_location not in ('inventory','bank','equipment_pouch')
    or p_holder is null or length(p_holder)=0
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'market_equipment_invalid_claim';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
       where singleton and trading_enabled and snapshot_bridge_ready)
    or not exists(select 1 from private.market_equipment_guard_v8
       where singleton and equipment_transfers_enabled)
  then raise exception 'market_disabled';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
  select * into v_game from public.online_game_states
    where account_id=p_account_id for update;
  if not found or v_game.state is null then raise exception 'market_state_missing';end if;
  select * into v_action from private.market_action_receipts_v2
    where owner_account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_action.action<>'claim_equipment_purchase'
      or v_action.request_hash<>p_request_hash
      or v_action.result->>'deliveryId' is distinct from p_delivery_id::text
      or v_action.result->>'sourceRevision' is distinct from p_expected_revision::text
      or v_action.result->>'destination' is distinct from p_location
      or v_action.result->>'destinationCharacterId' is distinct from p_holder
    then raise exception 'market_idempotency_conflict';end if;
    return v_action.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;
  if v_game.revision<>p_expected_revision
  then raise exception 'market_stale_state';end if;
  select * into v_delivery from private.market_equipment_purchase_deliveries_v9
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id for update;
  if not found then raise exception 'market_equipment_delivery_not_owned';end if;
  if v_delivery.status<>'pending'
  then raise exception 'market_equipment_delivery_already_claimed';end if;

  select * into v_gear from private.market_equipment_escrows_v8
    where source_hold_id=v_delivery.source_hold_id
      and owner_account_id=v_delivery.seller_account_id for update;
  if not found or v_gear.status<>'sold'
    or v_gear.exact_instance_id is distinct from v_delivery.exact_instance_id
    or v_gear.item_id is distinct from v_delivery.item_id
    or v_gear.exact_receipt is distinct from v_delivery.receipt_payload
  then raise exception 'market_equipment_return_ledger_mismatch';end if;
  select * into v_hold from private.market_custody_holds_v1
    where hold_id=v_gear.source_hold_id and owner_account_id=v_delivery.seller_account_id;
  select * into v_asset from private.market_custody_assets_v1
    where asset_id=v_gear.asset_id and owner_account_id=v_delivery.seller_account_id;
  if v_hold.status<>'settled' or v_hold.held_quantity<>1
    or v_asset.asset_kind<>'equipment' or v_asset.held_quantity<>0
    or v_asset.immutable_attributes->'exactReceipt' is distinct from v_delivery.receipt_payload
    or v_asset.immutable_attributes->'stack' is distinct from v_delivery.stack_payload
  then raise exception 'market_equipment_return_ledger_mismatch';end if;

  if v_delivery.receipt_payload->>'id' is distinct from v_delivery.exact_instance_id
    or v_delivery.receipt_payload->>'itemId' is distinct from v_delivery.item_id
    or v_delivery.receipt_payload->>'ownerCharacterId' is distinct from v_gear.original_owner_character_id
    or v_delivery.stack_payload->>'instanceId' is distinct from v_delivery.exact_instance_id
    or v_delivery.stack_payload->>'itemId' is distinct from v_delivery.item_id
    or v_delivery.stack_payload->>'quantity' is distinct from '1'
  then raise exception 'market_equipment_return_payload_invalid';end if;

  -- A buyer chooses one of their own active/inactive characters; the Forge
  -- receipt is rebound to that exact ID, with every other attribute intact.
  select count(*) into v_holder_count from (
    select v_game.state->'character' as character
    union all
    select other.value->'character'
      from pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(v_game.state->'otherCharacters')='array'
        then v_game.state->'otherCharacters' else '[]'::jsonb end) other
  ) owned where owned.character->>'id'=p_holder;
  if v_holder_count<>1
  then raise exception 'market_equipment_buyer_character_not_owned';end if;

  -- V16: market-acquired gear may not be claimed onto a character below the
  -- acquisition requirement. The holder above is already proven account-owned.
  -- Nothing is granted on failure; the delivery stays pending.
  perform private.market_assert_acquisition_level_v16(
    v_game.state,p_holder,v_delivery.item_id,'equipment',
    v_delivery.receipt_payload->>'rarity','claim');
  v_receipt_owner:=v_gear.original_owner_character_id;
  if v_delivery.receipt_payload->>'ownerCharacterId' is distinct from v_receipt_owner
  then raise exception 'market_equipment_return_payload_invalid';end if;
  v_rebound_receipt:=pg_catalog.jsonb_set(
    v_delivery.receipt_payload,'{ownerCharacterId}',pg_catalog.to_jsonb(p_holder),false);
  v_storage_holder:=case when p_location='bank' then null else p_holder end;
  v_records:=v_game.state#>'{account,craftedGearInstances}';
  if pg_catalog.jsonb_typeof(v_records) is distinct from 'array'
    or pg_catalog.jsonb_array_length(v_records)>=500
    or exists(select 1 from pg_catalog.jsonb_array_elements(v_records) e(value)
       where e.value->>'id'=v_delivery.exact_instance_id)
    or pg_catalog.jsonb_path_exists(v_game.state,
      '$.**.stacks[*] ? (@.instanceId == $inst)',
      pg_catalog.jsonb_build_object('inst',v_delivery.exact_instance_id))
    or pg_catalog.jsonb_path_exists(v_game.state,
      '$.**.equipmentInstanceIds.* ? (@ == $inst)',
      pg_catalog.jsonb_build_object('inst',v_delivery.exact_instance_id))
  then raise exception 'market_equipment_destination_identity_conflict';end if;

  v_path:=private.market_source_stack_path_v2(
    v_game.state,p_location,v_storage_holder,0);
  if v_path is null then raise exception 'market_equipment_destination_character_missing';end if;
  v_stack_path:=v_path[1:pg_catalog.array_length(v_path,1)-1];
  v_stacks:=v_game.state#>v_stack_path;
  if pg_catalog.jsonb_typeof(v_stacks) is distinct from 'array'
  then raise exception 'market_equipment_destination_storage_missing';end if;
  v_capacity:=(v_game.state#>>(v_stack_path[1:pg_catalog.array_length(v_stack_path,1)-1]
    ||array['capacity']))::bigint;
  if v_capacity is null or v_capacity<1 or v_capacity>1000
  then raise exception 'market_equipment_capacity_unverified';end if;
  if pg_catalog.jsonb_array_length(v_stacks)>=v_capacity
  then raise exception 'market_equipment_destination_full';end if;

  v_next_state:=pg_catalog.jsonb_set(v_game.state,v_stack_path,
    v_stacks||pg_catalog.jsonb_build_array(v_delivery.stack_payload),false);
  v_next_state:=pg_catalog.jsonb_set(v_next_state,'{account,craftedGearInstances}',
    v_records||pg_catalog.jsonb_build_array(v_rebound_receipt),false);
  update public.online_game_states
    set state=v_next_state,revision=v_game.revision+1,updated_at=now()
    where account_id=p_account_id and revision=v_game.revision;
  if not found then raise exception 'market_stale_state';end if;
  update private.market_equipment_purchase_deliveries_v9
    set status='claimed',claimed_at=now(),destination_location=p_location,
      destination_character_id=p_holder,destination_revision=v_game.revision+1
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id
      and status='pending';
  if not found then raise exception 'market_equipment_delivery_already_claimed';end if;
  v_result:=pg_catalog.jsonb_build_object(
    'deliveryId',p_delivery_id,'instanceId',v_delivery.exact_instance_id,
    'itemId',v_delivery.item_id,'sourceRevision',p_expected_revision,
    'destination',p_location,'destinationCharacterId',p_holder,
    'newRevision',v_game.revision+1,'status','claimed','buyerCharacterId',p_holder,'replayed',false);
  insert into private.market_action_receipts_v2(
    owner_account_id,idempotency_key,request_hash,action,result)
  values(p_account_id,p_idempotency_key,p_request_hash,'claim_equipment_purchase',v_result);
  return v_result;
end;
$market_gear_claim$;

revoke all on function private.market_purchase_stack_offer_v3(
  uuid,uuid,bigint,integer,bigint,bigint,text,text
) from public,anon,authenticated,service_role;
revoke all on function private.market_purchase_equipment_offer_v9(
  uuid,uuid,bigint,integer,bigint,bigint,text,text
) from public,anon,authenticated,service_role;
revoke all on function private.market_claim_purchase_delivery_v4(
  uuid,uuid,bigint,text,text,text,text
) from public,anon,authenticated,service_role;
revoke all on function private.market_claim_equipment_purchase_v9(
  uuid,uuid,bigint,text,text,text,text
) from public,anon,authenticated,service_role;

comment on function private.market_assert_acquisition_level_v16(
  jsonb,text,text,text,text,text
) is
  'PRIVATE DISABLED: V16 market acquisition level gate. Fails closed on unknown item, unapproved tier, missing rarity, unreviewed source or unverifiable buyer XP.';

commit;
