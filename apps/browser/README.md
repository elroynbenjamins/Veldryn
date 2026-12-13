# Veldryn · Asterfall

Run `npm start` with Node.js 24 in this directory and open http://127.0.0.1:4173/. No package install is needed to play. Use a second browser profile for another character. Each character has one active session.

## The brook

Open the location banner or press M and take the west trail to Greenfields. Follow the lower fork east to the Ford oak. In Pack → Gathering mastery, enable Repeat harvest. Click the oak or tap its canopy. Four harvests drop the trunk across the brook for 60 seconds. Other players can cross it too. Head east to the ripples to fish, or use the permanent bridge upstream. Do not expect every distant tree in the painted borders to be harvestable.

## Your first wayseal

1. WASD or arrows move, Shift walks, F dodges. Click the ground to travel or drag for a touch stick. E interacts. Enter focuses chat. Talk to Rowan for the Ironwood patrol or open J for Bram’s crafting route. Click Follow objective again after each step.
2. Select an enemy or press Space for basic attacks. Q, 1 and 2 activate abilities. T toggles Auto Hunt. K configures targets, auto skills, potion thresholds and audio. Move to cancel. R uses a potion, H returns home. Assistance requires an active connection.
3. For Bram, collect 2 logs, 4 copper ore, a meadow perch and 1 wisp dust. Creatures drop dust and gathering sometimes yields it. Smelt the ingots, forge a wayseal and equip it with I. For other upgrades, pick Starleaf in Ironwood and bring it to Bram, Orin or the market. Five shared Ironwood kills awaken the Elder.
4. Follow J through Old Mines and Sunfall Abbey to the Vault. Equip a wayseal first. Three AI party members fill the other roles in this private run. Move out of red circles and stripes. Pick the spring or fight for a bonus mark. Open the final chest, inspect the signet and use H to leave. Closing a room prompt is safe. Click the quest tracker to reopen it. Disconnecting ends the run.

## Local development

Run `npm test` for server tests. Optional browser checks `node qa/ford.cjs` and `node qa/play.cjs` require playwright-core on the module path and Microsoft Edge, or another installed channel set via BROWSER_CHANNEL. Run them separately. They start disposable in-memory servers, use real-time gameplay and write screenshots under saves-qa. They assume the default viewport and available ports 4198 and 4197.

The loopback server saves heroes in saves.sqlite every three seconds, on trades, dungeon advances and disconnects. The browser stores a random access token. Clearing site data loses access. World resources reset on restart. There is no production login, password recovery, public moderation, offline accrual or real co-op Vault queue. The four-class combat model uses accelerated browser tuning. See docs/browser/MILESTONES.md in the repository for implementation notes.
