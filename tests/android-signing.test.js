'use strict';
const fs=require('fs');const path=require('path');const assert=require('assert');
const root=path.join(__dirname,'..');const gradle=fs.readFileSync(path.join(root,'android','app','build.gradle'),'utf8');const ignore=fs.readFileSync(path.join(root,'.gitignore'),'utf8');
for(const name of ['WEALTH_OS_KEYSTORE_FILE','WEALTH_OS_KEYSTORE_PASSWORD','WEALTH_OS_KEY_ALIAS','WEALTH_OS_KEY_PASSWORD'])assert(gradle.includes(name),name);
assert(gradle.includes('wealthOsReleaseSigningReady'),'release signing readiness guard');
for(const pattern of ['*.jks','*.keystore','*.p12','*.pfx','signing.properties'])assert(ignore.includes(pattern),pattern);
assert(!/storePassword\s+['"][^'"]+/.test(gradle),'store password must not be hard-coded');
assert(!/keyPassword\s+['"][^'"]+/.test(gradle),'key password must not be hard-coded');
console.log('Android signing configuration tests passed.');
