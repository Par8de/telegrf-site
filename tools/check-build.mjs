// Refuses to deploy a test copy: a file built with --local has raised limits and a local test server address.
import fs from 'fs';
const f = process.argv[2] || 'dist/worker.js', src = fs.readFileSync(f, 'utf8');
const bad = [/dialPerIp: 100000/, /SITE_URL: 'http:\/\/127/, /LOCAL TEST COPY/].filter(r => r.test(src));
if (bad.length) { console.error('Refusing to deploy: this is a local test build (' + bad.join(', ') + ')'); process.exit(1); }
if (!/const LIMITS = \{ dialPerIp: 30,/.test(src)) { console.error('Refusing to deploy: the normal limits are missing'); process.exit(1); }
console.log('build ok:', f, Math.round(src.length / 1024), 'KB');
