# Veldryn • Asterfall

A local multiplayer browser RPG. Use Node.js 24 and run `npm start` in this directory. Open http://127.0.0.1:4173 in a modern browser. No npm install is needed. Use a separate browser profile or private window to play a second character. One active tab per character is supported.

## First adventure

1. Choose Ironwarden for healing, Wayfinder for a ranged stun or Hexweaver for burst damage. Talk to Captain Rowan, accept Forest patrol, then take the east bridge. Press J for the journal and click an objective to walk to it. Nearby NPCs offer a Talk prompt. Orin offers a gathering quest, and Rowan unlocks an Elder hunt after you turn in the patrol. The location banner opens travel shortcuts.
2. Click the ground to walk or use WASD and arrow keys. Click a creature for automatic basic attacks. Space targets the closest enemy. Q queues your class skill, F dodges in the movement direction or away from your current foe, R drinks a potion, E interacts, H recalls you to town and I shows your pack. Enter focuses realm chat. On touchscreens, tap a destination or drag on open ground for a floating movement stick. Use the bottom buttons for actions.
3. Pick Starleaf. Trade with another connected player through the gold icon, brew potions at Orin or upgrade gear at Bram. Listings expire on disconnect. Three kills earn a bounty from Rowan.
4. Every five regular kills across the realm awaken the Elder at the northern portal. Move out of red circles before they erupt. Participants who hit the boss and remain in the forest earn an echo bat companion on victory.

## Scope

The server runs one in-memory realm on loopback. Node SQLite saves character progression every three seconds, at disconnect and on trades. The browser stores a random access token in local storage. Clearing site data loses access. There is no password recovery or production account integration. The realm resets when the server restarts. The maps and character sheet are original art generated for this prototype. Monsters and interface art come from the Veldryn mobile asset library.

Combat uses 50 ms server steps. Hits resolve at the end of the windup. Moving cancels your windup. The character and creature sheets use 16 frames each with mirrored side views.

Run `npm test` to exercise shared rewards, quest progression, trading, crafting, movement and defeat. This is a local development build. Public hosting needs real authentication, abuse protection, chat moderation, operational backups, and load testing with area-based updates.
