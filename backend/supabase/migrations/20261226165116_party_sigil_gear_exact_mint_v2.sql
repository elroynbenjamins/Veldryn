-- Future exact Party gear; all chest grants remain disabled by default.
create table private.party_sigil_gear_settings_v2(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into private.party_sigil_gear_settings_v2(singleton) values(true);
create table private.party_sigil_gear_item_policy_v2(item_id text primary key references public.party_sigil_gear_pool_v1(item_id),tier smallint not null,slot text not null,preferred_stat text not null);
create table private.party_sigil_gear_roll_policy_v2(tier smallint not null,slot text not null,rarity text not null,roll_count integer not null,ranges jsonb not null,primary key(tier,slot,rarity));
-- Mirrors the canonical v11 runtime manifest. Regression compares every entry.
insert into private.party_sigil_gear_item_policy_v2 select "itemId",tier,slot,preferred from jsonb_to_recordset($policy$[{"itemId":"EQ2_PARTY_T3_CURATORS_OATH_AMULET","tier":3,"slot":"amulet","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_T3_CURATORS_OATH_RING","tier":3,"slot":"ring","preferred":"critRate"},{"itemId":"EQ2_PARTY_T3_ECHOHEART_VESTMENT_BOOTS","tier":3,"slot":"boots","preferred":"haste"},{"itemId":"EQ2_PARTY_T3_ECHOHEART_VESTMENT_CAPE","tier":3,"slot":"cape","preferred":"maxHp"},{"itemId":"EQ2_PARTY_T3_ECHOHEART_VESTMENT_GLOVES","tier":3,"slot":"gloves","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_T3_MOONFANG_PURSUIT_BOOTS","tier":3,"slot":"boots","preferred":"haste"},{"itemId":"EQ2_PARTY_T3_MOONFANG_PURSUIT_CAPE","tier":3,"slot":"cape","preferred":"critRate"},{"itemId":"EQ2_PARTY_T3_MOONFANG_PURSUIT_GLOVES","tier":3,"slot":"gloves","preferred":"critDamage"},{"itemId":"EQ2_PARTY_T3_PREDATORS_MARK_AMULET","tier":3,"slot":"amulet","preferred":"penetration"},{"itemId":"EQ2_PARTY_T3_PREDATORS_MARK_RING","tier":3,"slot":"ring","preferred":"accuracy"},{"itemId":"EQ2_PARTY_T3_RUNEBOUND_VIGIL_BOOTS","tier":3,"slot":"boots","preferred":"armor"},{"itemId":"EQ2_PARTY_T3_RUNEBOUND_VIGIL_CAPE","tier":3,"slot":"cape","preferred":"ward"},{"itemId":"EQ2_PARTY_T3_RUNEBOUND_VIGIL_GLOVES","tier":3,"slot":"gloves","preferred":"maxHp"},{"itemId":"EQ2_PARTY_T3_SMUGGLERS_GUILE_AMULET","tier":3,"slot":"amulet","preferred":"accuracy"},{"itemId":"EQ2_PARTY_T3_SMUGGLERS_GUILE_RING","tier":3,"slot":"ring","preferred":"penetration"},{"itemId":"EQ2_PARTY_T3_WARDENS_SEAL_AMULET","tier":3,"slot":"amulet","preferred":"ward"},{"itemId":"EQ2_PARTY_T3_WARDENS_SEAL_RING","tier":3,"slot":"ring","preferred":"armor"},{"itemId":"EQ2_PARTY_T3_WAYFARERS_PACT_BOOTS","tier":3,"slot":"boots","preferred":"haste"},{"itemId":"EQ2_PARTY_T3_WAYFARERS_PACT_CAPE","tier":3,"slot":"cape","preferred":"maxHp"},{"itemId":"EQ2_PARTY_T3_WAYFARERS_PACT_GLOVES","tier":3,"slot":"gloves","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_T4_CURATORS_OATH_AMULET","tier":4,"slot":"amulet","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_T4_CURATORS_OATH_RING","tier":4,"slot":"ring","preferred":"critRate"},{"itemId":"EQ2_PARTY_T4_ECHOHEART_VESTMENT_BOOTS","tier":4,"slot":"boots","preferred":"haste"},{"itemId":"EQ2_PARTY_T4_ECHOHEART_VESTMENT_CAPE","tier":4,"slot":"cape","preferred":"maxHp"},{"itemId":"EQ2_PARTY_T4_ECHOHEART_VESTMENT_GLOVES","tier":4,"slot":"gloves","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_T4_MOONFANG_PURSUIT_BOOTS","tier":4,"slot":"boots","preferred":"haste"},{"itemId":"EQ2_PARTY_T4_MOONFANG_PURSUIT_CAPE","tier":4,"slot":"cape","preferred":"critRate"},{"itemId":"EQ2_PARTY_T4_MOONFANG_PURSUIT_GLOVES","tier":4,"slot":"gloves","preferred":"critDamage"},{"itemId":"EQ2_PARTY_T4_PREDATORS_MARK_AMULET","tier":4,"slot":"amulet","preferred":"penetration"},{"itemId":"EQ2_PARTY_T4_PREDATORS_MARK_RING","tier":4,"slot":"ring","preferred":"accuracy"},{"itemId":"EQ2_PARTY_T4_RUNEBOUND_VIGIL_BOOTS","tier":4,"slot":"boots","preferred":"armor"},{"itemId":"EQ2_PARTY_T4_RUNEBOUND_VIGIL_CAPE","tier":4,"slot":"cape","preferred":"ward"},{"itemId":"EQ2_PARTY_T4_RUNEBOUND_VIGIL_GLOVES","tier":4,"slot":"gloves","preferred":"maxHp"},{"itemId":"EQ2_PARTY_T4_SMUGGLERS_GUILE_AMULET","tier":4,"slot":"amulet","preferred":"accuracy"},{"itemId":"EQ2_PARTY_T4_SMUGGLERS_GUILE_RING","tier":4,"slot":"ring","preferred":"penetration"},{"itemId":"EQ2_PARTY_T4_WARDENS_SEAL_AMULET","tier":4,"slot":"amulet","preferred":"ward"},{"itemId":"EQ2_PARTY_T4_WARDENS_SEAL_RING","tier":4,"slot":"ring","preferred":"armor"},{"itemId":"EQ2_PARTY_T4_WAYFARERS_PACT_BOOTS","tier":4,"slot":"boots","preferred":"haste"},{"itemId":"EQ2_PARTY_T4_WAYFARERS_PACT_CAPE","tier":4,"slot":"cape","preferred":"maxHp"},{"itemId":"EQ2_PARTY_T4_WAYFARERS_PACT_GLOVES","tier":4,"slot":"gloves","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_WEAPON_T2_BASTION","tier":2,"slot":"weapon","preferred":"armor"},{"itemId":"EQ2_PARTY_WEAPON_T2_DAWNKEEPER","tier":2,"slot":"weapon","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_WEAPON_T2_DREADGUARD","tier":2,"slot":"weapon","preferred":"maxHp"},{"itemId":"EQ2_PARTY_WEAPON_T2_HEXWEAVER","tier":2,"slot":"weapon","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_WEAPON_T2_IRONWARDEN","tier":2,"slot":"weapon","preferred":"ward"},{"itemId":"EQ2_PARTY_WEAPON_T2_KNIFE_DANCER","tier":2,"slot":"weapon","preferred":"haste"},{"itemId":"EQ2_PARTY_WEAPON_T2_RAVAGER","tier":2,"slot":"weapon","preferred":"penetration"},{"itemId":"EQ2_PARTY_WEAPON_T2_STONECALLER","tier":2,"slot":"weapon","preferred":"maxHp"},{"itemId":"EQ2_PARTY_WEAPON_T2_WAYFINDER","tier":2,"slot":"weapon","preferred":"accuracy"},{"itemId":"EQ2_PARTY_WEAPON_T3_BASTION","tier":3,"slot":"weapon","preferred":"maxHp"},{"itemId":"EQ2_PARTY_WEAPON_T3_DAWNKEEPER","tier":3,"slot":"weapon","preferred":"haste"},{"itemId":"EQ2_PARTY_WEAPON_T3_DREADGUARD","tier":3,"slot":"weapon","preferred":"critDamage"},{"itemId":"EQ2_PARTY_WEAPON_T3_HEXWEAVER","tier":3,"slot":"weapon","preferred":"critRate"},{"itemId":"EQ2_PARTY_WEAPON_T3_IRONWARDEN","tier":3,"slot":"weapon","preferred":"haste"},{"itemId":"EQ2_PARTY_WEAPON_T3_KNIFE_DANCER","tier":3,"slot":"weapon","preferred":"critRate"},{"itemId":"EQ2_PARTY_WEAPON_T3_RAVAGER","tier":3,"slot":"weapon","preferred":"critDamage"},{"itemId":"EQ2_PARTY_WEAPON_T3_STONECALLER","tier":3,"slot":"weapon","preferred":"haste"},{"itemId":"EQ2_PARTY_WEAPON_T3_WAYFINDER","tier":3,"slot":"weapon","preferred":"critRate"},{"itemId":"EQ2_PARTY_WEAPON_T5_BASTION","tier":5,"slot":"weapon","preferred":"ward"},{"itemId":"EQ2_PARTY_WEAPON_T5_DAWNKEEPER","tier":5,"slot":"weapon","preferred":"ward"},{"itemId":"EQ2_PARTY_WEAPON_T5_DREADGUARD","tier":5,"slot":"weapon","preferred":"penetration"},{"itemId":"EQ2_PARTY_WEAPON_T5_HEXWEAVER","tier":5,"slot":"weapon","preferred":"ward"},{"itemId":"EQ2_PARTY_WEAPON_T5_IRONWARDEN","tier":5,"slot":"weapon","preferred":"armor"},{"itemId":"EQ2_PARTY_WEAPON_T5_KNIFE_DANCER","tier":5,"slot":"weapon","preferred":"penetration"},{"itemId":"EQ2_PARTY_WEAPON_T5_RAVAGER","tier":5,"slot":"weapon","preferred":"maxHp"},{"itemId":"EQ2_PARTY_WEAPON_T5_STONECALLER","tier":5,"slot":"weapon","preferred":"abilityDamage"},{"itemId":"EQ2_PARTY_WEAPON_T5_WAYFINDER","tier":5,"slot":"weapon","preferred":"penetration"}]$policy$::jsonb) as x("itemId" text,tier smallint,slot text,preferred text);
insert into private.party_sigil_gear_roll_policy_v2 select tier,slot,rarity,"rollCount",ranges from jsonb_to_recordset($policy$[{"tier":2,"slot":"weapon","rarity":"common","rollCount":1,"ranges":{"maxHp":[90,210],"armor":[70,150],"critRate":[30,70],"critDamage":[90,240],"accuracy":[30,80],"haste":[30,90],"abilityDamage":[100,280],"ward":[30,80],"penetration":[40,110]}},{"tier":2,"slot":"weapon","rarity":"epic","rollCount":2,"ranges":{"maxHp":[140,340],"armor":[110,240],"critRate":[40,110],"critDamage":[140,380],"accuracy":[40,120],"haste":[50,150],"abilityDamage":[160,450],"ward":[40,120],"penetration":[70,180]}},{"tier":2,"slot":"weapon","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[150,360],"armor":[120,260],"critRate":[40,120],"critDamage":[150,410],"accuracy":[40,130],"haste":[60,160],"abilityDamage":[170,480],"ward":[40,130],"penetration":[70,190]}},{"tier":2,"slot":"weapon","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[150,380],"armor":[120,270],"critRate":[50,120],"critDamage":[150,420],"accuracy":[50,140],"haste":[60,170],"abilityDamage":[180,500],"ward":[50,140],"penetration":[80,200]}},{"tier":2,"slot":"weapon","rarity":"rare","rollCount":1,"ranges":{"maxHp":[120,300],"armor":[100,220],"critRate":[40,100],"critDamage":[120,340],"accuracy":[40,110],"haste":[50,130],"abilityDamage":[140,400],"ward":[40,110],"penetration":[60,160]}},{"tier":2,"slot":"weapon","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[100,250],"armor":[80,180],"critRate":[30,80],"critDamage":[100,280],"accuracy":[30,90],"haste":[40,110],"abilityDamage":[120,330],"ward":[30,90],"penetration":[50,130]}},{"tier":3,"slot":"amulet","rarity":"common","rollCount":1,"ranges":{"maxHp":[120,240],"armor":[90,180],"critRate":[30,90],"critDamage":[120,260],"accuracy":[30,90],"haste":[50,120],"abilityDamage":[140,360],"ward":[30,90],"penetration":[60,140]}},{"tier":3,"slot":"amulet","rarity":"epic","rollCount":2,"ranges":{"maxHp":[190,380],"armor":[150,280],"critRate":[50,140],"critDamage":[190,420],"accuracy":[50,140],"haste":[80,190],"abilityDamage":[230,570],"ward":[50,140],"penetration":[90,230]}},{"tier":3,"slot":"amulet","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[200,410],"armor":[160,300],"critRate":[60,150],"critDamage":[200,450],"accuracy":[60,150],"haste":[90,200],"abilityDamage":[250,610],"ward":[60,150],"penetration":[100,250]}},{"tier":3,"slot":"amulet","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[210,420],"armor":[170,320],"critRate":[60,150],"critDamage":[210,470],"accuracy":[60,150],"haste":[90,210],"abilityDamage":[260,630],"ward":[60,150],"penetration":[110,260]}},{"tier":3,"slot":"amulet","rarity":"rare","rollCount":1,"ranges":{"maxHp":[170,340],"armor":[130,250],"critRate":[50,120],"critDamage":[170,370],"accuracy":[50,120],"haste":[70,170],"abilityDamage":[200,500],"ward":[50,120],"penetration":[80,200]}},{"tier":3,"slot":"amulet","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[140,280],"armor":[110,210],"critRate":[40,100],"critDamage":[140,310],"accuracy":[40,100],"haste":[60,140],"abilityDamage":[170,420],"ward":[40,100],"penetration":[70,170]}},{"tier":3,"slot":"boots","rarity":"common","rollCount":1,"ranges":{"maxHp":[100,190],"armor":[80,140],"critRate":[30,70],"critDamage":[100,200],"accuracy":[30,70],"haste":[40,90],"abilityDamage":[120,280],"ward":[30,70],"penetration":[50,110]}},{"tier":3,"slot":"boots","rarity":"epic","rollCount":2,"ranges":{"maxHp":[160,300],"armor":[120,220],"critRate":[40,110],"critDamage":[160,320],"accuracy":[40,110],"haste":[70,150],"abilityDamage":[190,450],"ward":[40,110],"penetration":[80,180]}},{"tier":3,"slot":"boots","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[170,320],"armor":[130,230],"critRate":[40,120],"critDamage":[170,350],"accuracy":[40,120],"haste":[70,160],"abilityDamage":[200,480],"ward":[40,120],"penetration":[90,190]}},{"tier":3,"slot":"boots","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[180,330],"armor":[140,240],"critRate":[50,120],"critDamage":[180,360],"accuracy":[50,120],"haste":[80,170],"abilityDamage":[210,500],"ward":[50,120],"penetration":[90,200]}},{"tier":3,"slot":"boots","rarity":"rare","rollCount":1,"ranges":{"maxHp":[140,260],"armor":[110,190],"critRate":[40,100],"critDamage":[140,290],"accuracy":[40,100],"haste":[60,130],"abilityDamage":[170,400],"ward":[40,100],"penetration":[70,160]}},{"tier":3,"slot":"boots","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[120,220],"armor":[90,160],"critRate":[30,80],"critDamage":[120,240],"accuracy":[30,80],"haste":[50,110],"abilityDamage":[140,330],"ward":[30,80],"penetration":[60,130]}},{"tier":3,"slot":"cape","rarity":"common","rollCount":1,"ranges":{"maxHp":[100,190],"armor":[80,140],"critRate":[30,70],"critDamage":[100,200],"accuracy":[30,70],"haste":[40,90],"abilityDamage":[120,280],"ward":[30,70],"penetration":[50,110]}},{"tier":3,"slot":"cape","rarity":"epic","rollCount":2,"ranges":{"maxHp":[160,300],"armor":[120,220],"critRate":[40,110],"critDamage":[160,320],"accuracy":[40,110],"haste":[70,150],"abilityDamage":[190,450],"ward":[40,110],"penetration":[80,180]}},{"tier":3,"slot":"cape","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[170,320],"armor":[130,230],"critRate":[40,120],"critDamage":[170,350],"accuracy":[40,120],"haste":[70,160],"abilityDamage":[200,480],"ward":[40,120],"penetration":[90,190]}},{"tier":3,"slot":"cape","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[180,330],"armor":[140,240],"critRate":[50,120],"critDamage":[180,360],"accuracy":[50,120],"haste":[80,170],"abilityDamage":[210,500],"ward":[50,120],"penetration":[90,200]}},{"tier":3,"slot":"cape","rarity":"rare","rollCount":1,"ranges":{"maxHp":[140,260],"armor":[110,190],"critRate":[40,100],"critDamage":[140,290],"accuracy":[40,100],"haste":[60,130],"abilityDamage":[170,400],"ward":[40,100],"penetration":[70,160]}},{"tier":3,"slot":"cape","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[120,220],"armor":[90,160],"critRate":[30,80],"critDamage":[120,240],"accuracy":[30,80],"haste":[50,110],"abilityDamage":[140,330],"ward":[30,80],"penetration":[60,130]}},{"tier":3,"slot":"gloves","rarity":"common","rollCount":1,"ranges":{"maxHp":[100,190],"armor":[80,140],"critRate":[30,70],"critDamage":[100,200],"accuracy":[30,70],"haste":[40,90],"abilityDamage":[120,280],"ward":[30,70],"penetration":[50,110]}},{"tier":3,"slot":"gloves","rarity":"epic","rollCount":2,"ranges":{"maxHp":[160,300],"armor":[120,220],"critRate":[40,110],"critDamage":[160,320],"accuracy":[40,110],"haste":[70,150],"abilityDamage":[190,450],"ward":[40,110],"penetration":[80,180]}},{"tier":3,"slot":"gloves","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[170,320],"armor":[130,230],"critRate":[40,120],"critDamage":[170,350],"accuracy":[40,120],"haste":[70,160],"abilityDamage":[200,480],"ward":[40,120],"penetration":[90,190]}},{"tier":3,"slot":"gloves","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[180,330],"armor":[140,240],"critRate":[50,120],"critDamage":[180,360],"accuracy":[50,120],"haste":[80,170],"abilityDamage":[210,500],"ward":[50,120],"penetration":[90,200]}},{"tier":3,"slot":"gloves","rarity":"rare","rollCount":1,"ranges":{"maxHp":[140,260],"armor":[110,190],"critRate":[40,100],"critDamage":[140,290],"accuracy":[40,100],"haste":[60,130],"abilityDamage":[170,400],"ward":[40,100],"penetration":[70,160]}},{"tier":3,"slot":"gloves","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[120,220],"armor":[90,160],"critRate":[30,80],"critDamage":[120,240],"accuracy":[30,80],"haste":[50,110],"abilityDamage":[140,330],"ward":[30,80],"penetration":[60,130]}},{"tier":3,"slot":"ring","rarity":"common","rollCount":1,"ranges":{"maxHp":[120,240],"armor":[90,180],"critRate":[30,90],"critDamage":[120,260],"accuracy":[30,90],"haste":[50,120],"abilityDamage":[140,360],"ward":[30,90],"penetration":[60,140]}},{"tier":3,"slot":"ring","rarity":"epic","rollCount":2,"ranges":{"maxHp":[190,380],"armor":[150,280],"critRate":[50,140],"critDamage":[190,420],"accuracy":[50,140],"haste":[80,190],"abilityDamage":[230,570],"ward":[50,140],"penetration":[90,230]}},{"tier":3,"slot":"ring","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[200,410],"armor":[160,300],"critRate":[60,150],"critDamage":[200,450],"accuracy":[60,150],"haste":[90,200],"abilityDamage":[250,610],"ward":[60,150],"penetration":[100,250]}},{"tier":3,"slot":"ring","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[210,420],"armor":[170,320],"critRate":[60,150],"critDamage":[210,470],"accuracy":[60,150],"haste":[90,210],"abilityDamage":[260,630],"ward":[60,150],"penetration":[110,260]}},{"tier":3,"slot":"ring","rarity":"rare","rollCount":1,"ranges":{"maxHp":[170,340],"armor":[130,250],"critRate":[50,120],"critDamage":[170,370],"accuracy":[50,120],"haste":[70,170],"abilityDamage":[200,500],"ward":[50,120],"penetration":[80,200]}},{"tier":3,"slot":"ring","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[140,280],"armor":[110,210],"critRate":[40,100],"critDamage":[140,310],"accuracy":[40,100],"haste":[60,140],"abilityDamage":[170,420],"ward":[40,100],"penetration":[70,170]}},{"tier":3,"slot":"weapon","rarity":"common","rollCount":1,"ranges":{"maxHp":[170,340],"armor":[130,260],"critRate":[40,130],"critDamage":[170,380],"accuracy":[40,130],"haste":[70,170],"abilityDamage":[200,510],"ward":[40,130],"penetration":[90,210]}},{"tier":3,"slot":"weapon","rarity":"epic","rollCount":2,"ranges":{"maxHp":[270,540],"armor":[200,410],"critRate":[70,200],"critDamage":[270,610],"accuracy":[70,200],"haste":[110,270],"abilityDamage":[320,810],"ward":[70,200],"penetration":[140,340]}},{"tier":3,"slot":"weapon","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[290,580],"armor":[220,440],"critRate":[70,220],"critDamage":[290,650],"accuracy":[70,220],"haste":[120,290],"abilityDamage":[350,870],"ward":[70,220],"penetration":[150,360]}},{"tier":3,"slot":"weapon","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[300,600],"armor":[230,450],"critRate":[80,230],"critDamage":[300,680],"accuracy":[80,230],"haste":[120,300],"abilityDamage":[360,900],"ward":[80,230],"penetration":[150,380]}},{"tier":3,"slot":"weapon","rarity":"rare","rollCount":1,"ranges":{"maxHp":[240,480],"armor":[180,360],"critRate":[60,180],"critDamage":[240,540],"accuracy":[60,180],"haste":[100,240],"abilityDamage":[290,720],"ward":[60,180],"penetration":[120,300]}},{"tier":3,"slot":"weapon","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[200,400],"armor":[150,300],"critRate":[50,150],"critDamage":[200,450],"accuracy":[50,150],"haste":[80,200],"abilityDamage":[240,600],"ward":[50,150],"penetration":[100,250]}},{"tier":4,"slot":"amulet","rarity":"common","rollCount":1,"ranges":{"maxHp":[120,240],"armor":[90,180],"critRate":[30,90],"critDamage":[120,260],"accuracy":[30,90],"haste":[50,120],"abilityDamage":[140,360],"ward":[30,90],"penetration":[60,140]}},{"tier":4,"slot":"amulet","rarity":"epic","rollCount":2,"ranges":{"maxHp":[190,380],"armor":[150,280],"critRate":[50,140],"critDamage":[190,420],"accuracy":[50,140],"haste":[80,190],"abilityDamage":[230,570],"ward":[50,140],"penetration":[90,230]}},{"tier":4,"slot":"amulet","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[200,410],"armor":[160,300],"critRate":[60,150],"critDamage":[200,450],"accuracy":[60,150],"haste":[90,200],"abilityDamage":[250,610],"ward":[60,150],"penetration":[100,250]}},{"tier":4,"slot":"amulet","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[210,420],"armor":[170,320],"critRate":[60,150],"critDamage":[210,470],"accuracy":[60,150],"haste":[90,210],"abilityDamage":[260,630],"ward":[60,150],"penetration":[110,260]}},{"tier":4,"slot":"amulet","rarity":"rare","rollCount":1,"ranges":{"maxHp":[170,340],"armor":[130,250],"critRate":[50,120],"critDamage":[170,370],"accuracy":[50,120],"haste":[70,170],"abilityDamage":[200,500],"ward":[50,120],"penetration":[80,200]}},{"tier":4,"slot":"amulet","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[140,280],"armor":[110,210],"critRate":[40,100],"critDamage":[140,310],"accuracy":[40,100],"haste":[60,140],"abilityDamage":[170,420],"ward":[40,100],"penetration":[70,170]}},{"tier":4,"slot":"boots","rarity":"common","rollCount":1,"ranges":{"maxHp":[100,190],"armor":[80,140],"critRate":[30,70],"critDamage":[100,200],"accuracy":[30,70],"haste":[40,90],"abilityDamage":[120,280],"ward":[30,70],"penetration":[50,110]}},{"tier":4,"slot":"boots","rarity":"epic","rollCount":2,"ranges":{"maxHp":[160,300],"armor":[120,220],"critRate":[40,110],"critDamage":[160,320],"accuracy":[40,110],"haste":[70,150],"abilityDamage":[190,450],"ward":[40,110],"penetration":[80,180]}},{"tier":4,"slot":"boots","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[170,320],"armor":[130,230],"critRate":[40,120],"critDamage":[170,350],"accuracy":[40,120],"haste":[70,160],"abilityDamage":[200,480],"ward":[40,120],"penetration":[90,190]}},{"tier":4,"slot":"boots","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[180,330],"armor":[140,240],"critRate":[50,120],"critDamage":[180,360],"accuracy":[50,120],"haste":[80,170],"abilityDamage":[210,500],"ward":[50,120],"penetration":[90,200]}},{"tier":4,"slot":"boots","rarity":"rare","rollCount":1,"ranges":{"maxHp":[140,260],"armor":[110,190],"critRate":[40,100],"critDamage":[140,290],"accuracy":[40,100],"haste":[60,130],"abilityDamage":[170,400],"ward":[40,100],"penetration":[70,160]}},{"tier":4,"slot":"boots","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[120,220],"armor":[90,160],"critRate":[30,80],"critDamage":[120,240],"accuracy":[30,80],"haste":[50,110],"abilityDamage":[140,330],"ward":[30,80],"penetration":[60,130]}},{"tier":4,"slot":"cape","rarity":"common","rollCount":1,"ranges":{"maxHp":[100,190],"armor":[80,140],"critRate":[30,70],"critDamage":[100,200],"accuracy":[30,70],"haste":[40,90],"abilityDamage":[120,280],"ward":[30,70],"penetration":[50,110]}},{"tier":4,"slot":"cape","rarity":"epic","rollCount":2,"ranges":{"maxHp":[160,300],"armor":[120,220],"critRate":[40,110],"critDamage":[160,320],"accuracy":[40,110],"haste":[70,150],"abilityDamage":[190,450],"ward":[40,110],"penetration":[80,180]}},{"tier":4,"slot":"cape","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[170,320],"armor":[130,230],"critRate":[40,120],"critDamage":[170,350],"accuracy":[40,120],"haste":[70,160],"abilityDamage":[200,480],"ward":[40,120],"penetration":[90,190]}},{"tier":4,"slot":"cape","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[180,330],"armor":[140,240],"critRate":[50,120],"critDamage":[180,360],"accuracy":[50,120],"haste":[80,170],"abilityDamage":[210,500],"ward":[50,120],"penetration":[90,200]}},{"tier":4,"slot":"cape","rarity":"rare","rollCount":1,"ranges":{"maxHp":[140,260],"armor":[110,190],"critRate":[40,100],"critDamage":[140,290],"accuracy":[40,100],"haste":[60,130],"abilityDamage":[170,400],"ward":[40,100],"penetration":[70,160]}},{"tier":4,"slot":"cape","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[120,220],"armor":[90,160],"critRate":[30,80],"critDamage":[120,240],"accuracy":[30,80],"haste":[50,110],"abilityDamage":[140,330],"ward":[30,80],"penetration":[60,130]}},{"tier":4,"slot":"gloves","rarity":"common","rollCount":1,"ranges":{"maxHp":[100,190],"armor":[80,140],"critRate":[30,70],"critDamage":[100,200],"accuracy":[30,70],"haste":[40,90],"abilityDamage":[120,280],"ward":[30,70],"penetration":[50,110]}},{"tier":4,"slot":"gloves","rarity":"epic","rollCount":2,"ranges":{"maxHp":[160,300],"armor":[120,220],"critRate":[40,110],"critDamage":[160,320],"accuracy":[40,110],"haste":[70,150],"abilityDamage":[190,450],"ward":[40,110],"penetration":[80,180]}},{"tier":4,"slot":"gloves","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[170,320],"armor":[130,230],"critRate":[40,120],"critDamage":[170,350],"accuracy":[40,120],"haste":[70,160],"abilityDamage":[200,480],"ward":[40,120],"penetration":[90,190]}},{"tier":4,"slot":"gloves","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[180,330],"armor":[140,240],"critRate":[50,120],"critDamage":[180,360],"accuracy":[50,120],"haste":[80,170],"abilityDamage":[210,500],"ward":[50,120],"penetration":[90,200]}},{"tier":4,"slot":"gloves","rarity":"rare","rollCount":1,"ranges":{"maxHp":[140,260],"armor":[110,190],"critRate":[40,100],"critDamage":[140,290],"accuracy":[40,100],"haste":[60,130],"abilityDamage":[170,400],"ward":[40,100],"penetration":[70,160]}},{"tier":4,"slot":"gloves","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[120,220],"armor":[90,160],"critRate":[30,80],"critDamage":[120,240],"accuracy":[30,80],"haste":[50,110],"abilityDamage":[140,330],"ward":[30,80],"penetration":[60,130]}},{"tier":4,"slot":"ring","rarity":"common","rollCount":1,"ranges":{"maxHp":[120,240],"armor":[90,180],"critRate":[30,90],"critDamage":[120,260],"accuracy":[30,90],"haste":[50,120],"abilityDamage":[140,360],"ward":[30,90],"penetration":[60,140]}},{"tier":4,"slot":"ring","rarity":"epic","rollCount":2,"ranges":{"maxHp":[190,380],"armor":[150,280],"critRate":[50,140],"critDamage":[190,420],"accuracy":[50,140],"haste":[80,190],"abilityDamage":[230,570],"ward":[50,140],"penetration":[90,230]}},{"tier":4,"slot":"ring","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[200,410],"armor":[160,300],"critRate":[60,150],"critDamage":[200,450],"accuracy":[60,150],"haste":[90,200],"abilityDamage":[250,610],"ward":[60,150],"penetration":[100,250]}},{"tier":4,"slot":"ring","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[210,420],"armor":[170,320],"critRate":[60,150],"critDamage":[210,470],"accuracy":[60,150],"haste":[90,210],"abilityDamage":[260,630],"ward":[60,150],"penetration":[110,260]}},{"tier":4,"slot":"ring","rarity":"rare","rollCount":1,"ranges":{"maxHp":[170,340],"armor":[130,250],"critRate":[50,120],"critDamage":[170,370],"accuracy":[50,120],"haste":[70,170],"abilityDamage":[200,500],"ward":[50,120],"penetration":[80,200]}},{"tier":4,"slot":"ring","rarity":"uncommon","rollCount":1,"ranges":{"maxHp":[140,280],"armor":[110,210],"critRate":[40,100],"critDamage":[140,310],"accuracy":[40,100],"haste":[60,140],"abilityDamage":[170,420],"ward":[40,100],"penetration":[70,170]}},{"tier":5,"slot":"weapon","rarity":"common","rollCount":2,"ranges":{"maxHp":[260,470],"armor":[170,340],"critRate":[70,170],"critDamage":[260,600],"accuracy":[70,170],"haste":[100,210],"abilityDamage":[310,640],"ward":[70,170],"penetration":[130,260]}},{"tier":5,"slot":"weapon","rarity":"epic","rollCount":2,"ranges":{"maxHp":[410,740],"armor":[270,540],"critRate":[110,270],"critDamage":[410,950],"accuracy":[110,270],"haste":[160,340],"abilityDamage":[490,1010],"ward":[110,270],"penetration":[200,410]}},{"tier":5,"slot":"weapon","rarity":"legendary","rollCount":2,"ranges":{"maxHp":[440,800],"armor":[290,580],"critRate":[120,290],"critDamage":[440,1020],"accuracy":[120,290],"haste":[170,360],"abilityDamage":[520,1090],"ward":[120,290],"penetration":[220,440]}},{"tier":5,"slot":"weapon","rarity":"mythic","rollCount":2,"ranges":{"maxHp":[450,830],"armor":[300,600],"critRate":[120,300],"critDamage":[450,1050],"accuracy":[120,300],"haste":[180,380],"abilityDamage":[540,1130],"ward":[120,300],"penetration":[230,450]}},{"tier":5,"slot":"weapon","rarity":"rare","rollCount":2,"ranges":{"maxHp":[360,660],"armor":[240,480],"critRate":[100,240],"critDamage":[360,840],"accuracy":[100,240],"haste":[140,300],"abilityDamage":[430,900],"ward":[100,240],"penetration":[180,360]}},{"tier":5,"slot":"weapon","rarity":"uncommon","rollCount":2,"ranges":{"maxHp":[300,550],"armor":[200,400],"critRate":[80,200],"critDamage":[300,700],"accuracy":[80,200],"haste":[120,250],"abilityDamage":[360,750],"ward":[80,200],"penetration":[150,300]}}]$policy$::jsonb) as x(tier smallint,slot text,rarity text,"rollCount" integer,ranges jsonb);
alter table private.party_sigil_gear_settings_v2 enable row level security;
alter table private.party_sigil_gear_item_policy_v2 enable row level security;
alter table private.party_sigil_gear_roll_policy_v2 enable row level security;
revoke all on private.party_sigil_gear_settings_v2, private.party_sigil_gear_item_policy_v2,private.party_sigil_gear_roll_policy_v2 from public,anon,authenticated,service_role;
alter table public.party_sigil_shop_receipts_v1 add column gear_copy jsonb,add column gear_stored_in text,
 add constraint party_sigil_gear_copy_receipt_v2 check((gear_copy is null and gear_stored_in is null) or (jsonb_typeof(gear_copy)='object' and gear_stored_in is not null and gear_stored_in in ('inventory','bank')));
create function private.party_sigil_gear_enabled_v2() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select enabled from private.party_sigil_gear_settings_v2 where singleton),false)
$$;
revoke all on function private.party_sigil_gear_enabled_v2() from public,anon,authenticated;
grant execute on function private.party_sigil_gear_enabled_v2() to service_role;
create or replace function public.party_sigil_shop_snapshot_server_v1(p_account_id uuid)
returns jsonb language plpgsql stable security invoker set search_path=public as $$
declare
  v_balance bigint:=0;
  v_lifetime bigint:=0;
  v_enabled boolean:=false;
