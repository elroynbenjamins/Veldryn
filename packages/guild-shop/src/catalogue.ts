/** Guild shop content definitions. No client-side purchase authority. */
export const GUILD_WEEKLY_TOKEN_CAP = 250;
export const GUILD_TOKEN_REWARDS = {
  dailyContribution: 10, dailyActivity: 10, weeklyParticipation: 50,
  weeklyProjectContribution: 40, guildBoss: 30,
} as const;
export const GUILD_EVENT_TOKEN_REWARDS = {
  dailyParticipation: 25, contributionMilestoneMin: 50,
  contributionMilestoneMax: 100, bossCompletion: 75,
  personalMilestoneMin: 100, personalMilestoneMax: 200,
  finalMilestoneMin: 250, finalMilestoneMax: 400,
} as const;
/** Event bonuses bypass only the base weekly earning cap; event claims must be idempotent server-side. */
export type GuildShopCategory = "pet" | "companion" | "border" | "profile_icon" | "emote_set";
export type GuildShopEntry = Readonly<{
  id: string; category: GuildShopCategory; name: string;
  guildLevel: number; tokenCost: number; oneTimePerAccount: true;
}>;
export const GUILD_SHOP_CATALOGUE: readonly GuildShopEntry[] = [
  { id:"guild_pet_01",category:"pet",name:"Guild Pet I",guildLevel:3,tokenCost:2000,oneTimePerAccount:true },
  { id:"guild_pet_02",category:"pet",name:"Guild Pet II",guildLevel:7,tokenCost:4000,oneTimePerAccount:true },
  { id:"guild_companion_01",category:"companion",name:"Elite Guild Companion I",guildLevel:10,tokenCost:6000,oneTimePerAccount:true },
  { id:"guild_companion_02",category:"companion",name:"Elite Guild Companion II",guildLevel:15,tokenCost:8000,oneTimePerAccount:true },
  { id:"guild_companion_03",category:"companion",name:"Elite Guild Companion III",guildLevel:20,tokenCost:10000,oneTimePerAccount:true },
  { id:"border_silver",category:"border",name:"Silver Profile Border",guildLevel:2,tokenCost:750,oneTimePerAccount:true },
  { id:"icon_guild",category:"profile_icon",name:"Guildmaster (Male)",guildLevel:4,tokenCost:1000,oneTimePerAccount:true },
  { id:"icon_guild_female",category:"profile_icon",name:"Guildmaster (Female)",guildLevel:4,tokenCost:1000,oneTimePerAccount:true },
  { id:"emotes_fellowship",category:"emote_set",name:"Fellowship (5 Emotes)",guildLevel:5,tokenCost:1250,oneTimePerAccount:true },
  { id:"border_emerald",category:"border",name:"Emerald Profile Border",guildLevel:8,tokenCost:1500,oneTimePerAccount:true },
  { id:"emotes_adventure",category:"emote_set",name:"Adventure (5 Emotes)",guildLevel:10,tokenCost:1750,oneTimePerAccount:true },
  { id:"border_royal",category:"border",name:"Royal Profile Border",guildLevel:14,tokenCost:2000,oneTimePerAccount:true },
  { id:"emotes_legends",category:"emote_set",name:"Legends (5 Emotes)",guildLevel:18,tokenCost:2500,oneTimePerAccount:true },
] as const;
export function guildShopEligibility(entry: GuildShopEntry, guildLevel: number, balance: number, owned: boolean):
  "owned" | "guild_level_locked" | "insufficient_tokens" | "eligible" {
  if (owned) return "owned";
  if (guildLevel < entry.guildLevel) return "guild_level_locked";
  if (balance < entry.tokenCost) return "insufficient_tokens";
  return "eligible";
}
/** Construction requirements are mirrored in server SQL; all new upgrade templates are DISABLED until fully tested. */
export const GUILD_CONSTRUCTION_TEMPLATES = [
  { id:"stormwatch_banner",guildLevel:5,gold:300000,materials:[
    { materialKey:"GREENWOOD_LOG",amount:10000 },{ materialKey:"ASTER_IRON_INGOT",amount:5000 },{ materialKey:"MOSS_FIBER",amount:2000 },
  ],unlockId:"guild_banner_stormwatch" },
  { id:"verdant_guild_frame",guildLevel:9,gold:520000,materials:[
    { materialKey:"GREENWOOD_LOG",amount:18000 },{ materialKey:"ASTER_IRON_INGOT",amount:8000 },{ materialKey:"MOSS_FIBER",amount:4000 },
  ],unlockId:"guild_frame_verdant" },
  { id:"fellowship_statue",guildLevel:14,gold:900000,materials:[
    { materialKey:"IRONWOOD_LOG",amount:22000 },{ materialKey:"ASTER_IRON_INGOT",amount:12000 },{ materialKey:"OATHGLASS_SHARD",amount:4000 },
  ],unlockId:"guild_decoration_fellowship_statue" },
  { id:"construction_hall_1",guildLevel:1,gold:0,materials:[{materialKey:"GUILD_REINFORCED_TIMBER",amount:120},{materialKey:"GUILD_BANNERWEAVE",amount:100}],unlockId:"guild_construction_hall_1" },
  { id:"construction_forge_1",guildLevel:2,gold:0,materials:[{materialKey:"GUILD_REINFORCED_TIMBER",amount:180},{materialKey:"GUILD_BANNERWEAVE",amount:80}],unlockId:"guild_construction_forge_1" },
  { id:"construction_library_1",guildLevel:2,gold:0,materials:[{materialKey:"GUILD_REINFORCED_TIMBER",amount:80},{materialKey:"GUILD_BANNERWEAVE",amount:200}],unlockId:"guild_construction_library_1" },
  { id:"construction_treasury_1",guildLevel:3,gold:0,materials:[{materialKey:"GUILD_REINFORCED_TIMBER",amount:160},{materialKey:"GUILD_HERALDIC_DYE",amount:120}],unlockId:"guild_construction_treasury_1" },
  { id:"construction_hall_2",guildLevel:3,gold:0,materials:[{materialKey:"GUILD_MASONS_KEYSTONE",amount:300},{materialKey:"GUILD_HERALDIC_DYE",amount:240}],unlockId:"guild_construction_hall_2" },
  { id:"construction_war_room_1",guildLevel:3,gold:0,materials:[{materialKey:"GUILD_MASONS_KEYSTONE",amount:200},{materialKey:"GUILD_BANNERWEAVE",amount:180}],unlockId:"guild_construction_war_room_1" },
  { id:"construction_expedition_1",guildLevel:4,gold:0,materials:[{materialKey:"GUILD_MASONS_KEYSTONE",amount:240},{materialKey:"GUILD_HERALDIC_DYE",amount:240}],unlockId:"guild_construction_expedition_1" },
  { id:"construction_forge_2",guildLevel:5,gold:0,materials:[{materialKey:"GUILD_FORGED_RIVETS",amount:300},{materialKey:"GUILD_SEAL_WAX",amount:160}],unlockId:"guild_construction_forge_2" },
  { id:"construction_library_2",guildLevel:5,gold:0,materials:[{materialKey:"GUILD_FORGED_RIVETS",amount:160},{materialKey:"GUILD_SEAL_WAX",amount:300}],unlockId:"guild_construction_library_2" },
  { id:"construction_treasury_2",guildLevel:7,gold:0,materials:[{materialKey:"GUILD_FORGED_RIVETS",amount:240},{materialKey:"GUILD_SEAL_WAX",amount:200}],unlockId:"guild_construction_treasury_2" },
  { id:"construction_hall_3",guildLevel:6,gold:0,materials:[{materialKey:"GUILD_FORGED_RIVETS",amount:400},{materialKey:"GUILD_SEAL_WAX",amount:320}],unlockId:"guild_construction_hall_3" },
  { id:"construction_war_room_2",guildLevel:7,gold:0,materials:[{materialKey:"GUILD_FORGED_RIVETS",amount:300},{materialKey:"GUILD_SEAL_WAX",amount:250}],unlockId:"guild_construction_war_room_2" },
  { id:"construction_expedition_2",guildLevel:8,gold:0,materials:[{materialKey:"GUILD_FORGED_RIVETS",amount:250},{materialKey:"GUILD_SEAL_WAX",amount:240}],unlockId:"guild_construction_expedition_2" },
  { id:"construction_forge_3",guildLevel:10,gold:0,materials:[{materialKey:"GUILD_FORTIFICATION_HINGES",amount:300},{materialKey:"GUILD_BEACON_OIL",amount:240}],unlockId:"guild_construction_forge_3" },
  { id:"construction_library_3",guildLevel:10,gold:0,materials:[{materialKey:"GUILD_FORTIFICATION_HINGES",amount:200},{materialKey:"GUILD_BEACON_OIL",amount:300}],unlockId:"guild_construction_library_3" },
  { id:"construction_hall_4",guildLevel:10,gold:0,materials:[{materialKey:"GUILD_FORTIFICATION_HINGES",amount:400},{materialKey:"GUILD_BEACON_OIL",amount:350}],unlockId:"guild_construction_hall_4" },
  { id:"construction_war_room_3",guildLevel:15,gold:0,materials:[{materialKey:"GUILD_FORTIFICATION_HINGES",amount:320},{materialKey:"GUILD_BEACON_OIL",amount:300}],unlockId:"guild_construction_war_room_3" },
] as const;
