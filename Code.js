var CANONICAL_WEALTH_OS_URL = 'https://wealth-os-sooty-six.vercel.app/';

/**
 * Legacy Apps Script compatibility entry point.
 *
 * Financial reads and calculations are intentionally not performed in Apps
 * Script. Signed-in users are sent to the canonical application, where the
 * authenticated Supabase services enforce RLS and use the approved engines.
 */
function doGet() {
  return HtmlService.createHtmlOutput(
    '<!doctype html><html><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<base target="_top"><title>Wealth OS</title></head><body>' +
    '<p>Wealth OS financial services have moved to the secure canonical application.</p>' +
    '<p><a href="' + CANONICAL_WEALTH_OS_URL + '">Open Wealth OS</a></p>' +
    '</body></html>'
  ).setTitle('Wealth OS');
}
