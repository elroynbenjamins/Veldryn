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
  "Frostmarch dungeon: challenge the Bellbeast and the Cantor across three tiers after reaching level 45 and defeating the Sand Tyrant.",
  "Leaderboards open at level 10: 26 boards cover accounts, professions, dungeons and guilds.",
  "Event candy is permanent and has its own account-wide Inventory tab. Unused candy no longer converts into Companion Essence.",
  "Restricted tests: World Bosses, Party Events and the Player Market are available only to selected eligible accounts and parties; public access remains closed.",
  "Companions can assist while Scouting. Reports show all rewards, and the Class Codex explains each class's skills and builds.",
  "The Forge brings all equipment together, with slot filters and accurate previews. Reroll gems and keep the better result.",
  "Indonesian, Brazilian Portuguese and Simplified Chinese arrive, plus French, Indonesian and World chat channels.",
  "Economy and crafting rebalanced, bank potions supported, and purchases, quests and reward claims made more reliable.",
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
          "Sell prices: Glassbound Core 540 → 360 Gold, Oathglass Shard 85 → 55 Gold, Oathglass Fragment 50 → 30 Gold.",
          "Supporter can now be bought for 3 months (about 17% off) or 6 months (about 33% off) as well as monthly."
        ]
      },
      {
        "category": "Combat & Skills",
        "entries": [
          "Hunt forecasts compare every monster fairly: enemies that die in one hit now show the same kills per hour when they are equally fast to find.",
          "The Frost Wyrm is balanced around gear you can craft in the Forge.",
          "Heals from talents, gems and lifesteal show under their own name in the story boss log.",
          "Fixed a wrong value that gave one Shadowblade specialization far too much evasion."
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
          "Crafting and gathering now earn Muster points for every activity you collect, so you can reach Rally Marks without combat."
        ]
      },
      {
        "category": "Equipment & Companions",
        "entries": [
          "You can see how a craft's stats rolled: every bonus shows how close it came to the best possible roll.",
          "Gems show their name, grade and rolled bonus. A reroll uses one identical gem and keeps the higher roll, up to 120%.",
          "New Gem Merge section in the Enchanting Refinery: choose an amount and see the cost and chance of success first.",
          "Effect gems explain in plain words what wearing two or three of them unlocks.",
          "A companion that is out Scouting can be equipped and assists you right away.",
          "The suggested companion or team for a trip is now the fastest one you own for that zone.",
          "Companion missions and contracts can require a role or an affinity. Longer missions ask for more; the short starter mission stays open to everyone.",
          "Companion trips that were running at the update ended early, once, with their full rewards.",
          "Every weapon is one-handed now, so all classes can use an off-hand, and dungeons can drop off-hands for every class.",
          "Workshop weapon previews show the stats you really get.",
          "Potions and tonics work straight from your bank when your bag has none.",
          "Owners of a Premium set can wear its name color without VIP+ or Supporter."
        ]
      },
      {
        "category": "Content & Events",
        "entries": [
          "Frostmarch opens at character level 45 after you defeat the Sand Tyrant, the chapter boss of Sunscar. Tier I is tuned so every combination of classes can clear it.",
          "The Sand Tyrant fight has its own sandstorm replay.",
          "Leaderboards: 8 account boards, 12 profession boards, 3 dungeon boards and 3 guild boards. Dungeon boards let you choose the dungeon and tier.",
          "Event candy is permanent. Unused candy no longer turns into Companion Essence, and you can use it with or without a festival running.",
          "Candy has its own tab in the inventory, shared by all your characters. Candy of the running festival is spent first.",
          "The leader of a guild can be replaced after 10 days without activity instead of 21.",
          "World Bosses, Party Events and the Player Market are available only in limited tests for selected eligible accounts and parties. Public access remains closed.",
          "Party Event equipment and its four gear chests are not enabled for this update."
        ]
      },
      {
        "category": "UI & Quality of Life",
        "entries": [
          "All texts are translated in German, Spanish, Dutch, Italian, French, Russian, Turkish, Indonesian and Brazilian Portuguese. Simplified Chinese was added.",
          "New Class Codex under Account: base stats, what drives each class's damage, specializations, skills, weapons and suggested builds for all nine classes.",
          "Home shows a reminder when a scouting report is ready to collect.",
          "Collecting a scouting report opens an overview with every item, currency and XP you received.",
          "The Prepare step before a dungeon is gone. Role slots filter your allies by Tank, Damage or Support.",
          "The scouting guide names the place your companion explores, and the World screen tells you when a new route is within reach.",
          "Chat: French, Indonesian and World channels, and 25 → 40 recent messages in world and party chat.",
          "The Raid leaderboard shows each member's share as a bar next to the damage.",
          "Profile editor: Preview and Collapse sit together at the top.",
          "Petal Waltz and Thunder Pulse from the Sakura and Stormforged Luxe sets can be chosen as effects on other scenes.",
          "Gear on a profile shows its tier, quality, base stats and set bonuses.",
          "Guild Focus has a progress ring, and guild discovery shows your invitations and applications first.",
          "Dungeon chests can be bought one at a time or all at once.",
          "Many screens fit small phones better, and guild names are readable in the light theme."
        ]
      },
      {
        "category": "Server & Performance",
        "entries": [
          "Less waiting for scouting, events and social badges, with fewer requests in the background.",
          "Collecting a long hunt with a goal takes less work on the server."
        ]
      },
      {
        "category": "Bug Fixes",
        "entries": [
          "Fixed players being signed out because the clock of their device was wrong.",
          "Fixed saved hunts that blocked collecting, stopping, crafting and equipping.",
          "Fixed dungeon runs that got stuck after a healing potion.",
          "Fixed a dungeon start that kept failing when a chosen ally was no longer available: the list now refreshes and that ally is removed.",
          "Fixed completed Weekly Orders that stopped every new activity.",
          "Fixed a scouting trip of one character blocking your other characters.",
          "Fixed the Guild screen closing with an error, and a Donate button in the guild bank that stayed disabled.",
          "Fixed Equip set for Luxe sets. Your current pet stays with you.",
          "Fixed Collect all in events when only repeat rewards were left.",
          "Fixed the quest board following the clock of your device instead of the game's.",
          "Fixed Google Play purchases that could not be confirmed at once: the game now tries again by itself.",
          "Fixed equipment from regional chests that could not be used as crafted gear, and effect gems missing from chests.",
          "Fixed 25 off-hands without a picture.",
          "Fixed Sakura and Stormforged Luxe purchases losing their cosmetic pieces after a later save.",
          "Fixed claiming rare daily quest rewards where the game still showed older reward choices.",
          "Fixed Claim all timing out when a player had many Dungeon Help rewards.",
          "Fixed the Forge entry missing from the Skills hub for older characters.",
          "Fixed the Account Store button wrapping incorrectly on small phones."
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
   AND jsonb_array_length(highlights)=9
   AND highlights->8->>'kind'='detailed-patch-notes-v1') <> 1
 THEN RAISE EXCEPTION 'Android 2.0.7 unpublished release-note verification failed'; END IF;
END $verify$;
COMMIT;
-- Publication is a separate, platform-specific action AFTER production QA
-- and store availability. Both is_published and published_at must be set.
