import type {GameplayDomainV2} from '../theme/gameplay-identity-v2';
export const PRIMARY_DESTINATIONS_V2=['Character','Skills','World','Inventory','Account'] as const;
export type PrimaryDestinationV2=typeof PRIMARY_DESTINATIONS_V2[number];
type SystemEntryV2=readonly [id:string,label:string,description:string,domain:GameplayDomainV2];
// Proposed information architecture, not a feature enablement or entitlement table.
export const SYSTEM_DIRECTORY_V2={
  "Character": [
    [
      "builds",
      "Combat builds",
      "Combat loadouts, abilities, talents and specializations",
      "combat"
    ],
    [
      "passive-tree",
      "Passive stat tree",
      "Character stat allocation and path planning",
      "magic"
    ],
    [
      "equipment",
      "Equipment",
      "Role sets, affixes, quality, damage types and comparisons",
      "inventory"
    ],
    [
      "faith",
      "Faith",
      "One selected choice per category and active effects",
      "magic"
    ],
    [
      "class-sync",
      "Class sync",
      "Compatible classes and group encounter synchronization",
      "magic"
    ],
    [
      "mastery",
      "Class mastery",
      "Combined class skill progression",
      "combat"
    ],
    [
      "activity-loadouts",
      "Activity loadouts",
      "Combat and per-gathering equipment, pet and faith selections",
      "inventory"
    ],
    [
      "tools",
      "Tools & gathering upgrades",
      "Tool affixes, skill XP, yield and speed",
      "gathering"
    ],
    [
      "companions",
      "Companions",
      "Bond, ascension, training and companion progression",
      "companions"
    ],
    [
      "pets",
      "Pets",
      "Collection, active selection and passive bonuses",
      "companions"
    ]
  ],
  "Skills": [
    [
      "gathering",
      "Gathering professions",
      "Independent mining, woodcutting, fishing and herbalism careers",
      "gathering"
    ],
    [
      "crafting",
      "Crafting professions",
      "Refining, components, alchemy, smithing and tailoring",
      "crafting"
    ],
    [
      "recipes",
      "Equipment recipe browser",
      "Tier, class, equipment type and set filters",
      "crafting"
    ],
    [
      "profession-mastery",
      "Profession mastery",
      "Independent career progress and mastery",
      "gathering"
    ]
  ],
  "World": [
    [
      "regions",
      "Regions & travel",
      "Region progression, difficulty and boss gates",
      "gathering"
    ],
    [
      "scouting",
      "Scouting",
      "Discoveries, regional routes and scouting progression",
      "gathering"
    ],
    [
      "combat",
      "Hunting & bosses",
      "Enemy roles, counterplay, encounters and story bosses",
      "combat"
    ],
    [
      "enemy-mastery",
      "Enemy mastery",
      "Monster and family mastery",
      "combat"
    ],
    [
      "dungeons",
      "Dungeons",
      "Solo (NPC/Echo), Group (Live), endurance and seasonal dungeons",
      "dungeons"
    ],
    [
      "world-bosses",
      "World bosses",
      "Preparation, battle attempts and reward chests",
      "dungeons"
    ],
    [
      "party-events",
      "Party events",
      "Shared preparation, combat and rewards",
      "social"
    ],
    [
      "quests",
      "Quests",
      "Unified quest progress and claims",
      "quests"
    ],
    [
      "journal",
      "Journal",
      "Story and discoveries, separate from quest claims",
      "quests"
    ],
    [
      "events",
      "Seasonal events",
      "Event activities and seasonal rewards",
      "events"
    ],
    [
      "guild",
      "Guild",
      "Members, projects, quests, progression and shop",
      "social"
    ],
    [
      "party",
      "Party & friends",
      "Persistent parties, contracts and recruitment",
      "social"
    ]
  ],
  "Inventory": [
    [
      "bag",
      "Inventory & storage",
      "Equipment, materials, consumables, protection and storage",
      "inventory"
    ],
    [
      "market",
      "Player market",
      "Browse, sell, orders, receipts and recovery",
      "inventory"
    ],
    [
      "forge",
      "Forge & enhancement",
      "Crafting queue, gear upgrades and gems",
      "crafting"
    ],
    [
      "codex",
      "Resource codex",
      "Sources, uses, rare drops and component chains",
      "crafting"
    ]
  ],
  "Account": [
    [
      "collections",
      "Collections & cosmetics",
      "Wardrobe, titles, emotes and profile identity",
      "events"
    ],
    [
      "shops",
      "Shops",
      "Memberships and grouped reward currencies",
      "events"
    ],
    ["guide","Game guide","Contextual tutorial and unlocked system guidance","quests"],
    [
      "settings",
      "Settings & help",
      "Accessibility, language, account and guidance",
      "social"
    ]
  ]
} as const satisfies Record<PrimaryDestinationV2,readonly SystemEntryV2[]>;
export const SHELL_CONTEXTS_V2={
  "home": {
    "header": true,
    "activity": true,
    "chat": "world",
    "navigation": true
  },
  "standard": {
    "header": true,
    "activity": true,
    "chat": "world",
    "navigation": true
  },
  "activityOnly": {
    "header": true,
    "activity": true,
    "chat": "none",
    "navigation": true
  },
  "social": {
    "header": true,
    "activity": false,
    "chat": "world",
    "navigation": true
  },
  "partyEvent": {
    "header": true,
    "activity": false,
    "chat": "party",
    "navigation": true
  },
  "focused": {
    "header": true,
    "activity": false,
    "chat": "none",
    "navigation": true
  },
  "event": {
    "header": true,
    "activity": false,
    "chat": "none",
    "navigation": true
  },
  "dungeonSetup": {
    "header": true,
    "activity": false,
    "chat": "none",
    "navigation": true
  },
  "dungeonOffline": {
    "header": false,
    "activity": false,
    "chat": "none",
    "navigation": false
  },
  "dungeonLive": {
    "header": false,
    "activity": false,
    "chat": "party",
    "navigation": false
  }
} as const;
export type ShellContextV2=keyof typeof SHELL_CONTEXTS_V2;
export function searchSystemsV2(query:string,active:PrimaryDestinationV2){
 const needle=query.trim().toLowerCase();
 return PRIMARY_DESTINATIONS_V2.flatMap(owner=>SYSTEM_DIRECTORY_V2[owner].map(entry=>({owner,entry}))).filter(({owner,entry})=>needle?[owner,...entry].join(' ').toLowerCase().includes(needle):owner===active);
}

