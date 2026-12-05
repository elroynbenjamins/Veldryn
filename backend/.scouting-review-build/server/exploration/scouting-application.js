"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScoutingApplicationService = void 0;
const scouting_api_contracts_1 = require("./scouting-api-contracts");
const scouting_command_cutover_1 = require("./scouting-command-cutover");
const owner = (value, name) => { const v = value?.trim(); if (!v || v.length > 128)
    throw Error(name); return v; };
const time = (value) => { if (!Number.isSafeInteger(value) || value < 0)
    throw Error('INVALID_TIME'); return value; };
class ScoutingApplicationService {
    repository;
    cutover;
    constructor(repository, cutover = () => scouting_command_cutover_1.SCOUTING_CUTOVER_DEFAULT) {
        this.repository = repository;
        this.cutover = cutover;
    }
    snapshot(accountId, characterId) { return this.repository.snapshot(owner(accountId, 'AUTH_REQUIRED'), owner(characterId, 'CHARACTER_REQUIRED')); }
    dispatch(accountId, characterId, body, nowMs) { const parsed = (0, scouting_api_contracts_1.parseScoutingDispatchBody)(body); (0, scouting_command_cutover_1.assertScoutingDispatchRoute)(this.cutover(), 'scouting'); return this.repository.dispatch({ accountId: owner(accountId, 'AUTH_REQUIRED'), characterId: owner(characterId, 'CHARACTER_REQUIRED'), ...parsed, nowMs: time(nowMs) }); }
    claim(accountId, characterId, body, nowMs) { const parsed = (0, scouting_api_contracts_1.parseScoutingClaimBody)(body); return this.repository.claim({ accountId: owner(accountId, 'AUTH_REQUIRED'), characterId: owner(characterId, 'CHARACTER_REQUIRED'), ...parsed, nowMs: time(nowMs) }); }
    migrateAccount(accountId, nowMs) { return this.repository.migrateAccount({ accountId: owner(accountId, 'AUTH_REQUIRED'), nowMs: time(nowMs) }); }
}
exports.ScoutingApplicationService = ScoutingApplicationService;
