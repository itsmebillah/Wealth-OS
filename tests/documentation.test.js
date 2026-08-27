'use strict';
const fs=require('fs');const path=require('path');const assert=require('assert');const root=path.join(__dirname,'..');
const markdown=[path.join(root,'README.md')].concat(fs.readdirSync(path.join(root,'docs')).filter(x=>x.endsWith('.md')).map(x=>path.join(root,'docs',x)));
for(const file of markdown){const text=fs.readFileSync(file,'utf8');for(const match of text.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)){const target=match[1].split('#')[0];if(!target||/^(https?:|mailto:)/.test(target))continue;assert(fs.existsSync(path.resolve(path.dirname(file),decodeURIComponent(target))),`${path.relative(root,file)} -> ${target}`);}}
const index=fs.readFileSync(path.join(root,'docs','INDEX.md'),'utf8');const localOnlyDocs=new Set(['WEALTH_OS_ANDROID_RELEASE_MASTER.md']);for(const file of fs.readdirSync(path.join(root,'docs')).filter(x=>x.endsWith('.md')&&x!=='INDEX.md'&&!localOnlyDocs.has(x)))assert(index.includes(`(${file})`),`Orphan documentation: ${file}`);
const app=fs.readFileSync(path.join(root,'frontend','js','app.js'),'utf8');for(const text of ['v1.1.1','Release Notes','Getting Started','Investments','Financial Products','Frequently Asked Questions','Troubleshooting','https://itsmebillah.github.io','https://github.com/itsmebillah'])assert(app.includes(text),text);
const future=fs.readFileSync(path.join(root,'docs','FUTURE.md'),'utf8');
assert(/canonical checklist/i.test(future),'FUTURE.md must identify the canonical checklist');
for(const text of ['Completion Record Requirements','Record the release version','Record the implementing Git commit hash','Record the Supabase migration version','Update [Changelog]','Update [Release Notes]','in-app About metadata','Update [User Guide]'])assert(future.includes(text),`FUTURE.md policy: ${text}`);
for(const row of future.split(/\r?\n/).filter(line=>line.includes('| ✅ Completed |'))){assert(/commit `[^`]+`/.test(row),`Completed roadmap row lacks commit evidence: ${row}`);assert(/migration(?:s through)? `[^`]+`/.test(row),`Completed roadmap row lacks migration evidence: ${row}`);}
assert(fs.readFileSync(path.join(root,'docs','ROADMAP.md'),'utf8').includes('[FUTURE.md](FUTURE.md)'),'ROADMAP.md must point to FUTURE.md');
for(const stale of ['Phase 27.0',"website: 'Coming Soon'","github: 'Coming Soon'"])assert(!app.includes(stale),stale);
console.log('Documentation links, ownership, metadata, manual, and release notes passed.');
