'use strict';
const fs=require('fs');const path=require('path');const assert=require('assert');const root=path.join(__dirname,'..');
const markdown=[path.join(root,'README.md')].concat(fs.readdirSync(path.join(root,'docs')).filter(x=>x.endsWith('.md')).map(x=>path.join(root,'docs',x)));
for(const file of markdown){const text=fs.readFileSync(file,'utf8');for(const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)){const target=match[1].split('#')[0];if(!target||/^(https?:|mailto:)/.test(target))continue;assert(fs.existsSync(path.resolve(path.dirname(file),decodeURIComponent(target))),`${path.relative(root,file)} -> ${target}`);}}
const index=fs.readFileSync(path.join(root,'docs','INDEX.md'),'utf8');for(const file of fs.readdirSync(path.join(root,'docs')).filter(x=>x.endsWith('.md')&&x!=='INDEX.md'))assert(index.includes(`(${file})`),`Orphan documentation: ${file}`);
const app=fs.readFileSync(path.join(root,'frontend','js','app.js'),'utf8');for(const text of ['v1.1.1','Release Notes','Getting Started','Investments','Financial Products','Frequently Asked Questions','Troubleshooting','https://itsmebillah.github.io','https://github.com/itsmebillah'])assert(app.includes(text),text);
for(const stale of ['Phase 27.0',"website: 'Coming Soon'","github: 'Coming Soon'"])assert(!app.includes(stale),stale);
console.log('Documentation links, ownership, metadata, manual, and release notes passed.');
