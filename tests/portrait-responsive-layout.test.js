'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const styles = fs.readFileSync(path.join(root, 'frontend/css/styles.css'), 'utf8');
const index = fs.readFileSync(path.join(root, 'frontend/index.html'), 'utf8');

assert(index.includes('width=device-width, initial-scale=1.0'), 'the WebView viewport must use the device width');
assert(styles.includes('#main-area{flex:1 1 auto;min-width:0;'), 'the main flex child must be able to shrink');
assert(styles.includes('flex:1 1 auto;min-width:0;max-width:100%;overflow-y:auto'), 'page content must be constrained by the viewport');
assert(styles.includes('.page{display:none;min-width:0;max-width:100%;}'), 'pages must not impose intrinsic horizontal width');
assert(styles.includes('grid-template-columns: minmax(0,1fr) minmax(0,1fr)'), 'dashboard grid tracks must be shrinkable');
assert(styles.includes('.dash-row{ grid-template-columns:minmax(0,1fr); }'), 'dashboard cards must stack into a shrinkable mobile column');
assert(styles.includes('.chart-wrap canvas{display:block;max-width:100%;}'), 'charts must fit their cards');
assert(styles.includes('.table-wrap{width:100%;max-width:100%;overflow-x:auto;overscroll-behavior-x:contain;}'), 'wide tables must contain their own horizontal scrolling');
assert(styles.includes('.topbar-user .user-name{display:none;}'), 'the portrait top bar must remove nonessential fixed-width text');
assert(styles.includes('.upcoming-product-events-card .panel-header{align-items:flex-start;flex-wrap:wrap;gap:8px}'), 'Upcoming Product Events must wrap its header instead of squeezing the event copy on narrow screens');
assert(styles.includes('.upcoming-product-events-card .panel-header>div{flex:1 1 220px;min-width:0}'), 'Upcoming Product Events copy must regain the available mobile width');

console.log('Portrait responsive layout tests passed.');
