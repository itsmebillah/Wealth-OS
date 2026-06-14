# Wealth OS Supabase Frontend Roadmap

## Current target architecture

- Vercel static frontend
- Supabase Auth
- Supabase Postgres

## Phase 1: Authentication and dashboard

- Replace password and PIN with email/password login
- Persist the Supabase session in the browser
- Load the current profile from `public.users`
- Replace dashboard loading with Supabase-backed queries

## Phase 2: Wallets

- Read wallet list from `public.wallets`
- Derive balances from `public.transactions`
- Keep the existing wallet card UI unchanged
- Add wallet creation through Supabase inserts

## Phase 3: Assets

- Read categories from `public.asset_categories`
- Read assets from `public.assets`
- Compute ROI and profit from `public.transactions`
- Support favorite toggles and asset editing
- Replace asset detail reads with Supabase joins

## Phase 4: Transactions

- Read transactions directly from `public.transactions`
- Map enum values to the current UI labels
- Support add and delete flows
- Normalize transfer behavior using `to_wallet_id`

## Phase 5: Goals

- Read goals from `public.goals`
- Support add, update, and quick contribution flows
- Keep progress calculations in the frontend until a view or RPC is introduced

## Phase 6: Notifications

- Replace generated Apps Script notifications with a `notifications` table flow
- Support list, mark-read, mark-all-read, and delete
- Move smart notification generation to SQL, Edge Functions, or scheduled jobs

## Phase 7: Documents

- Replace Drive-backed metadata with Supabase Storage and `documents`
- Support upload, listing, and delete
- Keep asset linking in the current modal UI

## Phase 8: Reports and analytics

- Move monthly report aggregation to SQL views or RPCs
- Move analytics aggregation to SQL views or RPCs
- Keep the current charts and report layout unchanged

## Clean-up tasks

- Remove the remaining legacy `google.script.run` code blocks from `frontend/js/app.js`
- Delete the unused Apps Script compatibility layer in `frontend/js/api.js`
- Remove legacy Apps Script backend files once Supabase parity is verified
