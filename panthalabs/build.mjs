// Builds the panthalabs.com worker from site/ (the page, fonts and images). Edit site/index.html, then push.
// files.json lists each web address, its file, type and cache rule; head.js and tail.js are the worker around them.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const DIR = path.dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] || path.join(DIR, 'dist', 'worker.js');
const files = JSON.parse(fs.readFileSync(path.join(DIR, 'files.json'), 'utf8'));
const A = {};
for (const [url, f] of Object.entries(files)) A[url] = { t: f.t, b: fs.readFileSync(path.join(DIR, 'site', f.file)).toString('base64'), c: f.c };
const src = fs.readFileSync(path.join(DIR, 'head.js'), 'utf8') + 'const A = ' + JSON.stringify(A) + ';' + fs.readFileSync(path.join(DIR, 'tail.js'), 'utf8');
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, src);
console.log('wrote', out, Math.round(src.length / 1024), 'KB,', Object.keys(A).length, 'files');
