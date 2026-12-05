"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SupabaseScoutingRepository = void 0;
function result(r) { if (r.error)
    throw Error(`scouting_persistence:${r.error.code ?? 'unknown'}:${r.error.message}`); if (!r.data)
    throw Error('scouting_empty_response'); return structuredClone(r.data); }
/** Server/service repository only. Never instantiate this with a browser/client key. */
class SupabaseScoutingRepository {
    client;
    constructor(client) {
        this.client = client;
    }
    async snapshot(accountId, characterId) { return result(await this.client.rpc('scouting_snapshot_server_v1', { p_account_id: accountId, p_character_id: characterId })); }
    async dispatch(input) { return result(await this.client.rpc('scouting_dispatch_server_v1', { p_account_id: input.accountId, p_character_id: input.characterId, p_command: input.command, p_request_id: input.requestId, p_now: new Date(input.nowMs).toISOString() })); }
    async claim(input) { return result(await this.client.rpc('scouting_claim_server_v1', { p_account_id: input.accountId, p_character_id: input.characterId, p_assignment_id: input.assignmentId, p_request_id: input.requestId, p_now: new Date(input.nowMs).toISOString() })); }
    async migrateAccount(input) { return result(await this.client.rpc('scouting_migrate_account_server_v1', { p_account_id: input.accountId, p_now: new Date(input.nowMs).toISOString() })); }
}
exports.SupabaseScoutingRepository = SupabaseScoutingRepository;