begin
  if p_account_id is null then raise exception 'invalid_account';end if;
  select balance,lifetime_earned into v_balance,v_lifetime from public.party_sigil_wallets_v1 where account_id=p_account_id;
  select enabled into v_enabled from public.party_sigil_shop_settings_v1 where singleton;
  v_enabled:=coalesce(v_enabled,false) and private.party_event_open_for_v1(p_account_id);
  return jsonb_build_object(
    'sigils',coalesce(v_balance,0),'lifetimeSigils',coalesce(v_lifetime,0),'shopEnabled',coalesce(v_enabled,false),
    'highestCharacterLevel',coalesce((select private.party_sigil_highest_character_level_v1(g.state)
      from public.online_game_states g where g.account_id=p_account_id),0),
    'offers',(select coalesce(jsonb_agg(jsonb_build_object('offerId',c.offer_id,'price',c.price,'enabled',c.enabled and (c.grant_kind<>'gear_chest' or private.party_sigil_gear_enabled_v2())) order by c.offer_id),'[]'::jsonb)
      from public.party_sigil_shop_catalogue_v1 c),
    'ownedOfferIds',(select coalesce(jsonb_agg(r.offer_id order by r.offer_id),'[]'::jsonb)
      from public.party_sigil_shop_receipts_v1 r where r.account_id=p_account_id and r.permanent),
    'ownedNameStyleIds',(select coalesce(jsonb_agg(o.style_id order by o.style_id),'[]'::jsonb)
      from public.party_sigil_owned_name_styles_v1 o where o.account_id=p_account_id));
