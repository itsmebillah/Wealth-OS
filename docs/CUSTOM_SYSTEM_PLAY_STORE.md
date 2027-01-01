# Wealth OS — Custom System + Play Store App

## Custom system (sobai nijer moto)
- Settings > Feature Management: every module on/off — Assets,
  Share/Investments, Transactions, Accounts, Contracts, Analytics,
  Valuations, Goals, Budget, Daan Fund, Loans, Reports, Recurring,
  Documents, Notifications, API Entry. Dashboard + Settings always on
  (core). Off = hidden only, data kept, on korlei back.
- Prefs save to the user's own account (`user_feature_preferences`,
  RLS own-row) and sync across devices; localStorage is the offline cache.
- My Categories (Settings > Feature Management): per-user custom
  categories for transaction / asset / budget / daan section
  (`user_custom_categories`, RLS own-row, soft-hide keeps history).
- Accounts already custom: Accounts page-e nijer account/wallet banano jay
  (existing wallets/financial_accounts) — duplicate banano hoyni.
- Nobody is forced into AI or any module: default sob on, user off kore.

## Play Store app (TWA)
- `android-twa/` = Trusted Web Activity around the live Vercel PWA.
  Same login, same data, web update = app update.
- Before release (Manager): production domain bosan
  (`android-twa/app/src/main/res/values/strings.xml`), release keystore
  baniye GitHub secrets set korun (ANDROID_KEYSTORE_B64,
  ANDROID_KEYSTORE_PASSWORD, ANDROID_KEY_ALIAS, ANDROID_KEY_PASSWORD),
  signing SHA-256 fingerprint `frontend/.well-known/assetlinks.json`-e
  bosiye Vercel deploy korun, privacy policy URL + Play data-safety form,
  store listing (icon 512 ache frontend/icons-e).
- Build: GitHub Actions `Android TWA` workflow -> signed AAB artifact.
  Keystore/secret repo-te kokhono commit na.
