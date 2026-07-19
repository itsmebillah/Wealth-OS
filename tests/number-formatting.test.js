'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const formatter=require('../frontend/js/number-format.service.js');

assert.equal(formatter.formatNumber(999),'999');
assert.equal(formatter.formatNumber(99999.5,{mode:'compact'}),'99,999.5');
assert.equal(formatter.formatNumber(100000,{mode:'full'}),'100,000');
assert.equal(formatter.formatNumber(100000,{mode:'compact'}),'1L');
assert.equal(formatter.formatNumber(9999999,{mode:'auto'}),'9,999,999');
assert.equal(formatter.formatNumber(10000000,{mode:'auto'}),'1Cr');
assert.equal(formatter.formatNumber(-250000,{mode:'compact'}),'-2.5L');
assert.equal(formatter.formatCurrency(99500.25,{mode:'compact'}),'৳ 99,500.25');

const root=path.join(__dirname,'..');
const utils=fs.readFileSync(path.join(root,'frontend','js','utils.js'),'utf8');
const performance=fs.readFileSync(path.join(root,'frontend','js','performance.service.js'),'utf8');
const app=fs.readFileSync(path.join(root,'frontend','js','app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'frontend','index.html'),'utf8');
assert.ok(utils.includes('wealthNumberFormat.formatNumber'));
assert.ok(utils.includes('wealthNumberFormat.formatCurrency'));
assert.ok(!utils.includes("toFixed(2) + 'Cr'"));
assert.ok(!performance.includes('function formatMoney'));
assert.ok(performance.includes("require('./number-format.service.js')"));
assert.ok(html.indexOf('js/number-format.service.js')<html.indexOf('js/performance.service.js'));
for(const label of ['Number Display','Full Numbers','Compact','Auto'])assert.ok(app.includes(label),label);
console.log('Canonical number formatting policy tests passed.');
