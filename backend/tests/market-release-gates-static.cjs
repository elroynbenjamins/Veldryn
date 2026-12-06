#!/usr/bin/env node
'use strict';
// Holds the Player Market release model: NOTHING about this feature activates
// because a flag was flipped. Every launch gate must sit behind a CHECK
// constraint that makes the "on" value impossible, so activation can only
// happen in a deliberate migration that drops the constraint and is reviewed
// as such.
//
// WHY THIS EXISTS. That model was stated in the roadmap but only partly true
// in the SQL. market_runtime_guard_v1.trading_enabled could not be set without
// dropping a constraint, but market_price_bands_v10.approved could be flipped
// by an ordinary UPDATE - the column merely defaulted to false. The difference
// was invisible, because both read as "defaults false" at a glance. A gate
// that can be switched on by accident is not a gate, so this guard checks the
// property instead of trusting the reading.
//
// The gate list is read out of run_market_v12_full_stack_ci.sh's post-rollback
// release check rather than restated here. That check is what CI already
// treats as the authoritative set of things that must stay off, so a gate
// added there must be constrained here, and a gate cannot be quietly dropped
// from one list while surviving in the other.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SUPABASE = path.resolve(__dirname, '../supabase');
const CI_SCRIPT = path.join(SUPABASE, 'tests/run_market_v12_full_stack_ci.sh');
const MIGRATIONS = path.join(SUPABASE, 'migrations');

const ci = fs.readFileSync(CI_SCRIPT, 'utf8');

// select 1 from private.<table> where <flag> [or <flag> ...])
const gates = [];
const clause = /from\s+private\.([a-z0-9_]+)\s*where\s+([a-z0-9_\s]+?)\)/gi;
let found;
while ((found = clause.exec(ci))) {
  const table = found[1].toLowerCase();
  found[2].split(/\s+or\s+/i).forEach(function (flag) {
    const name = flag.trim().toLowerCase();
    if (name) gates.push({ table: table, flag: name });
  });
}
assert(gates.length >= 8,
  'parsed only ' + gates.length + ' launch gates out of the CI release check; ' +
  'the parse broke and this guard would verify almost nothing');

// Read every migration once. Gates are checked against the whole chain because
// a later migration may legitimately add a constraint to an earlier table.
const chain = fs.readdirSync(MIGRATIONS)
  .filter(function (name) { return /^[0-9]{14}_.*\.sql$/.test(name); })
  .sort()
  .map(function (name) {
    return { name: name, sql: fs.readFileSync(path.join(MIGRATIONS, name), 'utf8') };
  });

function tableBody(table) {
  const header = new RegExp(
    'create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?private\\.' + table + '\\s*\\(', 'i');
  for (let i = 0; i < chain.length; i++) {
    const match = header.exec(chain[i].sql);
    if (!match) continue;
    const start = match.index + match[0].length;
    let depth = 1;
    let at = start;
    while (at < chain[i].sql.length && depth > 0) {
      if (chain[i].sql[at] === '(') depth++;
      else if (chain[i].sql[at] === ')') depth--;
      at++;
    }
    return { file: chain[i].name, body: chain[i].sql.slice(start, at - 1) };
  }
  return null;
}

// Two normalizations, because the two kinds of check need different things.
// A CHECK predicate is delimited by its own parentheses, so dropping every
// space makes it matchable however the migration wrapped it. A whole statement
// is not self-delimiting: collapsing "..._v8\n  from public" to "_v8from"
// destroys the boundary that tells one table name from another, so statements
// keep single spaces.
function stripComments(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

function flatten(sql) {
  return stripComments(sql).replace(/\s+/g, '').toLowerCase();
}

function spaced(sql) {
  return stripComments(sql).replace(/\s+/g, ' ').toLowerCase();
}

function enforcesFalse(text, flag) {
  const flat = flatten(text);
  return flat.indexOf('check(not' + flag + ')') !== -1 ||
    flat.indexOf('check(' + flag + '=false)') !== -1 ||
    flat.indexOf('check(' + flag + 'isfalse)') !== -1;
}

const chainSql = spaced(chain.map(function (m) { return m.sql; }).join('\n'));
const ENDS_NAME = '(?![a-z0-9_])';

gates.forEach(function (gate) {
  const table = tableBody(gate.table);
  assert(table, 'the CI release check guards private.' + gate.table +
    ', but no migration creates that table');

  // The constraint may live in the create-table body or be added later.
  const addedLater = new RegExp(
    'alter table (?:if exists )?private\\.' + gate.table + ENDS_NAME +
    ' add constraint [a-z0-9_]+ ?check ?\\( ?(?:not ' + gate.flag +
    '|' + gate.flag + ' ?= ?false|' + gate.flag + ' is false) ?\\)', 'i');

  assert(enforcesFalse(table.body, gate.flag) || addedLater.test(chainSql),
    'private.' + gate.table + '.' + gate.flag + ' is a launch gate in the CI ' +
    'release check, but no CHECK constraint makes its enabled value ' +
    'impossible (' + table.file + '). As written, an ordinary UPDATE would ' +
    'activate it; activation must require dropping a constraint in a reviewed ' +
    'migration.');

  const rls = new RegExp(
    'alter table (?:if exists )?private\\.' + gate.table + ENDS_NAME +
    ' enable row level security', 'i');
  assert(rls.test(chainSql),
    'private.' + gate.table + ' holds a launch gate but never enables row level security');

  // Revokes are written as comma-separated lists over several tables, so match
  // the table appearing anywhere in the object list of a revoke statement.
  const revoked = new RegExp(
    'revoke all ?[a-z]* ?on (?:table )?(?:[a-z0-9_.]+ ?, ?)*private\\.' +
    gate.table + ENDS_NAME, 'i');
  assert(revoked.test(chainSql),
    'private.' + gate.table + ' holds a launch gate but is never revoked from ' +
    'the API roles');
});

// Non-vacuity: the predicate matcher must reject a flag that is merely
// defaulted to false, which is the exact mistake this guard was written for.
assert(!enforcesFalse('approved boolean not null default false,', 'approved'),
  'the matcher treats "default false" as a hard gate, so it would not catch an ' +
  'unconstrained launch flag');
assert(enforcesFalse('approved boolean not null default false check (approved = false),', 'approved'),
  'the matcher fails to recognise a hard-false column check');
assert(enforcesFalse('constraint x_unapproved_check check(not owner_approved)', 'owner_approved'),
  'the matcher fails to recognise a hard-false table constraint');

const tablesGuarded = Array.from(new Set(gates.map(function (g) { return g.table; })));
console.log('PASS: all ' + gates.length + ' Player Market launch gates across ' +
  tablesGuarded.length + ' private tables are impossible to enable without ' +
  'dropping a CHECK constraint, and every gate table is RLS-enabled and ' +
  'revoked from the API roles');
