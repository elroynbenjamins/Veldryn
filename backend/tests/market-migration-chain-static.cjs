#!/usr/bin/env node
'use strict';
// Replays the dependency-ordered private Market migration chain the way
// run_market_v12_full_stack_ci.sh applies it, and resolves every name each file
// uses against the names the chain has actually defined by that point.
//
// WHY THIS EXISTS. The chain has never been applied to a real PostgreSQL 17
// instance: the synthetic suite needs a disposable database and none is
// available on the authoring machine. The failure that costs the most is
// therefore the dumbest one - a migration naming a table, function or
// constraint that does not exist yet, which aborts the whole run on its first
// statement and tells you nothing about the logic underneath.
//
// It checks names and ordering only. It cannot type-check SQL, cannot verify a
// column's type or a function's signature, and is NOT a substitute for running
// the chain on PG17.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const SUPABASE = path.resolve(__dirname, '../supabase');
const CI_SCRIPT = path.join(SUPABASE, 'tests/run_market_v12_full_stack_ci.sh');
const BOOTSTRAP = 'player_market_concurrency_bootstrap_ci_v6.sql';

const SQL_NAME = /^[0-9]{14}_[a-z0-9_]+\.sql$/;
const FIXTURE_NAME = /^player_market_[a-z0-9_]+\.sql$/;

// The CI script is a shell list: entries carry a trailing line-continuation
// backslash, and the working copy may be CRLF. Strip both before matching.
const ciLines = fs.readFileSync(CI_SCRIPT, 'utf8').split('\n').map(function (line) {
  return line.replace(/\r+$/, '').trim().replace(/\\$/, '').trim();
});

// The migration order is read out of the CI script rather than restated here,
// so this guard cannot drift from the order CI actually applies.
const migrations = ciLines.filter(function (line) { return SQL_NAME.test(line); });
assert(migrations.length >= 26,
  'read only ' + migrations.length + ' migrations out of ' + CI_SCRIPT +
  '; the list parse broke, so this guard would silently check almost nothing');

// Fixtures run after the chain, each against the fully migrated database.
const fixtures = [];
ciLines.forEach(function (line) {
  const found = /tests\/(player_market_[a-z0-9_]+\.sql)/.exec(line);
  if (!found) return;
  const name = found[1];
  if (FIXTURE_NAME.test(name) && name !== BOOTSTRAP && fixtures.indexOf(name) === -1) {
    fixtures.push(name);
  }
});
assert(fixtures.length >= 4,
  'found only ' + fixtures.length + ' lifecycle fixtures in the CI script');

function strip(sql) {
  return sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
}

const tables = new Set();
const functions = new Set();
const constraints = new Set();
const columns = new Map();

// PostgreSQL names an unnamed column constraint <table>_<column>_<suffix>, so a
// migration can legitimately drop a constraint that no migration ever added by
// name. Those names still have to be checked: catching a wrong table or a
// wrong column is exactly how a dropped constraint actually goes wrong.
const GENERATED_SUFFIXES = ['check', 'key', 'pkey', 'fkey', 'excl'];
const NOT_A_COLUMN = ['constraint', 'primary', 'unique', 'foreign', 'check', 'exclude', 'like'];

