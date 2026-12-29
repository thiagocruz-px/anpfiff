// Every src, href, url() and import in site/ is a relative path to a file that exists:
// the page is served under /deutsch-grammar/ and asks no other host for anything.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('../site', import.meta.url));
const files = readdirSync(site, { recursive: true }).map((name) => path.join(site, name));
const PATTERNS = {
  '.html': [/\b(?:src|href)="([^"]*)"/g],
  '.css': [/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, /@import\s+['"]([^'"]+)['"]/g],
  '.js': [/\bfrom\s+'([^']+)'/g, /\bimport\s*\(\s*'([^']+)'\s*\)/g, /^import\s+'([^']+)'/gm],
};

test('the page links only to its own files, by relative paths', () => {
  let checked = 0;
  for (const file of files) {
    const patterns = PATTERNS[path.extname(file)];
    if (!patterns) continue;
    const text = readFileSync(file, 'utf8');
    for (const pattern of patterns) {
      for (const [, target] of text.matchAll(pattern)) {
        if (target.startsWith('#') || target.startsWith('data:')) continue;
        const where = `${path.relative(site, file)}: ${target}`;
        assert.doesNotMatch(target, /^(?:[a-z][a-z0-9+.-]*:|\/)/i, `${where} must be a relative path`);
        assert.ok(existsSync(path.resolve(path.dirname(file), target)), `${where} does not exist`);
        checked += 1;
      }
    }
  }
  assert.ok(checked >= 20, `only ${checked} links were found`);
});

test('the page loads its content by a relative path', () => {
  const app = readFileSync(path.join(site, 'js/ui/app.js'), 'utf8');
  assert.match(app, /fetch\(`content\/\$\{path\}`\)/);
});
