# Phase 1.1 Implementation Notes

## Corrected ownership model

### `asset_notes`

- Live schema:
  - `id`
  - `asset_id`
  - `note_text`
  - `created_at`
- Ownership model:
  - indirect ownership through `asset_id -> assets.id -> assets.user_id`
- Why no `user_id` added:
  - ownership can already be enforced correctly through the parent asset

### `documents`

- Live schema:
  - `id`
  - `asset_id`
  - `file_name`
  - `file_url`
  - `document_type`
  - `notes`
  - `created_at`
- Ownership model:
  - indirect ownership through `asset_id -> assets.id -> assets.user_id`
- Why no `user_id` added:
  - ownership can already be enforced correctly through the parent asset

### `goal_contributions`

- Live schema:
  - `id`
  - `goal_id`
  - `amount`
  - `contribution_date`
  - `created_at`
- Ownership model:
  - indirect ownership through `goal_id -> goals.id -> goals.user_id`
- Why no `user_id` added:
  - ownership can already be enforced correctly through the parent goal

### `notifications`

- Live schema:
  - `id`
  - `title`
  - `message`
  - `is_read`
  - `created_at`
- Ownership model:
  - must be direct ownership via `user_id`
- Why `user_id` must be added:
  - there is no parent entity in the table that can tie a notification back to a specific user
  - without `user_id`, RLS cannot safely isolate rows by user

### `recurring_rules`

- Live schema:
  - `id`
  - `name`
  - `transaction_type`
  - `amount`
  - `frequency`
  - `next_run`
  - `is_active`
  - `created_at`
- Ownership model:
  - must be direct ownership via `user_id`
- Why `user_id` must be added:
  - there is no parent entity in the live table that ties a recurring rule to a specific user
  - no `wallet_id`, `asset_id`, or similar user-scoped foreign key exists
  - without `user_id`, RLS cannot safely isolate rows by user

## Important migration behavior

- `notifications.user_id` and `recurring_rules.user_id` are added as nullable for safety.
- Existing rows with `null user_id` will become inaccessible to authenticated users under RLS until they are explicitly backfilled.
- This is safer than guessing ownership incorrectly.

## Incorrect assumptions fixed

The failed version incorrectly assumed `recurring_rules` had:

- `wallet_id`
- `asset_id`
- and an inferable ownership path

The corrected migration no longer assumes any of those fields exist.