function defineColumns(sql) {
  let match;
  const header = /create\s+table\s+(?:if\s+not\s+exists\s+)?private\.([a-z0-9_]+)\s*\(/gi;
  while ((match = header.exec(sql))) {
    const table = match[1].toLowerCase();
    const start = match.index + match[0].length;
    let depth = 1;
    let at = start;
    while (at < sql.length && depth > 0) {
      if (sql[at] === '(') depth++;
      else if (sql[at] === ')') depth--;
      at++;
    }
    const cols = columns.get(table) || new Set();
    // Split only at depth 0 so commas inside a check expression do not look
    // like column boundaries.
    const body = sql.slice(start, at - 1);
    const fragments = [];
    let fragment = '';
    let depthInBody = 0;
    for (let i = 0; i < body.length; i++) {
      const ch = body[i];
      if (ch === '(') depthInBody++;
      else if (ch === ')') depthInBody--;
      if (ch === ',' && depthInBody === 0) { fragments.push(fragment); fragment = ''; continue; }
      fragment += ch;
    }
    fragments.push(fragment);
    fragments.forEach(function (frag) {
      const first = /^\s*([a-z][a-z0-9_]*)/i.exec(frag);
      if (!first) return;
      const word = first[1].toLowerCase();
      if (NOT_A_COLUMN.indexOf(word) === -1) cols.add(word);
    });
    columns.set(table, cols);
  }
  const added = /alter\s+table\s+(?:if\s+exists\s+)?private\.([a-z0-9_]+)\s+add\s+column\s+(?:if\s+not\s+exists\s+)?([a-z0-9_]+)/gi;
  while ((match = added.exec(sql))) {
    const table = match[1].toLowerCase();
    const cols = columns.get(table) || new Set();
    cols.add(match[2].toLowerCase());
    columns.set(table, cols);
  }
}

// Read a constraint name as one PostgreSQL generated: the longest known table
// prefix, then the column it sits on, then a suffix. Returns the owning table,
// or null when the name cannot be explained that way.
function generatedConstraintOwner(name) {
  let owner = null;
  columns.forEach(function (cols, table) {
    if (name.indexOf(table + '_') === 0 && (owner === null || table.length > owner.length)) {
      owner = table;
    }
  });
  if (owner === null) return null;
  const rest = name.slice(owner.length + 1).split('_');
  const suffix = rest.pop();
  if (GENERATED_SUFFIXES.indexOf(suffix) === -1) return null;
  if (rest.length === 0) return suffix === 'pkey' ? owner : null;
  return columns.get(owner).has(rest.join('_')) ? owner : null;
}

function define(sql) {
  let match;
  const table = /create\s+table\s+(?:if\s+not\s+exists\s+)?private\.([a-z0-9_]+)/gi;
  while ((match = table.exec(sql))) tables.add(match[1].toLowerCase());
  const fn = /create\s+(?:or\s+replace\s+)?function\s+private\.([a-z0-9_]+)/gi;
  while ((match = fn.exec(sql))) functions.add(match[1].toLowerCase());
  const inlineConstraint = /constraint\s+([a-z0-9_]+)\s+(?:check|unique|primary|foreign|exclude)/gi;
  while ((match = inlineConstraint.exec(sql))) constraints.add(match[1].toLowerCase());
  const addedConstraint = /add\s+constraint\s+([a-z0-9_]+)/gi;
  while ((match = addedConstraint.exec(sql))) constraints.add(match[1].toLowerCase());
  defineColumns(sql);
}

// GREATEST, LEAST, COALESCE and friends are parsed by the SQL grammar, not
// resolved through search_path, so they CANNOT be schema-qualified: writing
// pg_catalog.greatest(...) raises "function does not exist" when the statement
// runs. These migrations schema-qualify every real function deliberately, which
// makes qualifying a construct by the same habit an easy and invisible mistake
// - it cost a whole CI run to find the first one.
const CONSTRUCTS = ['greatest', 'least', 'coalesce', 'nullif', 'cast', 'extract',
  'overlay', 'position', 'substring', 'trim'];

function verifyConstructs(sql, label) {
  CONSTRUCTS.forEach(function (name) {
    const qualified = new RegExp('pg_catalog\\.' + name + '\\s*\\(', 'i');
    assert(!qualified.test(sql),
      label + ' calls pg_catalog.' + name + '(), but ' + name.toUpperCase() +
      ' is SQL grammar rather than a catalog function and cannot be ' +
      'schema-qualified; PostgreSQL would raise "function does not exist" ' +
      'when the statement runs. Write it bare.');
  });
}

function verify(sql, label) {
  verifyConstructs(sql, label);
  let match;
  const reference = /private\.([a-z0-9_]+)/gi;
  while ((match = reference.exec(sql))) {
    const name = match[1].toLowerCase();
    assert(tables.has(name) || functions.has(name),
      label + ' uses private.' + name + ', which nothing earlier in the chain ' +
      'defines; applying it on a clean PG17 would abort the run');
  }
  const dropped = /drop\s+constraint\s+(?:if\s+exists\s+)?([a-z0-9_]+)/gi;
  while ((match = dropped.exec(sql))) {
    const name = match[1].toLowerCase();
    if (constraints.has(name)) continue;
    assert(generatedConstraintOwner(name),
      label + ' drops constraint ' + name + ', which no migration adds and ' +
      'which does not read as a PostgreSQL-generated name over any known ' +
      'private table and column; the statement would fail at runtime');
  }
}

// The bootstrap creates the fixtures the chain builds on, so it defines before
// anything is resolved against it.
const bootstrapSql = strip(fs.readFileSync(path.join(SUPABASE, 'tests', BOOTSTRAP), 'utf8'));
define(bootstrapSql);
verify(bootstrapSql, BOOTSTRAP);

// Each migration may only use what itself and its predecessors have defined.
// Defining before verifying within one file is deliberate: PostgreSQL resolves
// a function body's references when the function runs, not when it is created,
// so a migration legitimately references functions it defines in any order.
migrations.forEach(function (name) {
  const sql = strip(fs.readFileSync(path.join(SUPABASE, 'migrations', name), 'utf8'));
  define(sql);
  verify(sql, name);
});

const chainTables = tables.size;
const chainFunctions = functions.size;
const chainConstraints = constraints.size;

// A fixture sees the whole chain but adds nothing to it for its siblings: each
// is applied inside its own begin/rollback, so one fixture's temporary objects
// must never satisfy another fixture's references.
fixtures.forEach(function (name) {
  verify(strip(fs.readFileSync(path.join(SUPABASE, 'tests', name), 'utf8')), name);
});
assert.strictEqual(tables.size, chainTables,
  'verifying the fixtures mutated the table set; a fixture must resolve against ' +
  'the committed chain alone');
assert.strictEqual(functions.size, chainFunctions, 'fixture verification mutated the function set');
assert.strictEqual(constraints.size, chainConstraints, 'fixture verification mutated the constraint set');

// Non-vacuity. If a future refactor broke the parse, every reference would
// resolve against empty sets and this guard would pass while checking nothing.
['market_runtime_guard_v1', 'market_equipment_guard_v8',
  'market_completed_sale_history_v13', 'market_abuse_limit_policy_v17'
].forEach(function (name) {
  assert(tables.has(name), 'the chain parse did not find table private.' + name);
});
['market_purchase_stack_offer_v3', 'market_claim_equipment_purchase_v9',
  'market_assert_acquisition_level_v16', 'market_assert_purchase_within_limits_v17'
].forEach(function (name) {
  assert(functions.has(name), 'the chain parse did not find function private.' + name);
});
assert(constraints.has('market_abuse_limit_policy_v17_unapproved_check'),
  'the chain parse did not find the V17 hard-false release constraint');
assert(columns.get('market_custody_assets_v1').has('held_quantity'),
  'the column parse did not find market_custody_assets_v1.held_quantity, so ' +
  'generated constraint names are not really being validated');
assert(generatedConstraintOwner('market_custody_assets_v1_nonexistent_column_check') === null,
  'generated-name resolution accepts a column that does not exist, so it would ' +
  'not catch the mistake it exists to catch');

console.log('PASS: ' + migrations.length + ' Market migrations and ' + fixtures.length +
  ' lifecycle fixtures resolve every private table, function and dropped ' +
  'constraint against the chain in CI order (' + chainTables + ' tables, ' +
  chainFunctions + ' functions, ' + chainConstraints + ' named constraints)');
