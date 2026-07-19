const assert = require('assert');
const fs = require('fs');

const service = fs.readFileSync('frontend/js/transactions.service.js', 'utf8');
const migration = fs.readFileSync('supabase/migrations/20260719183000_fix_allocated_expense_text_tags_snapshot.sql', 'utf8');
const verification = fs.readFileSync('supabase/060_allocated_expense_text_tags_snapshot_verification.sql', 'utf8');
const ambiguityMigration = fs.readFileSync('supabase/migrations/20260719184500_fix_runtime_rpc_column_ambiguity.sql', 'utf8');

assert.match(service, /createAllocatedExpense/);
assert.match(service, /p_source_transaction_type:\s*transactionType/);
assert.match(service, /transactionType !== "expense" && transactionType !== "maintenance_fee"/);
assert.match(migration, /string_to_array\(btrim\(a\.tags, ''\{\}''\), '',''\)/);
assert.match(migration, /revoke all .* from anon/i);
assert.match(migration, /grant execute .* to authenticated/i);
assert.match(migration, /grant execute .* to service_role/i);
assert.match(verification, /create_allocated_expense still coalesces text tags with text\[\]/);
assert.match(ambiguityMigration, /recurring_rule_runs_unique_rule_date/);
assert.match(ambiguityMigration, /budget_periods_user_type_start_unique/);
assert.match(ambiguityMigration, /public\.financial_accounts\.legacy_wallet_id/);

console.log('Allocated expense regression tests passed.');
