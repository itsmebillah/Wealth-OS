# Asset performance ranking

`frontend/js/asset-ranking.js` is the canonical asset-ranking engine for browser,
test, and Apps Script consumers.

## Eligibility

The engine excludes assets whose status is `archived`, `deleted`, or `inactive`.
It also excludes an asset when a supported hidden marker is explicitly set
(`hidden`, `isHidden`, `is_hidden`, or `visibility: "hidden"`). The current
Supabase asset schema does not define a hidden field, so this is forward-compatible
behavior rather than a current persisted state.

The current product historically includes `sold`, `matured`, and `closed` assets
in performance analytics. This behavior is preserved. In particular, sold assets
remain eligible until product owners decide whether current-holding performance
and realized historical performance should be separate views. That future decision
can be implemented as an eligibility option in the canonical engine without adding
page-specific filters.

## Ranking contract

Assets are ranked once, best to worst, using:

1. available raw numeric ROI, descending;
2. profit, descending;
3. asset ID, ascending.

Unavailable ROI remains `null`; it is never converted to zero. Assets with a valid
ROI rank before assets without ROI. Assets without ROI are ranked by profit and ID.
Formatting and rounding happen only in the UI.

`best` is the first ranked asset. `worst` is the last ranked asset when at least two
eligible assets exist; otherwise it is `null`. Top and bottom lists are derived from
the same ranked list, and bottom-list entries that would overlap the top list are
omitted.
