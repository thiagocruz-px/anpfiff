#!/usr/bin/env node
// Serves site/ on this computer under /deutsch-grammar/, the path that GitHub Pages uses.
// Usage: node tools/serve.mjs [port]
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = '/deutsch-grammar/';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

/** A server for the files under `root`, at BASE. A path that ends with / gives its index.html. */
export function createStaticServer(root) {
  return createServer(async (request, response) => {
    const send = (status, body, headers = {}) => response.writeHead(status, headers).end(body);
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      return send(400, 'Bad request');
    }
    if (!['GET', 'HEAD'].includes(request.method)) return send(405, 'Method not allowed');
    if (pathname === '/' || `${pathname}/` === BASE) return send(302, '', { Location: BASE });
    const file = path.join(root, pathname.slice(BASE.length), pathname.endsWith('/') ? 'index.html' : '');
    const inside = path.relative(root, file);
    if (!pathname.startsWith(BASE) || inside.startsWith('..') || path.isAbsolute(inside)) return send(404, 'Not found');
    try {
      const body = await readFile(file);
      send(200, request.method === 'HEAD' ? '' : body, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    } catch {
      send(404, 'Not found');
    }
  });
}

if (import.meta.main) {
  const port = Number(process.argv[2] ?? 8080);
  createStaticServer(fileURLToPath(new URL('../site', import.meta.url))).listen(port, '127.0.0.1', () => {
    console.log(`Serving site/ at http://127.0.0.1:${port}${BASE}`);
  });
}
