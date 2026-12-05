"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createDisposableStarterMaterialStore = createDisposableStarterMaterialStore;
/** Private disposable schema adapter only. No live tables or public routes. */
const equipment_crafting_v2_starter_material_settlement_1 = require("./equipment-crafting-v2-starter-material-settlement");
const fail = (reason) => { throw Error('eq2_starter_sql_' + reason); };
const one = (rows) => { if (rows.length !== 1)
    fail('write_not_applied'); };
function createDisposableStarterMaterialStore(db) {
    return { transaction(fn) {
            return db.transaction(async (sql) => {
                let lockedAccount, lockedCharacter;
                const locked = (characterId) => {
                    if (!lockedAccount || lockedCharacter !== characterId)
                        fail('owner_not_locked');
                };
                const tx = {
                    async characterAccountId(characterId) {
                        // Serialize all pilot activity for the account before reading sources.
                        const r = await sql.query('select a.id as account_id from eq2_starter_qa.accounts a join eq2_starter_qa.characters c on c.account_id=a.id where c.id=$1 for update of a,c', [characterId]);
                        if (r.rows.length !== 1)
                            return null;
                        lockedCharacter = characterId;
                        lockedAccount = r.rows[0].account_id;
                        return lockedAccount;
                    },
                    async activatedAtMs(accountId) {
                        if (accountId !== lockedAccount)
                            fail('owner_not_locked');
                        const r = await sql.query('select activated_at_ms::text from eq2_starter_qa.accounts where id=$1', [accountId]);
                        const v = r.rows[0]?.activated_at_ms;
                        return v === null || v === undefined ? null : Number(v);
                    },
                    async completedSource(locator) {
                        if (!lockedAccount || !lockedCharacter)
                            fail('owner_not_locked');
                        const r = await sql.query('select payload,account_id,character_id from eq2_starter_qa.completed_sources where kind=$1 and id=$2 and account_id=$3 and character_id=$4 for update', [locator.kind, locator.id, lockedAccount, lockedCharacter]);
                        const row = r.rows[0];
                        if (!row)
                            return null;
                        if (row.payload.accountId !== row.account_id || row.payload.characterId !== row.character_id)
                            fail('source_identity_mismatch');
                        return row.payload;
                    },
                    async findReceipt(sourceKey) {
                        const r = await sql.query('select receipt from eq2_starter_qa.receipts where source_key=$1', [sourceKey]);
                        return r.rows[0]?.receipt ?? null;
                    },
                    async insertReceiptOnce(receipt) {
                        locked(receipt.characterId);
                        if (receipt.accountId !== lockedAccount)
                            fail('foreign_receipt');
                        const r = await sql.query('insert into eq2_starter_qa.receipts(source_key,account_id,character_id,receipt) values($1,$2,$3,$4::jsonb) on conflict(source_key) do nothing returning source_key', [receipt.sourceKey, receipt.accountId, receipt.characterId, JSON.stringify(receipt)]);
                        return r.rows.length === 1;
                    },
                    async applyMaterialDelta(characterId, debit, credit) {
                        locked(characterId);
                        if (!(0, equipment_crafting_v2_starter_material_settlement_1.isPilotMaterialId)(credit.id) || !Number.isSafeInteger(credit.quantity) || credit.quantity < 1 ||
                            debit && (!(0, equipment_crafting_v2_starter_material_settlement_1.isPilotMaterialId)(debit.id) || !Number.isSafeInteger(debit.quantity) || debit.quantity < 1))
                            fail('invalid_material_delta');
                        if (debit) {
                            const r = await sql.query('update eq2_starter_qa.balances set quantity=quantity-$3::bigint where character_id=$1 and material_id=$2 and quantity >= $3::bigint returning material_id', [characterId, debit.id, debit.quantity]);
                            if (r.rows.length !== 1)
                                fail('insufficient_material');
                        }
                        const r = await sql.query('insert into eq2_starter_qa.balances(character_id,material_id,quantity) values($1,$2,$3::bigint) on conflict(character_id,material_id) do update set quantity=eq2_starter_qa.balances.quantity+excluded.quantity where eq2_starter_qa.balances.quantity<=9007199254740991-excluded.quantity returning material_id', [characterId, credit.id, credit.quantity]);
                        one(r.rows);
                    },
                };
                return fn(tx);
            });
        } };
}
