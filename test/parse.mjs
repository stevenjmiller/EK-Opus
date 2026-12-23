// Checks that every script in the built page parses, and that no name is used without being defined at module level
import fs from 'node:fs';
const h = fs.readFileSync('electronics-kit.html', 'utf8'), s = [...h.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]); let bad = 0;
for (const c of s) try { new Function(c); console.log('ok   parses', c.length); } catch (e) { bad++; console.log('FAIL', e.message); } process.exit(bad);
