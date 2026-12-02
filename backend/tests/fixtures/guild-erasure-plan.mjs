// Internal reference model only: no route, database adapter or deletion side effect.
// Snapshot must be loaded by the worker from locked, authoritative rows.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = 86400000;
const id = value => typeof value === 'string' && uuid.test(value);
const time = value => Number.isSafeInteger(value) && value >= 0;
const review = reason => ({ action: 'review', reason });

export function planGuildAccountDeparture({ accountId, guild, members, nowMs }) {
  if (!id(accountId) || !time(nowMs) || !Array.isArray(members)) return review('invalid_snapshot');
  if (guild === null) return members.length === 0 ? {action:'no_membership'} : review('missing_guild');
  if (!guild || !id(guild.id) || !id(guild.ownerAccountId)) return review('invalid_guild');
  const seen = new Set();
  for (const m of members) {
    if (!m || m.guildId !== guild.id || !id(m.accountId) || seen.has(m.accountId)
        || !['leader','officer','member'].includes(m.role) || !time(m.joinedAtMs)
        || m.joinedAtMs > nowMs || !time(m.lastActiveAtMs) || m.lastActiveAtMs > nowMs
        || typeof m.accountExists !== 'boolean' || typeof m.deletionPending !== 'boolean') return review('invalid_membership');
    seen.add(m.accountId);
  }
  const leaders = members.filter(m => m.role === 'leader');
  if (leaders.length !== 1 || leaders[0].accountId !== guild.ownerAccountId || !leaders[0].accountExists) return review('ownership_mismatch');
  const actor = members.find(m => m.accountId === accountId);
  if (!actor || !actor.accountExists) return review('membership_mismatch');
  // Plans can be used only by the authorized erasure workflow; this is not proof of approval.
  if (!actor.deletionPending) return review('deletion_not_pending');
  if (actor.role !== 'leader') return {action:'leave',guildId:guild.id,accountId,expectedOwner:guild.ownerAccountId,expectedRole:actor.role};
  const eligible = members.filter(m => m.accountId !== accountId && m.accountExists && !m.deletionPending
    && m.lastActiveAtMs > nowMs - 21 * DAY);
  eligible.sort((a,b) => (a.role === 'officer' ? 0 : 1) - (b.role === 'officer' ? 0 : 1)
    || a.joinedAtMs - b.joinedAtMs || (a.accountId < b.accountId ? -1 : a.accountId > b.accountId ? 1 : 0));
  const next = eligible[0];
  if (!next) return review(members.length === 1 ? 'sole_member' : 'no_active_successor');
  return {action:'transfer_then_leave',guildId:guild.id,accountId,expectedOwner:accountId,
    successorAccountId:next.accountId,successorExpectedRole:next.role};
}
