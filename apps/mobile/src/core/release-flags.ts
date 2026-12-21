/** Enable the event client; the authoritative server window controls access and rewards. */
export const EVENTS_RELEASED=true;
/** Frostfall reward definitions ship in the release binary. Authoritative runtime windows still control discovery and grants. */
export const FROSTFALL_REWARDS_RELEASED=true;
/** Winter Hearth code/art is shipped; the authoritative Frostfall runtime still controls discovery and every live write. */
export const WINTER_HEARTH_GUILD_RELEASED=true;
/** Pause shared event-wide contribution goals until the active population can support them.
 * Preserve authored rewards and earned records for a future opt-in release. */
export const EVENT_COMMUNITY_ENABLED=false;
/** Arena is authored and testable, but stays out of the release build until its authenticated service ships. */
export const ARENA_RELEASED=false;

/** Prestige boards are paused while guild progression is being completed. */
export const RANKINGS_RELEASED=false;

/** Player Market client: browse, list, buy, cancel and claim are built and
 * wired. Whether a player can actually trade is NOT decided here: every call
 * goes through the authenticated public.market_*_v18 wrappers, which answer
 * market_disabled while private.market_runtime_guard_v1 is off, and the
 * navigation entry only appears when market_status_v18 says the server is
 * open. Resources only; equipment transfers stay disabled server-side. */
export const PLAYER_MARKET_RELEASED=true;
/** The authenticated market surface is mounted:
 * backend/supabase/migrations/20261221150000_market_authenticated_surface_v18.sql. */
export const MARKET_AUTHENTICATED_SERVICE_READY=true;

/** Regional Dungeon Marks collectibles are released. Server per-offer gates still own purchases. */
export const DUNGEON_MARKS_SHOP_RELEASED=true;

/** Keep manual translation invisible until the provider, public privacy disclosure and staging QA pass. */
export const CHAT_TRANSLATION_RELEASED=false;

/** Production RPC verified: authenticated-only roster, block filtering, no emails or session secrets. */
export const ONLINE_PLAYER_ROSTER_RELEASED=true;

/** Vendor equipment resale uplift is source-prepared only. Gameplay Edge and staging payout parity must be proved before activation. */
export const EQUIPMENT_RESALE_UPLIFT_RELEASED=false;

/** Account-wide Social Name and independent 3-hero showcases require production RPC/migration + Android approval. */
export const ACCOUNT_SOCIAL_IDENTITY_RELEASED=false;

/** Global unowned animated catalogue stays hidden. Granted cosmetics use account ownership instead. */
export const PROFILE_ANIMATED_COSMETICS_RELEASED=false;

/** Cosmetics catalog with animated preview and checkout. */
export const PROFILE_COSMETICS_STORE_RELEASED=true;

/** Cosmetic set Google Play checkout. Requires the grant migration and Play Console products. */
export const PROFILE_COSMETIC_COMMERCE_RELEASED=true;

/** Staged request-only online account deletion: never expose before authenticated RPC,
 * privacy/support review, multilingual copy and Android keyboard QA pass.
 * This does NOT enable destructive user erasure. */
export const ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED=true;

/** 2.0.6 ordinary-hunt talents. The Major/Bridge descriptions are shown on the
 * real Stat Tree either way, because players should be able to read what a
 * node does before they spend on it. This flag controls only whether the copy
 * claims the effects are live, so the client can never promise mechanics the
 * server gate has not switched on. Flip it together with SOLO_TALENT_AUTHORITY,
 * and only once the matching gameplay Edge bundle is deployed.
 *
 * The 27 proposed Keystone replacements are NOT covered by this and must stay
 * out of the real Stat Tree entirely: existing Keystones already grant their
 * Gem effect families, so the replacement copy would describe mechanics that
 * no character has. */
export const SOLO_HUNT_TALENTS_RELEASED=false;
