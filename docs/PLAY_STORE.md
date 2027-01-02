# Play Store

## Listing (English)
Title: Wealth OS: Money Tracker
Short: Track income, expenses, assets, budgets and net worth in one place.
Full:
Wealth OS keeps your personal finances in one place.

- Record income, expenses and transfers across your accounts
- Track assets, investments and net worth
- Set monthly budgets and savings goals
- Manage loans and a donation (daan) fund
- Plan recurring entries and SIP instalments
- Create an access token so your own AI tool can add entries

Wealth OS is a record-keeping tool. It does not move money, lend, or give investment advice.

## Listing (বাংলা)
শিরোনাম: Wealth OS: টাকার হিসাব
সংক্ষিপ্ত: আয়, খরচ, সম্পদ, বাজেট আর নেট ওয়ার্থের হিসাব এক জায়গায়।
বিস্তারিত:
Wealth OS-এ আপনার ব্যক্তিগত টাকার হিসাব এক জায়গায় থাকে। আয়-খরচ, সম্পদ, বিনিয়োগ, বাজেট, লক্ষ্য, লোন আর দান ফান্ডের হিসাব রাখুন। নিজের AI টুলকে টোকেন দিয়ে entry-ও করাতে পারবেন।
এটি শুধু হিসাব রাখার app। টাকা লেনদেন, ঋণ বা বিনিয়োগ পরামর্শ দেয় না।

## URLs
Privacy: https://wealth-os-sooty-six.vercel.app/privacy
Account deletion: https://wealth-os-sooty-six.vercel.app/privacy#delete

## Data safety (verify before submitting)
Collected: name, email, user ID, financial info, files and docs. Purpose: app functionality, account management.
Encrypted in transit: yes. Deletion request: yes. Not sold; no ads. Review third-party libraries before declaring "not shared".
Also complete: Financial features declaration, content rating, target audience 18+, App access (give reviewers a test login).

## AAB test checklist
- [ ] Run the Android workflow; download wealth-os-play.aab
- [ ] Confirm it is signed with the upload key and versionCode is higher than the last upload
- [ ] Upload to Internal testing; install from the Play link
- [ ] No "install unknown apps" permission and no self-update prompt
- [ ] Signup OTP, login, logout, reopen
- [ ] Header, keyboard, plus button and toasts clear of system bars (Android 15+ and an older phone)
- [ ] Add transaction, asset, budget; back button moves between pages
- [ ] Account deletion works with a throwaway account
- [ ] Pre-launch report has no crashes
- [ ] Personal account created after 13 Nov 2023: closed test, 12+ testers opted in for 14 continuous days

## Known gap in the Android app
MainActivity has no file chooser or download handling, and Google sign-in is blocked in WebView.
Fix or hide document upload before release.