end $$;
revoke all on function public.party_sigil_shop_snapshot_server_v1(uuid) from public,anon,authenticated;
grant execute on function public.party_sigil_shop_snapshot_server_v1(uuid) to service_role;

create or replace function public.party_sigil_shop_purchase_server_v1(
  p_account_id uuid,p_offer_id text,p_request_id text,p_roll double precision
) returns jsonb language plpgsql security invoker set search_path=public as $$
declare
  v_rec public.party_sigil_shop_receipts_v1%rowtype;
  v_offer public.party_sigil_shop_catalogue_v1%rowtype;
  v_game public.online_game_states%rowtype;
  v_account jsonb;
  v_owned jsonb;
  v_progress jsonb;
  v_inventory jsonb;
  v_bank jsonb;
  v_balance bigint;
  v_enabled boolean:=false;
  v_reward text;
  v_count integer;
  v_stored text:='account';
  v_before jsonb;
begin
  if p_account_id is null or p_offer_id is null or p_request_id is null
    or p_offer_id !~ '^psigil_[a-z0-9_]{1,80}$' or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$'
    or p_roll is null or p_roll<0 or p_roll>=1
  then raise exception 'invalid_party_sigil_shop_request';end if;
  -- Same lock order as every other writer of the saved game: the save first, then the wallet.
  select * into v_game from public.online_game_states where account_id=p_account_id for update;
  if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;
  -- A retry replays its receipt even if the shop was switched off in between.
  select * into v_rec from public.party_sigil_shop_receipts_v1 where account_id=p_account_id and request_id=p_request_id;
  if found then
    if v_rec.offer_id<>p_offer_id then raise exception 'idempotency_request_mismatch';end if;
    return jsonb_build_object('status','already_purchased','offerId',v_rec.offer_id,'rewardId',v_rec.rewarded_id,
      'sigils',v_rec.balance_after,'requestId',p_request_id);
  end if;
  select enabled into v_enabled from public.party_sigil_shop_settings_v1 where singleton;
  if not coalesce(v_enabled,false) or not private.party_event_open_for_v1(p_account_id) then raise exception 'party_sigil_shop_unreleased';end if;
  select * into v_offer from public.party_sigil_shop_catalogue_v1 where offer_id=p_offer_id;
  if not found or not v_offer.enabled then raise exception 'party_sigil_offer_unavailable';end if;
  if v_offer.permanent and exists(select 1 from public.party_sigil_shop_receipts_v1
    where account_id=p_account_id and offer_id=p_offer_id and permanent)
  then raise exception 'party_sigil_reward_already_owned';end if;

  insert into public.party_sigil_wallets_v1(account_id) values(p_account_id) on conflict(account_id) do nothing;
  select balance into v_balance from public.party_sigil_wallets_v1 where account_id=p_account_id for update;
  if v_balance<v_offer.price then raise exception 'insufficient_party_sigils';end if;
  v_before:=v_game.state;

  v_account:=coalesce(v_game.state->'account','{}'::jsonb);
  if jsonb_typeof(v_account)<>'object' then raise exception 'invalid_game_account';end if;

  if v_offer.grant_kind='gear_chest' then
    raise exception 'party_sigil_offer_unavailable';
  elsif v_offer.grant_kind='profile_collectible' then
    v_reward:=v_offer.reward_id;
    v_owned:=coalesce(v_account->v_offer.reward_field,'[]'::jsonb);
    if jsonb_typeof(v_owned)<>'array' then raise exception 'invalid_reward_inventory';end if;
    if v_owned ? v_reward then raise exception 'party_sigil_reward_already_owned';end if;
    v_account:=jsonb_set(v_account,array[v_offer.reward_field],v_owned||to_jsonb(v_reward),true);
  elsif v_offer.grant_kind='name_style' then
    v_reward:=v_offer.reward_id;
    insert into public.party_sigil_owned_name_styles_v1(account_id,style_id) values(p_account_id,v_reward);
    v_owned:=coalesce(v_account->'unlockedNameStyleIds','[]'::jsonb);
    if jsonb_typeof(v_owned)<>'array' then raise exception 'invalid_reward_inventory';end if;
    if not v_owned ? v_reward then
      v_account:=jsonb_set(v_account,'{unlockedNameStyleIds}',v_owned||to_jsonb(v_reward),true);
    end if;
  else
    v_reward:=v_offer.reward_id;
    v_owned:=coalesce(v_account->'unlockedCombatCompanionIds','[]'::jsonb);
    v_progress:=coalesce(v_account->'combatCompanionProgress','{}'::jsonb);
    if jsonb_typeof(v_owned)<>'array' or jsonb_typeof(v_progress)<>'object' then raise exception 'invalid_companion_progress';end if;
    if v_owned ? v_reward or v_progress ? v_reward then raise exception 'party_sigil_reward_already_owned';end if;
    v_account:=jsonb_set(v_account,'{unlockedCombatCompanionIds}',v_owned||to_jsonb(v_reward),true);
    v_account:=jsonb_set(v_account,'{combatCompanionProgress}',jsonb_set(v_progress,array[v_reward],jsonb_build_object(
      'level',1,'xp',0,'ascensionTier',0,'bondLevel',1,'bondXp',0,'bondTraitUnlocked',false,
      'obtainedAtMs',floor(extract(epoch from clock_timestamp())*1000)),true),true);
  end if;

  v_game.state:=jsonb_set(v_game.state,'{account}',v_account,true);
  update public.online_game_states set state=v_game.state,revision=revision+1,updated_at=clock_timestamp() where account_id=p_account_id;
  -- For testers only; for everyone else these two do nothing.
  perform private.live_mode_test_record_save_v1('party_events','sigil-shop',p_account_id,'shop:'||p_request_id,v_before,v_game.state);
  perform private.live_mode_test_note_v1('party_events','sigil-shop',p_account_id,'shop:'||p_request_id,'party_sigils',-v_offer.price);
  v_balance:=v_balance-v_offer.price;
  update public.party_sigil_wallets_v1 set balance=v_balance,updated_at=clock_timestamp() where account_id=p_account_id;
  insert into public.party_sigil_ledger_v1(account_id,source_key,kind,amount,balance_after)
  values(p_account_id,'purchase:'||p_request_id,'purchase',-v_offer.price,v_balance);
  insert into public.party_sigil_shop_receipts_v1(account_id,request_id,offer_id,sigils_spent,balance_after,permanent,rewarded_id)
  values(p_account_id,p_request_id,p_offer_id,v_offer.price,v_balance,v_offer.permanent,v_reward);
  return jsonb_build_object('status','purchased','offerId',p_offer_id,'rewardId',v_reward,'storedIn',v_stored,
    'sigils',v_balance,'requestId',p_request_id);
