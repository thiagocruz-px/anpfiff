import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createStaticServer } from '../tools/serve.mjs';

test('the server serves site/ under /deutsch-grammar/ and nothing outside it', async (t) => {
  const server = createStaticServer(fileURLToPath(new URL('../site', import.meta.url))).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const get = (path, options) => fetch(`http://127.0.0.1:${server.address().port}${path}`, { redirect: 'manual', ...options });

  const topics = await get('/deutsch-grammar/content/topics.json');
  assert.equal(topics.status, 200);
  assert.match(topics.headers.get('content-type'), /^application\/json/);
  assert.equal((await topics.json()).length, 80);
  assert.match((await get('/deutsch-grammar/js/text.js')).headers.get('content-type'), /^text\/javascript/);

  const root = await get('/');
  assert.deepEqual([root.status, root.headers.get('location')], [302, '/deutsch-grammar/']);
  for (const path of ['/content/topics.json', '/deutsch-grammar/nothing.json', '/deutsch-grammar/content', '/deutsch-grammar/..%2fpackage.json', '/deutsch-grammar/..%5cpackage.json', '/deutsch-grammar/%00']) {
    assert.equal((await get(path)).status, 404, path);
  }
  assert.equal((await get('/deutsch-grammar/content/topics.json', { method: 'POST' })).status, 405);
});
