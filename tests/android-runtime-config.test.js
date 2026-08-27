'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const index = read('frontend/index.html');
const reset = read('frontend/reset-password.html');
const config = read('frontend/js/config.js');
const serviceWorker = read('frontend/sw.js');
const vendor = path.join(root, 'frontend/js/vendor/supabase.js');

assert(fs.existsSync(vendor), 'the official Supabase browser client must be bundled locally');
assert(fs.statSync(vendor).size > 100000, 'the bundled Supabase browser client must not be a placeholder');
for (const document of [index, reset]) {
  assert(document.includes('js/config.js'), 'configuration must load before Supabase');
  assert(document.includes('js/vendor/supabase.js'), 'the local Supabase client must load');
  assert(!document.includes('cdn.jsdelivr.net/npm/@supabase/supabase-js'), 'runtime CDN Supabase dependency is not allowed');
}
assert(config.includes('supabaseUrl'), 'client-safe Supabase URL configuration is required');
assert(config.includes('supabaseAnonKey'), 'client-safe Supabase publishable key configuration is required');
assert(serviceWorker.includes('./js/vendor/supabase.js'), 'service worker must cache the bundled Supabase client');
console.log('Android runtime configuration tests passed.');