end $$;
revoke all on function public.party_sigil_shop_purchase_server_v1(uuid,text,text,double precision) from public,anon,authenticated;
grant execute on function public.party_sigil_shop_purchase_server_v1(uuid,text,text,double precision) to service_role;


create function private.party_sigil_gear_receipt_v2(r public.party_sigil_shop_receipts_v1,p_offer text) returns jsonb language plpgsql stable set search_path='' as $$
begin
 if r.offer_id<>p_offer then raise exception 'idempotency_request_mismatch';end if;
 return jsonb_build_object('status','already_purchased','offerId',r.offer_id,'rewardId',r.rewarded_id,'sigils',r.balance_after,'requestId',r.request_id)
 || case when r.gear_copy is null then '{}'::jsonb else jsonb_build_object('gearCopy',r.gear_copy,'storedIn',r.gear_stored_in) end;
end $$;
create function private.party_sigil_gear_offer_v2(p_account uuid,p_offer text,p_game jsonb) returns public.party_sigil_shop_catalogue_v1 language plpgsql stable set search_path='' as $$
declare o public.party_sigil_shop_catalogue_v1%rowtype; n integer;
begin
 if not private.party_sigil_gear_enabled_v2() or not coalesce((select enabled from public.party_sigil_shop_settings_v1 where singleton),false)
 or not private.party_event_open_for_v1(p_account) then raise exception 'party_sigil_shop_unreleased';end if;
 select * into o from public.party_sigil_shop_catalogue_v1 where offer_id=p_offer;
 if not found or not o.enabled or o.grant_kind<>'gear_chest' or o.permanent
 or o.price is distinct from (case o.gear_tier when 2 then 80 when 3 then 110 when 4 then 150 when 5 then 200 end)
 then raise exception 'party_sigil_offer_unavailable';end if;
 if private.party_sigil_highest_character_level_v1(p_game)<private.party_sigil_chest_wear_level_v1(o.gear_tier) then raise exception 'party_sigil_chest_level_locked';end if;
 n:=case o.gear_tier when 2 then 9 when 3 then 29 when 4 then 20 when 5 then 9 end;
 if (select count(*) from public.party_sigil_gear_pool_v1 where tier=o.gear_tier)<>n or
 (select count(*) from public.party_sigil_gear_pool_v1 a join private.party_sigil_gear_item_policy_v2 b on a.item_id=b.item_id and a.tier=b.tier where a.tier=o.gear_tier)<>n
 then raise exception 'party_sigil_gear_pool_empty';end if;
 return o;