export const HUB_SECTIONS_V2={"Character":[{"id":"stats","label":"Stats","items":["builds","passive-tree","faith","class-sync","mastery"],"domain":"combat"},{"id":"tools","label":"Tools","items":["tools"],"domain":"gathering"},{"id":"gear","label":"Equipment","items":["equipment","activity-loadouts"],"domain":"inventory"},{"id":"allies","label":"Companions & pets","items":["companions","pets"],"domain":"companions"}],"Skills":[{"id":"gather","label":"Gathering","items":["gathering","profession-mastery"],"domain":"gathering"},{"id":"craft","label":"Crafting","items":["crafting","recipes"],"domain":"crafting"}],"World":[{"id":"combat","label":"Combat","items":["combat","enemy-mastery","world-bosses"],"domain":"combat"},{"id":"dungeons","label":"Dungeons","items":["dungeons"],"domain":"dungeons"},{"id":"explore","label":"Exploration","items":["regions","scouting","journal"],"domain":"gathering"},{"id":"social","label":"Social","items":["guild","party","party-events"],"domain":"social"},{"id":"goals","label":"Quests & events","items":["quests","events"],"domain":"quests"}],"Inventory":[{"id":"storage","label":"Storage","items":["bag"],"domain":"inventory"},{"id":"trade","label":"Market","items":["market"],"domain":"social"},{"id":"enhance","label":"Enhance","items":["forge","codex"],"domain":"crafting"}],"Account":[{"id":"profile","label":"Profile","items":["collections"],"domain":"magic"},{"id":"shops","label":"Shops","items":["shops"],"domain":"events"},{"id":"settings","label":"Settings","items":["settings","guide"],"domain":"social"}]} as const;
export function systemSectionV2(owner:PrimaryDestinationV2,id:string){return HUB_SECTIONS_V2[owner].find(section=>section.items.some(item=>item===id))?.id;}

/** Review-only screen policy. A hidden bar is presentation, not an activity/chat command. */
export const DETAIL_SHELL_CONTEXTS_V2={
 "builds":"focused","passive-tree":"focused","equipment":"activityOnly","faith":"activityOnly","class-sync":"focused","mastery":"focused","activity-loadouts":"focused","tools":"activityOnly","companions":"focused","pets":"focused",
 "gathering":"standard","crafting":"activityOnly","recipes":"activityOnly","profession-mastery":"focused",
 "regions":"standard","scouting":"activityOnly","combat":"standard","enemy-mastery":"focused","dungeons":"dungeonSetup","world-bosses":"focused","party-events":"partyEvent","quests":"activityOnly","journal":"focused","events":"event","guild":"social","party":"social",
 "bag":"activityOnly","market":"focused","forge":"activityOnly","codex":"focused","collections":"focused","shops":"focused","settings":"focused","guide":"focused"
} as const satisfies Record<string,ShellContextV2>;
export const HUB_SHELL_CONTEXTS_V2={"Character":"activityOnly","Skills":"standard","World":"standard","Inventory":"activityOnly","Account":"focused"} as const satisfies Record<PrimaryDestinationV2,ShellContextV2>;
export function shellContextForScreenV2(active:PrimaryDestinationV2|'Home',section:string,detail:string|null,searching:boolean):ShellContextV2{
 if(active==='Home')return 'home';
 if(detail)return DETAIL_SHELL_CONTEXTS_V2[detail as keyof typeof DETAIL_SHELL_CONTEXTS_V2]??'focused';
 if(searching)return 'focused';
 if(active==='World'&&section==='dungeons')return 'dungeonSetup';
 if(active==='World'&&section==='social')return 'social';
 if(active==='World'&&section==='goals')return 'activityOnly';
 if(active==='Character'&&(section==='stats'||section==='allies'))return 'focused';
 if(active==='Skills'&&section==='craft')return 'activityOnly';
 if(active==='Inventory'&&section==='trade')return 'focused';
 return HUB_SHELL_CONTEXTS_V2[active];
}

/** Keyboard transitions deliberately reclaim space; changing reward or chat values never changes policy. */
export function shellVisibilityV2(context:ShellContextV2,keyboardOpen:boolean){
 const base=SHELL_CONTEXTS_V2[context];
 return keyboardOpen?{...base,activity:false,chat:'none' as const,navigation:false}:base;
}
