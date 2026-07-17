const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const supabase = path.join(root, 'supabase');
const migrations = path.join(supabase, 'migrations');

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), 'utf8');
}

function test(name, fn) {
  try { fn(); console.log('PASS', name); }
  catch (error) { console.error('FAIL', name); throw error; }
}

test('uses one canonical Supabase migrations directory with unique versions', () => {
  const files = fs.readdirSync(migrations).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  assert(files.length >= 46);
  const versions = files.map(name => name.split('_', 1)[0]);
  assert.strictEqual(new Set(versions).size, versions.length);
  assert(files.includes('20260715000001_001_core_schema.sql'));
  assert(files.includes('20260715000048_048_release_hardening.sql'));
  const misplaced = fs.readdirSync(supabase).filter(name => /^\d+_.+\.sql$/.test(name)
    && !/(verification|audit|review)/.test(name));
  assert.deepStrictEqual(misplaced, []);
});

test('hardens every SECURITY DEFINER function against anonymous execution', () => {
  const migration = read('supabase/migrations/20260715000048_048_release_hardening.sql').toLowerCase();
  const verification = read('supabase/048_release_hardening_verification.sql').toLowerCase();
  assert(migration.includes('procedure.prosecdef'));
  assert(migration.includes('revoke all on function %s from anon'));
  assert(migration.includes('grant execute on function %s to service_role'));
  assert(verification.includes("has_function_privilege('anon'"));
  assert(verification.includes("has_function_privilege('service_role'"));
});

test('Sprint 3 and Sprint 4 verification is read-only and final-schema compatible', () => {
  const sprint3 = read('supabase/043_investment_engine_verification.sql').toLowerCase();
  const sprint4 = read('supabase/044_valuation_engine_verification.sql').toLowerCase();
  const mutation = /^\s*(insert|update|delete|merge|create|alter|drop|truncate|grant|revoke)\b/im;
  assert(!mutation.test(sprint3));
  assert(!mutation.test(sprint4));
  assert(sprint3.includes('canonical_performance_snapshot_for_user'));
  assert(sprint3.includes('canonical_portfolio_holdings_for_user'));
  assert(!sprint3.includes('from public.position_snapshot'));
  assert(!sprint4.includes('from public.canonical_wealth_valuations'));
});

test('removes every Ranking Debug production hook and cached artifact', () => {
  assert(!fs.existsSync(path.join(root, 'frontend', 'js', 'ranking-debug.js')));
  const sources = [
    read('frontend/index.html'),
    read('frontend/js/app.js'),
    read('frontend/sw.js')
  ].join('\n');
  assert(!/ranking-debug|debugRanking|renderRankingDebug/i.test(sources));
});

test('Apps Script is a signed-in redirect bridge with one entry point', () => {
  const manifest = JSON.parse(read('appsscript.json'));
  const clasp = JSON.parse(read('.clasp.json'));
  const code = read('Code.js');
  assert.strictEqual(manifest.webapp.executeAs, 'USER_ACCESSING');
  assert.strictEqual(manifest.webapp.access, 'ANYONE');
  assert.strictEqual(clasp.skipSubdirectories, true);
  assert.strictEqual((code.match(/function\s+doGet\s*\(/g) || []).length, 1);
  assert(code.includes('https://wealth-os-sooty-six.vercel.app/'));
  assert(!/profit\s*=|roi\s*=|netWorth\s*=|SpreadsheetApp|doPost\s*\(/.test(code));
});

test('re-hardens SECURITY DEFINER functions created after the original release sweep', () => {
  const migration = read('supabase/migrations/20260717000059_059_security_definer_anon_rehardening.sql').toLowerCase();
  const verification = read('supabase/059_security_definer_anon_rehardening_verification.sql').toLowerCase();
  assert(migration.includes("n.nspname='public' and p.prosecdef"));
  assert(migration.includes("revoke execute on function %s from anon"));
  assert(migration.includes("revoke execute on function %s from public"));
  assert(migration.includes("grant execute on function %s to service_role"));
  assert(!migration.includes('create or replace function public.'));
  assert(verification.includes('direct_anon_execute'));
  assert(verification.includes('direct_public_execute'));
  assert(verification.includes("has_function_privilege('anon'"));
  assert(verification.includes("has_function_privilege('authenticated'"));
  assert(verification.includes("has_function_privilege('service_role'"));
});

test('canonical CRUD dialogs have unique DOM ownership and one transaction mode handler', () => {
  const html = read('frontend/index.html');
  const app = read('frontend/js/app.js');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.strictEqual(new Set(ids).size, ids.length, 'frontend IDs must be unique');
  assert.strictEqual(
    (app.match(/getElementById\('txn-type'\)\.addEventListener\('change'/g) || []).length,
    1,
    'transaction type must have one canonical change handler'
  );
});

console.log('Release Hardening tests passed.');