end $$;
create function private.party_sigil_gear_storage_v2(s jsonb) returns text language plpgsql immutable set search_path='' as $$
begin
 if jsonb_typeof(s->'account') is distinct from 'object' or jsonb_typeof(s#>'{inventory,stacks}') is distinct from 'array' or jsonb_typeof(s#>'{bank,stacks}') is distinct from 'array'
 or coalesce(s#>>'{inventory,capacity}','') !~ '^[0-9]{1,4}$' or coalesce(s#>>'{bank,capacity}','') !~ '^[0-9]{1,4}$'
 or (s->'account' ? 'craftedGearInstances' and jsonb_typeof(s#>'{account,craftedGearInstances}') is distinct from 'array')
 then raise exception 'invalid_party_sigil_storage';end if;
 if jsonb_array_length(coalesce(s#>'{account,craftedGearInstances}','[]'))>=500 then raise exception 'party_sigil_storage_full';end if;
 if jsonb_array_length(s#>'{inventory,stacks}')<(s#>>'{inventory,capacity}')::integer then return 'inventory';end if;
 if jsonb_array_length(s#>'{bank,stacks}')<(s#>>'{bank,capacity}')::integer then return 'bank';end if;
 raise exception 'party_sigil_storage_full';
end $$;
create function public.party_sigil_gear_quote_server_v2(p_account_id uuid,p_offer_id text,p_request_id text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.party_sigil_shop_receipts_v1%rowtype; g public.online_game_states%rowtype; o public.party_sigil_shop_catalogue_v1%rowtype;
begin
 if p_account_id is null or coalesce(p_offer_id,'') !~ '^psigil_gear_chest_t[2-5]$' or coalesce(p_request_id,'') !~ '^[a-zA-Z0-9_-]{8,128}$' then raise exception 'invalid_party_sigil_shop_request';end if;
 select * into r from public.party_sigil_shop_receipts_v1 where account_id=p_account_id and request_id=p_request_id;
 if found then return jsonb_build_object('receipt',private.party_sigil_gear_receipt_v2(r,p_offer_id));end if;
 select * into g from public.online_game_states where account_id=p_account_id;
 if not found or g.character_id is null or lower(g.state#>>'{character,id}') is distinct from lower(g.character_id::text) then raise exception 'character_required';end if;
 o:=private.party_sigil_gear_offer_v2(p_account_id,p_offer_id,g.state);
 if coalesce((select balance from public.party_sigil_wallets_v1 where account_id=p_account_id),0)<o.price then raise exception 'insufficient_party_sigils';end if;
 perform private.party_sigil_gear_storage_v2(g.state);
 return jsonb_build_object('revision',g.revision,'ownerCharacterId',g.state#>>'{character,id}');
end $$;
create function public.party_sigil_gear_purchase_server_v2(p_account_id uuid,p_offer_id text,p_request_id text,p_expected_revision bigint,p_item_roll double precision,p_copy jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.party_sigil_shop_receipts_v1%rowtype; g public.online_game_states%rowtype; o public.party_sigil_shop_catalogue_v1%rowtype;
 ip private.party_sigil_gear_item_policy_v2%rowtype; rp private.party_sigil_gear_roll_policy_v2%rowtype;
 item text; iid text; receipt_key text; stored text; arr jsonb; a jsonb; ran jsonb; bp integer; v_balance bigint; before_state jsonb; records jsonb; c jsonb;
begin
 if p_account_id is null or coalesce(p_offer_id,'') !~ '^psigil_gear_chest_t[2-5]$' or coalesce(p_request_id,'') !~ '^[a-zA-Z0-9_-]{8,128}$' then raise exception 'invalid_party_sigil_shop_request';end if;
 select * into g from public.online_game_states where account_id=p_account_id for update;
 if not found then raise exception 'character_required';end if;
 select * into r from public.party_sigil_shop_receipts_v1 where account_id=p_account_id and request_id=p_request_id;
 if found then return private.party_sigil_gear_receipt_v2(r,p_offer_id);end if;
 if g.character_id is null or lower(g.state#>>'{character,id}') is distinct from lower(g.character_id::text) then raise exception 'character_required';end if;
 if g.revision is distinct from p_expected_revision then raise exception 'stale_state';end if;
 if p_item_roll is null or not (p_item_roll>=0 and p_item_roll<1) then raise exception 'party_sigil_gear_mint_invalid';end if;
 perform 1 from private.party_sigil_gear_settings_v2 where singleton for share;
 perform 1 from public.party_sigil_shop_settings_v1 where singleton for share;
 perform 1 from public.party_sigil_shop_catalogue_v1 where offer_id=p_offer_id for share;
 o:=private.party_sigil_gear_offer_v2(p_account_id,p_offer_id,g.state);
 stored:=private.party_sigil_gear_storage_v2(g.state);
 insert into public.party_sigil_wallets_v1(account_id) values(p_account_id) on conflict(account_id) do nothing;
 select w.balance into v_balance from public.party_sigil_wallets_v1 w where account_id=p_account_id for update;
 if v_balance<o.price then raise exception 'insufficient_party_sigils';end if;
 select item_id into item from public.party_sigil_gear_pool_v1 where tier=o.gear_tier order by item_id collate "C"
 offset floor(p_item_roll*case o.gear_tier when 2 then 9 when 3 then 29 when 4 then 20 when 5 then 9 end)::integer limit 1;
 select * into ip from private.party_sigil_gear_item_policy_v2 where item_id=item;
 if not found then raise exception 'party_sigil_gear_mint_invalid';end if;
 iid:='gear:party:'||p_account_id||':'||p_request_id;receipt_key:='party-chest:'||p_account_id||':'||p_request_id;
 if jsonb_typeof(p_copy) is distinct from 'object' or p_copy-array['id','itemId','ownerCharacterId','rarity','quality','weaponBonuses','weaponBonusRollVersion','equipmentBonuses','equipmentBonusRollVersion','locked','statRoll','acquireSource','sourceReceiptKey','createdAtMs','enhancement','partyGearMintVersion']<>'{}'::jsonb
 or p_copy->>'id' is distinct from iid or p_copy->>'itemId' is distinct from item or p_copy->>'ownerCharacterId' is distinct from g.state#>>'{character,id}'
 or p_copy->>'sourceReceiptKey' is distinct from receipt_key or p_copy->>'acquireSource' is distinct from 'party_event_chest' or p_copy->>'partyGearMintVersion' is distinct from 'party-event-gear-v1'
 or p_copy->'locked' is distinct from 'false'::jsonb or p_copy->'createdAtMs' is distinct from '0'::jsonb
 or p_copy->'enhancement' is distinct from '{"rank":0,"failures":0,"gemIds":[]}'::jsonb
 or jsonb_typeof(p_copy->'quality') is distinct from 'number' or coalesce(p_copy->>'quality','') !~ '^[0-9]{1,3}$'
 or (p_copy->>'quality')::integer>100 or jsonb_typeof(p_copy->'statRoll') is distinct from 'number'
 or (p_copy->>'statRoll')::numeric<0 or (p_copy->>'statRoll')::numeric>=1
 then raise exception 'party_sigil_gear_mint_invalid';end if;
 select * into rp from private.party_sigil_gear_roll_policy_v2 where tier=ip.tier and slot=ip.slot and rarity=p_copy->>'rarity';
 if not found then raise exception 'party_sigil_gear_mint_invalid';end if;
 if ip.slot='weapon' then
  if p_copy->'weaponBonusRollVersion' is distinct from '11'::jsonb or p_copy ? 'equipmentBonuses' or p_copy ? 'equipmentBonusRollVersion' then raise exception 'party_sigil_gear_mint_invalid';end if;
  arr:=p_copy->'weaponBonuses';
 else
  if p_copy->'equipmentBonusRollVersion' is distinct from '11'::jsonb or p_copy ? 'weaponBonuses' or p_copy ? 'weaponBonusRollVersion' then raise exception 'party_sigil_gear_mint_invalid';end if;
  arr:=p_copy->'equipmentBonuses';
 end if;
 if jsonb_typeof(arr) is distinct from 'array' or jsonb_array_length(arr)<>rp.roll_count or arr->0->>'stat' is distinct from ip.preferred_stat or
 (select count(distinct value->>'stat') from jsonb_array_elements(arr))<>rp.roll_count then raise exception 'party_sigil_gear_mint_invalid';end if;
 for a in select value from jsonb_array_elements(arr) loop
  ran:=rp.ranges->(a->>'stat');
  if jsonb_typeof(a) is distinct from 'object' or a-array['stat','basisPoints']<>'{}'::jsonb or ran is null or jsonb_typeof(a->'basisPoints') is distinct from 'number' or coalesce(a->>'basisPoints','') !~ '^[0-9]{1,5}$' then raise exception 'party_sigil_gear_mint_invalid';end if;
  bp:=(a->>'basisPoints')::integer;
  if bp<(ran->>0)::integer or bp>(ran->>1)::integer or mod(bp,10)<>0 then raise exception 'party_sigil_gear_mint_invalid';end if;
 end loop;
 records:=coalesce(g.state#>'{account,craftedGearInstances}','[]');
 if exists(select 1 from jsonb_array_elements(records) v where v->>'id'=iid or v->>'sourceReceiptKey'=receipt_key)
 or exists(select 1 from private.live_mode_save_holdings_v1(g.state) h where h.kind='equipment' and h.item_id=iid)
 then raise exception 'party_sigil_gear_mint_invalid';end if;
 before_state:=g.state;
 c:=jsonb_set(p_copy,'{createdAtMs}',to_jsonb(floor(extract(epoch from clock_timestamp())*1000)));
 g.state:=jsonb_set(g.state,'{account,craftedGearInstances}',records||jsonb_build_array(c),true);
 g.state:=jsonb_set(g.state,array[stored,'stacks'],(g.state#>array[stored,'stacks'])||jsonb_build_array(jsonb_build_object('itemId',item,'quantity',1,'instanceId',iid)),false);
 update public.online_game_states set state=g.state,revision=revision+1,updated_at=clock_timestamp() where account_id=p_account_id;
 perform private.live_mode_test_record_save_v1('party_events','sigil-shop',p_account_id,'shop:'||p_request_id,before_state,g.state);
 perform private.live_mode_test_note_v1('party_events','sigil-shop',p_account_id,'shop:'||p_request_id,'party_sigils',-o.price);
 v_balance:=v_balance-o.price;
 update public.party_sigil_wallets_v1 set balance=v_balance,updated_at=clock_timestamp() where account_id=p_account_id;
 insert into public.party_sigil_ledger_v1(account_id,source_key,kind,amount,balance_after) values(p_account_id,'purchase:'||p_request_id,'purchase',-o.price,v_balance);
 insert into public.party_sigil_shop_receipts_v1(account_id,request_id,offer_id,sigils_spent,balance_after,permanent,rewarded_id,gear_copy,gear_stored_in)
 values(p_account_id,p_request_id,p_offer_id,o.price,v_balance,false,item,c,stored);
 return jsonb_build_object('status','purchased','offerId',p_offer_id,'rewardId',item,'sigils',v_balance,'requestId',p_request_id,'storedIn',stored,'gearCopy',c);
end $$;
revoke all on function private.party_sigil_gear_receipt_v2(public.party_sigil_shop_receipts_v1,text),private.party_sigil_gear_offer_v2(uuid,text,jsonb),private.party_sigil_gear_storage_v2(jsonb) from public,anon,authenticated,service_role;
revoke all on function public.party_sigil_gear_quote_server_v2(uuid,text,text),public.party_sigil_gear_purchase_server_v2(uuid,text,text,bigint,double precision,jsonb) from public,anon,authenticated;
grant execute on function public.party_sigil_gear_quote_server_v2(uuid,text,text),public.party_sigil_gear_purchase_server_v2(uuid,text,text,bigint,double precision,jsonb) to service_role;
