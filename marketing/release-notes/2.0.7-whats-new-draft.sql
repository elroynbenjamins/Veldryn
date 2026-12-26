-- Veldryn 2.0.7: UNPUBLISHED release-note data draft, not a schema migration.
-- Manual release-manager application after checking the final signed build and
-- production feature scope against docs/operations/2.0.7-rollout.md. Never publish by running this file.
-- Android-only draft. Restricted tests remain separate and do not imply public access.
-- No app_release_policy, grants, RLS or gameplay changes.
BEGIN;
LOCK TABLE public.app_release_notes IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
 IF EXISTS (SELECT 1 FROM public.app_release_notes
  WHERE platform='android' AND version='2.0.7' AND is_published=true)
 THEN RAISE EXCEPTION 'Refusing to overwrite published 2.0.7 release notes'; END IF;
END $guard$;
INSERT INTO public.app_release_notes
 (platform,version,title,highlights,published_at,is_published,updated_at)
SELECT platform,'2.0.7','Frostmarch & Leaderboards',
 $notes$[
  "Challenge the level-45 Sand Tyrant, unlock the Frostmarch dungeon and explore 26 leaderboards.",
  "Combat passives now progress through one visible level 1–60 skill, with earned legacy effects protected, expanded Class Codex, clearer stat tree limits, improved support starter skills and more gradual leveling to level 25.",
  "Eligible healing and shielding companions can actively assist in normal hunts; equipped companions can still go Scouting.",
  "Unified full-height equipment inspection and Compare & Swap, clearer Forge requirements, repaired T5 salvage, improved gem rerolls and bank potion support.",
  "Sunscar and later Herbalism cycles are twice as fast, yielding twice as many ordinary materials with essentially unchanged XP per hour.",
  "Redesigned Guild hub, progression, activities, Raid, Bank and leadership appearance, including direct skill and construction donations.",
  "Hours-based Activity Queue with a compact Home timeline and eligible unlocked-region gathering and optional auto-travel.",
  "Compact Settings and character creation preferences, refreshed Profile customization and streamlined Store with direct code redemption.",
  "Permanent event candy has a shared Inventory tab. Unused candy is preserved and can be used after festivals.",
  "World Bosses, Party Events and Player Market remain restricted tests for selected eligible accounts and parties; public access remains closed.",
  "Expanded language and chat options, improved tutorial and scouting guidance, a Dungeon Handbook, updated Party screens, character unlock notices and more reliable purchases, claims and activity recovery.",
  {
    "kind": "detailed-patch-notes-v1",
    "sections": [
      {
        "category": "Loot & Drop Rates",
        "entries": [
          "Oathglass Shard, Ironwood Fang and Glassbound Core drop about half as often. Thorn Sap, Sunscale Bloom and Scorpion Venom drop about 40-50% less often.",
          "Gloam Dust and Oathglass Fragment drop about 65% less often. Both have new uses in Alchemy.",
          "Wisp Dust from Echo Bats, Gloam Mites and Lantern Wretches: chance halved, and always 1 instead of 1-2.",
          "Tempering Dust from bosses: 8-14 → 3-6. Ordinary monsters drop it about 40-55% less often.",
          "Dungeon chests only give weapons that one of your characters can use."
        ]
      },
      {
        "category": "Economy & Gold",
        "entries": [
          "Enhancement now costs more materials before the rarity multiplier. Tempering Dust for ranks 1-4: 6/14/28/48 → 10/22/40/68. Tempering Cores: 0/1/2/4 → 0/2/3/6.",
          "Gem Dust for merging gems: Polished to Refined 5 → 8, Refined to Flawless 15 → 24, Flawless to Radiant 40 → 60.",
          "Gem Dust for crafting catalysts: Regional Catalyst 25 → 40, Radiant Catalyst 80 → 120.",
          "Quest reward choices changed. Rare daily quests offer Wisp Dust, Gem Dust, Echo Quartz or an Oathglass Fragment by level instead of 8 Tempering Dust. Weekly and monthly choices with Asterfall essences now offer Gold, a Tempering Core or level-based materials.",
          "Sell prices: Glassbound Core 540 → 360 Gold, Oathglass Shard 85 → 55 Gold, Oathglass Fragment 50 → 30 Gold.",
          "Supporter can now be bought for 3 months (about 17% off) or 6 months (about 33% off) as well as monthly."
        ]
      },
      {
        "category": "Combat & Skills",
        "entries": [
          "Hunt forecasts compare every monster fairly: enemies that die in one hit now show the same kills per hour when they are equally fast to find.",
          "Frost Wyrm balance work uses craftable Forge equipment; this does not unlock unreleased regions or raise the combat level cap.",
          "Heals from talents, gems and lifesteal show under their own name in the story boss log.",
          "Fixed a wrong value that gave one Shadowblade specialization far too much evasion.",
          "One visible Combat skill and passive progression for each class from level 1 to 60 replaces hidden dual-discipline levels. Class Codex displays the actual passive effects and their progression.",
          "Dawnkeeper and Stonecaller start with an offensive skill alongside sustain: Sun Smite + Sunthread and Thunder Totem + River Stone respectively. Dawn Mend and Resonant Armor unlock at level 10; existing lower-level saved starter defaults are safely replaced while level 10+ builds retain their choices.",
          "Character XP from ordinary enemies is lower for a steadier climb to level 25: about 39% less from level 4–9 enemies, 38% less from level 10–24 and 20% less from level 25. Earned XP and levels, already earned hunt progress, class-skill XP, loot, bosses and enemies of level 1–3 or 26 and above are unchanged.",
          "Dawn Mend now heals during ordinary hunts using its actual delayed cast timing; existing frozen activity snapshots retain their original settlement behavior.",
          "Existing earned class passive benefits are protected by a legacy floor; saved XP is preserved. Already-started hunts settle under their original snapshot while new activities use the unified rules.",
          "Unfinished Well-Rounded achievement progress now counts the single class level instead of two hidden discipline levels, so its total can be lower. Achievements you already earned stay earned.",
          "Eligible restorative companions can trigger a bounded heal or shield on real incoming hits during ordinary hunts. Their actual healing and shielding are shown in combat feedback; passive recovery and food rules remain separate.",
          "Stat Tree Speed has one 40% tree cap, while overall combat Speed remains capped at 50%. Allocation and refund previews show effective capped bonuses and warn when additional points would not increase those bonuses."
        ]
      },
      {
        "category": "Crafting & Gathering",
        "entries": [
          "All equipment is crafted in the Forge. Smithing keeps components and tools, Tailoring keeps components, and both link to the Forge.",
          "The Forge has a slot filter: pick a gear slot to see its craftable pieces and its dungeon drops together.",
          "The Forge marks gear your character can't wear yet and weapons of another class. Dungeon drops show their stats and where to find them.",
          "Potions and tonics need about 50% more herbs and give about 40% more Alchemy XP.",
          "Every potion and tonic now also needs one resin of its tier: Verdant Binding Resin, Ironwood Binding Resin or Dune Binding Resin.",
          "Tonics need 4 Tempering Dust instead of 2. Tier 2 tonics also need Gloam Dust.",
          "Verdant Binding Resin no longer needs Moss Fiber. The bulk recipe is gone; a batch you already started still finishes.",
          "Equipment recipes use twice as much Wisp Polish.",
          "Three new Alchemy recipes turn spare Asterfall essences into Sunscar Botanical Essence, a Tempering Core or Gem Dust.",
          "Crafting and gathering now earn Muster points for every activity you collect, so you can reach Rally Marks without combat.",
          "Sunscar and later Herbalism nodes, including equipment fibres, take half as long per harvest and give roughly half the XP per action. XP/hour stays within 0.4% of the previous rate before bonuses; ordinary materials/hour double and per-completion rare rolls happen more often. Restart an existing harvest to use the new pace.",
          "The Workshop material summary, readiness, costs and crafting button now use the same charged recipe and available storage as the Forge. T5 capstone costs display correctly (for example 14 Salt-Tempered Plates, rather than the unscaled 7).",
          "Crafted T5 equipment now returns eligible ordinary processed recipe components at existing salvage rates. Rare trophies and intentional dust-only dropped gear stay excluded; small refunds may still round down to dust only.",
          "Reserved crafting materials are returned safely to the entitled original storage owner when applicable. Bulk favorites do not needlessly settle activities; item-lock changes still follow the existing safety checks.",
          "Gathering progress, monthly quest milestones and eligible Party Event skill rewards now use the correct gathering-specific XP curve. Existing above-cap XP is not removed by a new reward."
        ]
      },
      {
        "category": "Equipment & Companions",
        "entries": [
          "Unified item inspections show actual base stats, quality, rarity, rolled bonuses, innate traits, enhancements, sockets, set progress and sources.",
          "Gems show their name, grade and rolled bonus. A reroll uses one identical gem and keeps the higher roll, up to 120%.",
          "New Gem Merge section in the Enchanting Refinery: choose an amount and see the cost and chance of success first.",
          "Effect gems explain in plain words what wearing two or three of them unlocks.",
          "A companion that is out Scouting can be equipped and assists you right away.",
          "The suggested companion or team for a trip is now the fastest one you own for that zone.",
          "Companion missions and contracts can require a role or an affinity. Longer missions ask for more; the short starter mission stays open to everyone.",
          "Existing unclaimed companion trips are eligible for a one-time full-reward settlement on the rollout path; later trips use the usual rules.",
          "Every weapon is one-handed now, so all classes can use an off-hand, and dungeons can drop off-hands for every class.",
          "Workshop weapon previews show the stats you really get.",
          "Potions and tonics work straight from your bank when your bag has none.",
          "Owners of a Premium set can wear its name color without VIP+ or Supporter.",
          "Compare & Swap is now consistent across Character equipment, Inventory and Gear Pouch, with exact owned-copy selection and accessible side-by-side or stacked layout.",
          "The full-height equipment detail sheet uses a compact consistent hierarchy, clear current-versus-new stats, expandable bonus details and contextual equip, transfer or disposal actions.",
          "Equipment comparisons keep real rolled ranges and exact stats without the separate six-lane rarity-roll chart.",
          "Other players' profile gear uses the existing read-only inspection flow, with localized equipment and set descriptions, socket information, upgrade marks and regional number formatting."
        ]
      },
      {
        "category": "Content & Events",
        "entries": [
          "The Frostmarch dungeon unlocks at combat level 45 after defeating the Sand Tyrant. Tier I is tuned so every combination of classes can clear it.",
          "The Sand Tyrant is a normal level-45 Sunscar regional boss, with its own sandstorm battle replay. Defeat the Fallen Knight and scout through Mirage Basin to reach Tyrant's Crown.",
          "Leaderboards: 8 account boards, 12 profession boards, 3 dungeon boards and 3 guild boards. Dungeon boards let you choose the dungeon and tier.",
          "Event candy is permanent. Unused candy no longer turns into Companion Essence, and you can use it with or without a festival running.",
          "Candy has its own tab in the inventory, shared by all your characters. Candy of the running festival is spent first.",
          "The leader of a guild can be replaced after 10 days without activity instead of 21.",
          "World Bosses, Party Events and the Player Market are available only in limited tests for selected eligible accounts and parties. Public access remains closed.",
          "Party Event equipment and its four gear chests are not enabled for this update.",
          "Frostfall normal earnings were extended by one day through December 28 at 00:00 UTC; the December 29 claim deadline remains unchanged. The separate Winter Hearth guild and double-currency promotion retain their original cutoff.",
          "Limited World Boss testing: two or three of your unlocked characters may fight, each with a distinct owned companion and one optional tonic. Tonics can come from the selected characters' bags or shared Bank. Ordinary activities and companion Scouting may continue during the event fight.",
          "Limited World Boss testing: class-colored lineup, tank in front with other fighters behind, clear skill and impact effects, per-character damage, damage taken, effective healing and shielding. Recorded active companion contribution is shown separately in the end summary, included in the owner's totals.",
          "Limited World Boss testing: Battle, War Camp, Rewards, Rankings and a collection-only Shop. Rankings show the top 25, social names, name styles and guild tags rather than previous party details. Chat is available only in Rankings when enabled; the activity bar stays hidden.",
          "Future normal World Boss events run for 14 days with preparation and combat open together. War Camp milestones strengthen subsequent attacks; after defeat, remaining attempts can fight the Residual Echo. Short private tester events retain their existing windows.",
          "Limited World Boss testing: distinct War Camp icons for Fortifications, Field Provisions and Siegecraft complement the actual resource donation requirements.",
          "Limited Player Market testing starts with resources and equipment. Equipment uses compact Slot, Tier, Class and Sort dialogs with a three-by-three class-icon selection; sort by highest/lowest price, rarity, newest or oldest. Resource availability and owned filters, price context, trade expiry and claims are clearer.",
          "A reviewed optional Market policy supports 5% buyer and 5% seller fees with explicit quote breakdowns and receipt protection. It remains disabled until its separately approved activation conditions are met; this is not a public Market release.",
          "Additional receipt-based dungeon and Exploration achievement medals are prepared behind a separate inactive server gate. Existing earned achievements, historical rewards and player records are retained.",
          "Limited Party Event testing: a seven-day team adventure uses saved individual character/loadout selections, distinct companions, daily scouting clues and a preselected enemy attack priority. Fights resolve automatically without live targeting.",
          "Limited Party Event testing: different enemy support, damage, healing and guard roles create tactical counter choices. The combat replay and end summary show recorded character performance, damage taken, effective healing and shielding; rankings sort by tiers cleared, damage and earliest result.",
          "Selected party access remains bound to the approved party and its approved members. Historical event receipts and rewards stay protected; this is not public activation.",
          "Frostfall shows account-wide daily limits for eligible crafting (100 recipes), rewarded expedition clears (2), and gift claims. Once a limit is reached, the corresponding activity's normal eligible rate remains visible, and failed expeditions do not consume a rewarded clear.",
          "Future festival editions can omit additional event reward drops and post-cap bonus caches; existing Frostfall and Veilbreak rewards, claims and historical progress are retained."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "entries": [
          "Expanded localization coverage across German, Spanish, Dutch, Italian, French, Russian, Turkish, Indonesian, Brazilian Portuguese and Simplified Chinese.",
          "Class Codex under Account covers all nine classes, base stats, specializations, active skills, weapons, suggested builds and the new visible passive progression.",
          "Home shows a reminder when a scouting report is ready to collect.",
          "Collecting a scouting report opens an overview with every item, currency and XP you received.",
          "Trail Survey personal quests now count successfully claimed Exploration missions once: 1 daily, 5 weekly and 20 monthly. Older quest progress and claimed rewards are preserved.",
          "The Prepare step before a dungeon is gone. Role slots filter your allies by Tank, Damage or Support.",
          "The scouting guide names the place your companion explores, and the World screen tells you when a new route is within reach.",
          "Critical first-hunt guidance now opens actual food setup with skip/replay support. Early Exploration guidance follows Greenfields through King's Road, shows current route and travel requirements, and opens actual Companion Training without forcing returning players to repeat completed quests.",
          "Chat: French, Indonesian and World channels, and 25 → 40 recent messages in world and party chat.",
          "The Raid leaderboard shows each member's share as a bar next to the damage.",
          "Profile customization now uses a compact category dashboard with identity preview, focused editors, original name-color examples and earned showcase selection.",
          "Petal Waltz and Thunder Pulse from the Sakura and Stormforged Luxe sets can be chosen as effects on other scenes.",
          "Gear on a profile shows its tier, quality, base stats and set bonuses.",
          "The Guild Hub shows the real guild identity, level and XP bar, current priorities, notices, event shortcut and progress. Guild discovery prioritizes invitations and applications.",
          "Dungeon chests can be bought one at a time or all at once.",
          "Many screens fit small phones better, and guild names are readable in the light theme.",
          "Guild navigation is now Hub, Progression, Activities, Raid and Members. The level bar stays above the tabs, dedicated Raid navigation is retained, and Guild Chat is accessible from Members.",
          "Guild Skills and Construction present grouped upgrades, clear material needs and direct donation actions from their detail views. Permissions, shared-resource confirmation and explicit allocation rules are preserved.",
          "Guild Activities put Muster and Rally progress first, current projects and contributions before voting, and more compact seasonal events and raid reward claims. The project daily effort guide reflects the actual 3,500 base effort/account/project limit.",
          "Guild leadership Appearance has a live draft preview with focused banner, background, border, color, motto and tag editors. Eligible nameplates have an artwork swatch; names stay plain. Unsaved changes warn before leaving, successful saves refresh the guild header and tag changes retain their separate permanent confirmation.",
          "Leadership shortcuts and the verified pending-application count sit above the roster. Guild Shop content and costs are unchanged.",
          "Projects, Guild Events, Bank and Shop have clearer contextual return actions, preserving selected skill or construction funding context. The Guild guide and tutorial now explain the five redesigned tabs.",
          "Character creation Step 2 now offers compact music, sound effects, reduced motion and haptic feedback switches beneath Themes.",
          "Character roster and existing attention indicators now show when the second (250 total skill levels) or third (650) character slot is eligible to create.",
          "Settings is a compact category dashboard with quick preferences, focused Gameplay, Chat, Display, Audio, Language, Account, Security, Privacy and Help sections.",
          "Activity Queue supports new gathering and hunting jobs by hours (2, 4, 6 or custom) rather than new quantity or level targets. Existing saved goals remain executable; direct crafting and Faith practice are unchanged.",
          "Queue gathering spots combine all four gathering skills. Standard accounts see the current region, while eligible VIP, VIP+ and active Supporter accounts see unlocked regions with the actual Auto-travel setting; manual travel remains required when off.",
          "Home Activity Queue shows the current handoff, waiting jobs, durations and blockers in one compact section, with a direct route to manage the queue.",
          "Profile showcases remove settlement-batching and maximum-AFK-style records from public pin selection. Private history and already-earned rewards remain intact.",
          "Store has direct Redeem Code access at the top, keyboard-safe input and reward receipts, compact membership rows and an expandable benefits comparison underneath Supporter.",
          "Membership details use centered value-first tiles with actual prices, plans and benefits, including permanent VIP+ custom RGB/HEX names, active Supporter animated gradients, eligible queue travel and additional Forge capacity where applicable.",
          "A collapsed Stat Tree Limits section shows current effective tree bonuses alongside each relevant cap, highlighting only capped stats. These are tree limits rather than total character limits.",
          "Guild Bank uses compact Gold and material views, clear contribution limits, focused donation confirmation and a grouped transaction history. Direct contribution and contextual return actions are preserved.",
          "The ordinary Party screens have a cleaner roster, recruitment, invitation and member-action flow, with an Event shortcut only when eligible.",
          "The in-game Dungeon Handbook explains regional entry requirements, suggested class compositions, useful companion counters, tonics, healing and boss mechanics, with direct navigation to party preparation."
        ]
      },
      {
        "category": "Server & Performance",
        "entries": [
          "Less waiting for scouting, events and social badges, with fewer requests in the background.",
          "Optimized oversized co-op role badge artwork for its in-game display size, keeping the original masters and reducing the shipped visual footprint.",
          "Collecting a long hunt with a goal takes less work on the server.",
          "Long hunts, next-action goal checks and equipment selection are more efficient while keeping deterministic rewards and existing settlement boundaries.",
          "Reduced repeated background requests and redundant receipt state reloads; compatible clients use more compact conflict responses and retain exact retry behavior.",
          "Improved bulk item preference handling, bounded item stacking, Forge forecasts and exact equipment-copy selection without changing existing ownership and safety rules."
        ]
      },
      {
        "category": "Bug Fixes",
        "entries": [
          "Fixed players being signed out because the clock of their device was wrong.",
          "Fixed saved hunts that blocked collecting, stopping, crafting and equipping.",
          "Fixed dungeon runs that got stuck after a healing potion.",
          "Fixed a dungeon start that kept failing when a chosen ally was no longer available: the list now refreshes and that ally is removed.",
          "Completed Weekly Order stop rules are automatically retired across all characters so they no longer interrupt unrelated activities; existing progress and rewards are preserved.",
          "Fixed a scouting trip of one character blocking your other characters.",
          "Fixed Exploration becoming unavailable after deleting and recreating a character. Historical scouting receipts are preserved, and the replacement keeps its own map progress.",
          "Fixed the Guild screen closing with an error, and a Donate button in the guild bank that stayed disabled.",
          "Fixed Equip set for Luxe sets. Your current pet stays with you.",
          "Fixed Collect all in events when only repeat rewards were left.",
          "Fixed the quest board following the clock of your device instead of the game's.",
          "Fixed Google Play purchases that could not be confirmed at once: the game now tries again by itself.",
          "Fixed equipment from regional chests that could not be used as crafted gear, and effect gems missing from chests.",
          "Added 25 dedicated off-hand illustrations across Blood Talisman, Reinforced Quiver, Ward Focus, Earth Totem and Smoke Bomb tiers 1–5, replacing temporary shared icons.",
          "Fixed Sakura and Stormforged Luxe purchases losing their cosmetic pieces after a later save.",
          "Fixed claiming rare daily quest rewards where the game still showed older reward choices.",
          "Fixed Claim all timing out when a player had many Dungeon Help rewards.",
          "Fixed the Forge entry missing from the Skills hub for older characters.",
          "Fixed the Account Store button wrapping incorrectly on small phones.",
          "Fixed incorrect Workshop readiness when displayed material requirements did not match actual scaled Forge costs.",
          "Removed the redundant decorative shadow strip under ordinary hunting enemy portraits; actual HP and skill feedback are unchanged.",
          "Refreshed Ironwood Wolf, Moss Rat, Thornling and 20 other older Asterfall monster portraits, and connected ten existing distinct Sunscar/Frostmarch monster portraits instead of reused aliases.",
          "Refreshed ten reward chest illustrations across Dungeons, Party Events and World Bosses, without changing rewards or drop odds.",
          "Regenerated Tailoring, Cooking, Enchanting and Alchemy skill icons to remove stray artwork and keep all icon sizes clean.",
          "Historical World Boss Shop purchases keep their exact receipt replay and refund protection even though new utility purchases are unavailable.",
          "Fixed lingering chat overlays on immersive event and patch-note screens. World Boss chat is confined to Rankings.",
          "Fixed a crash when selecting an owned pet before the pet feature unlocks. The collection stays viewable, with the unlock requirement shown instead of closing the game.",
          "Four Party Event themes now have distinct encounter, boss and minion illustrations, path icons and collection frames, without enabling future equipment rewards."
        ]
      }
    ]
  }
]$notes$::jsonb,
 '2099-01-01T00:00:00Z'::timestamptz,false,now()
FROM (VALUES ('android')) AS platforms(platform)
ON CONFLICT(platform,version) DO UPDATE SET
 title=excluded.title,highlights=excluded.highlights,
 published_at=excluded.published_at,updated_at=now()
WHERE public.app_release_notes.is_published=false;
DO $verify$
BEGIN
 IF (SELECT count(*) FROM public.app_release_notes
  WHERE platform='android' AND version='2.0.7'
   AND is_published=false AND published_at='2099-01-01T00:00:00Z'::timestamptz
   AND title='Frostmarch & Leaderboards'
   AND jsonb_typeof(highlights)='array'
   AND jsonb_array_length(highlights)=12
   AND highlights->11->>'kind'='detailed-patch-notes-v1') <> 1
 THEN RAISE EXCEPTION 'Android 2.0.7 unpublished release-note verification failed'; END IF;
END $verify$;
COMMIT;
-- Publication is a separate, platform-specific action AFTER production QA
-- and store availability. Both is_published and published_at must be set.
