"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ScoutingHttpApplication = void 0;
class ScoutingHttpApplication {
    service;
    now;
    constructor(service, now = () => Date.now()) {
        this.service = service;
        this.now = now;
    }
    get(accountId, characterId) { return this.service.snapshot(accountId, characterId); }
    dispatch(accountId, characterId, body) { return this.service.dispatch(accountId, characterId, body, this.now()); }
    claim(accountId, characterId, body) { return this.service.claim(accountId, characterId, body, this.now()); }
}
exports.ScoutingHttpApplication = ScoutingHttpApplication;
